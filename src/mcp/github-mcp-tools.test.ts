import { describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../client/github-client.ts";
import { createGitHubMcpTools, registerGitHubMcpTools } from "./github-mcp-tools.ts";
import type { GitHubMcpToolDefinition, GitHubMcpToolRegistrar, GitHubMcpToolResult } from "./github-mcp-tools.ts";

const options = {
  token: "consumer-token",
  endpoints: {
    restBaseUrl: "https://api.example.test/api/v3",
    graphqlUrl: "https://api.example.test/api/graphql",
    webBaseUrl: "https://example.test",
  },
  retry: false as const,
};

describe("GitHub MCP tools", () => {
  it("mirrors every registered operation and adds exactly two generic tools", () => {
    const github = createGitHubClient(options);
    const tools = createGitHubMcpTools({ github });
    const byName = new Map(tools.list().map(tool => [tool.name, tool]));

    expect(tools.list()).toHaveLength(github.operations.list().length + 2);
    for (const operation of github.operations.list()) {
      const tool = byName.get(operation.name);
      expect(tool?.description).toBe(operation.description);
      expect(tool?.inputSchema).toEqual(operation.inputSchema);
      expect(tool?.annotations?.readOnlyHint).toBe(operation.access === "read");
      expect(tool?.annotations?.destructiveHint).toBe(operation.access === "destructive");
    }
    expect(byName.has("github_rest_request")).toBe(true);
    expect(byName.has("github_graphql_query")).toBe(true);
    expect(new Set(byName.keys()).size).toBe(byName.size);
  });

  it("executes typed operations through the canonical registry", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({
      id: 11, number: 11, title: "MCP issue", state: "open",
      html_url: "https://example.test/issues/11",
    }));
    const github = createGitHubClient({ ...options, fetch });
    const tools = createGitHubMcpTools({ github });
    const result = await tools.call("github_issue_get", {
      owner: "octo-org", repo: "octo-repo", issueNumber: 11,
    });
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent).toMatchObject({ number: 11, title: "MCP issue" });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("executes generic REST requests against the configured host", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v3/repos/octo-org/octo-repo");
      expect(url.searchParams.get("type")).toBe("private");
      expect(init?.method).toBe("GET");
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer consumer-token");
      return Response.json({ full_name: "octo-org/octo-repo" });
    });
    const tools = createGitHubMcpTools({ github: createGitHubClient({ ...options, fetch }) });
    const result = await tools.call("github_rest_request", {
      method: "GET", path: "/repos/octo-org/octo-repo", query: { type: "private" },
    });
    expect(result.structuredContent).toMatchObject({ full_name: "octo-org/octo-repo" });
  });

  it("rejects authentication header overrides before making a request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const tools = createGitHubMcpTools({ github: createGitHubClient({ ...options, fetch }) });
    const result = await tools.call("github_rest_request", {
      method: "GET", path: "/user", headers: { Authorization: "Bearer caller-token" },
    });
    expect(result.isError).toBe(true);
    expect(result.content[0]).toMatchObject({ type: "text", text: expect.not.stringContaining("caller-token") });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("executes GraphQL and preserves partial data and errors", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({
      data: { viewer: null },
      errors: [{ message: "Resource not accessible by integration" }],
    }));
    const tools = createGitHubMcpTools({ github: createGitHubClient({ ...options, fetch }) });
    const result = await tools.call("github_graphql_query", {
      query: "query Viewer { viewer { login } }",
    });
    expect(result.structuredContent).toMatchObject({
      data: { viewer: null },
      errors: [{ message: "Resource not accessible by integration" }],
    });
  });

  it("returns bounded binary results as embedded resources", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(new Uint8Array([1, 2, 3]), {
      headers: { "content-type": "application/zip" },
    }));
    const tools = createGitHubMcpTools({ github: createGitHubClient({ ...options, fetch }) });
    const result = await tools.call("github_rest_request", { method: "GET", path: "/archive.zip" });
    expect(result.content[0]).toMatchObject({
      type: "resource",
      resource: { mimeType: "application/zip", blob: "AQID" },
    });
  });

  it("cancels oversized response bodies and recommends HTTP streaming", async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new TextEncoder().encode("0123456789")); },
      cancel() { cancelled = true; },
    });
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(body, {
      headers: { "content-type": "text/plain" },
    }));
    const tools = createGitHubMcpTools({
      github: createGitHubClient({ ...options, fetch }),
      maxOutputBytes: 4,
    });
    const result = await tools.call("github_rest_request", { method: "GET", path: "/large" });
    expect(result.isError).toBe(true);
    expect(result.content[0]).toMatchObject({
      type: "text",
      text: expect.stringContaining("HTTP adapter"),
    });
    expect(cancelled).toBe(true);
  });

  it("cancels oversized binary responses instead of embedding them", async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new Uint8Array([1, 2, 3, 4])); },
      cancel() { cancelled = true; },
    });
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(body, {
      headers: { "content-type": "application/zip" },
    }));
    const tools = createGitHubMcpTools({
      github: createGitHubClient({ ...options, fetch }),
      maxBinaryBytes: 2,
    });
    const result = await tools.call("github_rest_request", { method: "GET", path: "/large.zip" });
    expect(result.isError).toBe(true);
    expect(result.content[0]).toMatchObject({
      type: "text",
      text: expect.stringContaining("HTTP adapter"),
    });
    expect(cancelled).toBe(true);
  });

  it("does not expose credential-bearing transport exception messages", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => {
      throw new Error("request failed with Bearer consumer-token");
    });
    const tools = createGitHubMcpTools({ github: createGitHubClient({ ...options, fetch }) });
    const result = await tools.call("github_rest_request", { method: "GET", path: "/user" });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result)).not.toContain("consumer-token");
    expect(JSON.stringify(result)).not.toContain("request failed");
  });

  it("reports unknown tools and invalid typed input without calling upstream", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const tools = createGitHubMcpTools({ github: createGitHubClient({ ...options, fetch }) });
    expect((await tools.call("github_missing")).isError).toBe(true);
    expect((await tools.call("github_issue_get", { owner: "", repo: "x", issueNumber: 0 })).isError).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("normalizes operation failures without exposing raw exception messages", async () => {
    const github = createGitHubClient(options);
    const tools = createGitHubMcpTools({ github });
    const result = await tools.call("github_issue_get", {
      owner: "octo-org", repo: "octo-repo", issueNumber: 0,
    });
    expect(result.isError).toBe(true);
    expect(result.content[0]).toMatchObject({
      type: "text",
      text: "Tool input failed schema validation",
    });
  });

  it("propagates cancellation and supports a consumer-owned registrar", async () => {
    const github = createGitHubClient(options);
    const calls: { tool: GitHubMcpToolDefinition; handler: (input: Record<string, unknown>, signal?: AbortSignal) => Promise<GitHubMcpToolResult> }[] = [];
    const registrar: GitHubMcpToolRegistrar = {
      registerTool: (tool, handler) => calls.push({ tool, handler }),
    };
    const tools = registerGitHubMcpTools(registrar, { github });
    expect(calls.map(call => call.tool.name)).toEqual(tools.list().map(tool => tool.name));

    const controller = new AbortController();
    controller.abort();
    const cancelled = await calls.find(call => call.tool.name === "github_issue_get")!.handler({}, controller.signal);
    expect(cancelled.isError).toBe(true);
    expect(cancelled.content[0]).toMatchObject({ type: "text", text: "Tool call was cancelled" });
  });
});
