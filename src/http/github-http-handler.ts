import { Readable } from "node:stream";
import type {
  IncomingMessage,
  RequestListener,
  ServerResponse,
} from "node:http";
import type { GitHubClient } from "../client/github-client.ts";
import { createGitHubHttpOpenApiDocument } from "./openapi.ts";
import {
  GitHubAbortError,
  GitHubConfigurationError,
  GitHubCredentialError,
  GitHubHttpError,
  GitHubRateLimitError,
  GitHubResponseError,
  GitHubTimeoutError,
  GitHubTransportError,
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

/**
 * Creates a Node.js RequestListener backed by the configured GitHub client.
 * The caller owns the HTTP server and its TCP or Unix-socket lifecycle.
 */
export function createGitHubHttpHandler(
  options: GitHubHttpHandlerOptions,
): RequestListener {
  if (
    typeof options !== "object" ||
    options === null ||
    typeof options.github !== "object" ||
    options.github === null
  ) {
    throw new TypeError("github must be a configured GitHub client");
  }

  const basePath = normalizeBasePath(options.basePath ?? DEFAULT_BASE_PATH);
  const routePrefix = basePath === "/" ? "" : basePath;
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
      routePrefix,
      maxBodyBytes,
      request,
      response,
      controller.signal,
    ).catch(error => {
      if (response.headersSent || response.destroyed || controller.signal.aborted) {
        if (!response.destroyed) response.destroy();
        return;
      }
      sendError(response, error);
    });
  };
}

async function handleRequest(
  github: GitHubClient,
  routePrefix: string,
  maxBodyBytes: number,
  request: IncomingMessage,
  response: ServerResponse,
  signal: AbortSignal,
): Promise<void> {
  const method = request.method ?? "GET";
  const requestTarget = request.url ?? "/";
  if (!requestTarget.startsWith("/") || requestTarget.startsWith("//")) {
    sendError(response, new GitHubHttpInputError(
      400,
      "invalid_url",
      "Request target must be an origin-form URL path",
    ));
    return;
  }

  let url: URL;
  try {
    url = new URL(requestTarget, "http://localhost");
  } catch {
    sendError(response, new GitHubHttpInputError(
      400,
      "invalid_url",
      "Invalid request URL",
    ));
    return;
  }

  const openApiPath = routePrefix + "/openapi.json";
  if (url.pathname === openApiPath) {
    if (method !== "GET") {
      sendMethodNotAllowed(response, "GET");
      return;
    }
    sendJson(
      response,
      200,
      createGitHubHttpOpenApiDocument(github.operations.list(), routePrefix || "/"),
    );
    return;
  }

  const healthPath = routePrefix + "/health";
  if (url.pathname === healthPath) {
    if (method !== "GET") {
      sendMethodNotAllowed(response, "GET");
      return;
    }
    sendJson(response, 200, { status: "ok" });
    return;
  }

  const operationsPath = routePrefix + "/operations";
  if (url.pathname === operationsPath) {
    if (method !== "GET") {
      sendMethodNotAllowed(response, "GET");
      return;
    }
    sendJson(response, 200, { operations: github.operations.list() });
    return;
  }

  const operationPath = operationsPath + "/";
  if (url.pathname.startsWith(operationPath)) {
    const encodedName = url.pathname.slice(operationPath.length);
    if (encodedName === "" || encodedName.includes("/")) {
      sendError(response, new GitHubOperationNotFoundError(encodedName));
      return;
    }

    let name: string;
    try {
      name = decodeURIComponent(encodedName);
    } catch {
      sendError(response, new GitHubHttpInputError(
        400,
        "invalid_operation_name",
        "Operation name is not valid URL encoding",
      ));
      return;
    }
    if (name.includes("/") || name.includes("\\") || name.length === 0) {
      sendError(response, new GitHubOperationNotFoundError(name));
      return;
    }

    const descriptor = github.operations.get(name);
    if (descriptor === undefined) {
      sendError(response, new GitHubOperationNotFoundError(name));
      return;
    }

    if (method === "GET") {
      sendJson(response, 200, { operation: descriptor });
      return;
    }
    if (method !== "POST") {
      sendMethodNotAllowed(response, "GET, POST");
      return;
    }

    const input = await readJsonBody(request, maxBodyBytes);
    const result = await github.operations.invoke(name, input, signal);
    sendOperationResult(response, result, method);
    return;
  }

  const graphqlPath = routePrefix + "/github/graphql";
  if (url.pathname === graphqlPath) {
    if (method !== "POST") {
      sendMethodNotAllowed(response, "POST");
      return;
    }

    const input = await readJsonBody(request, maxBodyBytes);
    if (!isRecord(input)) {
      throw new GitHubHttpInputError(
        400,
        "invalid_graphql_request",
        "GraphQL request body must be a JSON object",
      );
    }
    const allowedKeys = new Set(["query", "operationName", "variables"]);
    if (Object.keys(input).some(key => !allowedKeys.has(key))) {
      throw new GitHubHttpInputError(
        400,
        "invalid_graphql_request",
        "GraphQL request contains unsupported properties",
      );
    }
    if (typeof input.query !== "string" || input.query.trim() === "") {
      throw new GitHubHttpInputError(
        400,
        "invalid_graphql_request",
        "A non-empty GraphQL query is required",
      );
    }
    if (
      input.operationName !== undefined &&
      (typeof input.operationName !== "string" || input.operationName.trim() === "")
    ) {
      throw new GitHubHttpInputError(
        400,
        "invalid_graphql_request",
        "operationName must be a non-empty string when supplied",
      );
    }
    if (input.variables !== undefined && !isRecord(input.variables)) {
      throw new GitHubHttpInputError(
        400,
        "invalid_graphql_request",
        "variables must be a JSON object when supplied",
      );
    }

    const result = await github.graphql.request({
      query: input.query,
      ...(input.operationName === undefined ? {} : { operationName: input.operationName }),
      ...(input.variables === undefined ? {} : { variables: input.variables }),
      signal,
    });
    const body = {
      data: result.data,
      ...(result.errors.length === 0 ? {} : { errors: result.errors }),
    };
    sendJson(response, result.errors.length === 0 ? 200 : 502, body);
    return;
  }

  const restPrefix = routePrefix + "/github/rest/";
  if (url.pathname.startsWith(restPrefix)) {
    if (!isRestMethod(method)) {
      sendMethodNotAllowed(response, "GET, HEAD, POST, PUT, PATCH, DELETE");
      return;
    }

    const rawPath = url.pathname.slice(restPrefix.length);
    if (!isSafeRestPath(rawPath)) {
      throw new GitHubHttpInputError(
        400,
        "invalid_rest_path",
        "GitHub REST path contains an invalid or unsafe path segment",
      );
    }

    const headers = new Headers();
    for (const name of REQUEST_HEADER_ALLOWLIST) {
      const value = request.headers[name];
      if (typeof value === "string") headers.set(name, value);
    }

    const body = method === "GET" || method === "HEAD"
      ? undefined
      : await readBody(request, maxBodyBytes);

    const upstream = await github.rest.requestRaw({
      method,
      path: "/" + rawPath,
      query: new URLSearchParams(url.searchParams),
      headers,
      ...(body === undefined ? {} : { body: new Uint8Array(body) }),
      signal,
    });
    sendFetchResponse(response, upstream, method);
    return;
  }

  sendError(response, new GitHubHttpInputError(
    404,
    "not_found",
    "Route was not found",
  ));
}

async function readJsonBody(
  request: IncomingMessage,
  maxBodyBytes: number,
): Promise<unknown> {
  const body = await readBody(request, maxBodyBytes);
  if (body === undefined || body.byteLength === 0) return {};
  try {
    return JSON.parse(body.toString("utf8")) as unknown;
  } catch {
    throw new GitHubHttpInputError(
      400,
      "invalid_json",
      "Request body must contain valid JSON",
    );
  }
}

async function readBody(
  request: IncomingMessage,
  maxBodyBytes: number,
): Promise<Buffer | undefined> {
  const contentLength = request.headers["content-length"];
  if (contentLength !== undefined) {
    const declaredLength = Number(contentLength);
    if (!Number.isSafeInteger(declaredLength) || declaredLength < 0) {
      throw new GitHubHttpInputError(
        400,
        "invalid_content_length",
        "Content-Length is invalid",
      );
    }
    if (declaredLength > maxBodyBytes) {
      throw new GitHubHttpInputError(
        413,
        "body_too_large",
        "Request body exceeds the configured size limit",
      );
    }
  }

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.byteLength;
    if (size > maxBodyBytes) {
      throw new GitHubHttpInputError(
        413,
        "body_too_large",
        "Request body exceeds the configured size limit",
      );
    }
    chunks.push(buffer);
  }
  if (size === 0) return undefined;
  return Buffer.concat(chunks, size);
}

function sendOperationResult(
  response: ServerResponse,
  result: unknown,
  method: string,
): void {
  if (result instanceof Response) {
    sendFetchResponse(response, result, method);
    return;
  }
  sendJson(response, 200, { data: result === undefined ? null : result });
}

function sendFetchResponse(
  response: ServerResponse,
  upstream: Response,
  method: string,
): void {
  response.statusCode = upstream.status;
  for (const name of RESPONSE_HEADER_ALLOWLIST) {
    const value = upstream.headers.get(name);
    if (value !== null) response.setHeader(name, value);
  }

  if (
    upstream.body === null ||
    method === "HEAD" ||
    upstream.status === 204 ||
    upstream.status === 304
  ) {
    if (upstream.body !== null) {
      void upstream.body.cancel().catch(() => undefined);
    }
    response.end();
    return;
  }

  const stream = Readable.fromWeb(
    upstream.body as import("node:stream/web").ReadableStream<Uint8Array>,
  );
  stream.once("error", error => {
    if (!response.destroyed) response.destroy(error);
  });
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
  let body: Buffer;
  try {
    body = Buffer.from(JSON.stringify(value));
  } catch {
    body = Buffer.from(JSON.stringify({
      error: {
        code: "response_serialization_failed",
        message: "The HTTP adapter could not serialize the response",
      },
    }));
    statusCode = 500;
  }
  response.statusCode = statusCode;
  response.setHeader("content-type", "application/json; charset=utf-8");
  response.setHeader("content-length", body.byteLength);
  response.end(body);
}

function sendMethodNotAllowed(
  response: ServerResponse,
  allowedMethods: string,
): void {
  response.setHeader("allow", allowedMethods);
  sendJson(response, 405, {
    error: {
      code: "method_not_allowed",
      message: "HTTP method is not allowed for this route",
    },
  });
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
      message: "Operation input does not match its schema",
      details: error.issues,
    };
  }
  if (error instanceof GitHubOperationNotFoundError) {
    return {
      status: 404,
      code: "operation_not_found",
      message: "Operation was not found",
    };
  }
  if (error instanceof GitHubTimeoutError) {
    return {
      status: 504,
      code: "github_timeout",
      message: "The GitHub request timed out",
    };
  }
  if (error instanceof GitHubAbortError) {
    return {
      status: 499,
      code: "request_aborted",
      message: "The GitHub request was aborted",
    };
  }
  if (error instanceof GitHubRateLimitError) {
    return {
      status: error.status,
      code: "github_rate_limited",
      message: "GitHub rate limit prevented the request",
      details: {
        requestId: error.requestId,
        kind: error.kind,
        rateLimit: error.rateLimit,
      },
    };
  }
  if (error instanceof GitHubHttpError) {
    return {
      status: error.status,
      code: "github_upstream_error",
      message: "GitHub returned an HTTP error",
      details: { requestId: error.requestId },
    };
  }
  if (error instanceof GitHubConfigurationError) {
    return {
      status: 400,
      code: "invalid_github_request",
      message: "GitHub request parameters are invalid",
    };
  }
  if (
    error instanceof GitHubCredentialError ||
    error instanceof GitHubTransportError ||
    error instanceof GitHubResponseError
  ) {
    return {
      status: 502,
      code: "github_upstream_failure",
      message: "The GitHub API request could not be completed",
    };
  }
  return {
    status: 500,
    code: "internal_error",
    message: "The HTTP adapter could not complete the request",
  };
}

function normalizeBasePath(path: string): string {
  if (
    typeof path !== "string" ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("?") ||
    path.includes("#") ||
    path.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(path)
  ) {
    throw new TypeError(
      "basePath must be an absolute URL path without query, hash, or traversal segments",
    );
  }

  const normalized = path.replace(/\/+$/, "");
  if (normalized === "") return "/";

  const segments = normalized.slice(1).split("/");
  for (const segment of segments) {
    if (segment === "") {
      throw new TypeError("basePath must not contain empty path segments");
    }
    let decoded: string;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      throw new TypeError("basePath contains invalid URL encoding");
    }
    if (
      decoded === "." ||
      decoded === ".." ||
      decoded.includes("/") ||
      decoded.includes("\\") ||
      /[\u0000-\u001f\u007f]/.test(decoded)
    ) {
      throw new TypeError("basePath must not contain unsafe path segments");
    }
  }
  return normalized;
}

function isSafeRestPath(path: string): boolean {
  if (
    path === "" ||
    path.startsWith("/") ||
    path.includes("?") ||
    path.includes("#") ||
    path.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(path)
  ) {
    return false;
  }

  const segments = path.split("/");
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index] ?? "";
    if (segment === "" && index !== segments.length - 1) return false;

    let decoded: string;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      return false;
    }
    if (
      decoded === "." ||
      decoded === ".." ||
      decoded.includes("/") ||
      decoded.includes("\\") ||
      /[\u0000-\u001f\u007f]/.test(decoded)
    ) {
      return false;
    }
  }
  return true;
}

function isRestMethod(
  method: string,
): method is "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE" {
  return (
    method === "GET" ||
    method === "HEAD" ||
    method === "POST" ||
    method === "PUT" ||
    method === "PATCH" ||
    method === "DELETE"
  );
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
