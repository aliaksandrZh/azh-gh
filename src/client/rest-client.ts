import type {
  GitHubClientOptions,
  GitHubRetryOptions,
} from "./github-client-options.ts";
import type {
  GitHubPaginationResult,
  GitHubRestClient,
  GitHubRestPaginationOptions,
  GitHubRestRequest,
  GitHubRestResponse,
  GitHubRestUploadRequest,
  GitHubExternalDownloadRequest,
} from "./github-api-types.ts";
import {
  GitHubAbortError,
  GitHubConfigurationError,
  GitHubCredentialError,
  GitHubHttpError,
  GitHubPaginationError,
  GitHubResponseError,
  GitHubRedirectError,
  GitHubTimeoutError,
  GitHubTransportError,
} from "./github-errors.ts";
import {
  createGitHubHttpError,
  isJsonContentType,
  parseRateLimit,
} from "./github-response.ts";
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

const DEFAULT_MAX_PAGES = 10;
const DEFAULT_MAX_ITEMS = 1_000;

export function createGitHubRestClient(options: GitHubClientOptions): GitHubRestClient {
  return createGitHubRestClientFromNormalized(normalizeGitHubClientOptions(options));
}

export function createGitHubRestClientFromNormalized(
  normalized: NormalizedGitHubClientOptions,
): GitHubRestClient {
  return {
    request<TData = unknown>(input: GitHubRestRequest) {
      return request<TData>(normalized, input);
    },
    requestRaw(input: GitHubRestRequest) {
      return requestRaw(normalized, input);
    },
    upload<TData = unknown>(input: GitHubRestUploadRequest) {
      return upload<TData>(normalized, input);
    },
    download(input: GitHubRestRequest) {
      return download(normalized, input);
    },
    downloadUrl(input: GitHubExternalDownloadRequest) {
      return downloadUrl(normalized, input);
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
  baseUrl: URL = options.restBaseUrl,
): Promise<GitHubRestResponse<TData>> {
  const { response, timeoutSignal } = await requestRawInternal(options, input, false, baseUrl);
  const requestId = response.headers.get("x-github-request-id");
  let data: TData | undefined;

  if (response.body !== null && response.status !== 204 && response.status !== 205 && response.status !== 304 && input.method !== "HEAD") {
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

async function upload<TData>(
  options: NormalizedGitHubClientOptions,
  input: GitHubRestUploadRequest,
): Promise<GitHubRestResponse<TData>> {
  const headers = new Headers({ "Content-Type": input.contentType });
  return request<TData>(
    options,
    {
      path: input.path,
      method: "POST",
      query: input.query,
      headers,
      body: input.body,
      signal: input.signal,
    },
    options.uploadBaseUrl,
  );
}

interface GitHubRawRequestResult {
  readonly response: Response;
  readonly timeoutSignal: AbortSignal;
  readonly signal: AbortSignal;
}

async function requestRawInternal(
  options: NormalizedGitHubClientOptions,
  input: GitHubRestRequest,
  allowRedirect = false,
  baseUrl: URL = options.restBaseUrl,
): Promise<GitHubRawRequestResult> {
  const method = input.method ?? "GET";
  const url = buildRestUrl(baseUrl, input.path, input.query);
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

    if (response.ok || response.status === 304 || (allowRedirect && isRedirectStatus(response.status))) {
      return { response, timeoutSignal, signal };
    }

    let error: GitHubHttpError;
    try {
      error = await createGitHubHttpError(response, method, url.toString());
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

const MAX_DOWNLOAD_REDIRECTS = 5;

async function download(
  options: NormalizedGitHubClientOptions,
  input: GitHubRestRequest,
): Promise<Response> {
  const method = input.method ?? "GET";
  if (method !== "GET") {
    throw new GitHubConfigurationError("GitHub downloads require the GET method");
  }
  if (input.body !== undefined && input.body !== null) {
    throw new GitHubConfigurationError("GitHub downloads cannot include a request body");
  }

  const initialUrl = buildRestUrl(options.restBaseUrl, input.path, input.query);
  const { response: initialResponse, signal } = await requestRawInternal(
    options,
    { ...input, method: "GET", body: undefined },
    true,
  );

  let response = initialResponse;
  let currentUrl = initialUrl;
  let redirects = 0;

  while (isRedirectStatus(response.status)) {
    if (redirects >= MAX_DOWNLOAD_REDIRECTS) {
      await response.body?.cancel().catch(() => undefined);
      throw new GitHubRedirectError("GitHub download exceeded the redirect limit");
    }
    redirects += 1;

    const location = response.headers.get("location");
    if (location === null || location.trim() === "") {
      await response.body?.cancel().catch(() => undefined);
      throw new GitHubRedirectError("GitHub download redirect did not include a Location header");
    }

    const nextUrl = validateDownloadRedirect(
      currentUrl,
      location,
      options.restBaseUrl,
      options.downloadHosts,
    );
    const isGitHubApiUrl = isWithinConfiguredApi(nextUrl, options.restBaseUrl);
    const headers = isGitHubApiUrl
      ? buildRequestHeaders(options, { ...input, method: "GET", body: undefined })
      : new Headers({ Accept: "*/*" });

    if (isGitHubApiUrl) {
      const token = await resolveGitHubToken(options, "rest", nextUrl, signal);
      if (token !== undefined) headers.set("Authorization", `Bearer ${token}`);
    }

    await response.body?.cancel().catch(() => undefined);

    try {
      response = await options.fetch(nextUrl, {
        method: "GET",
        headers,
        ...(isGitHubApiUrl ? {} : { credentials: "omit" as const }),
        redirect: "manual",
        signal,
      });
    } catch (error) {
      if (input.signal?.aborted) throw new GitHubAbortError();
      if (signal.aborted) throw new GitHubTimeoutError(options.timeoutMs);
      throw new GitHubTransportError("GET", nextUrl.toString());
    }

    currentUrl = nextUrl;
  }

  return response;
}

async function downloadUrl(
  options: NormalizedGitHubClientOptions,
  input: GitHubExternalDownloadRequest,
): Promise<Response> {
  const initialUrl = validateExternalDownloadUrl(input.url, options.downloadHosts);
  const timeoutSignal = AbortSignal.timeout(options.timeoutMs);
  const signal = input.signal
    ? AbortSignal.any([input.signal, timeoutSignal])
    : timeoutSignal;
  let currentUrl = initialUrl;
  let response: Response;
  let redirects = 0;

  while (true) {
    if (input.signal?.aborted) throw new GitHubAbortError();
    if (timeoutSignal.aborted) throw new GitHubTimeoutError(options.timeoutMs);

    try {
      response = await options.fetch(currentUrl, {
        method: "GET",
        headers: { Accept: "*/*" },
        credentials: "omit",
        redirect: "manual",
        signal,
      });
    } catch {
      if (input.signal?.aborted) throw new GitHubAbortError();
      if (timeoutSignal.aborted) throw new GitHubTimeoutError(options.timeoutMs);
      throw new GitHubTransportError("GET", currentUrl.toString());
    }

    if (!isRedirectStatus(response.status)) return response;

    if (redirects >= MAX_DOWNLOAD_REDIRECTS) {
      await response.body?.cancel().catch(() => undefined);
      throw new GitHubRedirectError("External download exceeded the redirect limit");
    }
    redirects += 1;

    const location = response.headers.get("location");
    if (location === null || location.trim() === "") {
      await response.body?.cancel().catch(() => undefined);
      throw new GitHubRedirectError("External download redirect did not include a Location header");
    }

    const nextUrl = validateDownloadRedirect(
      currentUrl,
      location,
      options.restBaseUrl,
      options.downloadHosts,
    );
    await response.body?.cancel().catch(() => undefined);
    currentUrl = nextUrl;
  }
}

function validateExternalDownloadUrl(
  value: string | URL,
  downloadHosts: readonly string[],
): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new GitHubRedirectError("External download URL is invalid");
  }

  if (
    url.protocol !== "https:" ||
    url.port !== "" ||
    url.username !== "" ||
    url.password !== "" ||
    url.hash !== "" ||
    url.hostname === "" ||
    !isAllowedDownloadHost(url.hostname, downloadHosts)
  ) {
    throw new GitHubRedirectError(
      "External download URL must use HTTPS on an allowed host without credentials or a fragment",
    );
  }

  return url;
}

function isRedirectStatus(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

function validateDownloadRedirect(
  currentUrl: URL,
  location: string,
  restBaseUrl: URL,
  downloadHosts: readonly string[],
): URL {
  let nextUrl: URL;
  try {
    nextUrl = new URL(location, currentUrl);
  } catch {
    throw new GitHubRedirectError("GitHub download returned an invalid redirect URL");
  }

  if (
    nextUrl.username !== "" ||
    nextUrl.password !== "" ||
    nextUrl.hash !== "" ||
    nextUrl.hostname === ""
  ) {
    throw new GitHubRedirectError("GitHub download redirect contains unsafe URL components");
  }

  if (nextUrl.origin === restBaseUrl.origin) {
    if (!isWithinConfiguredApi(nextUrl, restBaseUrl)) {
      throw new GitHubRedirectError("GitHub download redirect escaped the configured API path");
    }
    return nextUrl;
  }

  if (nextUrl.protocol !== "https:" || nextUrl.port !== "") {
    throw new GitHubRedirectError("External GitHub download redirects must use HTTPS on port 443");
  }
  if (!isAllowedDownloadHost(nextUrl.hostname, downloadHosts)) {
    throw new GitHubRedirectError(
      `GitHub download redirect host '${nextUrl.hostname}' is not in the download allowlist`,
    );
  }

  return nextUrl;
}

function isAllowedDownloadHost(hostname: string, allowedHosts: readonly string[]): boolean {
  const normalized = hostname.toLowerCase();
  return allowedHosts.some(allowed => {
    if (allowed.startsWith(".")) {
      const suffix = allowed.toLowerCase();
      return normalized.endsWith(suffix) && normalized !== suffix.slice(1);
    }
    return normalized === allowed.toLowerCase();
  });
}

function isWithinConfiguredApi(url: URL, restBaseUrl: URL): boolean {
  if (url.origin !== restBaseUrl.origin) return false;
  const basePath = restBaseUrl.pathname.replace(/\/+$/, "");
  return url.pathname === basePath || url.pathname.startsWith(`${basePath}/`);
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
    if (nextUrl === null) break;
    if (items.length >= maxItems || pages >= maxPages) {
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
    const decodedParts = decoded.split("/");
    const containsUnsafeEncodedSlash =
      decoded.includes("/") &&
      (
        !/%2f/i.test(segment) ||
        decodedParts.some(part => part === "" || part === "." || part === "..") ||
        /%(?:2f|5c)/i.test(decoded)
      );

    if (
      decoded === "." ||
      decoded === ".." ||
      decoded.includes("\\") ||
      /%(?:2f|5c)/i.test(decoded) ||
      containsUnsafeEncodedSlash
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
