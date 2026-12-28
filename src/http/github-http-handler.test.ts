import { afterEach, describe, expect, it, vi } from "vitest";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createGitHubClient } from "../client/github.client.ts";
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

async function startServer(handler: ReturnType<typeof createGitHubHttpHandler>): Promise<void> {
  server = createServer(handler);
  await new Promise<void>(resolve => {
    server!.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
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

describe("GitHub HTTP handler", () => {
  it("serves health and operation discovery without making GitHub requests", async () => {
    const upstreamFetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch: upstreamFetch });
    await startServer(createGitHubHttpHandler({ github }));

    const health = await fetch(`${baseUrl}/v1/health`);
    const healthBody = await health.json();

    const catalog = await fetch(`${baseUrl}/v1/operations`);
    const catalogBody = await catalog.json() as {
      operations: readonly { name: string }[];
    };

    expect(health.status).toBe(200);
    expect(healthBody).toEqual({ status: "ok" });
    expect(catalog.status).toBe(200);
    expect(catalogBody.operations.some(operation =>
      operation.name === "github_issue_get",
    )).toBe(true);
    expect(upstreamFetch).not.toHaveBeenCalled();
  });

  it("invokes a registered operation and returns its result", async () => {
    const upstreamFetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        id: 11,
        number: 11,
        title: "HTTP issue",
        state: "open",
        html_url: "https://example.test/issues/11",
      }),
    );
    const github = createGitHubClient({ ...options, fetch: upstreamFetch });
    await startServer(createGitHubHttpHandler({ github }));

    const response = await fetch(`${baseUrl}/v1/operations/github_issue_get`, {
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
  });

  it("proxies REST requests and does not forward caller authorization", async () => {
    const upstreamFetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v3/repos/octo-org/octo-repo/issues");
      expect(url.searchParams.get("state")).toBe("open");
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer consumer-token");
      return Response.json({ items: ["issue"] }, {
        headers: {
          etag: '"abc"',
          "x-github-request-id": "request-123",
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch: upstreamFetch });
    await startServer(createGitHubHttpHandler({ github }));

    const response = await fetch(
      `${baseUrl}/v1/github/rest/repos/octo-org/octo-repo/issues?state=open`,
      { headers: { authorization: "Bearer caller-token" } },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ items: ["issue"] });
    expect(response.headers.get("etag")).toBe('"abc"');
    expect(response.headers.get("x-github-request-id")).toBe("request-123");
  });

  it("proxies GraphQL queries and variables", async () => {
    const upstreamFetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        query: string;
        operationName: string;
        variables: { login: string };
      };
      expect(payload.operationName).toBe("CurrentUser");
      expect(payload.variables.login).toBe("octocat");
      return Response.json({ data: { user: { login: "octocat" } } });
    });
    const github = createGitHubClient({ ...options, fetch: upstreamFetch });
    await startServer(createGitHubHttpHandler({ github }));

    const response = await fetch(`${baseUrl}/v1/github/graphql`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        query: "query CurrentUser($login: String!) { user(login: $login) { login } }",
        operationName: "CurrentUser",
        variables: { login: "octocat" },
      }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ data: { user: { login: "octocat" } } });
  });

  it("streams binary results returned by download operations", async () => {
    const upstreamFetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, {
        status: 302,
        headers: {
          location: "https://objects.githubusercontent.com/asset.zip?signature=secret",
        },
      }))
      .mockResolvedValueOnce(new Response(new Uint8Array([0, 1, 2]), {
        headers: { "content-type": "application/zip" },
      }));
    const github = createGitHubClient({ ...options, fetch: upstreamFetch });
    await startServer(createGitHubHttpHandler({ github }));

    const response = await fetch(`${baseUrl}/v1/operations/github_actions_download_artifact`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        owner: "octo-org",
        repo: "octo-repo",
        artifactId: 55,
      }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([0, 1, 2]);
  });

  it("returns structured errors for invalid input and unknown operations", async () => {
    const upstreamFetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch: upstreamFetch });
    await startServer(createGitHubHttpHandler({ github }));

    const invalid = await fetch(`${baseUrl}/v1/operations/github_issue_get`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ owner: "octo-org", repo: "octo-repo", issueNumber: 0 }),
    });
    const invalidBody = await invalid.json() as { error: { code: string } };

    const missing = await fetch(`${baseUrl}/v1/operations/not_a_real_operation`);
    const missingBody = await missing.json() as { error: { code: string } };

    expect(invalid.status).toBe(400);
    expect(invalidBody.error.code).toBe("invalid_operation_input");
    expect(missing.status).toBe(404);
    expect(missingBody.error.code).toBe("operation_not_found");
    expect(upstreamFetch).not.toHaveBeenCalled();
  });

  it("enforces request body limits and rejects malformed JSON", async () => {
    const github = createGitHubClient({ ...options, fetch: vi.fn<typeof globalThis.fetch>() });
    await startServer(createGitHubHttpHandler({ github, maxBodyBytes: 16 }));

    const tooLarge = await fetch(`${baseUrl}/v1/operations/github_issue_get`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value: "this is too large" }),
    });
    const tooLargeBody = await tooLarge.json() as { error: { code: string } };

    expect(tooLarge.status).toBe(413);
    expect(tooLargeBody.error.code).toBe("body_too_large");
  });

  it("rejects unsupported HTTP methods", async () => {
    const github = createGitHubClient({ ...options, fetch: vi.fn<typeof globalThis.fetch>() });
    await startServer(createGitHubHttpHandler({ github }));

    const response = await fetch(`${baseUrl}/v1/github/graphql`);
    expect(response.status).toBe(405);
  });
});
