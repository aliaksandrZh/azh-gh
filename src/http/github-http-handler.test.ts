import { afterEach, describe, expect, it, vi } from "vitest";
import { createServer, request as createRequest, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createGitHubClient } from "../client/github-client.ts";
import { createGitHubHttpHandler } from "./github-http-handler.ts";

const options = {
  token: "consumer-token",
  endpoints: {
    restBaseUrl: "https://api.example.test/api/v3",
    graphqlUrl: "https://api.example.test/api/graphql",
    webBaseUrl: "https://example.test",
  },
  retry: false as const,
};

let server: Server | undefined;
let baseUrl: string;

function createClient(
  upstreamFetch: typeof globalThis.fetch,
  timeoutMs = 30_000,
) {
  return createGitHubClient({
    ...options,
    fetch: upstreamFetch,
    timeoutMs,
  });
}

async function startServer(handler: RequestListener): Promise<void> {
  server = createServer(handler);
  await new Promise<void>((resolve, reject) => {
    server!.once("error", reject);
    server!.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address() as AddressInfo;
  baseUrl = "http://127.0.0.1:" + address.port;
}

afterEach(async () => {
  if (server !== undefined) {
    await new Promise<void>((resolve, reject) => {
      server!.close(error => error ? reject(error) : resolve());
    });
    server = undefined;
  }
  vi.restoreAllMocks();
});

describe("createGitHubHttpHandler", () => {
  it("serves health, the operation catalog, and operation descriptors without upstream calls", async () => {
    const upstreamFetch = vi.fn<typeof globalThis.fetch>();
    const github = createClient(upstreamFetch);
    await startServer(createGitHubHttpHandler({ github }));

    const health = await fetch(baseUrl + "/v1/health");
    const catalog = await fetch(baseUrl + "/v1/operations");
    const descriptor = await fetch(baseUrl + "/v1/operations/github_issue_get");

    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: "ok" });
    expect(catalog.status).toBe(200);
    const catalogBody = await catalog.json() as {
      operations: readonly { name: string }[];
    };
    expect(catalogBody.operations.some(operation =>
      operation.name === "github_issue_get",
    )).toBe(true);
    expect(descriptor.status).toBe(200);
    const descriptorBody = await descriptor.json() as {
      operation: { name: string; inputSchema: { type?: string | readonly string[] } };
    };
    expect(descriptorBody.operation.name).toBe("github_issue_get");
    expect(descriptorBody.operation.inputSchema.type).toBe("object");
    expect(upstreamFetch).not.toHaveBeenCalled();
  });

  it("serves an OpenAPI contract with request schemas for every registered operation", async () => {
    const github = createClient(vi.fn<typeof globalThis.fetch>());
    await startServer(createGitHubHttpHandler({ github }));

    const response = await fetch(baseUrl + "/v1/openapi.json");
    const document = await response.json() as {
      openapi: string;
      paths: Record<string, {
        post?: {
          requestBody?: {
            required?: boolean;
            content?: {
              "application/json"?: {
                schema?: {
                  type?: string;
                  required?: readonly string[];
                  properties?: Record<string, {
                    type?: string;
                    minLength?: number;
                  }>;
                };
              };
            };
          };
        };
      }>;
    };

    expect(response.status).toBe(200);
    expect(document.openapi).toBe("3.1.0");
    const operationPaths = Object.keys(document.paths).filter(path =>
      path.startsWith("/v1/operations/github_"),
    );
    expect(operationPaths).toHaveLength(github.operations.list().length);

    const issueCreate = document.paths["/v1/operations/github_issue_create"]?.post;
    expect(issueCreate?.requestBody?.required).toBe(false);
    expect(issueCreate?.requestBody?.content?.["application/json"]?.schema).toMatchObject({
      type: "object",
      required: ["owner", "repo", "title"],
      properties: {
        owner: { type: "string", minLength: 1 },
        repo: { type: "string", minLength: 1 },
        title: { type: "string", minLength: 1 },
        body: { type: "string", minLength: 0 },
      },
    });
    expect(document.paths["/v1/github/graphql"]?.post).toBeDefined();
    expect(document.paths["/v1/github/rest/{path}"]?.post).toBeDefined();
    expect(response.headers.get("content-type")).toContain("application/json");
  });

  it("invokes a registered operation through the canonical registry", async () => {
    const upstreamFetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        id: 11,
        number: 11,
        title: "HTTP issue",
        state: "open",
        html_url: "https://example.test/issues/11",
      }),
    );
    const github = createClient(upstreamFetch);
    await startServer(createGitHubHttpHandler({ github }));

    const response = await fetch(baseUrl + "/v1/operations/github_issue_get", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        owner: "octo-org",
        repo: "octo-repo",
        issueNumber: 11,
      }),
    });
    const body = await response.json() as {
      data: { number: number; title: string };
    };

    expect(response.status).toBe(200);
    expect(body.data).toMatchObject({ number: 11, title: "HTTP issue" });
    expect(upstreamFetch).toHaveBeenCalledOnce();
  });

  it("proxies REST requests with query, body, and only allowlisted caller headers", async () => {
    const upstreamFetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      expect(url.pathname).toBe("/api/v3/repos/octo-org/octo-repo/issues");
      expect(url.searchParams.getAll("label")).toEqual(["bug", "security"]);
      expect(headers.get("authorization")).toBe("Bearer consumer-token");
      expect(headers.get("if-none-match")).toBe('"previous"');
      expect(headers.get("x-private-header")).toBeNull();
      expect(headers.get("host")).toBeNull();
      const requestBody = init?.body;
      expect(typeof requestBody === "string" ? requestBody : Buffer.from(requestBody as Uint8Array).toString("utf8")).toBe('{"title":"from-http"}');
      return Response.json({ items: ["issue"] }, {
        headers: {
          etag: '"current"',
          "x-github-request-id": "request-123",
          "x-private-upstream": "must-not-leak",
        },
      });
    });
    const github = createClient(upstreamFetch);
    await startServer(createGitHubHttpHandler({ github }));

    const response = await fetch(
      baseUrl + "/v1/github/rest/repos/octo-org/octo-repo/issues?label=bug&label=security",
      {
        method: "POST",
        headers: {
          authorization: "Bearer caller-token",
          "if-none-match": '"previous"',
          "x-private-header": "caller-secret",
          "content-type": "application/json",
        },
        body: JSON.stringify({ title: "from-http" }),
      },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ items: ["issue"] });
    expect(response.headers.get("etag")).toBe('"current"');
    expect(response.headers.get("x-github-request-id")).toBe("request-123");
    expect(response.headers.get("x-private-upstream")).toBeNull();
  });

  it("preserves partial GraphQL data and maps GraphQL execution errors to 502", async () => {
    const upstreamFetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: { viewer: null },
        errors: [{ message: "Resource not accessible by integration" }],
      }),
    );
    const github = createClient(upstreamFetch);
    await startServer(createGitHubHttpHandler({ github }));

    const response = await fetch(baseUrl + "/v1/github/graphql", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        query: "query Viewer { viewer { login } }",
        operationName: "Viewer",
        variables: {},
      }),
    });
    const body = await response.json() as {
      data: { viewer: null };
      errors: readonly { message: string }[];
    };

    expect(response.status).toBe(502);
    expect(body.data).toEqual({ viewer: null });
    expect(body.errors[0]?.message).toBe("Resource not accessible by integration");
  });

  it("rejects malformed GraphQL requests before calling GitHub", async () => {
    const upstreamFetch = vi.fn<typeof globalThis.fetch>();
    const github = createClient(upstreamFetch);
    await startServer(createGitHubHttpHandler({ github }));

    const response = await fetch(baseUrl + "/v1/github/graphql", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: "query Viewer { viewer { login } }", variables: [] }),
    });
    const body = await response.json() as { error: { code: string } };

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("invalid_graphql_request");
    expect(upstreamFetch).not.toHaveBeenCalled();
  });

  it("streams binary REST responses and filters upstream response headers", async () => {
    const binary = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([0, 1]));
        controller.enqueue(new Uint8Array([2, 255]));
        controller.close();
      },
    });
    const upstreamFetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response(binary, {
        status: 206,
        headers: {
          "content-type": "application/zip",
          "content-range": "bytes 0-3/4",
          "set-cookie": "private=value",
          "x-private-upstream": "hidden",
        },
      }),
    );
    const github = createClient(upstreamFetch);
    await startServer(createGitHubHttpHandler({ github }));

    const response = await fetch(
      baseUrl + "/v1/github/rest/repos/octo-org/octo-repo/archive/zip/main",
    );

    expect(response.status).toBe(206);
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect(response.headers.get("content-range")).toBe("bytes 0-3/4");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("x-private-upstream")).toBeNull();
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([0, 1, 2, 255]);
  });

  it("returns structured errors for invalid input, unknown operations, invalid JSON, and unknown routes", async () => {
    const upstreamFetch = vi.fn<typeof globalThis.fetch>();
    const github = createClient(upstreamFetch);
    await startServer(createGitHubHttpHandler({ github }));

    const invalidInput = await fetch(baseUrl + "/v1/operations/github_issue_get", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        owner: "octo-org",
        repo: "octo-repo",
        issueNumber: 0,
      }),
    });
    const invalidInputBody = await invalidInput.json() as { error: { code: string } };

    const missingOperation = await fetch(baseUrl + "/v1/operations/not_a_real_operation");
    const missingOperationBody = await missingOperation.json() as {
      error: { code: string };
    };

    const invalidJson = await fetch(baseUrl + "/v1/operations/github_issue_get", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    });
    const invalidJsonBody = await invalidJson.json() as { error: { code: string } };

    const missingRoute = await fetch(baseUrl + "/v1/not-a-route");
    const missingRouteBody = await missingRoute.json() as { error: { code: string } };

    expect(invalidInput.status).toBe(400);
    expect(invalidInputBody.error.code).toBe("invalid_operation_input");
    expect(missingOperation.status).toBe(404);
    expect(missingOperationBody.error.code).toBe("operation_not_found");
    expect(invalidJson.status).toBe(400);
    expect(invalidJsonBody.error.code).toBe("invalid_json");
    expect(missingRoute.status).toBe(404);
    expect(missingRouteBody.error.code).toBe("not_found");
    expect(upstreamFetch).not.toHaveBeenCalled();
  });

  it("returns 405 and Allow for known routes with unsupported methods", async () => {
    const github = createClient(vi.fn<typeof globalThis.fetch>());
    await startServer(createGitHubHttpHandler({ github }));

    const health = await fetch(baseUrl + "/v1/health", { method: "POST" });
    const operation = await fetch(baseUrl + "/v1/operations/github_issue_get", {
      method: "PUT",
    });
    const graphql = await fetch(baseUrl + "/v1/github/graphql");

    expect(health.status).toBe(405);
    expect(health.headers.get("allow")).toBe("GET");
    expect(operation.status).toBe(405);
    expect(operation.headers.get("allow")).toBe("GET, POST");
    expect(graphql.status).toBe(405);
    expect(graphql.headers.get("allow")).toBe("POST");
  });

  it("enforces body limits and validates REST path segments", async () => {
    const upstreamFetch = vi.fn<typeof globalThis.fetch>();
    const github = createClient(upstreamFetch);
    await startServer(createGitHubHttpHandler({ github, maxBodyBytes: 16 }));

    const tooLarge = await fetch(baseUrl + "/v1/operations/github_issue_get", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value: "this is too large" }),
    });
    const tooLargeBody = await tooLarge.json() as { error: { code: string } };

    const unsafePath = await fetch(baseUrl + "/v1/github/rest/repos%2F..%2Fsecret");
    const unsafePathBody = await unsafePath.json() as { error: { code: string } };

    expect(tooLarge.status).toBe(413);
    expect(tooLargeBody.error.code).toBe("body_too_large");
    expect(unsafePath.status).toBe(400);
    expect(unsafePathBody.error.code).toBe("invalid_rest_path");
    expect(upstreamFetch).not.toHaveBeenCalled();
  });

  it("preserves upstream HTTP status without exposing upstream error messages", async () => {
    const upstreamFetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ message: "consumer-token should never appear here" }, {
        status: 404,
      }),
    );
    const github = createClient(upstreamFetch);
    await startServer(createGitHubHttpHandler({ github }));

    const response = await fetch(baseUrl + "/v1/operations/github_issue_get", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        owner: "octo-org",
        repo: "octo-repo",
        issueNumber: 11,
      }),
    });
    const body = await response.json() as { error: { code: string; message: string } };

    expect(response.status).toBe(404);
    expect(body.error.code).toBe("github_upstream_error");
    expect(body.error.message).not.toContain("consumer-token");
    expect(body.error.message).toBe("GitHub returned an HTTP error");
  });

  it("maps upstream timeouts to 504", async () => {
    const upstreamFetch = vi.fn<typeof globalThis.fetch>(async (_input, init) =>
      await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("aborted", "AbortError"));
        }, { once: true });
      }),
    );
    const github = createClient(upstreamFetch, 20);
    await startServer(createGitHubHttpHandler({ github }));

    const response = await fetch(baseUrl + "/v1/github/rest/repos/octo-org/octo-repo");
    const body = await response.json() as { error: { code: string } };

    expect(response.status).toBe(504);
    expect(body.error.code).toBe("github_timeout");
  });

  it("propagates caller disconnects to the upstream AbortSignal", async () => {
    let resolveStarted!: () => void;
    let resolveAborted!: () => void;
    const started = new Promise<void>(resolve => { resolveStarted = resolve; });
    const aborted = new Promise<void>(resolve => { resolveAborted = resolve; });
    const upstreamFetch = vi.fn<typeof globalThis.fetch>(async (_input, init) =>
      await new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        const abort = () => {
          resolveAborted();
          reject(new DOMException("aborted", "AbortError"));
        };
        resolveStarted();
        if (signal?.aborted === true) {
          abort();
        } else {
          signal?.addEventListener("abort", abort, { once: true });
        }
      }),
    );
    const github = createClient(upstreamFetch, 5_000);
    await startServer(createGitHubHttpHandler({ github }));

    const request = createRequest(baseUrl + "/v1/github/rest/repos/octo-org/octo-repo");
    request.on("error", () => undefined);
    request.end();
    await started;
    request.destroy();
    await aborted;

    expect(upstreamFetch).toHaveBeenCalledOnce();
  });
});
