import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GitHubAbortError,
  GitHubConfigurationError,
  GitHubCredentialError,
  GitHubHttpError,
  GitHubPaginationError,
  GitHubRedirectError,
  GitHubResponseError,
  GitHubTimeoutError,
} from "./github-errors.ts";
import { createGitHubRestClient } from "./rest-client.ts";

const baseOptions = {
  token: "consumer-token",
  endpoints: {
    restBaseUrl: "https://api.example.test/api/v3",
    graphqlUrl: "https://api.example.test/api/graphql",
    webBaseUrl: "https://example.test",
  },
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub REST client", () => {
  it("uses the configured Enterprise base path and consumer credentials", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const requestUrl = new URL(String(input));
      expect(requestUrl.pathname).toBe("/api/v3/repos/octo-org/octo-repo");
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer consumer-token");
      expect(new Headers(init?.headers).get("x-github-api-version")).toBe("2022-11-28");
      return Response.json({ id: 12 }, { headers: { "x-github-request-id": "request-1" } });
    });

    const client = createGitHubRestClient({ ...baseOptions, fetch });
    const result = await client.request<{ id: number }>({
      path: "/repos/octo-org/octo-repo",
    });

    expect(result.data).toEqual({ id: 12 });
    expect(result.requestId).toBe("request-1");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("accepts successful no-content responses outside 204/205", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 202 }));
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    const response = await client.request({ method: "POST", path: "/actions/runs/1/cancel" });

    expect(response.status).toBe(202);
    expect(response.data).toBeUndefined();
  });

  it("follows external download redirects without forwarding GitHub credentials", async () => {
    const binary = new Uint8Array([0, 255, 42]);
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        expect(new Headers(init?.headers).get("authorization")).toBe("Bearer consumer-token");
        return new Response(null, {
          status: 302,
          headers: { location: "https://objects.githubusercontent.com/asset.zip?signature=signed" },
        });
      })
      .mockImplementationOnce(async (input, init) => {
        expect(String(input)).toBe(
          "https://objects.githubusercontent.com/asset.zip?signature=signed",
        );
        const headers = new Headers(init?.headers);
        expect(headers.get("authorization")).toBeNull();
        expect(headers.get("x-github-api-version")).toBeNull();
        expect(init?.redirect).toBe("manual");
        expect(init?.credentials).toBe("omit");
        return new Response(binary, {
          headers: { "content-type": "application/zip" },
        });
      });
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    const response = await client.download({
      path: "/repos/a/b/releases/assets/10",
      headers: { Accept: "application/octet-stream" },
    });

    expect(response.status).toBe(200);
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([0, 255, 42]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("keeps credentials on same-host download redirects within the API path", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async () =>
        new Response(null, {
          status: 302,
          headers: { location: "/api/v3/repos/a/b/archive.zip?download=1" },
        }),
      )
      .mockImplementationOnce(async (input, init) => {
        expect(new URL(String(input)).pathname).toBe("/api/v3/repos/a/b/archive.zip");
        expect(new Headers(init?.headers).get("authorization")).toBe("Bearer consumer-token");
        return new Response(new Uint8Array([1, 2, 3]));
      });
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    const response = await client.download({ path: "/repos/a/b/archive.zip" });

    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([1, 2, 3]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("rejects insecure external download redirects before following them", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(null, {
        status: 302,
        headers: { location: "http://downloads.example.test/asset.zip" },
      }),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    await expect(client.download({ path: "/repos/a/b/archive.zip" })).rejects.toBeInstanceOf(
      GitHubRedirectError,
    );
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("downloads a redirected GitHub asset without forwarding credentials", async () => {
    const binary = new Uint8Array([0, 255, 42]);
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: {
            location: "https://objects.githubusercontent.com/github-production/asset.zip?signature=signed",
          },
        }),
      )
      .mockResolvedValueOnce(
        new Response(binary, {
          status: 200,
          headers: { "content-type": "application/zip" },
        }),
      );
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    const response = await client.download({
      path: "/repos/a/b/actions/artifacts/123/zip",
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([0, 255, 42]);
    expect(new Headers(fetch.mock.calls[0]?.[1]?.headers).get("authorization")).toBe(
      "Bearer consumer-token",
    );
    expect(new Headers(fetch.mock.calls[1]?.[1]?.headers).get("authorization")).toBeNull();
    expect(fetch.mock.calls[1]?.[1]?.credentials).toBe("omit");
    expect(fetch.mock.calls[1]?.[1]?.redirect).toBe("manual");
  });

  it("rejects download redirects to hosts outside the allowlist", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://attacker.example/payload.zip?signature=secret" },
      }),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    await expect(
      client.download({ path: "/repos/a/b/actions/artifacts/123/zip" }),
    ).rejects.toBeInstanceOf(GitHubConfigurationError);

    expect(fetch).toHaveBeenCalledOnce();
  });

  it("rejects insecure or credential-bearing download redirects", async () => {
    for (const location of [
      "http://objects.githubusercontent.com/asset.zip",
      "https://user:pass@objects.githubusercontent.com/asset.zip",
      "https://objects.githubusercontent.com:8443/asset.zip",
    ]) {
      const fetch = vi.fn<typeof globalThis.fetch>(async () =>
        new Response(null, { status: 302, headers: { location } }),
      );
      const client = createGitHubRestClient({ ...baseOptions, fetch });

      await expect(
        client.download({ path: "/repos/a/b/actions/artifacts/123/zip" }),
      ).rejects.toBeInstanceOf(GitHubConfigurationError);
      expect(fetch).toHaveBeenCalledOnce();
    }
  });

  it("supports consumer-configured download hosts", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { location: "https://downloads.enterprise.example/asset.zip?sig=abc" },
        }),
      )
      .mockResolvedValueOnce(new Response("asset"));
    const client = createGitHubRestClient({
      ...baseOptions,
      downloadHosts: ["downloads.enterprise.example"],
      fetch,
    });

    const response = await client.download({
      path: "/repos/a/b/actions/artifacts/123/zip",
    });

    await expect(response.text()).resolves.toBe("asset");
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(new Headers(fetch.mock.calls[1]?.[1]?.headers).get("authorization")).toBeNull();
  });

  it("preserves text and binary responses through requestRaw", async () => {
    const binary = new Uint8Array([0, 255, 42]);
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/binary")) {
        return new Response(binary, {
          headers: { "content-type": "application/octet-stream" },
        });
      }
      return new Response("plain text", {
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    });
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    const textResponse = await client.requestRaw({ path: "/text" });
    const binaryResponse = await client.requestRaw({ path: "/binary" });

    expect(await textResponse.text()).toBe("plain text");
    expect([...new Uint8Array(await binaryResponse.arrayBuffer())]).toEqual([0, 255, 42]);
  });

  it("handles 304 responses without attempting JSON decoding", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 304 }));
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    const response = await client.request({ path: "/repos/a/b" });

    expect(response.status).toBe(304);
    expect(response.data).toBeUndefined();
  });

  it("sets the Node fetch duplex option for streaming request bodies", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect((init as RequestInit & { duplex?: string } | undefined)?.duplex).toBe("half");
      return Response.json({ accepted: true });
    });
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("payload"));
        controller.close();
      },
    });

    await client.request({
      method: "POST",
      path: "/repos/a/b/releases/assets",
      body: stream,
    });

    expect(fetch).toHaveBeenCalledOnce();
  });

  it("serializes object bodies as JSON", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
      expect(init?.body).toBe(JSON.stringify({ title: "Issue" }));
      return Response.json({ number: 1 });
    });

    const client = createGitHubRestClient({ ...baseOptions, fetch });
    await client.request({
      method: "POST",
      path: "/repos/a/b/issues",
      body: { title: "Issue" },
    });

    expect(fetch).toHaveBeenCalledOnce();
  });

  it("rejects caller attempts to override protected headers", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    await expect(
      client.request({
        path: "/repos/a/b",
        headers: { Authorization: "attacker-token" },
      }),
    ).rejects.toBeInstanceOf(GitHubConfigurationError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    "https://attacker.example/repos/a/b",
    "//attacker.example/repos/a/b",
    "/repos/../admin",
    "/repos/%2e%2e/admin",
    "/repos/a%2f..%2fadmin",
    "/repos/a%252fadmin",
  ])("rejects unsafe REST path %s", async path => {
    const client = createGitHubRestClient(baseOptions);
    await expect(client.request({ path })).rejects.toBeInstanceOf(GitHubConfigurationError);
  });

  it("allows a safe encoded slash inside a single REST path segment", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      expect(String(input)).toBe(
        "https://api.example.test/api/v3/repositories/123/environments/production%2Feast/secrets",
      );
      return Response.json({ total_count: 0, secrets: [] });
    });
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    const response = await client.request<{ total_count: number }>({
      path: "/repositories/123/environments/production%2Feast/secrets",
    });

    expect(response.data?.total_count).toBe(0);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("obtains the token from the provider for each request", async () => {
    let tokenSequence = 0;
    const tokenProvider = vi.fn(async () => `token-${++tokenSequence}`);
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      return Response.json({ authorization: new Headers(init?.headers).get("authorization") });
    });
    const client = createGitHubRestClient({
      tokenProvider,
      endpoints: baseOptions.endpoints,
      fetch,
    });

    const first = await client.request<{ authorization: string }>({ path: "/user" });
    const second = await client.request<{ authorization: string }>({ path: "/user" });

    expect(first.data?.authorization).toBe("Bearer token-1");
    expect(second.data?.authorization).toBe("Bearer token-2");
    expect(tokenProvider).toHaveBeenCalledTimes(2);
  });

  it("maps GitHub HTTP errors and preserves validation details", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json(
        {
          message: "Validation Failed",
          errors: [{ resource: "Issue", field: "title", code: "missing" }],
        },
        { status: 422, headers: { "x-github-request-id": "request-2" } },
      ),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    const error = await client
      .request({ path: "/repos/a/b/issues", method: "POST" })
      .catch(value => value);

    expect(error).toBeInstanceOf(GitHubHttpError);
    expect(error).toMatchObject({
      status: 422,
      requestId: "request-2",
      validationErrors: [{ resource: "Issue", field: "title", code: "missing" }],
    });
  });

  it("parses rate-limit metadata", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json(
        [],
        {
          headers: {
            "x-ratelimit-limit": "5000",
            "x-ratelimit-remaining": "4999",
            "x-ratelimit-used": "1",
            "x-ratelimit-reset": "2000000000",
            "x-ratelimit-resource": "core",
          },
        },
      ),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    const result = await client.request<unknown[]>({ path: "/user/repos" });

    expect(result.rateLimit).toMatchObject({
      limit: 5000,
      remaining: 4999,
      used: 1,
      resource: "core",
    });
    expect(result.rateLimit?.resetAt).toBeInstanceOf(Date);
  });

  it("follows Link pagination within the configured API host", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        Response.json([{ id: 1 }], {
          headers: {
            link: '<https://api.example.test/api/v3/repos/a/b/issues?page=2>; rel="next"',
          },
        }),
      )
      .mockResolvedValueOnce(Response.json([{ id: 2 }]));
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    const result = await client.paginate<{ id: number }>(
      { path: "/repos/a/b/issues" },
      { maxPages: 5 },
    );

    expect(result.items).toEqual([{ id: 1 }, { id: 2 }]);
    expect(result.pages).toBe(2);
    expect(result.hasMore).toBe(false);
    expect(result.truncated).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("reports when maxItems truncates the current page", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json([{ id: 1 }, { id: 2 }, { id: 3 }]),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    const result = await client.paginate<{ id: number }>(
      { path: "/repos/a/b/issues" },
      { maxItems: 2 },
    );

    expect(result.items).toEqual([{ id: 1 }, { id: 2 }]);
    expect(result.hasMore).toBe(true);
    expect(result.truncated).toBe(true);
    expect(result.nextUrl).toBeNull();
  });

  it("rejects non-array pagination data without a selector", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ items: [{ id: 1 }] }),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    await expect(client.paginate({ path: "/repos/a/b/issues" })).rejects.toBeInstanceOf(
      GitHubPaginationError,
    );
  });

  it("rejects pagination links that change the host", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json([], {
        headers: { link: '<https://attacker.example/api/v3?page=2>; rel="next"' },
      }),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    await expect(client.paginate({ path: "/repos/a/b/issues" })).rejects.toBeInstanceOf(
      GitHubConfigurationError,
    );
  });

  it("surfaces caller cancellation", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    await expect(
      client.request({ path: "/user", signal: controller.signal }),
    ).rejects.toBeInstanceOf(GitHubAbortError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("distinguishes request timeout from caller cancellation", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(
      async (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
        }),
    );
    const client = createGitHubRestClient({
      ...baseOptions,
      timeoutMs: 5,
      fetch,
    });

    await expect(client.request({ path: "/user" })).rejects.toBeInstanceOf(GitHubTimeoutError);
  });

  it("does not expose credentials in HTTP error messages", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ message: "Not Found" }, { status: 404 }),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    const error = await client.request({ path: "/user" }).catch(value => value);

    expect(error).toBeInstanceOf(GitHubHttpError);
    expect(String(error)).not.toContain("consumer-token");
  });

  it("does not include a token in provider failures", async () => {
    const tokenProvider = vi.fn(async () => {
      throw new Error("consumer-token");
    });
    const client = createGitHubRestClient({
      tokenProvider,
      endpoints: baseOptions.endpoints,
      fetch: vi.fn<typeof globalThis.fetch>(),
    });

    const error = await client.request({ path: "/user" }).catch(value => value);

    expect(error).toBeInstanceOf(GitHubCredentialError);
    expect(String(error)).not.toContain("consumer-token");
  });

  it("uploads binary content through the configured upload endpoint", async () => {
    const bytes = new Uint8Array([0, 1, 2, 255]);
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.origin).toBe("https://uploads.github.com");
      expect(url.pathname).toBe(
        "/repos/octo-org/octo-repo/releases/42/assets",
      );
      expect(url.search).toBe("?name=release.zip&label=Release+archive");
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer consumer-token");
      expect(new Headers(init?.headers).get("content-type")).toBe("application/zip");
      const received = new Uint8Array(await new Response(init?.body).arrayBuffer());
      expect([...received]).toEqual([...bytes]);
      return Response.json({
        id: 501,
        name: "release.zip",
        size: bytes.length,
        content_type: "application/zip",
        browser_download_url: "https://example.test/release.zip",
      }, { status: 201 });
    });
    const client = createGitHubRestClient({ token: "consumer-token", fetch });

    const result = await client.upload<{
      id: number;
      name: string;
      size: number;
    }>({
      path: "/repos/octo-org/octo-repo/releases/42/assets",
      query: {
        name: "release.zip",
        label: "Release archive",
      },
      contentType: "application/zip",
      body: bytes,
    });

    expect(result.status).toBe(201);
    expect(result.data).toMatchObject({
      id: 501,
      name: "release.zip",
      size: 4,
    });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("uses the configured Enterprise upload endpoint and host-scoped token provider", async () => {
    const tokenHosts: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.origin).toBe("https://uploads.github.example.test");
      expect(url.pathname).toBe("/api/uploads/repos/octo-org/octo-repo/releases/42/assets");
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer upload-token");
      return Response.json({ id: 502, name: "release.tar" }, { status: 201 });
    });
    const client = createGitHubRestClient({
      tokenProvider: async context => {
        tokenHosts.push(context.host);
        return "upload-token";
      },
      endpoints: {
        ...baseOptions.endpoints,
        uploadBaseUrl: "https://uploads.github.example.test/api/uploads",
      },
      fetch,
    });

    await client.upload({
      path: "/repos/octo-org/octo-repo/releases/42/assets",
      query: { name: "release.tar" },
      contentType: "application/x-tar",
      body: new Uint8Array([7, 8, 9]),
    });

    expect(tokenHosts).toEqual(["uploads.github.example.test"]);
  });

  it("uses the REST host for Enterprise uploads when no upload endpoint is supplied", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      expect(new URL(String(input)).origin).toBe("https://api.example.test");
      expect(new URL(String(input)).pathname).toBe(
        "/api/v3/repos/octo-org/octo-repo/releases/42/assets",
      );
      return Response.json({ id: 503, name: "asset.bin" }, { status: 201 });
    });
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    const result = await client.upload({
      path: "/repos/octo-org/octo-repo/releases/42/assets",
      query: { name: "asset.bin" },
      contentType: "application/octet-stream",
      body: new Uint8Array([1, 2]),
    });

    expect(result.data).toMatchObject({ id: 503, name: "asset.bin" });
  });


  it("downloads signed external URLs without sending GitHub credentials", async () => {
    const calls: Array<{ url: string; authorization: string | null; credentials: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = String(input);
      calls.push({
        url,
        authorization: new Headers(init?.headers).get("authorization"),
        credentials: init?.credentials,
      });
      if (calls.length === 1) {
        expect(url).toBe(
          "https://attestations.blob.core.windows.net/bundles/attestation.json?sig=signed",
        );
        return new Response(null, {
          status: 302,
          headers: {
            location: "https://objects.githubusercontent.com/attestations/bundle.json?token=signed",
          },
        });
      }
      return new Response("signed-attestation-bundle");
    });
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    const response = await client.downloadUrl({
      url: "https://attestations.blob.core.windows.net/bundles/attestation.json?sig=signed",
    });

    await expect(response.text()).resolves.toBe("signed-attestation-bundle");
    expect(calls).toEqual([
      {
        url: "https://attestations.blob.core.windows.net/bundles/attestation.json?sig=signed",
        authorization: null,
        credentials: "omit",
      },
      {
        url: "https://objects.githubusercontent.com/attestations/bundle.json?token=signed",
        authorization: null,
        credentials: "omit",
      },
    ]);
  });

  it("rejects signed external download URLs outside the configured host allowlist", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    await expect(client.downloadUrl({
      url: "https://attacker.example.test/bundle.json",
    })).rejects.toBeInstanceOf(GitHubRedirectError);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects unsafe signed external download URL components", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    await expect(client.downloadUrl({
      url: "https://user:pass@objects.githubusercontent.com/bundle.json",
    })).rejects.toBeInstanceOf(GitHubRedirectError);

    await expect(client.downloadUrl({
      url: "http://objects.githubusercontent.com/bundle.json",
    })).rejects.toBeInstanceOf(GitHubRedirectError);

    expect(fetch).not.toHaveBeenCalled();
  });


  it.each(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"] as const)(
    "supports the %s HTTP method",
    async method => {
      const calls: string[] = [];
      const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
        calls.push(String(init?.method));
        return Response.json({ accepted: true });
      });
      const client = createGitHubRestClient({ ...baseOptions, fetch });
      await client.request({
        method,
        path: "/repos/a/b/resource",
        ...(method === "GET" || method === "HEAD" ? {} : { body: { value: method } }),
      });
      expect(calls).toEqual([method]);
    },
  );

  it("serializes query record arrays and does not mutate URLSearchParams", async () => {
    const searches: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      searches.push(new URL(String(input)).search);
      return Response.json([]);
    });
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    const query = new URLSearchParams([["state", "open"]]);

    await client.request({
      path: "/repos/a/b/issues",
      query: { state: "open", label: ["bug", "help wanted"] },
    });
    await client.request({
      path: "/repos/a/b/issues",
      query,
    });

    expect(query.toString()).toBe("state=open");
    expect(searches).toEqual([
      "?state=open&label=bug&label=help+wanted",
      "?state=open",
    ]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("allows callers to set non-protected headers and default headers remain present", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const headers = new Headers(init?.headers);
      expect(headers.get("accept")).toBe("application/vnd.github+json");
      expect(headers.get("x-github-api-version")).toBe("2022-11-28");
      expect(headers.get("user-agent")).toBe("azh-gh");
      expect(headers.get("if-none-match")).toBe('"etag"');
      return Response.json({ id: 1 });
    });
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    await client.request({
      path: "/repos/a/b",
      headers: { "If-None-Match": '"etag"' },
    });
  });

  it.each([
    "Authorization",
    "Host",
    "Content-Length",
    "Proxy-Authorization",
    "X-GitHub-Api-Version",
    "User-Agent",
  ])("rejects caller overrides for protected header %s", async name => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    await expect(client.request({
      path: "/user",
      headers: { [name]: "caller-value" },
    })).rejects.toBeInstanceOf(GitHubConfigurationError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects a circular JSON request body before calling Fetch", async () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    await expect(client.request({
      method: "POST",
      path: "/repos/a/b/issues",
      body: circular,
    })).rejects.toBeInstanceOf(GitHubConfigurationError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects successful non-JSON responses from request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response("not json", { headers: { "content-type": "text/plain" } }),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    await expect(client.request({ path: "/repos/a/b/archive" }))
      .rejects.toBeInstanceOf(GitHubResponseError);
  });

  it("returns an empty result for successful HEAD responses", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 200 }));
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    const response = await client.request({ method: "HEAD", path: "/repos/a/b" });
    expect(response.status).toBe(200);
    expect(response.data).toBeUndefined();
  });

  it("redacts static credentials and query values from HTTP errors", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json(
        { message: "Invalid token consumer-token" },
        { status: 401 },
      ),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    const error = await client.request({
      path: "/user",
      query: { access_token: "query-secret" },
    }).catch(value => value);

    expect(String(error)).not.toContain("consumer-token");
    expect(error.url).not.toContain("query-secret");
    expect(error.url).not.toContain("access_token");
    expect(error.message).toContain("[REDACTED]");
  });

  it("rejects absolute and malformed pagination URLs without making another request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json([], {
        headers: {
          link: '<https://attacker.example/api/v3?page=2>; rel="next"',
        },
      }),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    await expect(client.paginate({ path: "/repos/a/b/issues" }))
      .rejects.toBeInstanceOf(GitHubConfigurationError);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("stops pagination at maxPages and returns the next page URL", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json([{ id: 1 }], {
        headers: {
          link: '<https://api.example.test/api/v3/repos/a/b/issues?page=2>; rel="next"',
        },
      }),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    const result = await client.paginate<{ id: number }>(
      { path: "/repos/a/b/issues" },
      { maxPages: 1 },
    );

    expect(result.items).toEqual([{ id: 1 }]);
    expect(result.pages).toBe(1);
    expect(result.hasMore).toBe(true);
    expect(result.truncated).toBe(true);
    expect(result.nextUrl).toContain("page=2");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("uses getItems for object-shaped pagination responses", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ items: [{ id: 1 }, { id: 2 }] }),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    const result = await client.paginate<{ items: { id: number }[] }, { id: number }>(
      { path: "/search/issues" },
      { getItems: page => page.items },
    );
    expect(result.items).toEqual([{ id: 1 }, { id: 2 }]);
    expect(result.pages).toBe(1);
  });

  it("rejects invalid pagination bounds and non-GET pagination", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    await expect(client.paginate(
      { path: "/repos/a/b/issues" },
      { maxPages: 0 },
    )).rejects.toBeInstanceOf(GitHubConfigurationError);
    await expect(client.paginate(
      { path: "/repos/a/b/issues", method: "POST" },
    )).rejects.toBeInstanceOf(GitHubConfigurationError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("supports cancellation while the REST Fetch request is pending", async () => {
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
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    const pending = client.request({
      path: "/user",
      signal: controller.signal,
    });
    await new Promise(resolve => setImmediate(resolve));
    controller.abort();
    await expect(pending).rejects.toBeInstanceOf(GitHubAbortError);
  });

  it("does not follow a signed external URL redirect to a host outside the allowlist", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://attacker.example/payload.zip" },
      }),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    await expect(client.downloadUrl({
      url: "https://objects.githubusercontent.com/asset.zip",
    })).rejects.toBeInstanceOf(GitHubRedirectError);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("rejects GitHub download redirects that escape the configured API path", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(null, {
        status: 302,
        headers: { location: "/admin/private" },
      }),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    await expect(client.download({
      path: "/repos/a/b/archive.zip",
    })).rejects.toBeInstanceOf(GitHubRedirectError);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("rejects upload requests without a body or valid content type", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    await expect(client.upload({
      path: "/repos/a/b/releases/1/assets",
      contentType: "",
      body: new Uint8Array([1]),
    })).rejects.toBeInstanceOf(GitHubConfigurationError);
    await expect(client.upload({
      path: "/repos/a/b/releases/1/assets",
      contentType: "application/zip",
      body: null as never,
    })).rejects.toBeInstanceOf(GitHubConfigurationError);
    expect(fetch).not.toHaveBeenCalled();
  });


  it("resolves relative Link pagination URLs against the current page URL", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json([{ id: 1 }], {
        headers: { link: '<?page=2>; rel="next"' },
      }))
      .mockImplementationOnce(async input => {
        expect(new URL(String(input)).pathname).toBe("/api/v3/repos/a/b/issues");
        expect(new URL(String(input)).search).toBe("?page=2");
        return Response.json([{ id: 2 }]);
      });
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    const result = await client.paginate<{ id: number }>({
      path: "/repos/a/b/issues",
      query: { page: 1 },
    });
    expect(result.items).toEqual([{ id: 1 }, { id: 2 }]);
    expect(result.pages).toBe(2);
  });

  it.each([
    "/repos/%252e%252e/admin",
    "/repos/a%25252f..%25252fadmin",
    "/repos//a/b",
    "/repos/a%00/b",
  ])("rejects multiply-encoded or ambiguous REST path %s", async path => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    await expect(client.request({ path })).rejects.toBeInstanceOf(
      GitHubConfigurationError,
    );
    expect(fetch).not.toHaveBeenCalled();
  });


  it("rejects encoded traversal in same-host download redirects", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(null, {
        status: 302,
        headers: {
          location: "/api/v3/repos/%252e%252e/admin",
        },
      }),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });
    await expect(client.download({
      path: "/repos/a/b/archive.zip",
    })).rejects.toBeInstanceOf(GitHubRedirectError);
    expect(fetch).toHaveBeenCalledOnce();
  });


  it("aborts while waiting for the consumer token provider", async () => {
    const controller = new AbortController();
    const tokenProvider = vi.fn(() => new Promise<string>(() => undefined));
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = createGitHubRestClient({
      tokenProvider,
      endpoints: baseOptions.endpoints,
      fetch,
    });

    const pending = client.request({
      path: "/user",
      signal: controller.signal,
    });
    await new Promise(resolve => setImmediate(resolve));
    controller.abort();

    await expect(pending).rejects.toBeInstanceOf(GitHubAbortError);
    expect(tokenProvider).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("enforces the redirect limit for GitHub downloads", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(null, {
        status: 302,
        headers: { location: "/api/v3/repos/a/b/next" },
      }),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    await expect(client.download({
      path: "/repos/a/b/archive.zip",
    })).rejects.toBeInstanceOf(GitHubRedirectError);
    expect(fetch).toHaveBeenCalledTimes(6);
  });

  it("enforces the redirect limit for signed external downloads", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(null, {
        status: 302,
        headers: {
          location: "/next",
        },
      }),
    );
    const client = createGitHubRestClient({ ...baseOptions, fetch });

    await expect(client.downloadUrl({
      url: "https://objects.githubusercontent.com/asset.zip",
    })).rejects.toBeInstanceOf(GitHubRedirectError);
    expect(fetch).toHaveBeenCalledTimes(6);
  });


  it("uses the GitHub.com REST endpoint when no Enterprise endpoints are configured", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      expect(String(input)).toBe("https://api.github.com/repos/octo-org/octo-repo");
      return Response.json({ id: 12 });
    });
    const client = createGitHubRestClient({
      token: "consumer-token",
      fetch,
    });
    const response = await client.request<{ id: number }>({
      path: "/repos/octo-org/octo-repo",
    });
    expect(response.data).toEqual({ id: 12 });
    expect(fetch).toHaveBeenCalledOnce();
  });

});
