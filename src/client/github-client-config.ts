import type {
  GitHubApiKind,
  GitHubClientOptions,
  GitHubEndpoints,
  GitHubRetryOptions,
  GitHubTokenProviderContext,
} from "./github-client-options.ts";
import {
  GitHubConfigurationError,
  GitHubCredentialError,
} from "./github-errors.ts";

const DEFAULT_ENDPOINTS: GitHubEndpoints = Object.freeze({
  restBaseUrl: "https://api.github.com",
  graphqlUrl: "https://api.github.com/graphql",
  webBaseUrl: "https://github.com",
});

const DEFAULT_DOWNLOAD_HOSTS = Object.freeze([
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
  ".blob.core.windows.net",
  ".s3.amazonaws.com",
]);

const DEFAULT_RETRY_OPTIONS: GitHubRetryOptions = Object.freeze({
  maxRetries: 2,
  baseDelayMs: 250,
  maxDelayMs: 5_000,
  retryableStatusCodes: Object.freeze([408, 429, 500, 502, 503, 504]),
});

const CLIENT_OPTION_KEYS = new Set([
  "endpoints",
  "token",
  "tokenProvider",
  "apiVersion",
  "userAgent",
  "fetch",
  "timeoutMs",
  "downloadHosts",
  "retry",
]);

const ENDPOINT_KEYS = new Set([
  "restBaseUrl",
  "graphqlUrl",
  "webBaseUrl",
  "uploadBaseUrl",
]);

const RETRY_OPTION_KEYS = new Set([
  "maxRetries",
  "baseDelayMs",
  "maxDelayMs",
  "retryableStatusCodes",
]);

export interface NormalizedGitHubClientOptions {
  readonly token: string | undefined;
  readonly tokenProvider: GitHubClientOptions["tokenProvider"] | undefined;
  readonly restBaseUrl: URL;
  readonly graphqlUrl: URL;
  readonly webBaseUrl: URL;
  readonly uploadBaseUrl: URL;
  readonly apiVersion: string;
  readonly userAgent: string;
  readonly fetch: typeof globalThis.fetch;
  readonly timeoutMs: number;
  readonly downloadHosts: readonly string[];
  readonly retry: GitHubRetryOptions | false;
}

/**
 * Validates all consumer options once, at client construction, and returns
 * an immutable configuration for the REST and GraphQL transports.
 */
export function normalizeGitHubClientOptions(
  options: GitHubClientOptions,
): NormalizedGitHubClientOptions {
  assertOptionsObject(options);
  assertSupportedKeys(options, CLIENT_OPTION_KEYS, "client");

  const hasStaticToken = options.token !== undefined;
  const hasTokenProvider = options.tokenProvider !== undefined;
  if (hasStaticToken === hasTokenProvider) {
    throw new GitHubConfigurationError(
      hasStaticToken
        ? "Configure exactly one credential source: token or tokenProvider, not both"
        : "A GitHub credential source is required: configure token or tokenProvider",
    );
  }

  let token: string | undefined;
  let tokenProvider: GitHubClientOptions["tokenProvider"];
  if (hasStaticToken) {
    if (typeof options.token !== "string") {
      throw new GitHubConfigurationError("token must be a string");
    }
    validateCredential(options.token, "token");
    token = options.token;
  } else {
    if (typeof options.tokenProvider !== "function") {
      throw new GitHubConfigurationError("tokenProvider must be a function");
    }
    tokenProvider = options.tokenProvider;
  }

  const endpoints = normalizeEndpoints(options.endpoints);
  const apiVersion = normalizeHeaderOption(
    options.apiVersion,
    "apiVersion",
    "2022-11-28",
  );
  const userAgent = normalizeHeaderOption(
    options.userAgent,
    "userAgent",
    "azh-gh",
  );

  const timeoutMs = options.timeoutMs === undefined ? 30_000 : options.timeoutMs;
  if (
    !Number.isInteger(timeoutMs) ||
    timeoutMs <= 0 ||
    timeoutMs > 2_147_483_647
  ) {
    throw new GitHubConfigurationError(
      "timeoutMs must be a positive 32-bit integer",
    );
  }

  const fetchImplementation = options.fetch === undefined ? globalThis.fetch : options.fetch;
  if (typeof fetchImplementation !== "function") {
    throw new GitHubConfigurationError(
      "fetch must be a Fetch-compatible function and globalThis.fetch must be available",
    );
  }

  return Object.freeze({
    token,
    tokenProvider,
    ...endpoints,
    apiVersion,
    userAgent,
    fetch: fetchImplementation,
    timeoutMs,
    downloadHosts: normalizeDownloadHosts(options.downloadHosts),
    retry: normalizeRetryOptions(options.retry),
  });
}

function assertOptionsObject(
  options: unknown,
): asserts options is GitHubClientOptions {
  if (
    typeof options !== "object" ||
    options === null ||
    Array.isArray(options)
  ) {
    throw new GitHubConfigurationError("Client options must be an object");
  }
}

function assertSupportedKeys(
  value: object,
  supported: ReadonlySet<string>,
  optionName: string,
): void {
  for (const key of Object.keys(value)) {
    if (!supported.has(key)) {
      throw new GitHubConfigurationError(
        "Unsupported " + optionName + " option: " + key,
      );
    }
  }
}

function normalizeEndpoints(
  endpoints: GitHubEndpoints | undefined,
): Pick<
  NormalizedGitHubClientOptions,
  "restBaseUrl" | "graphqlUrl" | "webBaseUrl" | "uploadBaseUrl"
> {
  if (endpoints === undefined) {
    const restBaseUrl = normalizeEndpoint(DEFAULT_ENDPOINTS.restBaseUrl, "REST");
    return {
      restBaseUrl,
      graphqlUrl: normalizeEndpoint(DEFAULT_ENDPOINTS.graphqlUrl, "GraphQL"),
      webBaseUrl: normalizeEndpoint(DEFAULT_ENDPOINTS.webBaseUrl, "web"),
      uploadBaseUrl: normalizeEndpoint("https://uploads.github.com", "upload"),
    };
  }

  if (typeof endpoints !== "object" || endpoints === null || Array.isArray(endpoints)) {
    throw new GitHubConfigurationError("endpoints must be an object");
  }
  assertSupportedKeys(endpoints, ENDPOINT_KEYS, "endpoint");

  const requiredKeys = ["restBaseUrl", "graphqlUrl", "webBaseUrl"] as const;
  for (const key of requiredKeys) {
    if (endpoints[key] === undefined) {
      throw new GitHubConfigurationError(
        "endpoints." + key + " is required when configuring a GitHub Enterprise host",
      );
    }
  }

  const restBaseUrl = normalizeEndpoint(endpoints.restBaseUrl, "REST");
  const uploadBaseUrl = endpoints.uploadBaseUrl === undefined
    ? restBaseUrl
    : normalizeEndpoint(endpoints.uploadBaseUrl, "upload");

  return {
    restBaseUrl,
    graphqlUrl: normalizeEndpoint(endpoints.graphqlUrl, "GraphQL"),
    webBaseUrl: normalizeEndpoint(endpoints.webBaseUrl, "web"),
    uploadBaseUrl,
  };
}

function normalizeEndpoint(value: string | URL, name: string): URL {
  if (typeof value !== "string" && !(value instanceof URL)) {
    throw new GitHubConfigurationError(
      name + " endpoint must be a string or URL",
    );
  }

  let url: URL;
  try {
    url = value instanceof URL ? new URL(value.href) : new URL(value);
  } catch {
    throw new GitHubConfigurationError(
      name + " endpoint must be a valid absolute URL",
    );
  }

  const isLoopback =
    url.hostname === "localhost" ||
    url.hostname === "127.0.0.1" ||
    url.hostname === "[::1]";

  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopback)) {
    throw new GitHubConfigurationError(
      name + " endpoint must use HTTPS (HTTP is allowed only for loopback hosts)",
    );
  }

  if (
    url.hostname === "" ||
    url.username !== "" ||
    url.password !== "" ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    throw new GitHubConfigurationError(
      name + " endpoint must have a host and must not contain credentials, query parameters, or a fragment",
    );
  }

  url.pathname = url.pathname.replace(/\/+$/, "") || "/";
  return url;
}

function normalizeHeaderOption(
  value: string | undefined,
  name: string,
  defaultValue: string,
): string {
  const normalized = value === undefined ? defaultValue : value;
  if (
    typeof normalized !== "string" ||
    normalized.trim() === "" ||
    /[\u0000-\u001f\u007f]/.test(normalized)
  ) {
    throw new GitHubConfigurationError(
      name + " must be a non-empty value without control characters",
    );
  }
  return normalized;
}

function validateCredential(token: string, name: string): void {
  if (
    token.trim() === "" ||
    token !== token.trim() ||
    /[\u0000-\u001f\u007f]/.test(token)
  ) {
    throw new GitHubConfigurationError(
      name + " must be a non-empty token without surrounding whitespace or control characters",
    );
  }
}

function normalizeDownloadHosts(
  hosts: readonly string[] | undefined,
): readonly string[] {
  const values: readonly string[] = hosts === undefined ? DEFAULT_DOWNLOAD_HOSTS : hosts;
  if (!Array.isArray(values)) {
    throw new GitHubConfigurationError("downloadHosts must be an array of hostnames");
  }

  const normalized = values.map(host => {
    if (typeof host !== "string" || host.trim() !== host || host === "") {
      throw new GitHubConfigurationError(
        "downloadHosts entries must be non-empty hostnames without whitespace",
      );
    }

    const value = host.toLowerCase();
    const isSuffix = value.startsWith(".");
    const hostname = isSuffix ? value.slice(1) : value;
    if (
      hostname === "" ||
      hostname.endsWith(".") ||
      hostname.includes("/") ||
      hostname.includes(":") ||
      hostname.includes("*") ||
      hostname.includes("@") ||
      !hostname.split(".").every(label =>
        /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label),
      )
    ) {
      throw new GitHubConfigurationError(
        "Invalid download redirect hostname: " + host,
      );
    }

    return value;
  });

  return Object.freeze([...new Set(normalized)]);
}

function normalizeRetryOptions(
  retry: false | Partial<GitHubRetryOptions> | undefined,
): GitHubRetryOptions | false {
  if (retry === undefined) return DEFAULT_RETRY_OPTIONS;
  if (retry === false) return false;
  if (typeof retry !== "object" || retry === null || Array.isArray(retry)) {
    throw new GitHubConfigurationError(
      "retry must be false or an object of retry options",
    );
  }
  assertSupportedKeys(retry, RETRY_OPTION_KEYS, "retry");

  const maxRetries = retry.maxRetries === undefined ? DEFAULT_RETRY_OPTIONS.maxRetries : retry.maxRetries;
  const baseDelayMs = retry.baseDelayMs === undefined ? DEFAULT_RETRY_OPTIONS.baseDelayMs : retry.baseDelayMs;
  const maxDelayMs = retry.maxDelayMs === undefined ? DEFAULT_RETRY_OPTIONS.maxDelayMs : retry.maxDelayMs;
  const retryableStatusCodes =
    retry.retryableStatusCodes === undefined ? DEFAULT_RETRY_OPTIONS.retryableStatusCodes : retry.retryableStatusCodes;

  if (
    !Number.isInteger(maxRetries) ||
    maxRetries < 0 ||
    maxRetries > 10
  ) {
    throw new GitHubConfigurationError(
      "retry.maxRetries must be an integer from 0 to 10",
    );
  }
  if (!Number.isFinite(baseDelayMs) || baseDelayMs < 0) {
    throw new GitHubConfigurationError(
      "retry.baseDelayMs must be a non-negative number",
    );
  }
  if (
    !Number.isFinite(maxDelayMs) ||
    maxDelayMs < baseDelayMs
  ) {
    throw new GitHubConfigurationError(
      "retry.maxDelayMs must be greater than or equal to retry.baseDelayMs",
    );
  }
  if (!Array.isArray(retryableStatusCodes)) {
    throw new GitHubConfigurationError(
      "retry.retryableStatusCodes must be an array of HTTP status codes",
    );
  }

  const statuses = Array.from(retryableStatusCodes);
  if (
    statuses.some(status =>
      !Number.isInteger(status) || status < 400 || status > 599,
    )
  ) {
    throw new GitHubConfigurationError(
      "retry.retryableStatusCodes must contain integer HTTP error codes from 400 to 599",
    );
  }

  return Object.freeze({
    maxRetries,
    baseDelayMs,
    maxDelayMs,
    retryableStatusCodes: Object.freeze([...new Set(statuses)]),
  });
}

/**
 * Resolves the credential for one request. A provider is called for every
 * request and its value is never cached or retained in normalized options.
 */
export async function resolveGitHubToken(
  options: NormalizedGitHubClientOptions,
  api: GitHubApiKind,
  endpoint: URL,
  signal?: AbortSignal,
): Promise<string> {
  if (options.token !== undefined) {
    if (signal?.aborted) throw signal.reason;
    return options.token;
  }

  const provider = options.tokenProvider;
  if (provider === undefined) {
    throw new GitHubCredentialError("No GitHub credential source is configured");
  }
  if (signal?.aborted) throw signal.reason;

  const context: GitHubTokenProviderContext = {
    api,
    host: endpoint.host,
    ...(signal === undefined ? {} : { signal }),
  };

  let token: unknown;
  try {
    const providerPromise = Promise.resolve().then(() => provider(context));
    token = signal === undefined
      ? await providerPromise
      : await resolveWithAbort(providerPromise, signal);
  } catch {
    if (signal?.aborted) throw signal.reason;
    throw new GitHubCredentialError(
      "The GitHub token provider rejected the credential request",
    );
  }

  if (signal?.aborted) throw signal.reason;
  if (
    typeof token !== "string" ||
    token.trim() === "" ||
    token !== token.trim() ||
    /[\u0000-\u001f\u007f]/.test(token)
  ) {
    throw new GitHubCredentialError(
      "The GitHub token provider must return a non-empty token without whitespace or control characters",
    );
  }

  return token;
}

function resolveWithAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const onAbort = (): void => {
      signal.removeEventListener("abort", onAbort);
      reject(signal.reason);
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      value => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      error => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}
