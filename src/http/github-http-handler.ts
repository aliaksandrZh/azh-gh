import { Readable } from "node:stream";
import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";
import type { GitHubClient } from "../client/github-api-types.ts";
import {
  GitHubAbortError,
  GitHubGraphQLExecutionError,
  GitHubTimeoutError,
} from "../client/github-errors.ts";
import {
  GitHubOperationInputError,
  GitHubOperationNotFoundError,
} from "../operations/operation-errors.ts";

export interface GitHubHttpHandlerOptions {
  readonly github: GitHubClient;
  readonly basePath?: string;
  readonly maxBodyBytes?: number;
}

const DEFAULT_BASE_PATH = "/v1";
const DEFAULT_MAX_BODY_BYTES = 10 * 1024 * 1024;

const REQUEST_HEADER_ALLOWLIST = new Set([
  "accept",
  "content-type",
  "if-match",
  "if-modified-since",
  "if-none-match",
  "range",
]);

const RESPONSE_HEADER_ALLOWLIST = new Set([
  "accept-ranges",
  "cache-control",
  "content-disposition",
  "content-length",
  "content-range",
  "content-type",
  "etag",
  "last-modified",
  "link",
  "retry-after",
  "x-github-request-id",
  "x-ratelimit-limit",
  "x-ratelimit-remaining",
  "x-ratelimit-reset",
  "x-ratelimit-resource",
  "x-ratelimit-used",
]);

export function createGitHubHttpHandler(
  options: GitHubHttpHandlerOptions,
): RequestListener {
  const basePath = normalizeBasePath(options.basePath ?? DEFAULT_BASE_PATH);
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
  if (!Number.isSafeInteger(maxBodyBytes) || maxBodyBytes < 1) {
    throw new TypeError("maxBodyBytes must be a positive safe integer");
  }

  return (request, response) => {
    const controller = new AbortController();
    request.once("aborted", () => controller.abort());
    response.once("close", () => {
      if (!response.writableEnded) controller.abort();
    });

    void handleRequest(
      options.github,
      basePath,
      maxBodyBytes,
      request,
      response,
      controller.signal,
    ).catch(error => {
      if (response.headersSent || response.destroyed) {
        response.destroy(error instanceof Error ? error : undefined);
        return;
      }
      sendError(response, error);
    });
  };
}

async function handleRequest(
  github: GitHubClient,
  basePath: string,
  maxBodyBytes: number,
  request: IncomingMessage,
  response: ServerResponse,
  signal: AbortSignal,
): Promise<void> {
  const method = request.method ?? "GET";
  let url: URL;
  try {
    url = new URL(request.url ?? "/", "http://localhost");
  } catch {
    sendJson(response, 400, { error: { code: "invalid_url", message: "Invalid request URL" } });
    return;
  }

  if (url.pathname === `${basePath}/health` && method === "GET") {
    sendJson(response, 200, { status: "ok" });
    return;
  }

  if (url.pathname === `${basePath}/operations` && method === "GET") {
    sendJson(response, 200, { operations: github.operations.list() });
    return;
  }

  const operationPath = `${basePath}/operations/`;
  if (url.pathname.startsWith(operationPath)) {
    const name = decodeURIComponent(url.pathname.slice(operationPath.length));
    if (name === "" || name.includes("/")) {
      sendJson(response, 404, { error: { code: "operation_not_found", message: "Operation was not found" } });
      return;
    }
    if (method === "GET") {
      const operation = github.operations.get(name);
      if (operation === undefined) {
        sendJson(response, 404, { error: { code: "operation_not_found", message: `Unknown operation: ${name}` } });
        return;
      }
      sendJson(response, 200, { operation });
      return;
    }
    if (method === "POST") {
      const input = await readJsonBody(request, maxBodyBytes);
      const result = await github.operations.invoke(name, input, signal);
      await sendOperationResult(response, result);
      return;
    }
    sendJson(response, 405, { error: { code: "method_not_allowed", message: "Use GET or POST for operation routes" } });
    return;
  }

  const graphqlPath = `${basePath}/github/graphql`;
  if (url.pathname === graphqlPath) {
    if (method !== "POST") {
      sendJson(response, 405, { error: { code: "method_not_allowed", message: "GraphQL endpoint requires POST" } });
      return;
    }
    const input = await readJsonBody(request, maxBodyBytes) as {
      readonly query?: unknown;
      readonly operationName?: unknown;
      readonly variables?: unknown;
    };
    if (typeof input.query !== "string" || input.query.trim() === "") {
      sendJson(response, 400, { error: { code: "invalid_graphql_request", message: "A non-empty GraphQL query is required" } });
      return;
    }
    const result = await github.graphql.request({
      query: input.query,
      ...(typeof input.operationName === "string" ? { operationName: input.operationName } : {}),
      ...(isRecord(input.variables) ? { variables: input.variables } : {}),
      signal,
    });
    sendJson(response, 200, {
      data: result.data,
      ...(result.errors.length === 0 ? {} : { errors: result.errors }),
    });
    return;
  }

  const restPrefix = `${basePath}/github/rest/`;
  if (url.pathname.startsWith(restPrefix)) {
    if (!isRestMethod(method)) {
      sendJson(response, 405, { error: { code: "method_not_allowed", message: "Unsupported GitHub REST method" } });
      return;
    }

    const rawPath = url.pathname.slice(restPrefix.length);
    if (rawPath === "") {
      sendJson(response, 400, { error: { code: "invalid_rest_path", message: "A GitHub REST path is required" } });
      return;
    }

    const query: Record<string, string> = {};
    for (const [key, value] of url.searchParams) {
      query[key] = query[key] === undefined ? value : `${query[key]},${value}`;
    }

    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries(request.headers)) {
      const normalizedName = name.toLowerCase();
      if (
        REQUEST_HEADER_ALLOWLIST.has(normalizedName) &&
        typeof value === "string"
      ) {
        headers[normalizedName] = value;
      }
    }

    const body = method === "GET" || method === "HEAD"
      ? undefined
      : await readBody(request, maxBodyBytes);

    const upstream = await github.rest.requestRaw({
      method,
      path: `/${rawPath}`,
      query,
      headers,
      ...(body === undefined ? {} : { body: new Uint8Array(body) }),
      signal,
    });
    await sendFetchResponse(response, upstream);
    return;
  }

  if (method !== "GET" && method !== "HEAD") {
    sendJson(response, 404, { error: { code: "not_found", message: "Route was not found" } });
    return;
  }
  sendJson(response, 404, { error: { code: "not_found", message: "Route was not found" } });
}

async function readJsonBody(
  request: IncomingMessage,
  maxBodyBytes: number,
): Promise<unknown> {
  const body = await readBody(request, maxBodyBytes);
  if (body === undefined || body.byteLength === 0) return {};
  try {
    return JSON.parse(Buffer.from(body).toString("utf8")) as unknown;
  } catch {
    throw new GitHubHttpInputError(400, "invalid_json", "Request body must contain valid JSON");
  }
}

async function readBody(
  request: IncomingMessage,
  maxBodyBytes: number,
): Promise<Uint8Array | undefined> {
  const contentLength = Number(request.headers["content-length"]);
  if (Number.isFinite(contentLength) && contentLength > maxBodyBytes) {
    throw new GitHubHttpInputError(413, "body_too_large", "Request body exceeds the configured size limit");
  }

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.byteLength;
    if (size > maxBodyBytes) {
      throw new GitHubHttpInputError(413, "body_too_large", "Request body exceeds the configured size limit");
    }
    chunks.push(buffer);
  }
  if (size === 0) return undefined;
  return Buffer.concat(chunks);
}

async function sendOperationResult(
  response: ServerResponse,
  result: unknown,
): Promise<void> {
  if (result instanceof Response) {
    await sendFetchResponse(response, result);
    return;
  }
  sendJson(response, 200, { data: result });
}

async function sendFetchResponse(
  response: ServerResponse,
  upstream: Response,
): Promise<void> {
  response.statusCode = upstream.status;
  for (const [name, value] of upstream.headers) {
    if (RESPONSE_HEADER_ALLOWLIST.has(name.toLowerCase())) {
      response.setHeader(name, value);
    }
  }

  if (upstream.body === null) {
    response.end();
    return;
  }

  const stream = Readable.fromWeb(upstream.body as import("node:stream/web").ReadableStream<Uint8Array>);
  stream.once("error", error => response.destroy(error));
  response.once("close", () => {
    if (!response.writableEnded) stream.destroy();
  });
  stream.pipe(response);
}

function sendJson(
  response: ServerResponse,
  statusCode: number,
  value: unknown,
): void {
  const body = Buffer.from(JSON.stringify(value));
  response.statusCode = statusCode;
  response.setHeader("content-type", "application/json; charset=utf-8");
  response.setHeader("content-length", body.byteLength);
  response.end(body);
}

function sendError(response: ServerResponse, error: unknown): void {
  const normalized = normalizeHttpError(error);
  sendJson(response, normalized.status, {
    error: {
      code: normalized.code,
      message: normalized.message,
      ...(normalized.details === undefined ? {} : { details: normalized.details }),
    },
  });
}

function normalizeHttpError(error: unknown): {
  readonly status: number;
  readonly code: string;
  readonly message: string;
  readonly details?: unknown;
} {
  if (error instanceof GitHubHttpInputError) {
    return { status: error.status, code: error.code, message: error.message };
  }
  if (error instanceof GitHubOperationInputError) {
    return {
      status: 400,
      code: "invalid_operation_input",
      message: error.message,
      details: error.issues,
    };
  }
  if (error instanceof GitHubOperationNotFoundError) {
    return { status: 404, code: "operation_not_found", message: error.message };
  }
  if (error instanceof GitHubTimeoutError) {
    return { status: 504, code: "github_timeout", message: error.message };
  }
  if (error instanceof GitHubAbortError) {
    return { status: 499, code: "request_aborted", message: error.message };
  }
  if (error instanceof GitHubGraphQLExecutionError) {
    return {
      status: 502,
      code: "github_graphql_error",
      message: error.message,
      details: error.errors,
    };
  }

  const candidate = isRecord(error) ? error : {};
  const status = typeof candidate.status === "number" &&
    candidate.status >= 400 && candidate.status <= 599
    ? candidate.status
    : 502;
  const message = error instanceof Error ? error.message : "GitHub request failed";
  return { status, code: "github_request_failed", message };
}

function normalizeBasePath(path: string): string {
  if (!path.startsWith("/") || path.includes("?") || path.includes("#") || path.includes("..")) {
    throw new TypeError("basePath must be an absolute URL path without query, hash, or traversal segments");
  }
  const normalized = path.replace(/\/+$/, "");
  return normalized === "" ? "/" : normalized;
}

function isRestMethod(method: string): method is "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE" {
  return method === "GET" || method === "HEAD" || method === "POST" ||
    method === "PUT" || method === "PATCH" || method === "DELETE";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

class GitHubHttpInputError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "GitHubHttpInputError";
  }
}
