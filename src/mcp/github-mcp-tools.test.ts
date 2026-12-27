import { afterEach, describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../client/github.client.ts";
import {
  createGitHubMcpTools,
  registerGitHubMcpTools,
} from "./github-mcp-tools.ts";
import type {
  GitHubMcpToolDefinition,
  GitHubMcpToolRegistrar,
  GitHubMcpToolResult,
} from "./github-mcp-tools.ts";

const options = {
  token: "consumer-token",
  endpoints: {
    restBaseUrl: "https://api.example.test/api/v3",
    graphqlUrl: "https://api.example.test/api/graphql",
    webBaseUrl: "https://example.test",
  },
  retry: false as const,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub MCP tools", () => {
  it("registers every operation and both generic API tools", () => {
    const github = createGitHubClient(options);
    const tools = createGitHubMcpTools({ github });
    const names = tools.list().map(tool => tool.name);

    for (const operation of github.operations.list()) {
      expect(names).toContain(operation.name);
    }
    expect(names).toContain("github_rest_request");
    expect(names).toContain("github_graphql_query");
    expect(new Set(names).size).toBe(names.length);
  });

  it("invokes a typed operation using the shared operation registry", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        id: 11,
        number: 11,
        title: "MCP issue",
        state: "open",
        html_url: "https://example.test/issues/11",
      }),
    );
    const github = createGitHubClient({ ...options, fetch });
    const tools = createGitHubMcpTools({ github });

    const result = await tools.call("github_issue_get", {
      owner: "octo-org",
      repo: "octo-repo",
      issueNumber: 11,
    });

    expect(result.isError).toBeUndefined();
    expect(result.structuredContent).toMatchObject({
      number: 11,
      title: "MCP issue",
    });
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
    const github = createGitHubClient({ ...options, fetch });
    const tools = createGitHubMcpTools({ github });

    const result = await tools.call("github_rest_request", {
      method: "GET",
      path: "/repos/octo-org/octo-repo",
      query: { type: "private" },
    });

    expect(result.structuredContent).toMatchObject({
      full_name: "octo-org/octo-repo",
    });
  });

  it("executes generic GraphQL queries and returns structured data", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: { login: string };
      };
      expect(payload.operationName).toBe("Viewer");
      expect(payload.variables.login).toBe("octocat");
      return Response.json({ data: { viewer: { login: "octocat" } } });
    });
    const github = createGitHubClient({ ...options, fetch });
    const tools = createGitHubMcpTools({ github });

    const result = await tools.call("github_graphql_query", {
      query: "query Viewer($login: String!) { viewer { login } }",
      operationName: "Viewer",
      variables: { login: "octocat" },
    });

    expect(result.structuredContent).toMatchObject({
      data: { viewer: { login: "octocat" } },
    });
  });

  it("returns binary download results as an MCP resource", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer consumer-token");
      return new Response(new Uint8Array([1, 2, 3]), {
        headers: { "content-type": "application/zip" },
      });
    });
    const github = createGitHubClient({ ...options, fetch });
    const tools = createGitHubMcpTools({ github });

    const result = await tools.call("github_actions_download_artifact", {
      owner: "octo-org",
      repo: "octo-repo",
      artifactId: 55,
    });

    expect(result.isError).toBeUndefined();
    expect(result.content[0]).toMatchObject({
      type: "resource",
      resource: {
        mimeType: "application/zip",
        blob: "AQID",
      },
    });
  });

  it("does not buffer MCP output beyond the configured limit", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      new Response("01234567890123456789", {
        headers: { "content-type": "text/plain" },
      }),
    );
    const github = createGitHubClient({ ...options, fetch });
    const tools = createGitHubMcpTools({
      github,
      maxOutputBytes: 8,
    });

    const result = await tools.call("github_rest_request", {
      method: "GET",
      path: "/large-text",
    });

    expect(result.isError).toBe(true);
    const output = result.content[0];
    expect(output?.type).toBe("text");
    if (output?.type === "text") {
      expect(output.text).toContain("output limit");
    }
  });

  it("returns a tool error for unknown tool names and invalid inputs", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });
    const tools = createGitHubMcpTools({ github });

    const missing = await tools.call("github_does_not_exist");
    const invalid = await tools.call("github_issue_get", {
      owner: "octo-org",
      repo: "octo-repo",
      issueNumber: 0,
    });

    expect(missing.isError).toBe(true);
    expect(invalid.isError).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("registers the tool catalog with a consumer-owned MCP server adapter", () => {
    const github = createGitHubClient(options);
    const calls: {
      tool: GitHubMcpToolDefinition;
      handler: (
        input: Record<string, unknown>,
        signal?: AbortSignal,
      ) => Promise<GitHubMcpToolResult>;
    }[] = [];
    const registrar: GitHubMcpToolRegistrar = {
      registerTool: (tool, handler) => calls.push({ tool, handler }),
    };

    const tools = registerGitHubMcpTools(registrar, { github });

    expect(calls.map(call => call.tool.name)).toEqual(
      tools.list().map(tool => tool.name),
    );
  });

  it("exposes read/write/destructive intent through MCP annotations", () => {
    const github = createGitHubClient(options);
    const tools = createGitHubMcpTools({ github });
    const byName = new Map(tools.list().map(tool => [tool.name, tool]));

    expect(byName.get("github_issue_get")?.annotations?.readOnlyHint).toBe(true);
    expect(byName.get("github_issue_delete")?.annotations?.destructiveHint).toBe(true);
    expect(byName.get("github_issue_create")?.annotations?.readOnlyHint).toBe(false);
  });
});
