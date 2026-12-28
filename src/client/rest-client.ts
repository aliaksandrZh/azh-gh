import type { GitHubClientOptions } from "./github-client-options.ts";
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
  GitHubHttpError,
  GitHubPaginationError,
  GitHubResponseError,
  GitHubRedirectError,
  GitHubTimeoutError,
  GitHubTransportError,
} from "./github-errors.ts";
import {
  collectGitHubRedactions,
  createGitHubHttpError,
  isJsonContentType,
  parseRateLimit,
} from "./github-response.ts";
import {
  createGitHubRequestSignals,
  getGitHubRequestAbortError,
  getGitHubResponseRetryDelay,
  getGitHubTransportRetryDelay,
  isSafeGitHubRestMethod,
  waitForGitHubRetry,
  throwIfGitHubRequestAborted,
} from "./transport-policy.ts";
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
  if (
    typeof input.contentType !== "string" ||
    input.contentType.trim() === "" ||
    /[\r\n]/.test(input.contentType)
  ) {
    throw new GitHubConfigurationError("Upload contentType must be a non-empty MIME type");
  }
  if (input.body === undefined || input.body === null) {
    throw new GitHubConfigurationError("Upload body is required");
  }

  let headers: Headers;
  try {
    headers = new Headers({ "Content-Type": input.contentType });
  } catch {
    throw new GitHubConfigurationError("Upload contentType is invalid");
  }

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
  if (!["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    throw new GitHubConfigurationError("Unsupported REST HTTP method");
  }

  const url = buildRestUrl(baseUrl, input.path, input.query);
  const headers = buildRequestHeaders(options, input);
  const body = normalizeBody(input.body, headers);

  if ((method === "GET" || method === "HEAD") && body !== undefined) {
    throw new GitHubConfigurationError(method + " requests cannot include a body");
  }

  const { signal, timeoutSignal } = createGitHubRequestSignals(
    input.signal,
    options.timeoutMs,
  );
  throwIfGitHubRequestAborted(input.signal, timeoutSignal, options.timeoutMs);

  const retryOptions = options.retry === false ? undefined : options.retry;
  const canRetry = retryOptions !== undefined &&
    isSafeGitHubRestMethod(method) &&
    body === undefined;
  let attempt = 0;

  while (true) {
    let token: string;
    try {
      token = await resolveGitHubToken(options, "rest", url, signal);
    } catch (error) {
      throw getGitHubRequestAbortError(input.signal, timeoutSignal, options.timeoutMs) ?? error;
    }
    throwIfGitHubRequestAborted(input.signal, timeoutSignal, options.timeoutMs);

    let response: Response;
    const requestHeaders = new Headers(headers);
    requestHeaders.set("Authorization", "Bearer " + token);

    try {
      response = await options.fetch(url, {
        method,
        headers: requestHeaders,
        body,
        ...(isReadableStream(body) ? { duplex: "half" as const } : {}),
        redirect: "manual",
        signal,
      });
    } catch {
      throwIfGitHubRequestAborted(input.signal, timeoutSignal, options.timeoutMs);
      if (canRetry && retryOptions !== undefined && attempt < retryOptions.maxRetries) {
        const delayMs = getGitHubTransportRetryDelay(retryOptions, attempt);
        attempt += 1;
        await waitForGitHubRetry(
          delayMs,
          input.signal,
          timeoutSignal,
          options.timeoutMs,
        );
        continue;
      }
      throw new GitHubTransportError(method, sanitizeErrorUrl(url));
    }

    if (
      response.ok ||
      response.status === 304 ||
      (allowRedirect && isRedirectStatus(response.status))
    ) {
      return { response, timeoutSignal, signal };
    }

    if (canRetry && retryOptions !== undefined && attempt < retryOptions.maxRetries) {
      const delayMs = await getGitHubResponseRetryDelay(response, retryOptions, attempt);
      throwIfGitHubRequestAborted(input.signal, timeoutSignal, options.timeoutMs);
      if (delayMs !== null) {
        await response.body?.cancel().catch(() => undefined);
        attempt += 1;
        await waitForGitHubRetry(
          delayMs,
          input.signal,
          timeoutSignal,
          options.timeoutMs,
        );
        continue;
      }
    }

    throwIfGitHubRequestAborted(input.signal, timeoutSignal, options.timeoutMs);
    const redactions = collectGitHubRedactions(token, input.headers, [
      input.query,
      input.body,
    ]);
    try {
      throw await createGitHubHttpError(
        response,
        method,
        sanitizeErrorUrl(url),
        redactions,
      );
    } catch (error) {
      if (error instanceof GitHubHttpError) throw error;
      throwIfGitHubRequestAborted(input.signal, timeoutSignal, options.timeoutMs);
      throw new GitHubTransportError(method, sanitizeErrorUrl(url));
    }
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
  const { response: initialResponse, signal, timeoutSignal } = await requestRawInternal(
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

    await response.body?.cancel().catch(() => undefined);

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
      let token: string;
      try {
        token = await resolveGitHubToken(options, "rest", nextUrl, signal);
      } catch (error) {
        const aborted = getAbortError(input, timeoutSignal, options.timeoutMs);
        if (aborted !== null) throw aborted;
        throw error;
      }
      const abortedAfterCredential = getAbortError(input, timeoutSignal, options.timeoutMs);
      if (abortedAfterCredential !== null) throw abortedAfterCredential;
      headers.set("Authorization", "Bearer " + token);
    }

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
      throw new GitHubTransportError("GET", sanitizeErrorUrl(nextUrl));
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
      throw new GitHubTransportError("GET", sanitizeErrorUrl(currentUrl));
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

    await response.body?.cancel().catch(() => undefined);
    const nextUrl = validateExternalDownloadUrl(
      location,
      options.downloadHosts,
      currentUrl,
    );
    currentUrl = nextUrl;
  }
}

function validateExternalDownloadUrl(
  value: string | URL,
  downloadHosts: readonly string[],
  baseUrl?: URL,
): URL {
  let url: URL;
  try {
    url = new URL(value, baseUrl);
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
    validateApiRedirectPath(nextUrl, restBaseUrl);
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

function validateApiRedirectPath(url: URL, restBaseUrl: URL): void {
  const basePath = restBaseUrl.pathname.endsWith("/")
    ? restBaseUrl.pathname.slice(0, -1)
    : restBaseUrl.pathname;
  const relativePath = url.pathname.slice(basePath.length) || "/";
  try {
    buildRestUrl(restBaseUrl, relativePath, url.searchParams);
  } catch {
    throw new GitHubRedirectError(
      "GitHub download redirect contains an unsafe API path",
    );
  }
}

async function paginate<TPage, TItem>(
  options: NormalizedGitHubClientOptions,
  input: GitHubRestRequest,
  paginationOptions: GitHubRestPaginationOptions<TPage, TItem> = {},
): Promise<GitHubPaginationResult<TItem>> {
  if (
    typeof paginationOptions !== "object" ||
    paginationOptions === null ||
    Array.isArray(paginationOptions)
  ) {
    throw new GitHubConfigurationError("REST pagination options must be an object");
  }
  if (input.method !== undefined && input.method !== "GET") {
    throw new GitHubConfigurationError("REST pagination only supports GET requests");
  }
  if (input.body !== undefined && input.body !== null) {
    throw new GitHubConfigurationError("REST pagination requests cannot include a body");
  }

  const maxPages = paginationOptions.maxPages === undefined
    ? DEFAULT_MAX_PAGES
    : paginationOptions.maxPages;
  const maxItems = paginationOptions.maxItems === undefined
    ? DEFAULT_MAX_ITEMS
    : paginationOptions.maxItems;
  validatePaginationBounds(maxPages, maxItems);

  const items: TItem[] = [];
  let pageRequest: GitHubRestRequest = { ...input, method: "GET" };
  let pages = 0;
  let nextUrl: string | null = null;
  let truncated = false;

  while (pages < maxPages && items.length < maxItems) {
    const currentPageUrl = buildRestUrl(
      options.restBaseUrl,
      pageRequest.path,
      pageRequest.query,
    );
    const page = await request<TPage>(options, pageRequest);
    pages += 1;

    const pageItems = paginationOptions.getItems
      ? paginationOptions.getItems(page.data as TPage)
      : defaultGetItems<TPage, TItem>(page.data);

    if (!Array.isArray(pageItems)) {
      throw new GitHubPaginationError(
        "The REST pagination item selector must return an array",
      );
    }

    const remaining = maxItems - items.length;
    if (pageItems.length > remaining) truncated = true;
    items.push(...pageItems.slice(0, remaining));

    const link = getNextLink(page.headers.get("link"));
    if (link === null) {
      nextUrl = null;
      break;
    }

    pageRequest = requestFromNextUrl(
      options.restBaseUrl,
      currentPageUrl,
      link,
      input,
    );
    nextUrl = buildRestUrl(
      options.restBaseUrl,
      pageRequest.path,
      pageRequest.query,
    ).toString();

    if (items.length >= maxItems || pages >= maxPages) {
      truncated = true;
      break;
    }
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
    typeof path !== "string" ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("?") ||
    path.includes("#") ||
    path.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(path)
  ) {
    throw new GitHubConfigurationError("REST path must be an API-relative path");
  }

  const segments = path.slice(1).split("/");
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index] ?? "";
    if (segment === "" && index !== segments.length - 1) {
      throw new GitHubConfigurationError("REST path contains an empty path segment");
    }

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
        /%(?:25)*(?:2e|2f|5c)/i.test(decoded)
      );

    if (
      decoded === "." ||
      decoded === ".." ||
      decoded.includes("\\") ||
      /[\u0000-\u001f\u007f]/.test(decoded) ||
      /%(?:25)*(?:2e|2f|5c)/i.test(decoded) ||
      containsUnsafeEncodedSlash
    ) {
      throw new GitHubConfigurationError("REST path contains an unsafe path segment");
    }
  }

  const url = new URL(baseUrl);
  const basePath = baseUrl.pathname.replace(/\/+$/, "");
  url.pathname = basePath + path;
  url.search = "";
  url.hash = "";

  if (query instanceof URLSearchParams) {
    url.search = new URLSearchParams(query).toString();
  } else if (query !== undefined) {
    if (typeof query !== "object" || query === null || Array.isArray(query)) {
      throw new GitHubConfigurationError(
        "REST query must be URLSearchParams or a key/value object",
      );
    }
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue;
      if (Array.isArray(value)) {
        for (const item of value) {
          if (!["string", "number", "boolean"].includes(typeof item)) {
            throw new GitHubConfigurationError(
              "REST query values must be strings, numbers, or booleans",
            );
          }
          if (typeof item === "number" && !Number.isFinite(item)) {
            throw new GitHubConfigurationError("REST query numbers must be finite");
          }
          params.append(key, String(item));
        }
      } else {
        if (!["string", "number", "boolean"].includes(typeof value)) {
          throw new GitHubConfigurationError(
            "REST query values must be strings, numbers, or booleans",
          );
        }
        if (typeof value === "number" && !Number.isFinite(value)) {
          throw new GitHubConfigurationError("REST query numbers must be finite");
        }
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
    let supplied: Headers;
    try {
      supplied = new Headers(input.headers);
    } catch {
      throw new GitHubConfigurationError("REST request headers are invalid");
    }
    for (const [name, value] of supplied) {
      if (PROTECTED_HEADERS.has(name.toLowerCase())) {
        throw new GitHubConfigurationError(
          "Request header " + name + " is controlled by the GitHub client",
        );
      }
      headers.set(name, value);
    }
  }

  return headers;
}

function normalizeBody(
  body: GitHubRestRequest["body"],
  headers: Headers,
): BodyInit | undefined {
  if (body === undefined || body === null) return undefined;
  if (isBodyInit(body)) return body;

  let serialized: string | undefined;
  try {
    serialized = JSON.stringify(body);
  } catch {
    throw new GitHubConfigurationError(
      "REST request body could not be serialized as JSON",
    );
  }
  if (serialized === undefined) {
    throw new GitHubConfigurationError(
      "REST request body did not produce a JSON value",
    );
  }

  if (!headers.has("content-type")) {
    headers.set("Content-Type", "application/json");
  }
  return serialized;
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
  if (header === null || header.trim() === "") return null;

  for (const part of splitLinkHeader(header)) {
    const match = /^\s*<([^>]+)>(.*)$/.exec(part);
    if (match === null) continue;
    const parameters = match[2] ?? "";
    const relation = /(?:^|;)\s*rel\s*=\s*(?:"([^"]+)"|'([^']+)'|([^;\s]+))/i.exec(parameters);
    if (relation === null) continue;
    const value = relation[1] ?? relation[2] ?? relation[3] ?? "";
    if (value.split(/\s+/).includes("next")) return match[1] ?? null;
  }

  return null;
}

function splitLinkHeader(header: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let quoted = false;
  let angleBracket = false;
  let escaped = false;

  for (let index = 0; index < header.length; index += 1) {
    const character = header[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (quoted && character === "\\") {
      escaped = true;
      continue;
    }
    if (character === '"') quoted = !quoted;
    else if (!quoted && character === "<") angleBracket = true;
    else if (!quoted && character === ">") angleBracket = false;
    else if (!quoted && !angleBracket && character === ",") {
      parts.push(header.slice(start, index).trim());
      start = index + 1;
    }
  }

  parts.push(header.slice(start).trim());
  return parts.filter(Boolean);
}

function requestFromNextUrl(
  apiBaseUrl: URL,
  currentPageUrl: URL,
  nextUrl: string,
  original: GitHubRestRequest,
): GitHubRestRequest {
  let next: URL;
  try {
    next = new URL(nextUrl, currentPageUrl);
  } catch {
    throw new GitHubConfigurationError("GitHub returned an invalid pagination URL");
  }

  if (
    next.origin !== apiBaseUrl.origin ||
    next.username !== "" ||
    next.password !== "" ||
    next.hash !== "" ||
    !isWithinConfiguredApi(next, apiBaseUrl)
  ) {
    throw new GitHubConfigurationError(
      "GitHub pagination URL changed the configured API host or path",
    );
  }

  const basePath = apiBaseUrl.pathname.endsWith("/")
    ? apiBaseUrl.pathname.slice(0, -1)
    : apiBaseUrl.pathname;
  return {
    ...original,
    path: next.pathname.slice(basePath.length) || "/",
    query: next.searchParams,
  };
}

function sanitizeErrorUrl(url: URL): string {
  const sanitized = new URL(url);
  sanitized.search = "";
  sanitized.hash = "";
  return sanitized.toString();
}
