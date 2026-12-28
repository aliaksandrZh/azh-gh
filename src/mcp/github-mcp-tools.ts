import type { GitHubClient } from "../client/github-client.ts";
import type { GitHubJsonSchema } from "../operations/json-schema.ts";

export interface GitHubMcpToolAnnotations {
  readonly readOnlyHint?: boolean;
  readonly destructiveHint?: boolean;
  readonly idempotentHint?: boolean;
  readonly openWorldHint?: boolean;
}

export interface GitHubMcpToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: GitHubJsonSchema;
  readonly annotations?: GitHubMcpToolAnnotations;
}

export type GitHubMcpContent =
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "resource"; readonly resource: {
      readonly uri: string;
      readonly mimeType: string;
      readonly blob: string;
    } };

export interface GitHubMcpToolResult {
  readonly content: readonly GitHubMcpContent[];
  readonly structuredContent?: Record<string, unknown>;
  readonly isError?: boolean;
}

export interface GitHubMcpToolsOptions {
  readonly github: GitHubClient;
  readonly maxOutputBytes?: number;
  readonly maxBinaryBytes?: number;
}

export interface GitHubMcpTools {
  list(): readonly GitHubMcpToolDefinition[];
  call(name: string, input?: Record<string, unknown>, signal?: AbortSignal): Promise<GitHubMcpToolResult>;
}

export interface GitHubMcpToolRegistrar {
  registerTool(
    tool: GitHubMcpToolDefinition,
    handler: (input: Record<string, unknown>, signal?: AbortSignal) => Promise<GitHubMcpToolResult>,
  ): void;
}

const GENERIC_REST_TOOL: GitHubMcpToolDefinition = Object.freeze({
  name: "github_rest_request",
  description: "Call a GitHub REST API endpoint relative to the configured host. Supports GET, HEAD, POST, PUT, PATCH, and DELETE. This generic tool may modify or delete remote resources; use typed tools when available. Do not supply absolute URLs or authentication headers.",
  inputSchema: {
    type: "object",
    properties: {
      method: { type: "string", enum: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"] },
      path: { type: "string", minLength: 1, description: "API-relative path beginning with /." },
      query: { type: "object", additionalProperties: true },
      headers: { type: "object", additionalProperties: { type: "string" } },
      body: { description: "Optional JSON-compatible body or text string." },
    },
    required: ["method", "path"],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
});

const GENERIC_GRAPHQL_TOOL: GitHubMcpToolDefinition = Object.freeze({
  name: "github_graphql_query",
  description: "Execute a GitHub GraphQL query or mutation against the configured endpoint. Returns data and GraphQL errors, including partial data when available.",
  inputSchema: {
    type: "object",
    properties: {
      query: { type: "string", minLength: 1 },
      operationName: { type: "string", minLength: 1 },
      variables: { type: "object", additionalProperties: true },
    },
    required: ["query"],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: false, openWorldHint: true },
});

const DEFAULT_MAX_OUTPUT_BYTES = 512 * 1024;
const DEFAULT_MAX_BINARY_BYTES = 5 * 1024 * 1024;

export function createGitHubMcpTools(options: GitHubMcpToolsOptions): GitHubMcpTools {
  if (typeof options !== "object" || options === null || typeof options.github !== "object" || options.github === null) {
    throw new TypeError("github must be a configured GitHub client");
  }
  const maxOutputBytes = options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES;
  const maxBinaryBytes = options.maxBinaryBytes ?? DEFAULT_MAX_BINARY_BYTES;
  if (!Number.isSafeInteger(maxOutputBytes) || maxOutputBytes < 1) {
    throw new TypeError("maxOutputBytes must be a positive safe integer");
  }
  if (!Number.isSafeInteger(maxBinaryBytes) || maxBinaryBytes < 1) {
    throw new TypeError("maxBinaryBytes must be a positive safe integer");
  }

  const operationTools = options.github.operations.list().map(operation => Object.freeze({
    name: operation.name,
    description: operation.description,
    inputSchema: operation.inputSchema,
    annotations: Object.freeze({
      readOnlyHint: operation.access === "read",
      destructiveHint: operation.access === "destructive",
      idempotentHint: operation.access === "read",
      openWorldHint: false,
    }),
  } satisfies GitHubMcpToolDefinition));
  const definitions = Object.freeze([...operationTools, GENERIC_REST_TOOL, GENERIC_GRAPHQL_TOOL]);
  const byName = new Map(definitions.map(definition => [definition.name, definition] as const));

  return Object.freeze({
    list: () => definitions,
    call: async (name: string, input: Record<string, unknown> = {}, signal?: AbortSignal) => {
      if (signal?.aborted) return toolError("Tool call was cancelled");
      const definition = byName.get(name);
      if (definition === undefined) return toolError("Unknown GitHub tool");
      try {
        if (name === GENERIC_REST_TOOL.name) {
          return await callRest(options.github, input, signal, maxOutputBytes, maxBinaryBytes);
        }
        if (name === GENERIC_GRAPHQL_TOOL.name) {
          return await callGraphQL(options.github, input, signal, maxOutputBytes);
        }
        const value = await options.github.operations.invoke(name, input, signal);
        return await formatResult(value, maxOutputBytes, maxBinaryBytes);
      } catch (error) {
        if (signal?.aborted || (error instanceof Error && error.name === "AbortError")) {
          return toolError("Tool call was cancelled");
        }
        return toolError(normalizeToolError(error));
      }
    },
  });
}

export function registerGitHubMcpTools(
  registrar: GitHubMcpToolRegistrar,
  options: GitHubMcpToolsOptions,
): GitHubMcpTools {
  if (typeof registrar !== "object" || registrar === null || typeof registrar.registerTool !== "function") {
    throw new TypeError("registrar.registerTool must be a function");
  }
  const tools = createGitHubMcpTools(options);
  for (const definition of tools.list()) {
    registrar.registerTool(definition, (input, signal) => tools.call(definition.name, input, signal));
  }
  return tools;
}

async function callRest(
  github: GitHubClient,
  input: Record<string, unknown>,
  signal: AbortSignal | undefined,
  maxOutputBytes: number,
  maxBinaryBytes: number,
): Promise<GitHubMcpToolResult> {
  const method = input.method;
  const path = input.path;
  if (typeof method !== "string" || !["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    return toolError("method must be a supported GitHub REST method");
  }
  if (typeof path !== "string" || path.trim() === "" || !path.startsWith("/")) {
    return toolError("path must be a non-empty API-relative path beginning with /");
  }
  if (input.headers !== undefined && !isStringRecord(input.headers)) {
    return toolError("headers must be an object containing string values");
  }
  if (isRecord(input.headers) && Object.keys(input.headers).some(key =>
    ["authorization", "host", "user-agent", "x-github-api-version"].includes(key.toLowerCase()),
  )) {
    return toolError("Authentication and host-managed headers cannot be overridden");
  }
  if (input.query !== undefined && !isRecord(input.query)) return toolError("query must be an object");
  if (input.body !== undefined && !isRecord(input.body) && typeof input.body !== "string") {
    return toolError("body must be a JSON object or text string");
  }
  if ((method === "GET" || method === "HEAD") && input.body !== undefined) {
    return toolError("GET and HEAD requests cannot include a request body");
  }
  const response = await github.rest.requestRaw({
    method: method as "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE",
    path,
    ...(isRecord(input.query) ? { query: input.query as Record<string, string | number | boolean | readonly (string | number | boolean)[]> } : {}),
    ...(isStringRecord(input.headers) ? { headers: input.headers } : {}),
    ...(input.body === undefined ? {} : { body: isRecord(input.body) ? JSON.stringify(input.body) : input.body }),
    signal,
  });
  return formatResponse(response, maxOutputBytes, maxBinaryBytes, signal);
}

async function callGraphQL(
  github: GitHubClient,
  input: Record<string, unknown>,
  signal: AbortSignal | undefined,
  maxOutputBytes: number,
): Promise<GitHubMcpToolResult> {
  if (typeof input.query !== "string" || input.query.trim() === "") return toolError("query must be a non-empty GraphQL document");
  if (input.operationName !== undefined && (typeof input.operationName !== "string" || input.operationName.trim() === "")) {
    return toolError("operationName must be a non-empty string");
  }
  if (input.variables !== undefined && !isRecord(input.variables)) return toolError("variables must be an object");
  const result = await github.graphql.request({
    query: input.query,
    ...(typeof input.operationName === "string" ? { operationName: input.operationName } : {}),
    ...(isRecord(input.variables) ? { variables: input.variables } : {}),
    signal,
  });
  return formatResult({
    data: result.data,
    ...(result.errors.length === 0 ? {} : { errors: result.errors }),
  }, maxOutputBytes, maxOutputBytes);
}

async function formatResult(value: unknown, maxOutputBytes: number, maxBinaryBytes: number): Promise<GitHubMcpToolResult> {
  if (value instanceof Response) return formatResponse(value, maxOutputBytes, maxBinaryBytes);
  const structured = isRecord(value) ? value : { data: value };
  let json: string;
  try {
    json = JSON.stringify(structured) ?? "null";
  } catch {
    return toolError("Tool result could not be serialized as JSON");
  }
  const size = Buffer.byteLength(json);
  if (size > maxOutputBytes) {
    const summary = {
      truncated: true,
      message: "Tool output exceeded maxOutputBytes. Use pagination or the HTTP API to stream the complete result.",
      outputBytes: size,
      maxOutputBytes,
    };
    return { content: [{ type: "text", text: JSON.stringify(summary) }], structuredContent: summary };
  }
  return { content: [{ type: "text", text: json }], structuredContent: structured };
}

async function formatResponse(
  response: Response,
  maxOutputBytes: number,
  maxBinaryBytes: number,
  signal?: AbortSignal,
): Promise<GitHubMcpToolResult> {
  const contentType = response.headers.get("content-type") ?? "application/octet-stream";
  const textual = contentType.includes("json") || contentType.startsWith("text/") || contentType.includes("xml");
  const limit = textual ? maxOutputBytes : maxBinaryBytes;
  const declaredLength = response.headers.get("content-length");
  if (declaredLength !== null && /^\d+$/.test(declaredLength) && Number(declaredLength) > limit) {
    await response.body?.cancel().catch(() => undefined);
    return toolError("Response exceeds the configured MCP output limit. Use the HTTP adapter to stream this resource.");
  }
  if (response.body === null) return {
    content: [{ type: "text", text: "" }],
    structuredContent: { status: response.status, empty: true },
  };
  const bytes = await readBoundedBody(response, limit, signal);
  if (bytes === null) return toolError("Response exceeds the configured MCP output limit. Use the HTTP adapter to stream this resource.");
  if (bytes.byteLength === 0) return {
    content: [{ type: "text", text: "" }],
    structuredContent: { status: response.status, empty: true },
  };
  if (contentType.includes("json")) {
    try {
      return await formatResult(JSON.parse(new TextDecoder().decode(bytes)) as unknown, maxOutputBytes, maxBinaryBytes);
    } catch {
      return toolError("GitHub returned an invalid JSON response");
    }
  }
  if (textual) return formatResult(new TextDecoder().decode(bytes), maxOutputBytes, maxBinaryBytes);
  const uri = "github://resource/" + crypto.randomUUID();
  return {
    content: [{ type: "resource", resource: {
      uri,
      mimeType: contentType,
      blob: Buffer.from(bytes).toString("base64"),
    } }],
    structuredContent: { uri, mimeType: contentType, size: bytes.byteLength, encoding: "base64" },
  };
}

async function readBoundedBody(response: Response, maxBytes: number, signal?: AbortSignal): Promise<Uint8Array | null> {
  const reader = response.body!.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const abort = () => { void reader.cancel().catch(() => undefined); };
  signal?.addEventListener("abort", abort, { once: true });
  try {
    while (true) {
      if (signal?.aborted) {
        await reader.cancel().catch(() => undefined);
        throw new DOMException("The operation was aborted", "AbortError");
      }
      const { done, value } = await reader.read();
      if (signal?.aborted) {
        await reader.cancel().catch(() => undefined);
        throw new DOMException("The operation was aborted", "AbortError");
      }
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } finally {
    signal?.removeEventListener("abort", abort);
    reader.releaseLock();
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

function normalizeToolError(error: unknown): string {
  if (error instanceof Error) {
    const name = error.name;
    if (name === "GitHubOperationInputError") return "Tool input failed schema validation";
    if (name === "GitHubOperationNotFoundError") return "Unknown GitHub operation";
    if (name === "GitHubAbortError" || name === "GitHubTimeoutError") return "GitHub request was cancelled or timed out";
    if (name === "GitHubRateLimitError") return "GitHub rate limit prevented the request";
    if (name === "GitHubHttpError") return "GitHub returned an HTTP error";
    if (name === "GitHubCredentialError") return "GitHub credentials could not be resolved";
    if (name === "GitHubTransportError" || name === "GitHubResponseError") return "GitHub request could not be completed";
  }
  return "GitHub tool execution failed";
}

function toolError(message: string): GitHubMcpToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every(item => typeof item === "string");
}
