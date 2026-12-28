import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GitHubAbortError,
  GitHubConfigurationError,
  GitHubHttpError,
  GitHubPaginationError,
  GitHubResponseError,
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
  retry: {
    maxRetries: 2,
    baseDelayMs: 0,
    maxDelayMs: 0,
  },
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub GraphQL client", () => {
  it("posts query, variables, operation name, and feature headers to the configured endpoint", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(String(input)).toBe("https://api.example.test/api/graphql");
      expect(init?.method).toBe("POST");
      const headers = new Headers(init?.headers);
      expect(headers.get("authorization")).toBe("Bearer consumer-token");
      expect(headers.get("content-type")).toBe("application/json");
      expect(headers.get("x-github-api-version")).toBe("2022-11-28");
      expect(headers.get("user-agent")).toBe("azh-gh");
      expect(headers.get("x-github-preview")).toBe("feature");
      expect(init?.redirect).toBe("error");
      expect(JSON.parse(String(init?.body))).toEqual({
        query: "query Viewer($login: String!) { user(login: $login) { login } }",
        operationName: "Viewer",
        variables: { login: "octocat" },
      });
      return Response.json(
        { data: { user: { login: "octocat" } } },
        {
          headers: {
            "x-github-request-id": "graphql-request-1",
            "x-ratelimit-limit": "5000",
            "x-ratelimit-remaining": "4999",
            "x-ratelimit-reset": "1790000000",
          },
        },
      );
    });
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    const result = await client.request<{ user: { login: string } }>({
      query: "query Viewer($login: String!) { user(login: $login) { login } }",
      operationName: "Viewer",
      variables: { login: "octocat" },
      headers: { "X-GitHub-Preview": "feature" },
    });

    expect(result.data).toEqual({ user: { login: "octocat" } });
    expect(result.errors).toEqual([]);
    expect(result.api).toBe("graphql");
    expect(result.requestId).toBe("graphql-request-1");
    expect(result.rateLimit?.remaining).toBe(4999);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("uses the GitHub.com GraphQL endpoint by default", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      expect(String(input)).toBe("https://api.github.com/graphql");
      return Response.json({ data: { viewer: { login: "octocat" } } });
    });
    const client = createGitHubGraphQLClient({
      token: "consumer-token",
      fetch,
    });

    const result = await client.request<{ viewer: { login: string } }>({
      query: "query Viewer { viewer { login } }",
    });

    expect(result.data?.viewer.login).toBe("octocat");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("uses the configured Enterprise GraphQL endpoint and token-provider context", async () => {
    const contexts: Array<{ api: string; host: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      expect(String(input)).toBe("https://ghe.example.test/api/graphql");
      return Response.json({ data: { viewer: { login: "enterprise-user" } } });
    });
    const client = createGitHubGraphQLClient({
      tokenProvider: context => {
        contexts.push({ api: context.api, host: context.host });
        return "enterprise-token";
      },
      endpoints: {
        restBaseUrl: "https://ghe.example.test/api/v3",
        graphqlUrl: "https://ghe.example.test/api/graphql",
        webBaseUrl: "https://ghe.example.test",
      },
      fetch,
    });

    const result = await client.request<{ viewer: { login: string } }>({
      query: "query Viewer { viewer { login } }",
    });

    expect(result.data?.viewer.login).toBe("enterprise-user");
    expect(contexts).toEqual([{ api: "graphql", host: "ghe.example.test" }]);
  });

  it("preserves partial data and normalizes GraphQL error metadata", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: { viewer: { login: "octocat" }, repository: null },
        errors: [{
          message: "Repository access denied",
          locations: [{ line: 2, column: 3 }],
          path: ["repository", "issues"],
          extensions: { code: "FORBIDDEN", documentation_url: "https://docs.example.test" },
        }],
      }),
    );
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    const result = await client.request<{
      viewer: { login: string };
      repository: null;
    }>({ query: "query Viewer { viewer { login } repository { issues { totalCount } } }" });

    expect(result.data).toEqual({
      viewer: { login: "octocat" },
      repository: null,
    });
    expect(result.errors).toMatchObject([{
      message: "Repository access denied",
      locations: [{ line: 2, column: 3 }],
      path: ["repository", "issues"],
      extensions: { code: "FORBIDDEN", documentation_url: "https://docs.example.test" },
    }]);
  });

  it("preserves GraphQL errors when the response has no data", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ errors: [{ message: "Validation failed" }] }),
    );
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    const result = await client.request({
      query: "query Invalid { missingField }",
    });

    expect(result.data).toBeNull();
    expect(result.errors).toMatchObject([{ message: "Validation failed" }]);
  });

  it("sends mutation variables and operation names without replaying the operation", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        query: "mutation CreateIssue($title: String!) { createIssue(input: { title: $title }) { issue { id } } }",
        operationName: "CreateIssue",
        variables: { title: "Bug" },
      });
      return Response.json({ data: { createIssue: { issue: { id: "issue-1" } } } });
    });
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    const result = await client.request({
      query: "mutation CreateIssue($title: String!) { createIssue(input: { title: $title }) { issue { id } } }",
      operationName: "CreateIssue",
      variables: { title: "Bug" },
    });

    expect(result.data).toEqual({ createIssue: { issue: { id: "issue-1" } } });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("does not automatically retry mutations", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ message: "server error" }, { status: 503 }),
    );
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    await expect(client.request({
      query: "mutation CreateIssue { createIssue(input: {}) { issue { id } } }",
    })).rejects.toBeInstanceOf(GitHubHttpError);

    expect(fetch).toHaveBeenCalledOnce();
  });

  it("retries explicit read-only queries after retryable HTTP responses", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: "busy" }), {
        status: 503,
        headers: { "content-type": "application/json", "retry-after": "0" },
      }))
      .mockResolvedValueOnce(Response.json({ data: { viewer: { login: "octocat" } } }));
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    const result = await client.request({
      query: "query Viewer { viewer { login } }",
    });

    expect(result.data).toEqual({ viewer: { login: "octocat" } });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("retries rate-limited read-only queries using the rate-limit reset metadata", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: "rate limited" }), {
        status: 403,
        headers: {
          "content-type": "application/json",
          "x-ratelimit-remaining": "0",
          "x-ratelimit-reset": String(Math.floor(Date.now() / 1000)),
        },
      }))
      .mockResolvedValueOnce(Response.json({ data: { viewer: { login: "octocat" } } }));
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    await client.request({ query: "query Viewer { viewer { login } }" });

    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("does not retry ambiguous multi-operation documents", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(JSON.stringify({ message: "server error" }), {
        status: 503,
        headers: { "content-type": "application/json" },
      }),
    );
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    await expect(client.request({
      query: "query Read { viewer { login } } mutation Write { updateIssue(input: {}) { issue { id } } }",
    })).rejects.toBeInstanceOf(GitHubHttpError);

    expect(fetch).toHaveBeenCalledOnce();
  });

  it("does not retry shorthand or mutation-containing documents", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(JSON.stringify({ message: "server error" }), {
        status: 503,
        headers: { "content-type": "application/json" },
      }),
    );
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    await expect(client.request({
      query: "{ viewer { login } }",
    })).rejects.toBeInstanceOf(GitHubHttpError);
    await expect(client.request({
      query: "query Read { viewer { login } } mutation Write { updateIssue(input: {}) { issue { id } } }",
    })).rejects.toBeInstanceOf(GitHubHttpError);

    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("redacts credentials returned by a token provider from HTTP errors", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ message: "Invalid credential provider-secret" }, { status: 401 }),
    );
    const client = createGitHubGraphQLClient({
      tokenProvider: () => "provider-secret",
      endpoints: baseOptions.endpoints,
      fetch,
    });

    const error = await client.request({
      query: "query Viewer { viewer { login } }",
    }).catch(value => value);

    expect(error).toBeInstanceOf(GitHubHttpError);
    expect(error.message).toContain("[REDACTED]");
    expect(error.message).not.toContain("provider-secret");
  });

  it("rejects caller overrides for authorization and client-managed headers", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    await expect(client.request({
      query: "query Viewer { viewer { login } }",
      headers: { Authorization: "Bearer caller-token" },
    })).rejects.toBeInstanceOf(GitHubConfigurationError);
    await expect(client.request({
      query: "query Viewer { viewer { login } }",
      headers: { "X-GitHub-Api-Version": "caller-version" },
    })).rejects.toBeInstanceOf(GitHubConfigurationError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects invalid GraphQL requests before calling Fetch", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    await expect(client.request({ query: "" })).rejects.toBeInstanceOf(GitHubConfigurationError);
    await expect(client.request({
      query: "query Viewer { viewer { login } }",
      variables: [] as never,
    })).rejects.toBeInstanceOf(GitHubConfigurationError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("maps invalid JSON and non-JSON responses to typed response errors", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response("not json", {
        headers: { "content-type": "application/json" },
      }))
      .mockResolvedValueOnce(new Response("not json", {
        headers: { "content-type": "text/plain" },
      }));
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    await expect(client.request({
      query: "query Viewer { viewer { login } }",
    })).rejects.toBeInstanceOf(GitHubResponseError);
    await expect(client.request({
      query: "query Viewer { viewer { login } }",
    })).rejects.toBeInstanceOf(GitHubResponseError);
  });

  it("paginates cursors and accumulates partial GraphQL errors", async () => {
    const requests: Array<Record<string, unknown>> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as { variables?: Record<string, unknown> };
      requests.push(body.variables ?? {});
      if (requests.length === 1) {
        return Response.json({
          data: {
            repository: {
              issues: {
                nodes: [{ id: "1" }],
                pageInfo: { endCursor: "cursor-1", hasNextPage: true },
              },
            },
          },
          errors: [{ message: "First page warning", path: ["repository"] }],
        });
      }
      return Response.json({
        data: {
          repository: {
            issues: {
              nodes: [{ id: "2" }],
              pageInfo: { endCursor: null, hasNextPage: false },
            },
          },
        },
      });
    });
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    const result = await client.paginate<{
      repository: {
        issues: {
          nodes: { id: string }[];
          pageInfo: { endCursor: string | null; hasNextPage: boolean };
        };
      };
    }, { id: string }>(
      {
        query: "query Issues($after: String) { repository { issues(after: $after) { nodes { id } pageInfo { endCursor hasNextPage } } } }",
        variables: { after: null, first: 1 },
      },
      {
        getItems: data => data.repository.issues.nodes,
        getPageInfo: data => data.repository.issues.pageInfo,
        withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
      },
    );

    expect(result.items).toEqual([{ id: "1" }, { id: "2" }]);
    expect(result.pages).toBe(2);
    expect(result.hasMore).toBe(false);
    expect(result.truncated).toBe(false);
    expect(result.nextCursor).toBeNull();
    expect(result.errors).toMatchObject([{
      message: "First page warning",
      path: ["repository"],
    }]);
    expect(requests).toEqual([
      { after: null, first: 1 },
      { after: "cursor-1", first: 1 },
    ]);
  });

  it("stops cursor pagination at maxPages and returns the next cursor", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: {
          connection: {
            nodes: [{ id: 1 }],
            pageInfo: { endCursor: "cursor-1", hasNextPage: true },
          },
        },
      }),
    );
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    const result = await client.paginate<{
      connection: {
        nodes: { id: number }[];
        pageInfo: { endCursor: string | null; hasNextPage: boolean };
      };
    }, { id: number }>(
      { query: "query Items { connection { nodes { id } pageInfo { endCursor hasNextPage } } }" },
      {
        maxPages: 1,
        getItems: data => data.connection.nodes,
        getPageInfo: data => data.connection.pageInfo,
        withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
      },
    );

    expect(result.items).toEqual([{ id: 1 }]);
    expect(result.pages).toBe(1);
    expect(result.hasMore).toBe(true);
    expect(result.truncated).toBe(true);
    expect(result.nextCursor).toBe("cursor-1");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("bounds cursor pagination by maxItems and returns the continuation cursor", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: {
          connection: {
            nodes: [{ id: 1 }, { id: 2 }, { id: 3 }],
            pageInfo: { endCursor: "cursor-1", hasNextPage: true },
          },
        },
      }),
    );
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    const result = await client.paginate<{
      connection: {
        nodes: { id: number }[];
        pageInfo: { endCursor: string | null; hasNextPage: boolean };
      };
    }, { id: number }>(
      { query: "query Items { connection { nodes { id } pageInfo { endCursor hasNextPage } } }" },
      {
        maxItems: 2,
        getItems: data => data.connection.nodes,
        getPageInfo: data => data.connection.pageInfo,
        withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
      },
    );

    expect(result.items).toEqual([{ id: 1 }, { id: 2 }]);
    expect(result.hasMore).toBe(true);
    expect(result.truncated).toBe(true);
    expect(result.nextCursor).toBe("cursor-1");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("rejects a pagination connection that does not advance its cursor", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: {
          connection: {
            nodes: [],
            pageInfo: { endCursor: null, hasNextPage: true },
          },
        },
      }),
    );
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });

    await expect(client.paginate<{
      connection: {
        nodes: { id: number }[];
        pageInfo: { endCursor: string | null; hasNextPage: boolean };
      };
    }, { id: number }>(
      { query: "query Items { connection { nodes { id } pageInfo { endCursor hasNextPage } } }" },
      {
        getItems: data => data.connection.nodes,
        getPageInfo: data => data.connection.pageInfo,
        withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
      },
    )).rejects.toBeInstanceOf(GitHubPaginationError);
  });

  it("supports cancellation while the GraphQL Fetch request is pending", async () => {
    const controller = new AbortController();
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () => reject(init.signal?.reason),
          { once: true },
        );
      }),
    );
    const client = createGitHubGraphQLClient({ ...baseOptions, fetch });
    const pending = client.request({
      query: "query Viewer { viewer { login } }",
      signal: controller.signal,
    });
    await new Promise(resolve => setImmediate(resolve));
    controller.abort();

    await expect(pending).rejects.toBeInstanceOf(GitHubAbortError);
  });

  it("times out a GraphQL Fetch request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () => reject(init.signal?.reason),
          { once: true },
        );
      }),
    );
    const client = createGitHubGraphQLClient({
      ...baseOptions,
      timeoutMs: 10,
      fetch,
    });

    await expect(client.request({
      query: "query Viewer { viewer { login } }",
    })).rejects.toBeInstanceOf(GitHubTimeoutError);
  });
});
