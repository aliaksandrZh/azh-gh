import { afterEach, describe, expect, it, vi } from "vitest";
import * as packageExports from "../index.ts";
import {
  createGitHubClient,
  GitHubConfigurationError,
  type GitHubClientOptions,
  type GitHubClientEndpoints,
} from "../index.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createGitHubClient", () => {
  it("shares normalized endpoints, Fetch, and consumer credentials across REST and GraphQL", async () => {
    const credentialContexts: Array<{ api: string; host: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      if (url.pathname === "/api/v3/repos/octo-org/octo-repo") {
        return Response.json({ id: 12, full_name: "octo-org/octo-repo" });
      }
      if (url.pathname === "/api/graphql") {
        return Response.json({ data: { viewer: { login: "octocat" } } });
      }
      throw new Error("Unexpected request URL: " + url.toString());
    });

    const client = createGitHubClient({
      tokenProvider: context => {
        credentialContexts.push({ api: context.api, host: context.host });
        return "consumer-token";
      },
      endpoints: {
        restBaseUrl: "https://api.example.test/api/v3/",
        graphqlUrl: "https://api.example.test/api/graphql/",
        webBaseUrl: "https://example.test/",
      },
      fetch,
    });

    const repository = await client.rest.request<{ id: number }>({
      path: "/repos/octo-org/octo-repo",
    });
    const viewer = await client.graphql.request<{ viewer: { login: string } }>({
      query: "query Viewer { viewer { login } }",
    });

    expect(repository.data).toEqual({ id: 12, full_name: "octo-org/octo-repo" });
    expect(viewer.data).toEqual({ viewer: { login: "octocat" } });
    expect(credentialContexts).toEqual([
      { api: "rest", host: "api.example.test" },
      { api: "graphql", host: "api.example.test" },
    ]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(client.endpoints).toEqual({
      restBaseUrl: "https://api.example.test/api/v3",
      graphqlUrl: "https://api.example.test/api/graphql",
      webBaseUrl: "https://example.test/",
      uploadBaseUrl: "https://api.example.test/api/v3",
    });
  });

  it("composes one operation registry over the exact REST and GraphQL instances", async () => {
    const client = createGitHubClient({ token: "consumer-token" });
    client.operations.register({
      name: "github_test_client_identity",
      domain: "test",
      action: "identity",
      description: "Verify the clients supplied to the shared operation registry.",
      access: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: (_input, context) => ({
        rest: context.github.rest === client.rest,
        graphql: context.github.graphql === client.graphql,
      }),
    });

    await expect(
      client.operations.invoke("github_test_client_identity", {}),
    ).resolves.toEqual({ rest: true, graphql: true });
    expect(Object.isFrozen(client)).toBe(true);
    expect(Object.isFrozen(client.endpoints)).toBe(true);
  });

  it("rejects invalid configuration before creating clients", () => {
    expect(() => createGitHubClient({
      token: "",
    } as GitHubClientOptions)).toThrow(GitHubConfigurationError);

    expect(() => createGitHubClient({
      token: "consumer-token",
      endpoints: {
        restBaseUrl: "https://ghe.example.test/api/v3",
        graphqlUrl: "https://ghe.example.test/api/graphql",
      },
    } as GitHubClientOptions)).toThrow(GitHubConfigurationError);
  });

  it("exposes the factory and its contracts from the package root", () => {
    const endpoints: GitHubClientEndpoints = createGitHubClient({
      token: "consumer-token",
    }).endpoints;

    expect(packageExports.createGitHubClient).toBe(createGitHubClient);
    expect(endpoints.restBaseUrl).toBe("https://api.github.com/");
    expect(packageExports.GitHubOperationRegistry).toBeDefined();
  });
});
