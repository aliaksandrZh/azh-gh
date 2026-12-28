import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  GitHubGraphQLClient,
  GitHubRestClient,
} from "../client/github-api-types.ts";
import { GitHubAbortError } from "../client/github-errors.ts";
import {
  GitHubOperationAlreadyRegisteredError,
  GitHubOperationDefinitionError,
  GitHubOperationInputError,
  GitHubOperationNotFoundError,
} from "./operation-errors.ts";
import type {
  GitHubOperationAccess,
  GitHubOperationClient,
  GitHubOperationDefinition,
} from "./operation.ts";
import { GitHubOperationRegistry } from "./operation-registry.ts";

interface EchoInput {
  readonly value: string;
}

const github: GitHubOperationClient = {
  rest: { request: vi.fn() } as unknown as GitHubRestClient,
  graphql: { request: vi.fn() } as unknown as GitHubGraphQLClient,
};

const echoDefinition: GitHubOperationDefinition<EchoInput, { value: string }> = {
  name: "github_test_echo",
  domain: "test",
  action: "echo",
  description: "Return the supplied value. This operation is only used in tests.",
  access: "read",
  inputSchema: {
    type: "object",
    properties: {
      value: { type: "string", minLength: 1 },
    },
    required: ["value"],
    additionalProperties: false,
  },
  outputSchema: {
    type: "object",
    properties: { value: { type: "string" } },
    required: ["value"],
    additionalProperties: false,
  },
  execute: input => ({ value: input.value }),
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHubOperationRegistry", () => {
  it("registers descriptors and invokes asynchronous handlers with the shared client and signal", async () => {
    const registry = new GitHubOperationRegistry({ github });
    const execute = vi.fn(async (input: EchoInput, context) => ({
      value: input.value,
      signalReceived: context.signal !== undefined,
      hasSharedClient: context.github === github,
    }));
    registry.register({ ...echoDefinition, execute });
    const signal = new AbortController().signal;

    await expect(registry.invoke("github_test_echo", { value: "hello" }, signal))
      .resolves.toEqual({
        value: "hello",
        signalReceived: true,
        hasSharedClient: true,
      });
    expect(execute).toHaveBeenCalledOnce();
    expect(registry.list()).toMatchObject([{
      name: "github_test_echo",
      domain: "test",
      action: "echo",
      access: "read",
    }]);
  });

  it("exposes only deeply frozen descriptor snapshots, never executable handlers", () => {
    const mutableSchema = {
      type: "object" as const,
      properties: {
        value: { type: "string" as const, minLength: 1 },
      },
      required: ["value"],
      additionalProperties: false,
    };
    const mutableOutputSchema = {
      type: "object" as const,
      properties: { id: { type: "integer" as const } },
      required: ["id"],
    };
    const execute = vi.fn(echoDefinition.execute);
    const registry = new GitHubOperationRegistry({ github });
    registry.register({
      ...echoDefinition,
      inputSchema: mutableSchema,
      outputSchema: mutableOutputSchema,
      execute,
    });

    mutableSchema.properties.value.minLength = 8;
    mutableSchema.required.push("added-after-registration");
    Object.assign(mutableOutputSchema.properties.id, { type: "string" });

    const descriptor = registry.get("github_test_echo");
    const listed = registry.list();
    expect(descriptor).toBe(listed[0]);
    expect("execute" in (descriptor ?? {})).toBe(false);
    expect(Reflect.ownKeys(registry)).toEqual([]);
    expect(Object.isFrozen(listed)).toBe(true);
    expect(Object.isFrozen(descriptor)).toBe(true);
    expect(Object.isFrozen(descriptor?.inputSchema.properties?.value)).toBe(true);
    expect(Object.isFrozen(descriptor?.inputSchema.required)).toBe(true);
    expect(Object.isFrozen(descriptor?.outputSchema?.properties?.id)).toBe(true);
    expect(descriptor?.inputSchema.properties?.value.minLength).toBe(1);
    expect(descriptor?.inputSchema.required).toEqual(["value"]);
    expect(descriptor?.outputSchema?.properties?.id.type).toBe("integer");
    expect(execute).not.toHaveBeenCalled();
  });

  it("rejects invalid input before executing a handler", async () => {
    const execute = vi.fn(echoDefinition.execute);
    const registry = new GitHubOperationRegistry({ github });
    registry.register({ ...echoDefinition, execute });

    const error = await registry.invoke(
      "github_test_echo",
      { value: "", extra: true },
    ).catch(value => value);

    expect(error).toBeInstanceOf(GitHubOperationInputError);
    expect((error as GitHubOperationInputError).issues).toEqual(expect.arrayContaining([
      { path: "$.value", message: "Must contain at least 1 characters" },
      { path: "$.extra", message: "Additional properties are not allowed" },
    ]));
    expect(execute).not.toHaveBeenCalled();
    expect(github.rest.request).not.toHaveBeenCalled();
    expect(github.graphql.request).not.toHaveBeenCalled();
  });

  it("rejects values that are not JSON-compatible before executing", async () => {
    const execute = vi.fn(echoDefinition.execute);
    const registry = new GitHubOperationRegistry({ github });
    registry.register({ ...echoDefinition, execute });

    for (const input of [
      { value: undefined },
      { value: new Date() },
      { value: Number.POSITIVE_INFINITY },
      { value: 1n },
    ]) {
      await expect(registry.invoke("github_test_echo", input))
        .rejects.toBeInstanceOf(GitHubOperationInputError);
    }
    expect(execute).not.toHaveBeenCalled();
  });

  it("rejects unknown operation names with a typed error", async () => {
    const registry = new GitHubOperationRegistry({ github });

    await expect(registry.invoke("github_unknown_operation", {}))
      .rejects.toBeInstanceOf(GitHubOperationNotFoundError);
  });

  it("rejects duplicate names, including duplicates within a batch", () => {
    const registry = new GitHubOperationRegistry({ github });
    registry.register(echoDefinition);

    expect(() => registry.register(echoDefinition))
      .toThrow(GitHubOperationAlreadyRegisteredError);
    expect(() => registry.registerMany([
      {
        ...echoDefinition,
        name: "github_test_first",
      },
      {
        ...echoDefinition,
        name: "github_test_first",
      },
    ])).toThrow(GitHubOperationAlreadyRegisteredError);
    expect(registry.get("github_test_first")).toBeUndefined();
  });

  it("registers heterogeneous typed operations atomically and in order", async () => {
    const registry = new GitHubOperationRegistry({ github });
    const doubleDefinition: GitHubOperationDefinition<{ readonly count: number }, { readonly doubled: number }> = {
      name: "github_test_double",
      domain: "test",
      action: "double",
      description: "Double a number.",
      access: "write",
      inputSchema: {
        type: "object",
        properties: { count: { type: "integer", minimum: 0 } },
        required: ["count"],
        additionalProperties: false,
      },
      execute: input => ({ doubled: input.count * 2 }),
    };
    const deleteDefinition: GitHubOperationDefinition<{ readonly id: number }, void> = {
      name: "github_test_delete",
      domain: "test",
      action: "delete",
      description: "Delete the supplied record.",
      access: "destructive",
      inputSchema: {
        type: "object",
        properties: { id: { type: "integer", minimum: 1 } },
        required: ["id"],
        additionalProperties: false,
      },
      execute: () => undefined,
    };

    registry.registerMany([
      echoDefinition as GitHubOperationDefinition<never, unknown>,
      doubleDefinition as GitHubOperationDefinition<never, unknown>,
      deleteDefinition as GitHubOperationDefinition<never, unknown>,
    ]);

    await expect(registry.invoke("github_test_echo", { value: "batch" }))
      .resolves.toEqual({ value: "batch" });
    await expect(registry.invoke("github_test_double", { count: 21 }))
      .resolves.toEqual({ doubled: 42 });
    await expect(registry.invoke("github_test_delete", { id: 1 }))
      .resolves.toBeUndefined();
    expect(registry.list().map(operation => operation.name)).toEqual([
      "github_test_echo",
      "github_test_double",
      "github_test_delete",
    ]);
    expect(registry.list().map(operation => operation.access)).toEqual([
      "read",
      "write",
      "destructive",
    ]);
  });

  it("supports synchronous handlers", async () => {
    const registry = new GitHubOperationRegistry({ github });
    registry.register({
      ...echoDefinition,
      name: "github_test_sync",
      execute: (input: EchoInput) => ({ value: input.value }),
    });

    await expect(registry.invoke("github_test_sync", { value: "sync" }))
      .resolves.toEqual({ value: "sync" });
  });

  it("rejects invalid descriptors and non-object input schemas", () => {
    const registry = new GitHubOperationRegistry({ github });

    const invalidDefinitions: readonly [Partial<GitHubOperationDefinition<EchoInput>>, string][] = [
      [{ ...echoDefinition, name: "bad-name" }, "Invalid GitHub operation name"],
      [{ ...echoDefinition, domain: "Bad Domain" }, "Invalid domain"],
      [{ ...echoDefinition, action: "Bad Action" }, "Invalid action"],
      [{ ...echoDefinition, description: "  " }, "requires a description"],
      [{ ...echoDefinition, access: "admin" as GitHubOperationAccess }, "Invalid access"],
      [{ ...echoDefinition, execute: undefined as never }, "requires an execution handler"],
      [{ ...echoDefinition, inputSchema: { type: "string" } }, "must include the object type"],
      [{ ...echoDefinition, inputSchema: { type: "object", unknownKeyword: true } as never }, "Unsupported keyword"],
      [{ ...echoDefinition, outputSchema: { type: "invalid" } as never }, "Invalid schema"],
    ];

    for (const [definition, message] of invalidDefinitions) {
      expect(() => registry.register(definition as GitHubOperationDefinition<EchoInput>))
        .toThrow(GitHubOperationDefinitionError);
      expect(() => registry.register(definition as GitHubOperationDefinition<object>))
        .toThrow(message);
    }
    expect(registry.list()).toEqual([]);
  });

  it("rejects invocation when the supplied signal is already aborted", async () => {
    const execute = vi.fn(echoDefinition.execute);
    const registry = new GitHubOperationRegistry({ github });
    registry.register({ ...echoDefinition, execute });
    const controller = new AbortController();
    controller.abort();

    await expect(registry.invoke("github_test_echo", { value: "hello" }, controller.signal))
      .rejects.toBeInstanceOf(GitHubAbortError);
    expect(execute).not.toHaveBeenCalled();
  });

  it("composes independent registrations through the same registry", async () => {
    const registry = new GitHubOperationRegistry({ github });
    const registerDomainA = (target: GitHubOperationRegistry): void => {
      target.register({
        ...echoDefinition,
        name: "github_alpha_get",
        domain: "alpha",
        action: "get",
      });
    };
    const registerDomainB = (target: GitHubOperationRegistry): void => {
      target.register({
        ...echoDefinition,
        name: "github_beta_list",
        domain: "beta",
        action: "list",
      });
    };

    registerDomainA(registry);
    registerDomainB(registry);

    expect(registry.list().map(operation => operation.domain)).toEqual(["alpha", "beta"]);
    await expect(registry.invoke("github_beta_list", { value: "composed" }))
      .resolves.toEqual({ value: "composed" });
  });
});
