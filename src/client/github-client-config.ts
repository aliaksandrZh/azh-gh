import type {
  GitHubClientOptions,
  GitHubEndpoints,
  GitHubRetryOptions,
} from "./github-client-options.ts";
import {
  GitHubConfigurationError,
  GitHubCredentialError,
} from "./github-errors.ts";

const DEFAULT_ENDPOINTS: GitHubEndpoints = {
  restBaseUrl: "https://api.github.com",
  graphqlUrl: "https://api.github.com/graphql",
  webBaseUrl: "https://github.com",
};

const DEFAULT_DOWNLOAD_HOSTS = [
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
  ".blob.core.windows.net",
  ".s3.amazonaws.com",
] as const;

const DEFAULT_RETRY_OPTIONS: GitHubRetryOptions = {
  maxRetries: 2,
  baseDelayMs: 250,
  maxDelayMs: 5_000,
  retryableStatusCodes: [408, 429, 500, 502, 503, 504],
};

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

export function normalizeGitHubClientOptions(
  options: GitHubClientOptions,
): NormalizedGitHubClientOptions {
  const endpoints = options.endpoints ?? DEFAULT_ENDPOINTS;
  const restBaseUrl = normalizeEndpoint(endpoints.restBaseUrl, "REST");
  const graphqlUrl = normalizeEndpoint(endpoints.graphqlUrl, "GraphQL");
  const webBaseUrl = normalizeEndpoint(endpoints.webBaseUrl, "web");
  const uploadBaseUrl = endpoints.uploadBaseUrl === undefined
    ? restBaseUrl.hostname === "api.github.com"
      ? normalizeEndpoint("https://uploads.github.com", "upload")
      : restBaseUrl
    : normalizeEndpoint(endpoints.uploadBaseUrl, "upload");

  const timeoutMs = options.timeoutMs ?? 30_000;
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 2_147_483_647) {
    throw new GitHubConfigurationError("timeoutMs must be a positive 32-bit integer");
  }

  const apiVersion = options.apiVersion ?? "2022-11-28";
  if (apiVersion.trim() === "" || /[\r\n]/.test(apiVersion)) {
    throw new GitHubConfigurationError("apiVersion must be a non-empty single-line value");
  }

  const userAgent = options.userAgent ?? "azh-gh";
  if (userAgent.trim() === "" || /[\r\n]/.test(userAgent)) {
    throw new GitHubConfigurationError("userAgent must be a non-empty single-line value");
  }

  const token = "token" in options ? options.token : undefined;
  const tokenProvider = "tokenProvider" in options ? options.tokenProvider : undefined;
  if (token !== undefined && (token.trim() === "" || /[\r\n]/.test(token))) {
    throw new GitHubConfigurationError("token must be a non-empty single-line value");
  }

  return {
    token,
    tokenProvider,
    restBaseUrl,
    graphqlUrl,
    webBaseUrl,
    uploadBaseUrl,
    apiVersion,
    userAgent,
    fetch: options.fetch ?? globalThis.fetch,
    timeoutMs,
    downloadHosts: normalizeDownloadHosts(options.downloadHosts),
    retry: normalizeRetryOptions(options.retry),
  };
}

function normalizeEndpoint(value: string | URL, name: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new GitHubConfigurationError(`${name} endpoint must be a valid absolute URL`);
  }

  const localHttp =
    url.protocol === "http:" &&
    (url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "[::1]" ||
      url.hostname === "::1");

  if (url.protocol !== "https:" && !localHttp) {
    throw new GitHubConfigurationError(`${name} endpoint must use HTTPS`);
  }
  if (url.username !== "" || url.password !== "" || url.search !== "" || url.hash !== "") {
    throw new GitHubConfigurationError(
      `${name} endpoint must not contain credentials, query parameters, or a fragment`,
    );
  }

  url.pathname = url.pathname.replace(/\/+$/, "");
  return url;
}


function normalizeDownloadHosts(hosts: readonly string[] | undefined): readonly string[] {
  const values = hosts ?? DEFAULT_DOWNLOAD_HOSTS;
  const normalized = values.map(host => host.toLowerCase().trim());

  for (const host of normalized) {
    const suffix = host.startsWith(".");
    const hostname = suffix ? host.slice(1) : host;
    if (
      hostname === "" ||
      hostname.includes("/") ||
      hostname.includes(":") ||
      hostname.includes("*") ||
      hostname.includes("@") ||
      hostname.endsWith(".") ||
      !hostname.split(".").every(label =>
        /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label),
      )
    ) {
      throw new GitHubConfigurationError(`Invalid download redirect hostname: ${host}`);
    }
  }

  return [...new Set(normalized)];
}

function normalizeRetryOptions(
  retry: false | Partial<GitHubRetryOptions> | undefined,
): GitHubRetryOptions | false {
  if (retry === false) return false;

  const normalized: GitHubRetryOptions = {
    ...DEFAULT_RETRY_OPTIONS,
    ...retry,
    retryableStatusCodes:
      retry?.retryableStatusCodes ?? DEFAULT_RETRY_OPTIONS.retryableStatusCodes,
  };

  if (
    !Number.isInteger(normalized.maxRetries) ||
    normalized.maxRetries < 0 ||
    normalized.maxRetries > 10
  ) {
    throw new GitHubConfigurationError("retry.maxRetries must be an integer from 0 to 10");
  }
  if (!Number.isFinite(normalized.baseDelayMs) || normalized.baseDelayMs < 0) {
    throw new GitHubConfigurationError("retry.baseDelayMs must be a non-negative number");
  }
  if (
    !Number.isFinite(normalized.maxDelayMs) ||
    normalized.maxDelayMs < normalized.baseDelayMs
  ) {
    throw new GitHubConfigurationError(
      "retry.maxDelayMs must be greater than or equal to retry.baseDelayMs",
    );
  }
  if (
    normalized.retryableStatusCodes.some(
      status => !Number.isInteger(status) || status < 400 || status > 599,
    )
  ) {
    throw new GitHubConfigurationError("retry.retryableStatusCodes must contain HTTP error codes");
  }

  return normalized;
}

export async function resolveGitHubToken(
  options: NormalizedGitHubClientOptions,
  api: "rest" | "graphql",
  url: URL,
  signal: AbortSignal,
): Promise<string | undefined> {
  if (options.token !== undefined) return options.token;
  if (options.tokenProvider === undefined) {
    throw new GitHubCredentialError("No GitHub credential source is configured");
  }

  signal.throwIfAborted();
  let token: string | undefined;
  try {
    token = await resolveWithAbort(
      Promise.resolve().then(() =>
        options.tokenProvider?.({
          api,
          host: url.hostname,
          signal,
        }),
      ),
      signal,
    );
  } catch {
    if (signal.aborted) throw signal.reason;
    throw new GitHubCredentialError("The GitHub token provider failed");
  }

  signal.throwIfAborted();
  if (token !== undefined && (
    typeof token !== "string" ||
    token.trim() === "" ||
    /[\r\n]/.test(token)
  )) {
    throw new GitHubCredentialError("The GitHub token provider returned an invalid token");
  }
  return token;
}

function resolveWithAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const cleanup = (): void => signal.removeEventListener("abort", onAbort);
    const onAbort = (): void => {
      cleanup();
      reject(signal.reason);
    };

    if (signal.aborted) {
      reject(signal.reason);
      return;
    }

    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      value => {
        cleanup();
        resolve(value);
      },
      error => {
        cleanup();
        reject(error);
      },
    );
  });
}
