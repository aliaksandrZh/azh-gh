import { PassThrough } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../client/github-client.ts";
import { appendNdjson, createNdjsonState } from "./ndjson.test-utils.ts";
import { startGitHubMcpStdioServer } from "./stdio-server.ts";
import type { GitHubClient } from "../client/github-client.ts";

const clientOptions = {
  token: "consumer-token",
  endpoints: {
    restBaseUrl: "https://api.example.test/api/v3",
    graphqlUrl: "https://api.example.test/api/graphql",
    webBaseUrl: "https://example.test",
  },
  retry: false as const,
};

interface Session {
  server: ReturnType<typeof startGitHubMcpStdioServer>;
  input: PassThrough;
  output: PassThrough;
  stderr: PassThrough;
  send(line: string): void;
  end(): void;
  readResponses(count: number): Promise<Record<string, unknown>[]>;
  readStderr(): Promise<string>;
}

function startSession(github: GitHubClient, serverInfo?: { name: string; version: string }): Session {
  const input = new PassThrough();
  const output = new PassThrough();
  const stderr = new PassThrough();
  const server = startGitHubMcpStdioServer({
    github,
    input,
    output,
    errorOutput: stderr,
    ...(serverInfo === undefined ? {} : { serverInfo }),
  });

  const ndjson = createNdjsonState();
  const pending: Array<() => void> = [];
  const notifyReader = () => {
    const next = pending.shift();
    if (next !== undefined) next();
  };
  output.on("data", chunk => {
    appendNdjson(ndjson, chunk);
    notifyReader();
  });
  const stderrChunks: string[] = [];
  stderr.on("data", chunk => stderrChunks.push(chunk));

  const readResponses = (count: number): Promise<Record<string, unknown>[]> =>
    new Promise(resolve => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve(ndjson.responses.splice(0, count));
      };
      const check = () => {
        if (ndjson.responses.length >= count) {
          finish();
          return;
        }
        pending.push(check);
      };
      check();
      // After the server has closed, no further responses can arrive.
      void server.closed.finally(() => {
        const index = pending.indexOf(check);
        if (index !== -1) pending.splice(index, 1);
        finish();
      });
    });

  return {
    server,
    input,
    output,
    stderr,
    send: line => {
      input.write(`${line}\n`);
      setImmediate(notifyReader);
    },
    end: () => {
      input.end();
      setImmediate(notifyReader);
    },
    readResponses,
    readStderr: async () => {
      await new Promise(resolve => setImmediate(resolve));
      return stderrChunks.join("");
    },
  };
}

describe("GitHub MCP stdio server", () => {
  it("answers initialize by echoing the client protocol version", async () => {
    const session = startSession(createGitHubClient(clientOptions), { name: "azh-gh", version: "9.9.9" });
    session.send(JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test-client", version: "1.0.0" } },
    }));
    const [response] = await session.readResponses(1);

    expect(response).toEqual({
      jsonrpc: "2.0",
      id: 1,
      result: {
        protocolVersion: "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "azh-gh", version: "9.9.9" },
      },
    });
  });

  it("answers ping with an empty result", async () => {
    const session = startSession(createGitHubClient(clientOptions));
    session.send(JSON.stringify({ jsonrpc: "2.0", id: "ping-1", method: "ping" }));
    const [response] = await session.readResponses(1);

    expect(response).toEqual({ jsonrpc: "2.0", id: "ping-1", result: {} });
  });

  it("lists every tool with name, description, schema, and annotations", async () => {
    const github = createGitHubClient(clientOptions);
    const session = startSession(github);
    session.send(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }));
    const [response] = await session.readResponses(1);
    const result = (response?.result ?? {}) as { tools?: Record<string, unknown>[] };
    const tools = result.tools ?? [];

    expect(tools).toHaveLength(github.operations.list().length + 2);
    const byName = new Map(tools.map(tool => [tool.name, tool]));
    expect(byName.get("github_issue_get")).toMatchObject({
      description: expect.any(String),
      inputSchema: expect.objectContaining({ type: "object" }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    });
    expect(byName.get("github_rest_request")).toMatchObject({ annotations: { openWorldHint: true } });
    expect(byName.get("github_graphql_query")).toMatchObject({ annotations: { openWorldHint: true } });
  });

  it("executes tools/call against the canonical registry", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({
      id: 11, number: 11, title: "stdio issue", state: "open",
    }));
    const session = startSession(createGitHubClient({ ...clientOptions, fetch }));
    session.send(JSON.stringify({
      jsonrpc: "2.0", id: 3, method: "tools/call",
      params: { name: "github_issue_get", arguments: { owner: "octo-org", repo: "octo-repo", issueNumber: 11 } },
    }));
    const [response] = await session.readResponses(1);

    expect(response).toEqual({
      jsonrpc: "2.0",
      id: 3,
      result: {
        content: [{ type: "text", text: JSON.stringify({ id: 11, number: 11, title: "stdio issue", state: "open" }) }],
        structuredContent: { id: 11, number: 11, title: "stdio issue", state: "open" },
      },
    });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("reports tool errors through isError instead of protocol errors", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const session = startSession(createGitHubClient({ ...clientOptions, fetch }));
    session.send(JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "github_unknown_tool" } }));
    const [response] = await session.readResponses(1);
    const result = (response?.result ?? {}) as { isError?: boolean; content?: { text?: string }[] };

    expect(response?.error).toBeUndefined();
    expect(result.isError).toBe(true);
    expect(result.content?.[0]).toMatchObject({ type: "text", text: "Unknown GitHub tool" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reports unknown request methods as -32601", async () => {
    const session = startSession(createGitHubClient(clientOptions));
    session.send(JSON.stringify({ jsonrpc: "2.0", id: 5, method: "resources/list" }));
    const [response] = await session.readResponses(1);

    expect(response).toEqual({
      jsonrpc: "2.0",
      id: 5,
      error: { code: -32601, message: "Method not found: resources/list" },
    });
  });

  it("reports malformed lines as -32700 with a null id", async () => {
    const session = startSession(createGitHubClient(clientOptions));
    session.send("{not json");
    const [response] = await session.readResponses(1);

    expect(response).toEqual({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
  });

  it("reports messages without a method as -32600", async () => {
    const session = startSession(createGitHubClient(clientOptions));
    session.send(JSON.stringify({ jsonrpc: "2.0", id: 6, params: {} }));
    const [response] = await session.readResponses(1);

    expect(response).toEqual({ jsonrpc: "2.0", id: 6, error: { code: -32600, message: "Invalid Request" } });
  });

  it("stays silent for notifications and requests without an id", async () => {
    const session = startSession(createGitHubClient(clientOptions));
    session.send(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }));
    session.send(JSON.stringify({ jsonrpc: "2.0", method: "resources/list" }));
    session.send(JSON.stringify({ jsonrpc: "2.0", id: 7, method: "ping" }));
    const [response] = await session.readResponses(1);

    expect(response).toEqual({ jsonrpc: "2.0", id: 7, result: {} });
    session.end();
    expect(await session.readResponses(1)).toEqual([]);
  });

  it("answers tools/call without a tool name as a tool error", async () => {
    const session = startSession(createGitHubClient(clientOptions));
    session.send(JSON.stringify({ jsonrpc: "2.0", id: 8, method: "tools/call", params: {} }));
    const [response] = await session.readResponses(1);
    const result = (response?.result ?? {}) as { isError?: boolean };

    expect(response?.error).toBeUndefined();
    expect(result.isError).toBe(true);
  });

  it("reassembles lines split mid multi-byte character across chunks", async () => {
    const session = startSession(createGitHubClient(clientOptions));
    const first = JSON.stringify({
      jsonrpc: "2.0", id: 11, method: "tools/call",
      params: { name: "github_issue_get", arguments: { owner: "o", repo: "r", issueNumber: 1, labels: ["café"] } },
    });
    // café is 5 bytes; split inside the é sequence (0xC3 | 0xA9).
    const splitAt = first.indexOf("ca") + 2;
    session.input.write(first.slice(0, splitAt));
    session.input.write(`${first.slice(splitAt)}\n`);
    session.input.write(`${JSON.stringify({ jsonrpc: "2.0", id: 12, method: "ping" })}\n`);
    const responses = await session.readResponses(2);
    const byId = new Map(responses.map(response => [response.id, response]));

    expect(byId.get(11)).toMatchObject({ id: 11, result: { isError: true } });
    expect(byId.get(12)).toEqual({ jsonrpc: "2.0", id: 12, result: {} });
  });

  it("drains an in-flight tools/call after stdin ends and then closes", async () => {
    let release: ((response: Response) => void) | undefined;
    const fetch = vi.fn<typeof globalThis.fetch>(
      () => new Promise<Response>(resolve => { release = resolve; }),
    );
    const session = startSession(createGitHubClient({ ...clientOptions, fetch }));
    session.send(JSON.stringify({
      jsonrpc: "2.0", id: 9, method: "tools/call",
      params: { name: "github_issue_get", arguments: { owner: "o", repo: "r", issueNumber: 1 } },
    }));
    session.end();

    let closedSettled = false;
    void session.server.closed.finally(() => { closedSettled = true; });
    await new Promise(resolve => setImmediate(resolve));
    expect(closedSettled).toBe(false);

    release?.(Response.json({ number: 1 }));
    await session.server.closed;
    const [response] = await session.readResponses(1);
    expect(response).toMatchObject({ id: 9, result: { structuredContent: { number: 1 } } });
    expect(closedSettled).toBe(true);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("answers concurrent calls independently even when the first is slow", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      await new Promise(resolve => setTimeout(resolve, 20));
      return Response.json({ ok: true });
    });
    const session = startSession(createGitHubClient({ ...clientOptions, fetch }));
    session.send(JSON.stringify({
      jsonrpc: "2.0", id: "slow", method: "tools/call",
      params: { name: "github_rest_request", arguments: { method: "GET", path: "/slow" } },
    }));
    session.send(JSON.stringify({ jsonrpc: "2.0", id: "fast", method: "ping" }));
    const responses = await session.readResponses(2);
    const byId = new Map(responses.map(response => [response.id, response]));

    expect(byId.get("fast")).toEqual({ jsonrpc: "2.0", id: "fast", result: {} });
    expect(byId.get("slow")).toMatchObject({ id: "slow", result: { structuredContent: { ok: true } } });
  });

});
