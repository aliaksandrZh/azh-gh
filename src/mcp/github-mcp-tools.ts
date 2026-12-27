import type { GitHubClient } from "../client/github-api-types.ts";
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
  | {
      readonly type: "resource";
      readonly resource: {
        readonly uri: string;
        readonly mimeType: string;
        readonly blob: string;
      };
    };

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
  call(
    name: string,
    input?: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<GitHubMcpToolResult>;
}

export interface GitHubMcpToolRegistrar {
  registerTool(
    tool: GitHubMcpToolDefinition,
    handler: (
      input: Record<string, unknown>,
      signal?: AbortSignal,
    ) => Promise<GitHubMcpToolResult>,
  ): void;
}

const GENERIC_REST_TOOL: GitHubMcpToolDefinition = {
  name: "github_rest_request",
  description: "Call any GitHub REST API endpoint relative to the configured host. This tool can mutate or delete remote resources; use GET/HEAD for read-only access. Supports GET, HEAD, POST, PUT, PATCH, and DELETE. Do not include an absolute URL or authentication headers.",
  inputSchema: {
    type: "object",
    properties: {
      method: {
        type: "string",
        enum: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
        description: "GitHub REST HTTP method.",
      },
      path: {
        type: "string",
        description: "GitHub REST API path relative to the configured API base URL, beginning with /.",
      },
      query: {
        type: "object",
        description: "Query parameter map.",
        additionalProperties: true,
      },
      headers: {
        type: "object",
        description: "Optional non-authentication request headers such as Accept or If-None-Match.",
        additionalProperties: true,
      },
      body: {
        description: "Optional JSON, text, or Base64 body. For binary request bodies, encode bytes as Base64 and set an appropriate content type.",
      },
    },
    required: ["method", "path"],
    additionalProperties: false,
  },
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
    openWorldHint: true,
  },
};

const GENERIC_GRAPHQL_TOOL: GitHubMcpToolDefinition = {
  name: "github_graphql_query",
  description: "Execute a GitHub GraphQL query or mutation against the configured GraphQL endpoint. Returns data and GraphQL errors, including partial data when available.",
  inputSchema: {
    type: "object",
    properties: {
      query: { type: "string", description: "GraphQL query or mutation document." },
      operationName: { type: "string", description: "Optional GraphQL operation name." },
      variables: {
        type: "object",
        description: "GraphQL variables object.",
        additionalProperties: true,
      },
    },
    required: ["query"],
    additionalProperties: false,
  },
  annotations: {
    readOnlyHint: false,
    openWorldHint: true,
  },
};

export function createGitHubMcpTools(
  options: GitHubMcpToolsOptions,
): GitHubMcpTools {
  const maxOutputBytes = options.maxOutputBytes ?? 512 * 1024;
  const maxBinaryBytes = options.maxBinaryBytes ?? 5 * 1024 * 1024;
  if (!Number.isSafeInteger(maxOutputBytes) || maxOutputBytes < 1) {
    throw new TypeError("maxOutputBytes must be a positive safe integer");
  }
  if (!Number.isSafeInteger(maxBinaryBytes) || maxBinaryBytes < 1) {
    throw new TypeError("maxBinaryBytes must be a positive safe integer");
  }

  const operationTools = options.github.operations.list().map(operation => ({
    name: operation.name,
    description: `${operation.description} Access: ${operation.access}. Domain: ${operation.domain}.`,
    inputSchema: operation.inputSchema,
    annotations: {
      readOnlyHint: operation.access === "read",
      destructiveHint: operation.access === "destructive",
      idempotentHint: operation.access === "read",
      openWorldHint: false,
    },
  } satisfies GitHubMcpToolDefinition));

  const definitions = [
    ...operationTools,
    GENERIC_REST_TOOL,
    GENERIC_GRAPHQL_TOOL,
  ];

  const definitionsByName = new Map(
    definitions.map(definition => [definition.name, definition] as const),
  );

  return {
    list: () => definitions,
    call: async (name, input = {}, signal) => {
      const definition = definitionsByName.get(name);
      if (definition === undefined) {
        return toolError(`Unknown GitHub tool: ${name}`);
      }

      try {
        if (name === GENERIC_REST_TOOL.name) {
          return await callRest(options.github, input, signal, maxOutputBytes, maxBinaryBytes);
        }
        if (name === GENERIC_GRAPHQL_TOOL.name) {
          return await callGraphQL(options.github, input, signal, maxOutputBytes);
        }
        const result = await options.github.operations.invoke(name, input, signal);
        return formatResult(name, result, maxOutputBytes, maxBinaryBytes);
      } catch (error) {
        return toolError(error instanceof Error ? error.message : "GitHub tool execution failed");
      }
    },
  };
}

export function registerGitHubMcpTools(
  registrar: GitHubMcpToolRegistrar,
  options: GitHubMcpToolsOptions,
): GitHubMcpTools {
  const tools = createGitHubMcpTools(options);
  for (const definition of tools.list()) {
    registrar.registerTool(
      definition,
      (input, signal) => tools.call(definition.name, input, signal),
    );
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
  if (
    typeof method !== "string" ||
    !["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"].includes(method)
  ) {
    return toolError("method must be a supported GitHub REST method");
  }
  if (typeof path !== "string" || path.trim() === "") {
    return toolError("path must be a non-empty GitHub REST API path");
  }

  let body: BodyInit | undefined;
  if (input.body !== undefined) {
    if (typeof input.body === "string") {
      body = input.body;
    } else if (isRecord(input.body)) {
      body = JSON.stringify(input.body);
    } else {
      return toolError("body must be a JSON object or text string");
    }
  }
  if ((method === "GET" || method === "HEAD") && body !== undefined) {
    return toolError("GET and HEAD requests cannot include a request body");
  }

  const response = await github.rest.requestRaw({
    method: method as "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE",
    path,
    ...(isRecord(input.query)
      ? { query: input.query as Record<string, string | number | boolean> }
      : {}),
    ...(isStringRecord(input.headers) ? { headers: input.headers } : {}),
    ...(body === undefined ? {} : { body }),
    signal,
  });
  return formatResponse("github_rest_request", response, maxOutputBytes, maxBinaryBytes);
}

async function callGraphQL(
  github: GitHubClient,
  input: Record<string, unknown>,
  signal: AbortSignal | undefined,
  maxOutputBytes: number,
): Promise<GitHubMcpToolResult> {
  if (typeof input.query !== "string" || input.query.trim() === "") {
    return toolError("query must be a non-empty GraphQL document");
  }
  const result = await github.graphql.request({
    query: input.query,
    ...(typeof input.operationName === "string" ? { operationName: input.operationName } : {}),
    ...(isRecord(input.variables) ? { variables: input.variables } : {}),
    signal,
  });
  return formatResult(
    "github_graphql_query",
    {
      data: result.data,
      ...(result.errors.length === 0 ? {} : { errors: result.errors }),
    },
    maxOutputBytes,
    maxOutputBytes,
  );
}

async function formatResult(
  name: string,
  value: unknown,
  maxOutputBytes: number,
  maxBinaryBytes: number,
): Promise<GitHubMcpToolResult> {
  if (value instanceof Response) {
    return formatResponse(name, value, maxOutputBytes, maxBinaryBytes);
  }
  const structured = toStructuredContent(value);
  const json = JSON.stringify(structured) ?? "null";
  if (Buffer.byteLength(json) > maxOutputBytes) {
    const summary = {
      truncated: true,
      message: "Tool output exceeded maxOutputBytes. Use pagination or the HTTP API for the complete result.",
      outputBytes: Buffer.byteLength(json),
      maxOutputBytes,
    };
    return {
      content: [{ type: "text", text: JSON.stringify(summary) }],
      structuredContent: summary,
    };
  }
  return {
    content: [{ type: "text", text: json }],
    structuredContent: structured,
  };
}

async function formatResponse(
  name: string,
  response: Response,
  maxOutputBytes: number,
  maxBinaryBytes: number,
): Promise<GitHubMcpToolResult> {
  const contentType = response.headers.get("content-type") ?? "application/octet-stream";
  const declaredLength = Number(response.headers.get("content-length"));
  const limit = contentType.includes("json") || contentType.startsWith("text/")
    ? maxOutputBytes
    : maxBinaryBytes;

  if (response.body === null) {
    return {
      content: [{ type: "text", text: "" }],
      structuredContent: { status: response.status, empty: true },
    };
  }

  if (Number.isFinite(declaredLength) && declaredLength > limit) {
    await response.body.cancel().catch(() => undefined);
    return toolError(
      `Download exceeds the MCP output limit (${limit} bytes). Use the HTTP API to stream this resource.`,
    );
  }

  const bytes = await readBoundedBody(response, limit);
  if (bytes === null) {
    return toolError(
      `Download exceeds the MCP output limit (${limit} bytes). Use the HTTP API to stream this resource.`,
    );
  }

  if (bytes.byteLength === 0) {
    return {
      content: [{ type: "text", text: "" }],
      structuredContent: { status: response.status, empty: true },
    };
  }

  if (contentType.includes("json")) {
    try {
      const parsed = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
      return formatResult(name, parsed, maxOutputBytes, maxBinaryBytes);
    } catch {
      return toolError("GitHub returned an invalid JSON response");
    }
  }

  if (contentType.startsWith("text/") || contentType.includes("xml")) {
    return formatResult(name, new TextDecoder().decode(bytes), maxOutputBytes, maxBinaryBytes);
  }

  const resourceUri = `github://download/${encodeURIComponent(name)}`;
  return {
    content: [{
      type: "resource",
      resource: {
        uri: resourceUri,
        mimeType: contentType,
        blob: Buffer.from(bytes).toString("base64"),
      },
    }],
    structuredContent: {
      uri: resourceUri,
      mimeType: contentType,
      size: bytes.byteLength,
      encoding: "base64",
    },
  };
}

async function readBoundedBody(
  response: Response,
  maxBytes: number,
): Promise<Uint8Array | null> {
  if (response.body === null) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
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

function toStructuredContent(value: unknown): Record<string, unknown> {
  if (isRecord(value)) return value;
  return { data: value };
}

function toolError(message: string): GitHubMcpToolResult {
  return {
    content: [{ type: "text", text: message }],
    isError: true,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every(item => typeof item === "string");
}
