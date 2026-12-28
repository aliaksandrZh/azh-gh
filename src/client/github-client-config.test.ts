import { describe, expect, it } from "vitest";
import {
  normalizeGitHubClientOptions,
  resolveGitHubToken,
} from "./github-client-config.ts";
import {
  GitHubConfigurationError,
  GitHubCredentialError,
} from "./github-errors.ts";

const enterpriseEndpoints = {
  restBaseUrl: "https://github.example.test/api/v3",
  graphqlUrl: "https://github.example.test/api/graphql",
  webBaseUrl: "https://github.example.test",
};

describe("GitHub client configuration", () => {
  it("uses GitHub.com defaults", () => {
    const options = normalizeGitHubClientOptions({ token: "consumer-token" });

    expect(options.restBaseUrl.href).toBe("https://api.github.com/");
    expect(options.graphqlUrl.href).toBe("https://api.github.com/graphql");
    expect(options.webBaseUrl.href).toBe("https://github.com/");
    expect(options.uploadBaseUrl.href).toBe("https://uploads.github.com/");
    expect(options.apiVersion).toBe("2022-11-28");
    expect(options.userAgent).toBe("azh-gh");
    expect(options.timeoutMs).toBe(30_000);
    expect(options.retry).toMatchObject({
      maxRetries: 2,
      baseDelayMs: 250,
      maxDelayMs: 5_000,
      retryableStatusCodes: [408, 429, 500, 502, 503, 504],
    });
  });

  it("requires all three explicit endpoints for a configured Enterprise host", () => {
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      endpoints: { restBaseUrl: enterpriseEndpoints.restBaseUrl } as never,
    })).toThrow(/endpoints\.graphqlUrl is required/);

    const options = normalizeGitHubClientOptions({
      token: "consumer-token",
      endpoints: enterpriseEndpoints,
    });
    expect(options.restBaseUrl.pathname).toBe("/api/v3");
    expect(options.graphqlUrl.pathname).toBe("/api/graphql");
    expect(options.webBaseUrl.hostname).toBe("github.example.test");
    expect(options.uploadBaseUrl.href).toBe("https://github.example.test/api/v3");
  });

  it("accepts URL instances and removes trailing endpoint slashes", () => {
    const options = normalizeGitHubClientOptions({
      token: "consumer-token",
      endpoints: {
        restBaseUrl: new URL("https://github.example.test/api/v3/"),
        graphqlUrl: "https://github.example.test/graphql/",
        webBaseUrl: "https://github.example.test/",
      },
    });

    expect(options.restBaseUrl.pathname).toBe("/api/v3");
    expect(options.graphqlUrl.pathname).toBe("/graphql");
    expect(options.webBaseUrl.pathname).toBe("/");
  });

  it.each([
    "http://github.example.test/api/v3",
    "https://user:pass@github.example.test/api/v3",
    "https://github.example.test/api/v3?token=secret",
    "https://github.example.test/api/v3#fragment",
    "file:///tmp/api",
  ])("rejects unsafe REST endpoint %s", restBaseUrl => {
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      endpoints: { ...enterpriseEndpoints, restBaseUrl },
    })).toThrow(GitHubConfigurationError);
  });

  it("allows HTTP only for loopback endpoints", () => {
    const options = normalizeGitHubClientOptions({
      token: "consumer-token",
      endpoints: {
        restBaseUrl: "http://127.0.0.1:8080/api/v3",
        graphqlUrl: "http://localhost:8080/api/graphql",
        webBaseUrl: "http://[::1]:8080",
      },
    });

    expect(options.restBaseUrl.protocol).toBe("http:");
    expect(options.graphqlUrl.hostname).toBe("localhost");
    expect(options.webBaseUrl.hostname).toBe("[::1]");
  });

  it("rejects incomplete, conflicting, and invalid credential sources", () => {
    expect(() => normalizeGitHubClientOptions({} as never))
      .toThrow(/credential source is required/);
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      tokenProvider: async () => "another-token",
    } as never)).toThrow(/not both/);
    expect(() => normalizeGitHubClientOptions({
      token: "token\nwith-line-break",
    })).toThrow(GitHubConfigurationError);
    expect(() => normalizeGitHubClientOptions({
      token: " ",
    })).toThrow(GitHubConfigurationError);
    expect(() => normalizeGitHubClientOptions({
      tokenProvider: "not-a-function",
    } as never)).toThrow(/tokenProvider must be a function/);
  });

  it("rejects unknown options and unknown endpoint keys", () => {
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      unsupported: true,
    } as never)).toThrow(/Unsupported client option: unsupported/);

    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      endpoints: { ...enterpriseEndpoints, unsupported: true },
    } as never)).toThrow(/Unsupported endpoint option: unsupported/);
  });

  it("validates timeout, header options, and Fetch injection", () => {
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      timeoutMs: 0,
    })).toThrow(GitHubConfigurationError);
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      timeoutMs: 2_147_483_648,
    })).toThrow(GitHubConfigurationError);
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      timeoutMs: null,
    } as never)).toThrow(GitHubConfigurationError);
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      userAgent: "agent\nforged",
    })).toThrow(GitHubConfigurationError);
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      apiVersion: " ",
    })).toThrow(GitHubConfigurationError);
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      fetch: "not-a-function",
    } as never)).toThrow(/fetch must be a Fetch-compatible function/);
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      fetch: null,
    } as never)).toThrow(/fetch must be a Fetch-compatible function/);
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      userAgent: null,
    } as never)).toThrow(GitHubConfigurationError);

    const injectedFetch = (() => Promise.resolve(new Response())) as typeof fetch;
    const options = normalizeGitHubClientOptions({
      token: "consumer-token",
      fetch: injectedFetch,
    });
    expect(options.fetch).toBe(injectedFetch);
  });

  it("validates and normalizes retry settings", () => {
    const options = normalizeGitHubClientOptions({
      token: "consumer-token",
      retry: {
        maxRetries: 3,
        baseDelayMs: 100,
        maxDelayMs: 1_000,
        retryableStatusCodes: [429, 503, 429],
      },
    });
    expect(options.retry).toEqual({
      maxRetries: 3,
      baseDelayMs: 100,
      maxDelayMs: 1_000,
      retryableStatusCodes: [429, 503],
    });

    expect(normalizeGitHubClientOptions({
      token: "consumer-token",
      retry: false,
    }).retry).toBe(false);

    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      retry: { maxRetries: 11 },
    })).toThrow(/retry\.maxRetries/);
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      retry: { maxDelayMs: 10, baseDelayMs: 20 },
    })).toThrow(/retry\.maxDelayMs/);
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      retry: { retryableStatusCodes: [200] },
    })).toThrow(/retry\.retryableStatusCodes/);
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      retry: { maxRetries: null },
    } as never)).toThrow(/retry\.maxRetries/);
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      retry: null,
    } as never)).toThrow(GitHubConfigurationError);
  });

  it("normalizes exact and suffix download hosts", () => {
    const options = normalizeGitHubClientOptions({
      token: "consumer-token",
      downloadHosts: [
        "Downloads.Example.test",
        ".blob.example.test",
        "downloads.example.test",
      ],
    });

    expect(options.downloadHosts).toEqual([
      "downloads.example.test",
      ".blob.example.test",
    ]);
    expect(Object.isFrozen(options.downloadHosts)).toBe(true);
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      downloadHosts: ["https://downloads.example.test"],
    })).toThrow(/Invalid download redirect hostname/);
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      downloadHosts: null,
    } as never)).toThrow(/downloadHosts must be an array/);
  });

  it("does not mutate consumer-supplied endpoint or retry objects", () => {
    const endpoints = { ...enterpriseEndpoints };
    const retry = { maxRetries: 1, retryableStatusCodes: [503] };
    normalizeGitHubClientOptions({ token: "consumer-token", endpoints, retry });

    expect(endpoints).toEqual(enterpriseEndpoints);
    expect(retry).toEqual({
      maxRetries: 1,
      retryableStatusCodes: [503],
    });
  });
});

describe("GitHub token resolution", () => {
  it("passes API kind, configured host, and optional AbortSignal to a provider", async () => {
    const contexts: Array<{
      api: string;
      host: string;
      signal?: AbortSignal;
    }> = [];
    const options = normalizeGitHubClientOptions({
      tokenProvider: context => {
        contexts.push(context);
        return "consumer-token";
      },
      endpoints: {
        restBaseUrl: "https://github.example.test:8443/api/v3",
        graphqlUrl: "https://github.example.test:8443/api/graphql",
        webBaseUrl: "https://github.example.test:8443",
      },
    });
    const signal = new AbortController().signal;

    await expect(resolveGitHubToken(
      options,
      "graphql",
      options.graphqlUrl,
      signal,
    )).resolves.toBe("consumer-token");

    expect(contexts).toEqual([{
      api: "graphql",
      host: "github.example.test:8443",
      signal,
    }]);
  });

  it("supports synchronous and asynchronous token providers", async () => {
    const synchronous = normalizeGitHubClientOptions({
      tokenProvider: () => "sync-token",
    });
    const asynchronous = normalizeGitHubClientOptions({
      tokenProvider: async () => "async-token",
    });

    await expect(resolveGitHubToken(
      synchronous,
      "rest",
      synchronous.restBaseUrl,
    )).resolves.toBe("sync-token");
    await expect(resolveGitHubToken(
      asynchronous,
      "rest",
      asynchronous.restBaseUrl,
    )).resolves.toBe("async-token");
  });

  it("uses a static token without invoking a provider", async () => {
    const options = normalizeGitHubClientOptions({
      token: "static-token",
    });
    await expect(resolveGitHubToken(
      options,
      "rest",
      options.restBaseUrl,
    )).resolves.toBe("static-token");
  });

  it("invokes a token provider for every request and does not cache credentials", async () => {
    let calls = 0;
    const options = normalizeGitHubClientOptions({
      tokenProvider: () => "token-" + (++calls),
    });

    await expect(resolveGitHubToken(options, "rest", options.restBaseUrl))
      .resolves.toBe("token-1");
    await expect(resolveGitHubToken(options, "rest", options.restBaseUrl))
      .resolves.toBe("token-2");
    expect(calls).toBe(2);
  });

  it("converts provider rejection and missing/invalid returned tokens to credential errors", async () => {
    const rejected = normalizeGitHubClientOptions({
      tokenProvider: async () => {
        throw new Error("do not expose this provider error");
      },
    });
    const empty = normalizeGitHubClientOptions({
      tokenProvider: () => "",
    });
    const missing = normalizeGitHubClientOptions({
      tokenProvider: () => undefined as never,
    });

    await expect(resolveGitHubToken(
      rejected,
      "rest",
      rejected.restBaseUrl,
    )).rejects.toBeInstanceOf(GitHubCredentialError);
    await expect(resolveGitHubToken(
      empty,
      "rest",
      empty.restBaseUrl,
    )).rejects.toBeInstanceOf(GitHubCredentialError);
    await expect(resolveGitHubToken(
      missing,
      "rest",
      missing.restBaseUrl,
    )).rejects.toBeInstanceOf(GitHubCredentialError);
  });

  it("does not call the provider after the request signal has been aborted", async () => {
    let calls = 0;
    const options = normalizeGitHubClientOptions({
      tokenProvider: () => {
        calls++;
        return "consumer-token";
      },
    });
    const controller = new AbortController();
    controller.abort(new Error("cancelled"));

    await expect(resolveGitHubToken(
      options,
      "rest",
      options.restBaseUrl,
      controller.signal,
    )).rejects.toThrow("cancelled");
    expect(calls).toBe(0);
  });
});
