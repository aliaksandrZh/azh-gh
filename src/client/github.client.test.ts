import { describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "./github.client.ts";

describe("createGitHubClient", () => {
  it("creates REST and GraphQL clients for the same configured host", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/graphql")) {
        return Response.json({ data: { viewer: { login: "octocat" } } });
      }
      return Response.json({ id: 12 });
    });

    const github = createGitHubClient({
      token: "consumer-token",
      endpoints: {
        restBaseUrl: "https://github.example.test/api/v3",
        graphqlUrl: "https://github.example.test/api/graphql",
        webBaseUrl: "https://github.example.test",
      },
      fetch,
    });

    expect(github.endpoints.restBaseUrl.href).toBe("https://github.example.test/api/v3");
    expect(github.endpoints.graphqlUrl.href).toBe("https://github.example.test/api/graphql");
    expect(github.endpoints.webBaseUrl.href).toBe("https://github.example.test/");

    const [rest, graphql] = await Promise.all([
      github.rest.request<{ id: number }>({ path: "/repos/octo-org/octo-repo" }),
      github.graphql.request<{ viewer: { login: string } }>({
        query: "query { viewer { login } }",
      }),
    ]);

    expect(rest.data).toEqual({ id: 12 });
    expect(graphql.data).toEqual({ viewer: { login: "octocat" } });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("uses the same consumer token provider for REST and GraphQL", async () => {
    const requests: string[] = [];
    const github = createGitHubClient({
      tokenProvider: async ({ api, host }) => {
        requests.push(`${api}:${host}`);
        return "rotating-token";
      },
      fetch: vi.fn<typeof globalThis.fetch>(async (_input, init) => {
        expect(new Headers(init?.headers).get("authorization")).toBe("Bearer rotating-token");
        return Response.json(
          new URL(String(_input)).pathname.endsWith("/graphql")
            ? { data: { viewer: { login: "octocat" } } }
            : { id: 1 },
        );
      }),
    });

    await github.rest.request({ path: "/user" });
    await github.graphql.request({ query: "query { viewer { login } }" });

    expect(requests).toEqual([
      "rest:api.github.com",
      "graphql:api.github.com",
    ]);
  });
});
