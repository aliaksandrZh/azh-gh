import { describe, expect, it, vi } from "vitest";
import type { GitHubGraphQLClient, GitHubRestClient } from "../client/github-api-types.ts";
import {
  GitHubOperationInputError,
  GitHubOperationNotFoundError,
} from "./operation-errors.ts";
import type { GitHubOperationClient, GitHubOperationDefinition } from "./operation.ts";
import { GitHubOperationRegistry } from "./operation-registry.ts";

interface EchoInput extends Record<string, unknown> {
  readonly value: string;
}

const github: GitHubOperationClient = {
  rest: {} as GitHubRestClient,
  graphql: {} as GitHubGraphQLClient,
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
  execute: (input, context) => ({
    value: input.value,
    signalReceived: context.signal !== undefined,
    hasSharedClient: context.github === github,
  }),
};

describe("GitHubOperationRegistry", () => {
  it("registers descriptors and invokes the implementation through the shared client", async () => {
    const registry = new GitHubOperationRegistry({ github });
    const execute = vi.fn(echoDefinition.execute);
    registry.register({ ...echoDefinition, execute });
    const signal = new AbortController().signal;

    const result = await registry.invoke<{
      value: string;
      signalReceived: boolean;
      hasSharedClient: boolean;
    }>("github_test_echo", { value: "hello" }, signal);

    expect(result).toEqual({
      value: "hello",
      signalReceived: true,
      hasSharedClient: true,
    });
    expect(execute).toHaveBeenCalledOnce();
    expect(registry.list()).toEqual([
      expect.objectContaining({
        name: "github_test_echo",
        domain: "test",
        action: "echo",
        access: "read",
      }),
    ]);
  });

  it("returns descriptors without exposing the executable function", () => {
    const registry = new GitHubOperationRegistry({ github });
    registry.register(echoDefinition);

    const descriptor = registry.get("github_test_echo");
    expect(descriptor).toBeDefined();
    expect("execute" in (descriptor ?? {})).toBe(false);
    expect(Object.isFrozen(descriptor)).toBe(true);
    expect(Object.isFrozen(descriptor?.inputSchema)).toBe(true);
    expect(Object.isFrozen(descriptor?.inputSchema.properties)).toBe(true);
  });

  it("rejects invalid input before executing the operation", async () => {
    const registry = new GitHubOperationRegistry({ github });
    const execute = vi.fn(echoDefinition.execute);
    registry.register({ ...echoDefinition, execute });

    await expect(
      registry.invoke("github_test_echo", { value: "", extra: true }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    expect(execute).not.toHaveBeenCalled();
  });

  it("rejects unknown operation names", async () => {
    const registry = new GitHubOperationRegistry({ github });

    await expect(registry.invoke("github_unknown_operation", {})).rejects.toBeInstanceOf(
      GitHubOperationNotFoundError,
    );
  });

  it("rejects duplicate operation names", () => {
    const registry = new GitHubOperationRegistry({ github });
    registry.register(echoDefinition);

    expect(() => registry.register(echoDefinition)).toThrow(
      "GitHub operation 'github_test_echo' is already registered",
    );
  });

  it("rejects invalid operation metadata and input schemas", () => {
    const registry = new GitHubOperationRegistry({ github });

    expect(() =>
      registry.register({
        ...echoDefinition,
        name: "bad-name",
      }),
    ).toThrow("Invalid GitHub operation name");

    expect(() =>
      registry.register({
        ...echoDefinition,
        name: "github_test_invalid_schema",
        inputSchema: { type: "string" },
      }),
    ).toThrow("requires an object input schema");
  });

  it("supports synchronous operation implementations", async () => {
    const registry = new GitHubOperationRegistry({ github });
    registry.register({
      ...echoDefinition,
      name: "github_test_sync",
      execute: input => ({ value: input.value }),
    });

    await expect(registry.invoke("github_test_sync", { value: "sync" })).resolves.toEqual({
      value: "sync",
    });
  });
});
