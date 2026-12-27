import type { GitHubOperationClient, GitHubOperationDefinition, GitHubOperationDescriptor } from "./operation.ts";
import { GitHubOperationInputError, GitHubOperationNotFoundError } from "./operation-errors.ts";
import { validateGitHubJsonSchema } from "./json-schema.ts";

interface RegisteredOperation {
  readonly descriptor: GitHubOperationDescriptor;
  readonly execute: GitHubOperationDefinition["execute"];
}

export interface GitHubOperationRegistryOptions {
  readonly github: GitHubOperationClient;
}

export class GitHubOperationRegistry {
  private readonly operations = new Map<string, RegisteredOperation>();
  private readonly github: GitHubOperationClient;

  constructor(options: GitHubOperationRegistryOptions) {
    this.github = options.github;
  }

  register<TInput extends Record<string, unknown>, TOutput>(
    definition: GitHubOperationDefinition<TInput, TOutput>,
  ): this {
    validateDefinition(definition);
    if (this.operations.has(definition.name)) {
      throw new Error(`GitHub operation '${definition.name}' is already registered`);
    }

    const descriptor = freezeDescriptor({
      name: definition.name,
      domain: definition.domain,
      action: definition.action,
      description: definition.description,
      access: definition.access,
      inputSchema: structuredClone(definition.inputSchema),
      ...(definition.outputSchema === undefined
        ? {}
        : { outputSchema: structuredClone(definition.outputSchema) }),
    });

    this.operations.set(definition.name, {
      descriptor,
      execute: definition.execute as GitHubOperationDefinition["execute"],
    });
    return this;
  }

  registerMany(
    definitions: readonly GitHubOperationDefinition<never, unknown>[],
  ): this {
    for (const definition of definitions) this.register(definition);
    return this;
  }

  list(): readonly GitHubOperationDescriptor[] {
    return [...this.operations.values()].map(operation => operation.descriptor);
  }

  get(name: string): GitHubOperationDescriptor | undefined {
    return this.operations.get(name)?.descriptor;
  }

  async invoke<TOutput = unknown>(
    name: string,
    input: unknown,
    signal?: AbortSignal,
  ): Promise<TOutput> {
    const operation = this.operations.get(name);
    if (operation === undefined) throw new GitHubOperationNotFoundError(name);

    const issues = validateGitHubJsonSchema(operation.descriptor.inputSchema, input);
    if (issues.length > 0) throw new GitHubOperationInputError(name, issues);
    signal?.throwIfAborted();

    const output = await operation.execute(input as Record<string, unknown>, {
      github: this.github,
      ...(signal === undefined ? {} : { signal }),
    });
    return output as TOutput;
  }
}

function validateDefinition<
  TInput extends Record<string, unknown>,
  TOutput,
>(definition: GitHubOperationDefinition<TInput, TOutput>): void {
  if (!/^github_[a-z][a-z0-9_]*$/.test(definition.name)) {
    throw new Error(`Invalid GitHub operation name: ${definition.name}`);
  }
  if (!/^[a-z][a-z0-9-]*$/.test(definition.domain)) {
    throw new Error(`Invalid GitHub operation domain: ${definition.domain}`);
  }
  if (!/^[a-z][a-z0-9-]*$/.test(definition.action)) {
    throw new Error(`Invalid GitHub operation action: ${definition.action}`);
  }
  if (definition.description.trim() === "") {
    throw new Error(`GitHub operation '${definition.name}' requires a description`);
  }
  if (definition.inputSchema.type !== "object") {
    throw new Error(`GitHub operation '${definition.name}' requires an object input schema`);
  }
  if (
    definition.access !== "read" &&
    definition.access !== "write" &&
    definition.access !== "destructive"
  ) {
    throw new Error(`Invalid access classification for GitHub operation '${definition.name}'`);
  }
}

function freezeDescriptor(
  descriptor: GitHubOperationDescriptor,
): GitHubOperationDescriptor {
  deepFreeze(descriptor.inputSchema);
  if (descriptor.outputSchema !== undefined) deepFreeze(descriptor.outputSchema);
  return Object.freeze(descriptor);
}

function deepFreeze<T extends object>(value: T): T {
  for (const child of Object.values(value)) {
    if (typeof child === "object" && child !== null && !Object.isFrozen(child)) {
      deepFreeze(child);
    }
  }
  return Object.freeze(value);
}
