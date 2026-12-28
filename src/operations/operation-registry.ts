import { GitHubAbortError } from "../client/github-errors.ts";
import {
  cloneGitHubJsonObject,
  GitHubJsonSchemaDefinitionError,
  GitHubJsonValueError,
  snapshotGitHubJsonSchema,
  validateGitHubJsonSchema,
} from "./json-schema.ts";
import {
  GitHubOperationAlreadyRegisteredError,
  GitHubOperationDefinitionError,
  GitHubOperationInputError,
  GitHubOperationNotFoundError,
} from "./operation-errors.ts";
import type {
  GitHubOperationClient,
  GitHubOperationContext,
  GitHubOperationDefinition,
  GitHubOperationDescriptor,
} from "./operation.ts";

interface RegisteredOperation {
  readonly descriptor: GitHubOperationDescriptor;
  readonly execute: (
    input: object,
    context: GitHubOperationContext,
  ) => unknown | Promise<unknown>;
}

export interface GitHubOperationRegistryOptions {
  readonly github: GitHubOperationClient;
}

/**
 * Canonical registry shared by direct operation APIs and future adapters.
 * Operation handlers are retained in a private map; only frozen metadata is
 * returned from list() and get().
 */
export class GitHubOperationRegistry {
  readonly #operations = new Map<string, RegisteredOperation>();
  readonly #github: GitHubOperationClient;

  constructor(options: GitHubOperationRegistryOptions) {
    if (
      typeof options !== "object" ||
      options === null ||
      typeof options.github !== "object" ||
      options.github === null ||
      typeof options.github.rest !== "object" ||
      options.github.rest === null ||
      typeof options.github.rest.request !== "function" ||
      typeof options.github.graphql !== "object" ||
      options.github.graphql === null ||
      typeof options.github.graphql.request !== "function"
    ) {
      throw new GitHubOperationDefinitionError(
        "The operation registry requires configured REST and GraphQL clients",
      );
    }
    this.#github = options.github;
  }

  register<TInput extends object, TOutput>(
    definition: GitHubOperationDefinition<TInput, TOutput>,
  ): this {
    return this.registerMany([
      definition as GitHubOperationDefinition<never, unknown>,
    ]);
  }

  /**
   * Registers a group atomically. If any definition is invalid or duplicated,
   * none of the definitions in this call are added.
   */
  registerMany(
    definitions: readonly GitHubOperationDefinition<never, unknown>[],
  ): this {
    if (!Array.isArray(definitions)) {
      throw new GitHubOperationDefinitionError(
        "Operation definitions must be supplied as an array",
      );
    }

    const pending: RegisteredOperation[] = [];
    const names = new Set<string>();

    for (const definition of definitions) {
      const registered = snapshotDefinition(definition);
      const name = registered.descriptor.name;

      if (this.#operations.has(name) || names.has(name)) {
        throw new GitHubOperationAlreadyRegisteredError(name);
      }
      names.add(name);
      pending.push(registered);
    }

    for (const operation of pending) {
      this.#operations.set(operation.descriptor.name, operation);
    }
    return this;
  }

  /** Returns a frozen snapshot of descriptors in registration order. */
  list(): readonly GitHubOperationDescriptor[] {
    return Object.freeze(
      [...this.#operations.values()].map(operation => operation.descriptor),
    );
  }

  /** Returns immutable metadata, never the executable handler. */
  get(name: string): GitHubOperationDescriptor | undefined {
    if (typeof name !== "string") return undefined;
    return this.#operations.get(name)?.descriptor;
  }

  async invoke<TOutput = unknown>(
    name: string,
    input: unknown,
    signal?: AbortSignal,
  ): Promise<TOutput> {
    const operation = this.#operations.get(name);
    if (operation === undefined) {
      throw new GitHubOperationNotFoundError(name);
    }

    let inputSnapshot: Record<string, unknown>;
    try {
      inputSnapshot = cloneGitHubJsonObject(input);
    } catch (error) {
      if (error instanceof GitHubJsonValueError) {
        throw new GitHubOperationInputError(name, [{
          path: error.path,
          message: error.message.slice(error.message.indexOf(": ") + 2),
        }]);
      }
      throw error;
    }

    const issues = validateGitHubJsonSchema(
      operation.descriptor.inputSchema,
      inputSnapshot,
    );
    if (issues.length > 0) {
      throw new GitHubOperationInputError(name, issues);
    }
    if (signal?.aborted === true) throw new GitHubAbortError();

    const context: GitHubOperationContext = Object.freeze({
      github: this.#github,
      ...(signal === undefined ? {} : { signal }),
    });
    return await operation.execute(inputSnapshot, context) as TOutput;
  }
}

function snapshotDefinition(
  definition: GitHubOperationDefinition<never, unknown>,
): RegisteredOperation {
  if (
    typeof definition !== "object" ||
    definition === null ||
    Array.isArray(definition)
  ) {
    throw new GitHubOperationDefinitionError("Operation definition must be an object");
  }

  const name = definition.name;
  if (typeof name !== "string" || !/^github_[a-z][a-z0-9_]*$/.test(name)) {
    throw new GitHubOperationDefinitionError(
      "Invalid GitHub operation name: " + String(name),
      typeof name === "string" ? name : null,
    );
  }
  if (typeof definition.domain !== "string" || !/^[a-z][a-z0-9-]*$/.test(definition.domain)) {
    throw new GitHubOperationDefinitionError(
      "Invalid domain for GitHub operation '" + name + "'",
      name,
    );
  }
  if (typeof definition.action !== "string" || !/^[a-z][a-z0-9-]*$/.test(definition.action)) {
    throw new GitHubOperationDefinitionError(
      "Invalid action for GitHub operation '" + name + "'",
      name,
    );
  }
  if (typeof definition.description !== "string" || definition.description.trim() === "") {
    throw new GitHubOperationDefinitionError(
      "GitHub operation '" + name + "' requires a description",
      name,
    );
  }
  if (
    definition.access !== "read" &&
    definition.access !== "write" &&
    definition.access !== "destructive"
  ) {
    throw new GitHubOperationDefinitionError(
      "Invalid access classification for GitHub operation '" + name + "'",
      name,
    );
  }
  if (typeof definition.execute !== "function") {
    throw new GitHubOperationDefinitionError(
      "GitHub operation '" + name + "' requires an execution handler",
      name,
    );
  }

  let inputSchema;
  let outputSchema;
  try {
    inputSchema = snapshotGitHubJsonSchema(definition.inputSchema);
    const inputTypes = inputSchema.type === undefined
      ? []
      : Array.isArray(inputSchema.type)
        ? inputSchema.type
        : [inputSchema.type];
    if (!inputTypes.includes("object")) {
      throw new GitHubJsonSchemaDefinitionError(
        "$schema.type",
        "An operation input schema must include the object type",
      );
    }
    if (definition.outputSchema !== undefined) {
      outputSchema = snapshotGitHubJsonSchema(definition.outputSchema);
    }
  } catch (error) {
    if (error instanceof GitHubJsonSchemaDefinitionError) {
      throw new GitHubOperationDefinitionError(
        "Invalid schema for GitHub operation '" + name + "': " + error.message,
        name,
      );
    }
    throw error;
  }

  const descriptor: GitHubOperationDescriptor = Object.freeze({
    name,
    domain: definition.domain,
    action: definition.action,
    description: definition.description,
    access: definition.access,
    inputSchema,
    ...(outputSchema === undefined ? {} : { outputSchema }),
  });

  return {
    descriptor,
    execute: definition.execute as unknown as RegisteredOperation["execute"],
  };
}
