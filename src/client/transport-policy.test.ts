import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GitHubAbortError,
  GitHubApiValidationError,
  GitHubGraphQLError,
  GitHubHttpError,
  GitHubRateLimitError,
  GitHubTimeoutError,
} from "./github-errors.ts";
import { createGitHubGraphQLClient } from "./graphql-client.ts";
import { createGitHubRestClient } from "./rest-client.ts";
import { parseRateLimit } from "./github-response.ts";
import {
  getGitHubResponseRetryDelay,
  getGitHubTransportRetryDelay,
} from "./transport-policy.ts";

const endpoints = {
  restBaseUrl: "https://api.example.test/api/v3",
  graphqlUrl: "https://api.example.test/api/graphql",
  webBaseUrl: "https://example.test",
};

const retry = {
  maxRetries: 1,
  baseDelayMs: 0,
  maxDelayMs: 0,
  retryableStatusCodes: [408, 429, 500, 502, 503, 504],
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("shared REST and GraphQL transport policies", () => {
  it("uses at least one minute for identified secondary limits without Retry-After", async () => {
    const response = Response.json({
      message: "You have exceeded a secondary rate limit.",
    }, { status: 403 });

    await expect(getGitHubResponseRetryDelay(response, retry, 0))
      .resolves.toBeGreaterThanOrEqual(60_000);
  });


  it("retries REST reads but never replays mutations", async () => {
    const getFetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: "busy" }), {
        status: 503,
        headers: { "content-type": "application/json", "retry-after": "0" },
      }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    const rest = createGitHubRestClient({
      token: "test-token",
      endpoints,
      retry,
      fetch: getFetch,
    });

    await expect(rest.request({ path: "/user" })).resolves.toMatchObject({
      data: { ok: true },
    });
    expect(getFetch).toHaveBeenCalledTimes(2);

    const postFetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(JSON.stringify({ message: "busy" }), {
        status: 503,
        headers: { "content-type": "application/json", "retry-after": "0" },
      }),
    );
    const restWithPost = createGitHubRestClient({
      token: "test-token",
      endpoints,
      retry,
      fetch: postFetch,
    });

    await expect(restWithPost.request({
      method: "POST",
      path: "/repos/a/b/issues",
      body: { title: "Issue" },
    })).rejects.toBeInstanceOf(GitHubHttpError);
    expect(postFetch).toHaveBeenCalledOnce();
  });

  it("uses capped exponential backoff and retries safe transport failures", async () => {
    const backoff = { ...retry, baseDelayMs: 100, maxDelayMs: 250 };
    expect(getGitHubTransportRetryDelay(backoff, 0)).toBe(100);
    expect(getGitHubTransportRetryDelay(backoff, 1)).toBe(200);
    expect(getGitHubTransportRetryDelay(backoff, 2)).toBe(250);
    expect(getGitHubTransportRetryDelay(backoff, 10)).toBe(250);

    const restFetch = vi.fn<typeof globalThis.fetch>()
      .mockRejectedValueOnce(new Error("connection reset"))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    const rest = createGitHubRestClient({
      token: "test-token",
      endpoints,
      retry,
      fetch: restFetch,
    });
    await expect(rest.request({ path: "/user" })).resolves.toMatchObject({
      data: { ok: true },
    });
    expect(restFetch).toHaveBeenCalledTimes(2);

    const graphqlFetch = vi.fn<typeof globalThis.fetch>()
      .mockRejectedValueOnce(new Error("connection reset"))
      .mockResolvedValueOnce(Response.json({ data: { viewer: { login: "octocat" } } }));
    const graphql = createGitHubGraphQLClient({
      token: "test-token",
      endpoints,
      retry,
      fetch: graphqlFetch,
    });
    await expect(graphql.request({
      query: "query Viewer { viewer { login } }",
    })).resolves.toMatchObject({ data: { viewer: { login: "octocat" } } });
    expect(graphqlFetch).toHaveBeenCalledTimes(2);
  });

  it("uses the same bounded retry count for both transports", async () => {
    const restFetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(JSON.stringify({ message: "still busy" }), {
        status: 503,
        headers: { "content-type": "application/json" },
      }),
    );
    const rest = createGitHubRestClient({
      token: "test-token",
      endpoints,
      retry: { ...retry, maxRetries: 2 },
      fetch: restFetch,
    });
    await expect(rest.request({ path: "/user" })).rejects.toBeInstanceOf(GitHubHttpError);
    expect(restFetch).toHaveBeenCalledTimes(3);

    const graphqlFetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(JSON.stringify({ message: "still busy" }), {
        status: 503,
        headers: { "content-type": "application/json" },
      }),
    );
    const graphql = createGitHubGraphQLClient({
      token: "test-token",
      endpoints,
      retry: { ...retry, maxRetries: 2 },
      fetch: graphqlFetch,
    });
    await expect(graphql.request({
      query: "query Viewer { viewer { login } }",
    })).rejects.toBeInstanceOf(GitHubHttpError);
    expect(graphqlFetch).toHaveBeenCalledTimes(3);
  });

  it("retries a primary rate limit until its reset and exposes typed metadata when exhausted", async () => {
    const reset = String(Math.floor(Date.now() / 1000));
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: "API rate limit exceeded" }), {
        status: 403,
        headers: {
          "content-type": "application/json",
          "x-ratelimit-limit": "5000",
          "x-ratelimit-remaining": "0",
          "x-ratelimit-reset": reset,
          "x-ratelimit-resource": "core",
        },
      }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    const rest = createGitHubRestClient({
      token: "test-token",
      endpoints,
      retry,
      fetch,
    });

    await expect(rest.request({ path: "/user" })).resolves.toMatchObject({
      data: { ok: true },
    });
    expect(fetch).toHaveBeenCalledTimes(2);

    const rateLimit = parseRateLimit(new Headers({
      "x-ratelimit-remaining": "0",
      "x-ratelimit-reset": reset,
      "x-ratelimit-resource": "core",
    }), 403);
    expect(rateLimit).toMatchObject({ kind: "primary", remaining: 0, resource: "core" });

    const exhaustedFetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(JSON.stringify({ message: "API rate limit exceeded" }), {
        status: 403,
        headers: {
          "content-type": "application/json",
          "x-ratelimit-remaining": "0",
          "x-ratelimit-reset": reset,
        },
      }),
    );
    const exhausted = createGitHubRestClient({
      token: "test-token",
      endpoints,
      retry: { ...retry, maxRetries: 0 },
      fetch: exhaustedFetch,
    });
    const error = await exhausted.request({ path: "/user" }).catch(value => value);
    expect(error).toBeInstanceOf(GitHubRateLimitError);
    expect(error.kind).toBe("primary");
    expect(error.rateLimit.kind).toBe("primary");
    expect(error.requestId).toBeNull();
  });

  it("recognizes secondary rate limits and honors Retry-After", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        message: "You have exceeded a secondary rate limit.",
      }), {
        status: 403,
        headers: {
          "content-type": "application/json",
          "retry-after": "0",
        },
      }))
      .mockResolvedValueOnce(Response.json({ data: { viewer: { login: "octocat" } } }));
    const client = createGitHubGraphQLClient({
      token: "test-token",
      endpoints,
      retry,
      fetch,
    });

    await expect(client.request({
      query: "query Viewer { viewer { login } }",
    })).resolves.toMatchObject({ data: { viewer: { login: "octocat" } } });
    expect(fetch).toHaveBeenCalledTimes(2);

    const errorFetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(JSON.stringify({ message: "You have exceeded a secondary rate limit." }), {
        status: 429,
        headers: {
          "content-type": "application/json",
          "retry-after": "0",
          "x-github-request-id": "secondary-limit-request",
        },
      }),
    );
    const noRetry = createGitHubGraphQLClient({
      token: "test-token",
      endpoints,
      retry: { ...retry, maxRetries: 0 },
      fetch: errorFetch,
    });
    const error = await noRetry.request({
      query: "query Viewer { viewer { login } }",
    }).catch(value => value);
    expect(error).toBeInstanceOf(GitHubRateLimitError);
    expect(error.kind).toBe("secondary");
    expect(error.requestId).toBe("secondary-limit-request");
    expect(error.rateLimit.retryAfterMs).toBe(0);
  });

  it("maps REST validation responses and GraphQL errors to typed errors", async () => {
    const rest = createGitHubRestClient({
      token: "test-token",
      endpoints,
      retry: false,
      fetch: async () => Response.json({
        message: "Validation Failed",
        errors: [{ resource: "Issue", field: "title", code: "missing" }],
      }, { status: 422 }),
    });
    await expect(rest.request({ method: "POST", path: "/repos/a/b/issues", body: {} }))
      .rejects.toBeInstanceOf(GitHubApiValidationError);

    const graphql = createGitHubGraphQLClient({
      token: "test-token",
      endpoints,
      retry: false,
      fetch: async () => Response.json({
        data: { viewer: null },
        errors: [{ message: "Repository access denied", path: ["viewer"] }],
      }),
    });
    const result = await graphql.request({
      query: "query Viewer { viewer { login } }",
    });
    expect(result.errors[0]).toBeInstanceOf(GitHubGraphQLError);
    expect(result.errors[0]).toMatchObject({
      message: "Repository access denied",
      path: ["viewer"],
    });
  });

  it("redacts credentials, sensitive headers, query values, variables, and signed URL queries", async () => {
    const rest = createGitHubRestClient({
      token: "test-token",
      endpoints,
      retry: false,
      fetch: async () => Response.json({
        message: "The supplied value header-secret and query-secret was rejected",
      }, { status: 401 }),
    });
    const restError = await rest.request({
      path: "/user",
      query: { access_token: "query-secret" },
      headers: { "X-Api-Key": "header-secret" },
    }).catch(value => value);
    expect(restError.message).toContain("[REDACTED]");
    expect(restError.message).not.toContain("header-secret");
    expect(restError.message).not.toContain("query-secret");
    expect(restError.url).not.toContain("query-secret");

    const graphql = createGitHubGraphQLClient({
      token: "test-token",
      endpoints,
      retry: false,
      fetch: async () => Response.json({
        data: null,
        errors: [{
          message: "Invalid token variable-secret",
          extensions: {
            token: "variable-secret",
            details: { password: "password-secret" },
            documentation_url: "https://docs.example.test/reference?signature=signed-secret",
          },
        }],
      }),
    });
    const result = await graphql.request({
      query: "query Viewer { viewer { login } }",
      variables: {
        token: "variable-secret",
        nested: { password: "password-secret" },
      },
    });
    expect(result.errors[0]?.message).not.toContain("variable-secret");
    expect(result.errors[0]?.extensions).toMatchObject({
      token: "[REDACTED]",
      details: { password: "[REDACTED]" },
      documentation_url: "https://docs.example.test/reference",
    });
    expect(JSON.stringify(result.errors)).not.toContain("signed-secret");
  });

  it("propagates abort and timeout through a shared retry wait", async () => {
    const controller = new AbortController();
    const abortFetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(JSON.stringify({ message: "busy" }), {
        status: 503,
        headers: { "content-type": "application/json" },
      }),
    );
    const rest = createGitHubRestClient({
      token: "test-token",
      endpoints,
      retry: { ...retry, baseDelayMs: 1_000, maxDelayMs: 1_000 },
      fetch: abortFetch,
    });
    const pending = rest.request({ path: "/user", signal: controller.signal });
    await new Promise(resolve => setImmediate(resolve));
    controller.abort();
    await expect(pending).rejects.toBeInstanceOf(GitHubAbortError);
    expect(abortFetch).toHaveBeenCalledOnce();

    const timeoutFetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(JSON.stringify({ message: "busy" }), {
        status: 503,
        headers: { "content-type": "application/json" },
      }),
    );
    const timeoutClient = createGitHubGraphQLClient({
      token: "test-token",
      endpoints,
      retry: { ...retry, baseDelayMs: 1_000, maxDelayMs: 1_000 },
      timeoutMs: 20,
      fetch: timeoutFetch,
    });
    await expect(timeoutClient.request({
      query: "query Viewer { viewer { login } }",
    })).rejects.toBeInstanceOf(GitHubTimeoutError);
    expect(timeoutFetch).toHaveBeenCalledOnce();
  });
});
