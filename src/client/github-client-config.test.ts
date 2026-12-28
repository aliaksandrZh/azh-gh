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
  it("uses GitHub.com endpoints by default", () => {
    const options = normalizeGitHubClientOptions({ token: "consumer-token" });

    expect(options.restBaseUrl.href).toBe("https://api.github.com/");
    expect(options.graphqlUrl.href).toBe("https://api.github.com/graphql");
    expect(options.webBaseUrl.href).toBe("https://github.com/");
    expect(options.uploadBaseUrl.href).toBe("https://uploads.github.com/");
  });

  it("accepts explicit GitHub Enterprise endpoints", () => {
    const options = normalizeGitHubClientOptions({
      token: "consumer-token",
      endpoints: enterpriseEndpoints,
    });

    expect(options.restBaseUrl.pathname).toBe("/api/v3");
    expect(options.graphqlUrl.pathname).toBe("/api/graphql");
    expect(options.webBaseUrl.hostname).toBe("github.example.test");
    expect(options.uploadBaseUrl.href).toBe("https://github.example.test/api/v3");
  });

  it.each([
    "http://github.example.test/api/v3",
    "https://user:pass@github.example.test/api/v3",
    "https://github.example.test/api/v3?token=secret",
    "https://github.example.test/api/v3#fragment",
  ])("rejects unsafe REST endpoint %s", restBaseUrl => {
    expect(() =>
      normalizeGitHubClientOptions({
        token: "consumer-token",
        endpoints: { ...enterpriseEndpoints, restBaseUrl },
      }),
    ).toThrow(GitHubConfigurationError);
  });

  it("allows HTTP only for loopback test endpoints", () => {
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

  it("validates timeout and retry bounds", () => {
    expect(() =>
      normalizeGitHubClientOptions({ token: "consumer-token", timeoutMs: 0 }),
    ).toThrow(GitHubConfigurationError);

    expect(() =>
      normalizeGitHubClientOptions({
        token: "consumer-token",
        retry: { maxRetries: 11 },
      }),
    ).toThrow(GitHubConfigurationError);
  });

  it("does not accept an invalid static token", () => {
    expect(() =>
      normalizeGitHubClientOptions({ token: "token\nwith-line-break" }),
    ).toThrow(GitHubConfigurationError);
  });

  it("passes the configured API kind, host, and abort signal to the token provider", async () => {
    const contexts: Array<{ api: string; host: string; signal?: AbortSignal }> = [];
    const options = normalizeGitHubClientOptions({
      tokenProvider: async context => {
        contexts.push(context);
        return "consumer-token";
      },
      endpoints: enterpriseEndpoints,
    });
    const signal = new AbortController().signal;

    await expect(
      resolveGitHubToken(
        options,
        "graphql",
        new URL(enterpriseEndpoints.graphqlUrl),
        signal,
      ),
    ).resolves.toBe("consumer-token");

    expect(contexts).toEqual([
      {
        api: "graphql",
        host: "github.example.test",
        signal,
      },
    ]);
  });

  it("turns token provider exceptions into credential errors", async () => {
    const options = normalizeGitHubClientOptions({
      tokenProvider: async () => {
        throw new Error("consumer-token");
      },
    });

    await expect(
      resolveGitHubToken(
        options,
        "rest",
        options.restBaseUrl,
        new AbortController().signal,
      ),
    ).rejects.toBeInstanceOf(GitHubCredentialError);
  });

  it("disables retries when explicitly configured", () => {
    const options = normalizeGitHubClientOptions({
      token: "consumer-token",
      retry: false,
    });

    expect(options.retry).toBe(false);
  });

  it("accepts an explicit upload endpoint", () => {
    const options = normalizeGitHubClientOptions({
      token: "consumer-token",
      endpoints: {
        ...enterpriseEndpoints,
        uploadBaseUrl: "https://uploads.github.example.test/api/uploads",
      },
    });

    expect(options.uploadBaseUrl.href)
      .toBe("https://uploads.github.example.test/api/uploads");
  });

  it("rejects an unsafe upload endpoint", () => {
    expect(() => normalizeGitHubClientOptions({
      token: "consumer-token",
      endpoints: {
        ...enterpriseEndpoints,
        uploadBaseUrl: "http://uploads.github.example.test/api/uploads",
      },
    })).toThrow(GitHubConfigurationError);
  });

});
