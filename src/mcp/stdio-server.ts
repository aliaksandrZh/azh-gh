import { readFileSync } from "node:fs";
import { StringDecoder } from "node:string_decoder";
import { Readable, Writable } from "node:stream";
import { createGitHubMcpTools } from "./github-mcp-tools.ts";
import type { GitHubClient } from "../client/github-client.ts";

export interface GitHubMcpStdioServerInfo {
  readonly name: string;
  readonly version?: string;
}

export interface GitHubMcpStdioServerOptions {
  readonly github: GitHubClient;
  readonly input?: Readable;
  readonly output?: Writable;
  readonly errorOutput?: Writable;
  readonly maxOutputBytes?: number;
  readonly maxBinaryBytes?: number;
  readonly serverInfo?: GitHubMcpStdioServerInfo;
}

export interface GitHubMcpStdioServer {
  readonly closed: Promise<void>;
}

export const SERVER_NAME = "azh-gh";
const SERVER_VERSION = "0.0.0";

function readServerVersion(): string {
  try {
    const packageUrl = new URL("../../package.json", import.meta.url);
    const packageJson = JSON.parse(readFileSync(packageUrl, "utf8")) as { version?: string };
    return typeof packageJson.version === "string" && packageJson.version !== "" ? packageJson.version : SERVER_VERSION;
  } catch {
    return SERVER_VERSION;
  }
}

function toProtocolResponse(
  id: unknown,
  result: Record<string, unknown>,
): Record<string, unknown> {
  return { jsonrpc: "2.0", id, result };
}

function toProtocolError(id: unknown, code: number, message: string): Record<string, unknown> {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

export function startGitHubMcpStdioServer(options: GitHubMcpStdioServerOptions): GitHubMcpStdioServer {
  if (typeof options !== "object" || options === null || typeof options.github !== "object" || options.github === null) {
    throw new TypeError("github must be a configured GitHub client");
  }

  const input = options.input ?? process.stdin;
  const output = options.output ?? process.stdout;
  const errorOutput = options.errorOutput ?? process.stderr;
  const serverInfo = options.serverInfo ?? { name: SERVER_NAME, version: readServerVersion() };
  const tools = createGitHubMcpTools({
    github: options.github,
    ...(options.maxOutputBytes === undefined ? {} : { maxOutputBytes: options.maxOutputBytes }),
    ...(options.maxBinaryBytes === undefined ? {} : { maxBinaryBytes: options.maxBinaryBytes }),
  });

  let resolveClosed: (() => void) | undefined;
  let rejectClosed: ((error: unknown) => void) | undefined;
  const closed = new Promise<void>((resolve, reject) => {
    resolveClosed = resolve;
    rejectClosed = reject;
  });

  let hasFailed = false;
  const finishClosed = () => {
    if (!hasFailed) resolveClosed?.();
  };
  const failClosed = (error: unknown) => {
    if (hasFailed) return;
    hasFailed = true;
    rejectClosed?.(error instanceof Error ? error : new Error(String(error)));
  };

  const respond = (response: Record<string, unknown> | undefined) => {
    if (response === undefined) return;
    output.write(`${JSON.stringify(response)}\n`);
  };

  function handleMessage(message: Record<string, unknown>): Promise<Record<string, unknown> | undefined> {
    if (typeof message.method !== "string") {
      return Promise.resolve(toProtocolError(message.id ?? null, -32600, "Invalid Request"));
    }
    const { id, method } = message;
    const params = typeof message.params === "object" && message.params !== null
      ? message.params as Record<string, unknown>
      : {};
    switch (method) {
      case "initialize":
        return Promise.resolve(toProtocolResponse(id, {
          ...(typeof params.protocolVersion === "string" ? { protocolVersion: params.protocolVersion } : {}),
          capabilities: { tools: {} },
          serverInfo,
        }));
      case "ping":
        return Promise.resolve(toProtocolResponse(id, {}));
      case "tools/list":
        return Promise.resolve(toProtocolResponse(id, { tools: tools.list() }));
      case "tools/call":
        return handleToolCall(id, params);
      default:
        if (method.startsWith("notifications/")) return Promise.resolve(undefined);
        if (id === undefined || id === null) return Promise.resolve(undefined);
        return Promise.resolve(toProtocolError(id, -32601, `Method not found: ${method}`));
    }
  }

  async function handleToolCall(
    id: unknown,
    params: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    if (typeof params.name !== "string") {
      return toProtocolResponse(id, {
        isError: true,
        content: [{ type: "text", text: "tools/call requires a tool name" }],
      });
    }
    const result = await tools.call(params.name, typeof params.arguments === "object" && params.arguments !== null
      ? params.arguments as Record<string, unknown>
      : {});
    return toProtocolResponse(id, {
      content: result.content,
      ...(result.structuredContent === undefined ? {} : { structuredContent: result.structuredContent }),
      ...(result.isError === true ? { isError: true } : {}),
    });
  }

  let buffer = "";
  let inFlight = 0;
  let stdinEnded = false;
  const settle = () => {
    inFlight -= 1;
    if (stdinEnded && inFlight === 0) finishClosed();
  };

  const decoder = new StringDecoder("utf8");
  input.on("data", (chunk: string | Buffer) => {
    // Decode incrementally: a multi-byte UTF-8 character may straddle chunks.
    buffer += decoder.write(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
    for (;;) {
      const newline = buffer.indexOf("\n");
      if (newline === -1) return;
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line.length === 0) continue;
      let message: Record<string, unknown>;
      try {
        message = JSON.parse(line) as Record<string, unknown>;
      } catch {
        respond(toProtocolError(null, -32700, "Parse error"));
        continue;
      }
      if (message === null || typeof message !== "object") {
        respond(toProtocolError(null, -32600, "Invalid Request"));
        continue;
      }
      inFlight += 1;
      handleMessage(message).then(
        response => {
          respond(response);
          settle();
        },
        error => {
          // A dispatcher failure must still answer the request and drain
          // written responses before closed settles, or one-shot clients
          // lose output — the failure class this server exists to prevent.
          if (message.id !== undefined) respond(toProtocolError(message.id, -32603, "Internal error"));
          errorOutput.write(`${SERVER_NAME}-mcp: handler failed — ${error instanceof Error ? error.message : String(error)}\n`);
          failClosed(error);
          settle();
        },
      );
    }
  });
  input.on("end", () => {
    buffer += decoder.end();
    stdinEnded = true;
    if (inFlight === 0) finishClosed();
  });

  return Object.freeze({ closed });
}
