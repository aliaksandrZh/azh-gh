import type {
  GitHubClientOptions,
  GitHubRetryOptions,
} from "./github-client-options.ts";
import type {
  GitHubPaginationResult,
  GitHubRateLimit,
  GitHubRestClient,
  GitHubRestPaginationOptions,
  GitHubRestRequest,
  GitHubRestResponse,
} from "./github-api-types.ts";
import {
  GitHubAbortError,
  GitHubConfigurationError,
  GitHubCredentialError,
  GitHubHttpError,
  GitHubPaginationError,
  GitHubResponseError,
  GitHubTimeoutError,
  GitHubTransportError,
  type GitHubValidationError,
} from "./github-errors.ts";
import {
  normalizeGitHubClientOptions,
  resolveGitHubToken,
  type NormalizedGitHubClientOptions,
} from "./github-client-config.ts";

const PROTECTED_HEADERS = new Set([
  "authorization",
  "host",
  "content-length",
  "proxy-authorization",
  "x-github-api-version",
  "user-agent",
]);

const ERROR_BODY_LIMIT = 64 * 1024;
const DEFAULT_MAX_PAGES = 10;
const DEFAULT_MAX_ITEMS = 1_000;

export function createGitHubRestClient(options: GitHubClientOptions): GitHubRestClient {
  const normalized = normalizeGitHubClientOptions(options);

  return {
    request<TData = unknown>(input: GitHubRestRequest) {
      return request<TData>(normalized, input);
    },
    requestRaw(input: GitHubRestRequest) {
      return requestRaw(normalized, input);
    },
    paginate<TPage = unknown, TItem = unknown>(
      input: GitHubRestRequest,
      paginationOptions?: GitHubRestPaginationOptions<TPage, TItem>,
    ) {
      return paginate<TPage, TItem>(normalized, input, paginationOptions);
    },
  };
}

async function request<TData>(
  options: NormalizedGitHubClientOptions,
  input: GitHubRestRequest,
): Promise<GitHubRestResponse<TData>> {
  const { response, timeoutSignal } = await requestRawInternal(options, input);
  const requestId = response.headers.get("x-github-request-id");
  let data: TData | undefined;

  if (response.status !== 204 && response.status !== 205 && response.status !== 304 && input.method !== "HEAD") {
    const contentType = response.headers.get("content-type") ?? "";
    if (!isJsonContentType(contentType)) {
      await response.body?.cancel().catch(() => undefined);
      throw new GitHubResponseError(response.status, requestId);
    }
    try {
      data = (await response.json()) as TData;
    } catch {
      throw getAbortError(input, timeoutSignal, options.timeoutMs) ??
        new GitHubResponseError(response.status, requestId);
    }
  }

  return {
    api: "rest",
    status: response.status,
    headers: response.headers,
    requestId,
    rateLimit: parseRateLimit(response.headers),
    data,
  };
}

async function requestRaw(
  options: NormalizedGitHubClientOptions,
  input: GitHubRestRequest,
): Promise<Response> {
  const { response } = await requestRawInternal(options, input);
  return response;
}

interface GitHubRawRequestResult {
  readonly response: Response;
  readonly timeoutSignal: AbortSignal;
}

async function requestRawInternal(
  options: NormalizedGitHubClientOptions,
  input: GitHubRestRequest,
): Promise<GitHubRawRequestResult> {
  const method = input.method ?? "GET";
  const url = buildRestUrl(options.restBaseUrl, input.path, input.query);
  const headers = buildRequestHeaders(options, input);
  const body = normalizeBody(input.body, headers);

  if ((method === "GET" || method === "HEAD") && body !== undefined) {
    throw new GitHubConfigurationError(`${method} requests cannot include a body`);
  }

  const retry = options.retry;
  const retrySafe = method === "GET" || method === "HEAD";
  const maxRetries = retry !== false && retrySafe ? retry.maxRetries : 0;
  let attempt = 0;
  const timeoutSignal = AbortSignal.timeout(options.timeoutMs);
  const signal = input.signal
    ? AbortSignal.any([input.signal, timeoutSignal])
    : timeoutSignal;

  while (true) {
    const abortError = getAbortError(input, timeoutSignal, options.timeoutMs);
    if (abortError !== null) throw abortError;

    let response: Response;
    try {
      const token = await resolveGitHubToken(options, "rest", url, signal);
      const requestHeaders = new Headers(headers);
      if (token !== undefined) requestHeaders.set("Authorization", `Bearer ${token}`);

      response = await options.fetch(url, {
        method,
        headers: requestHeaders,
        body,
        ...(isReadableStream(body) ? { duplex: "half" as const } : {}),
        redirect: "manual",
        signal,
      });
    } catch (error) {
      if (input.signal?.aborted) throw new GitHubAbortError();
      if (timeoutSignal.aborted) throw new GitHubTimeoutError(options.timeoutMs);
      if (error instanceof GitHubCredentialError || error instanceof GitHubConfigurationError) {
        throw error;
      }
      if (retry !== false && retrySafe && attempt < maxRetries) {
        await waitBeforeRetry(retry, attempt, null, signal).catch(waitError => {
          throw getAbortError(input, timeoutSignal, options.timeoutMs) ?? waitError;
        });
        attempt += 1;
        continue;
      }
      throw new GitHubTransportError(method, url.toString());
    }

    if (response.ok || response.status === 304) {
      return { response, timeoutSignal };
    }

    let error: GitHubHttpError;
    try {
      error = await createHttpError(response, method, url);
    } catch (readError) {
      throw getAbortError(input, timeoutSignal, options.timeoutMs) ??
        new GitHubTransportError(method, url.toString());
    }
    if (
      retry !== false &&
      retrySafe &&
      attempt < maxRetries &&
      isRetryableResponse(error, retry)
    ) {
      const delayMs = calculateRetryDelay(retry, attempt, error);
      if (delayMs !== null) {
        await waitBeforeRetry(retry, attempt, delayMs, signal).catch(error => {
          throw getAbortError(input, timeoutSignal, options.timeoutMs) ?? error;
        });
        attempt += 1;
        continue;
      }
    }

    throw error;
  }
}

async function paginate<TPage, TItem>(
  options: NormalizedGitHubClientOptions,
  input: GitHubRestRequest,
  paginationOptions: GitHubRestPaginationOptions<TPage, TItem> = {},
): Promise<GitHubPaginationResult<TItem>> {
  const maxPages = paginationOptions.maxPages ?? DEFAULT_MAX_PAGES;
  const maxItems = paginationOptions.maxItems ?? DEFAULT_MAX_ITEMS;
  validatePaginationBounds(maxPages, maxItems);

  const items: TItem[] = [];
  let pageRequest: GitHubRestRequest = { ...input, method: input.method ?? "GET" };
  let pages = 0;
  let nextUrl: string | null = null;
  let truncated = false;

  while (pages < maxPages && items.length < maxItems) {
    const page = await request<TPage>(options, pageRequest);
    pages += 1;

    const pageItems = paginationOptions.getItems
      ? paginationOptions.getItems(page.data as TPage)
      : defaultGetItems<TPage, TItem>(page.data);

    if (!Array.isArray(pageItems)) {
      throw new GitHubPaginationError("The REST pagination item selector must return an array");
    }
    const remaining = maxItems - items.length;
    if (pageItems.length > remaining) truncated = true;
    items.push(...pageItems.slice(0, remaining));

    nextUrl = getNextLink(page.headers.get("link"));
    if (nextUrl === null || items.length >= maxItems) break;
    if (pages >= maxPages) {
      truncated = true;
      break;
    }
    pageRequest = requestFromNextUrl(options.restBaseUrl, nextUrl, input);
  }

  return {
    items,
    pages,
    hasMore: nextUrl !== null || truncated,
    truncated,
    nextUrl,
  };
}

function defaultGetItems<TPage, TItem>(page: TPage | undefined): readonly TItem[] {
  if (!Array.isArray(page)) {
    throw new GitHubPaginationError(
      "REST pagination expects an array response; provide getItems for object responses",
    );
  }
  return page as readonly TItem[];
}

function getAbortError(
  input: GitHubRestRequest,
  timeoutSignal: AbortSignal,
  timeoutMs: number,
): GitHubAbortError | GitHubTimeoutError | null {
  if (input.signal?.aborted) return new GitHubAbortError();
  if (timeoutSignal.aborted) {
    return new GitHubTimeoutError(timeoutMs);
  }
  return null;
}

function validatePaginationBounds(maxPages: number, maxItems: number): void {
  if (!Number.isInteger(maxPages) || maxPages < 1) {
    throw new GitHubConfigurationError("maxPages must be a positive integer");
  }
  if (!Number.isInteger(maxItems) || maxItems < 1) {
    throw new GitHubConfigurationError("maxItems must be a positive integer");
  }
}

function buildRestUrl(
  baseUrl: URL,
  path: string,
  query: GitHubRestRequest["query"],
): URL {
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("?") ||
    path.includes("#") ||
    path.includes("\\")
  ) {
    throw new GitHubConfigurationError("REST path must be an API-relative path");
  }

  for (const segment of path.split("/")) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      throw new GitHubConfigurationError("REST path contains invalid percent encoding");
    }
    if (
      decoded === "." ||
      decoded === ".." ||
      decoded.includes("/") ||
      decoded.includes("\\")
    ) {
      throw new GitHubConfigurationError("REST path contains an unsafe path segment");
    }
  }

  const url = new URL(baseUrl);
  const basePath = baseUrl.pathname.replace(/\/+$/, "");
  url.pathname = `${basePath}${path}`;
  url.search = "";
  url.hash = "";

  if (query instanceof URLSearchParams) {
    url.search = query.toString();
  } else if (query !== undefined) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue;
      if (Array.isArray(value)) {
        for (const item of value) params.append(key, String(item));
      } else {
        params.append(key, String(value));
      }
    }
    url.search = params.toString();
  }

  return url;
}

function buildRequestHeaders(
  options: NormalizedGitHubClientOptions,
  input: GitHubRestRequest,
): Headers {
  const headers = new Headers({
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": options.apiVersion,
    "User-Agent": options.userAgent,
  });

  if (input.headers !== undefined) {
    const supplied = new Headers(input.headers);
    for (const [name, value] of supplied) {
      if (PROTECTED_HEADERS.has(name.toLowerCase())) {
        throw new GitHubConfigurationError(`Request header ${name} is controlled by the GitHub client`);
      }
      headers.set(name, value);
    }
  }

  return headers;
}

function normalizeBody(body: GitHubRestRequest["body"], headers: Headers): BodyInit | undefined {
  if (body === undefined || body === null) return undefined;

  if (isBodyInit(body)) return body;

  headers.set("Content-Type", "application/json");
  try {
    return JSON.stringify(body);
  } catch {
    throw new GitHubConfigurationError("REST request body could not be serialized as JSON");
  }
}

function isReadableStream(body: unknown): body is ReadableStream {
  return typeof ReadableStream !== "undefined" && body instanceof ReadableStream;
}

function isBodyInit(body: unknown): body is BodyInit {
  if (typeof body === "string") return true;
  if (typeof Blob !== "undefined" && body instanceof Blob) return true;
  if (typeof FormData !== "undefined" && body instanceof FormData) return true;
  if (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) return true;
  if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) return true;
  if (typeof ReadableStream !== "undefined" && body instanceof ReadableStream) return true;
  return false;
}

function isJsonContentType(contentType: string): boolean {
  const normalized = contentType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  return normalized === "application/json" || normalized.endsWith("+json");
}

async function createHttpError(
  response: Response,
  method: string,
  url: URL,
): Promise<GitHubHttpError> {
  const text = await readResponseBody(response, ERROR_BODY_LIMIT);
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    // Non-JSON GitHub and proxy errors still retain the HTTP status.
  }

  const rawMessage = body.message;
  const message =
    typeof rawMessage === "string" && rawMessage !== ""
      ? rawMessage
      : `GitHub API returned HTTP ${response.status} ${response.statusText}`;

  return new GitHubHttpError({
    method,
    url: url.toString(),
    status: response.status,
    statusText: response.statusText,
    message,
    requestId: response.headers.get("x-github-request-id"),
    rateLimit: parseRateLimit(response.headers),
    validationErrors: parseValidationErrors(body.errors),
  });
}

function parseValidationErrors(value: unknown): readonly GitHubValidationError[] {
  if (!Array.isArray(value)) return [];
  return value.map(item => {
    if (typeof item !== "object" || item === null) return {};
    const error = item as Record<string, unknown>;
    return {
      ...(typeof error.resource === "string" ? { resource: error.resource } : {}),
      ...(typeof error.field === "string" ? { field: error.field } : {}),
      ...(typeof error.code === "string" ? { code: error.code } : {}),
      ...(typeof error.message === "string" ? { message: error.message } : {}),
    };
  });
}

async function readResponseBody(response: Response, maxBytes: number): Promise<string> {
  if (response.body === null) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let result = "";
  let size = 0;

  try {
    while (size < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      const remaining = maxBytes - size;
      const chunk = value.subarray(0, remaining);
      size += chunk.byteLength;
      result += decoder.decode(chunk, { stream: size < maxBytes });
      if (chunk.byteLength < value.byteLength) break;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }

  return result + decoder.decode();
}

function parseRateLimit(headers: Headers): GitHubRateLimit | null {
  const limit = parseIntegerHeader(headers, "x-ratelimit-limit");
  const remaining = parseIntegerHeader(headers, "x-ratelimit-remaining");
  const used = parseIntegerHeader(headers, "x-ratelimit-used");
  const reset = parseIntegerHeader(headers, "x-ratelimit-reset");
  const retryAfterMs = parseRetryAfter(headers.get("retry-after"));

  if (
    limit === null &&
    remaining === null &&
    used === null &&
    reset === null &&
    retryAfterMs === null
  ) {
    return null;
  }

  return {
    limit,
    remaining,
    used,
    resetAt: reset === null ? null : new Date(reset * 1000),
    resource: headers.get("x-ratelimit-resource"),
    retryAfterMs,
  };
}

function parseIntegerHeader(headers: Headers, name: string): number | null {
  const value = headers.get(name);
  if (value === null || value.trim() === "") return null;
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

function parseRetryAfter(value: string | null): number | null {
  if (value === null) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : Math.max(0, timestamp - Date.now());
}

function getNextLink(header: string | null): string | null {
  if (header === null) return null;
  for (const match of header.matchAll(/<([^>]+)>\s*;\s*rel="([^"]+)"/g)) {
    if (match[2] === "next") return match[1] ?? null;
  }
  return null;
}

function requestFromNextUrl(
  baseUrl: URL,
  nextUrl: string,
  original: GitHubRestRequest,
): GitHubRestRequest {
  let next: URL;
  try {
    next = new URL(nextUrl, baseUrl);
  } catch {
    throw new GitHubConfigurationError("GitHub returned an invalid pagination URL");
  }

  if (next.origin !== baseUrl.origin) {
    throw new GitHubConfigurationError("GitHub pagination URL changed the configured host");
  }
  if (next.username !== "" || next.password !== "" || next.hash !== "") {
    throw new GitHubConfigurationError("GitHub pagination URL contains unsafe URL components");
  }

  const basePath = baseUrl.pathname.replace(/\/+$/, "");
  if (!next.pathname.startsWith(`${basePath}/`)) {
    throw new GitHubConfigurationError("GitHub pagination URL escaped the configured API path");
  }

  return {
    ...original,
    path: next.pathname.slice(basePath.length) || "/",
    query: next.searchParams,
  };
}

function isRetryableResponse(
  error: GitHubHttpError,
  retry: GitHubRetryOptions,
): boolean {
  if (retry.retryableStatusCodes.includes(error.status)) return true;
  return (
    error.status === 403 &&
    (error.rateLimit?.retryAfterMs !== null && error.rateLimit?.retryAfterMs !== undefined ||
      error.rateLimit?.remaining === 0)
  );
}

function calculateRetryDelay(
  retry: GitHubRetryOptions,
  attempt: number,
  error: GitHubHttpError,
): number | null {
  const serverDelay = error.rateLimit?.retryAfterMs;
  if (serverDelay !== null && serverDelay !== undefined) {
    return serverDelay <= retry.maxDelayMs ? serverDelay : null;
  }
  const exponential = retry.baseDelayMs * 2 ** attempt;
  return Math.min(exponential, retry.maxDelayMs);
}

async function waitBeforeRetry(
  retry: GitHubRetryOptions,
  attempt: number,
  requestedDelay: number | null,
  signal: AbortSignal,
): Promise<void> {
  const delayMs =
    requestedDelay ?? Math.min(retry.baseDelayMs * 2 ** attempt, retry.maxDelayMs);
  if (delayMs <= 0) return;

  await new Promise<void>((resolve, reject) => {
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);

    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
