import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GitHubAbortError,
  GitHubConfigurationError,
  GitHubGraphQLExecutionError,
  GitHubHttpError,
  GitHubPaginationError,
  GitHubTimeoutError,
} from "./github-errors.ts";
import { createGitHubGraphQLClient } from "./graphql-client.ts";

const baseOptions = {
  token: "consumer-token",
  endpoints: {
    restBaseUrl: "https://api.example.test/api/v3",
    graphqlUrl: "https://api.example.test/api/graphql",
    webBaseUrl: "https://example.test",
  },
  retry: false as const,
};

const query = `query GetViewer($after: String) {
  viewer {
    repositories(first: 10, after: $after) {
      nodes { name }
      pageInfo { endCursor hasNextPage }
    }
  }
}`;

interface RepositoryPage {
  readonly viewer: {
    readonly repositories: {
      readonly nodes: readonly { readonly name: string }[];
      readonly pageInfo: {
        readonly endCursor: string | null;
        readonly hasNextPage: boolean;
      };
    };
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub GraphQL client", () => {
  it("uses the configured Enterprise GraphQL endpoint and consumer credentials", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(String(input)).toBe("https://api.example.test/api/graphql");
      expect(init?.method).toBe("POST");
      const headers = new Headers(init?.headers);
      expect(headers.get("authorization")).toBe("Bearer consumer-token");
      expect(headers.get("x-github-api-version")).toBe("2022-11-28");
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      expect(body).toEqual({
        query: "query GetViewer { viewer { login } }",
        operationName: "GetViewer",
        variables: { include: true },
      });
      return Response.json({ data: { viewer: { login: "octocat" } } });
    });
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    const result = await client.request<{ viewer: { login: string } }>({
      query: "query GetViewer { viewer { login } }",
      operationName: "GetViewer",
      variables: { include: true },
    });

    expect(result.data).toEqual({ viewer: { login: "octocat" } });
    expect(result.errors).toEqual([]);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("preserves partial data and normalized GraphQL errors", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: { viewer: { login: "octocat" } },
        errors: [
          {
            message: "Field is unavailable",
            locations: [{ line: 4, column: 7 }],
            path: ["viewer", "email"],
            extensions: { type: "FORBIDDEN", code: "FORBIDDEN" },
          },
        ],
      }),
    );
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    const result = await client.request<{ viewer: { login: string } }>({
      query: "query { viewer { login email } }",
    });

    expect(result.data).toEqual({ viewer: { login: "octocat" } });
    expect(result.errors).toEqual([
      {
        message: "Field is unavailable",
        locations: [{ line: 4, column: 7 }],
        path: ["viewer", "email"],
        extensions: { type: "FORBIDDEN", code: "FORBIDDEN" },
      },
    ]);
  });

  it("maps HTTP failures and keeps rate-limit metadata", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json(
        { message: "API rate limit exceeded" },
        {
          status: 403,
          headers: {
            "x-github-request-id": "graphql-request-1",
            "x-ratelimit-limit": "5000",
            "x-ratelimit-remaining": "0",
            "x-ratelimit-reset": "2000000000",
          },
        },
      ),
    );
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    await expect(client.request({ query: "query { viewer { login } }" })).rejects.toMatchObject({
      constructor: GitHubHttpError,
      status: 403,
      requestId: "graphql-request-1",
      rateLimit: { remaining: 0 },
    });
  });

  it("allows feature headers but rejects authentication and host overrides", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(new Headers(init?.headers).get("graphql-features")).toBe("feature-a");
      return Response.json({ data: { viewer: { login: "octocat" } } });
    });
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    await client.request({
      query: "query { viewer { login } }",
      headers: { "GraphQL-Features": "feature-a" },
    });

    await expect(
      client.request({
        query: "query { viewer { login } }",
        headers: { Authorization: "attacker-token" },
      }),
    ).rejects.toBeInstanceOf(GitHubConfigurationError);

    expect(fetch).toHaveBeenCalledOnce();
  });

  it("follows GraphQL cursors using the provided variable mapper", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        const body = JSON.parse(String(init?.body)) as { variables?: Record<string, unknown> };
        expect(body.variables).toEqual({ after: null });
        return Response.json({
          data: {
            viewer: {
              repositories: {
                nodes: [{ name: "repo-a" }],
                pageInfo: { endCursor: "cursor-1", hasNextPage: true },
              },
            },
          },
        });
      })
      .mockImplementationOnce(async (_input, init) => {
        const body = JSON.parse(String(init?.body)) as { variables?: Record<string, unknown> };
        expect(body.variables).toEqual({ after: "cursor-1" });
        return Response.json({
          data: {
            viewer: {
              repositories: {
                nodes: [{ name: "repo-b" }],
                pageInfo: { endCursor: null, hasNextPage: false },
              },
            },
          },
        });
      });
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    const result = await client.paginate<RepositoryPage, { name: string }>(
      { query, operationName: "GetViewer", variables: { after: null } },
      {
        getItems: data => data.viewer.repositories.nodes,
        getPageInfo: data => data.viewer.repositories.pageInfo,
        withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
        maxPages: 5,
      },
    );

    expect(result.items).toEqual([{ name: "repo-a" }, { name: "repo-b" }]);
    expect(result.pages).toBe(2);
    expect(result.hasMore).toBe(false);
    expect(result.truncated).toBe(false);
    expect(result.nextCursor).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("reports when pagination reaches the maxPages bound", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: {
          viewer: {
            repositories: {
              nodes: [{ name: "repo-a" }],
              pageInfo: { endCursor: "cursor-1", hasNextPage: true },
            },
          },
        },
      }),
    );
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    const result = await client.paginate<RepositoryPage, { name: string }>(
      { query, operationName: "GetViewer" },
      {
        getItems: data => data.viewer.repositories.nodes,
        getPageInfo: data => data.viewer.repositories.pageInfo,
        withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
        maxPages: 1,
      },
    );

    expect(result.items).toEqual([{ name: "repo-a" }]);
    expect(result.hasMore).toBe(true);
    expect(result.truncated).toBe(true);
    expect(result.nextCursor).toBe("cursor-1");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("throws a typed error when pagination receives errors without data", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ errors: [{ message: "Repository not found" }] }),
    );
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    await expect(
      client.paginate<RepositoryPage, { name: string }>(
        { query },
        {
          getItems: data => data.viewer.repositories.nodes,
          getPageInfo: data => data.viewer.repositories.pageInfo,
          withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
        },
      ),
    ).rejects.toBeInstanceOf(GitHubGraphQLExecutionError);
  });

  it("does not automatically retry mutations", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ message: "Unavailable" }, { status: 503 }),
    );
    const client = createGitHubGraphQLClient({
      ...baseOptions,
      retry: { maxRetries: 3 },
      fetch,
    });

    await expect(
      client.request({ query: "mutation CreateIssue { createIssue { issue { id } } }" }),
    ).rejects.toBeInstanceOf(GitHubHttpError);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("retries read-only GraphQL queries for transient HTTP errors", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({ message: "Busy" }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ data: { viewer: { login: "octocat" } } }));
    const client = createGitHubGraphQLClient({
      ...baseOptions,
      retry: { maxRetries: 1, baseDelayMs: 0 },
      fetch,
    });

    const result = await client.request<{ viewer: { login: string } }>({
      query: "query { viewer { login } }",
    });

    expect(result.data).toEqual({ viewer: { login: "octocat" } });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("retries rate-limited read-only GraphQL queries", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        Response.json(
          { errors: [{ message: "API rate limit exceeded" }] },
          {
            headers: {
              "x-ratelimit-remaining": "0",
              "retry-after": "0",
            },
          },
        ),
      )
      .mockResolvedValueOnce(Response.json({ data: { viewer: { login: "octocat" } } }));
    const client = createGitHubGraphQLClient({
      ...baseOptions,
      retry: { maxRetries: 1, baseDelayMs: 0 },
      fetch,
    });

    const result = await client.request<{ viewer: { login: string } }>({
      query: "query { viewer { login } }",
    });

    expect(result.data).toEqual({ viewer: { login: "octocat" } });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("surfaces caller cancellation and request timeouts", async () => {
    const controller = new AbortController();
    controller.abort();
    const abortedClient = createGitHubGraphQLClient({
      ...baseOptions,
      fetch: vi.fn<typeof globalThis.fetch>(),
    });

    await expect(
      abortedClient.request({ query: "query { viewer { login } }", signal: controller.signal }),
    ).rejects.toBeInstanceOf(GitHubAbortError);

    const hangingFetch = vi.fn<typeof globalThis.fetch>(
      async (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () => reject(init.signal?.reason),
            { once: true },
          );
        }),
    );
    const timeoutClient = createGitHubGraphQLClient({
      ...baseOptions,
      timeoutMs: 5,
      fetch: hangingFetch,
    });

    await expect(
      timeoutClient.request({ query: "query { viewer { login } }" }),
    ).rejects.toBeInstanceOf(GitHubTimeoutError);
  });

  it("validates the GraphQL query before making a request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    await expect(client.request({ query: " " })).rejects.toBeInstanceOf(
      GitHubConfigurationError,
    );
    await expect(client.request({ query: query, operationName: "bad\nname" })).rejects.toBeInstanceOf(
      GitHubConfigurationError,
    );
    await expect(client.request({ query: "query { viewer }", headers: { Host: "attacker" } })).rejects.toBeInstanceOf(
      GitHubConfigurationError,
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("validates GraphQL pagination cursors", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: {
          viewer: {
            repositories: {
              nodes: [{ name: "repo-a" }],
              pageInfo: { endCursor: null, hasNextPage: true },
            },
          },
        },
      }),
    );
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    await expect(
      client.paginate<RepositoryPage, { name: string }>(
        { query },
        {
          getItems: data => data.viewer.repositories.nodes,
          getPageInfo: data => data.viewer.repositories.pageInfo,
          withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
        },
      ),
    ).rejects.toBeInstanceOf(GitHubPaginationError);
  });
});
