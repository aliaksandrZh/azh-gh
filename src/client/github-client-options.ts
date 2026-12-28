export type GitHubApiKind = "rest" | "graphql";

export interface GitHubEndpoints {
  /** Base URL for the GitHub REST API. */
  readonly restBaseUrl: string | URL;
  /** Full URL of the GitHub GraphQL endpoint. */
  readonly graphqlUrl: string | URL;
  /** Base URL of the GitHub web application. */
  readonly webBaseUrl: string | URL;
  /**
   * Upload endpoint used for release assets.
   * Defaults to uploads.github.com on GitHub.com and the REST endpoint on
   * GitHub Enterprise.
   */
  readonly uploadBaseUrl?: string | URL;
}

export interface GitHubTokenProviderContext {
  /** The API for which a credential is being requested. */
  readonly api: GitHubApiKind;
  /** Configured endpoint host, including a non-default port when present. */
  readonly host: string;
  /** Present when the request has an AbortSignal. */
  readonly signal?: AbortSignal;
}

/**
 * Supplies a credential for one API request. The package does not cache or
 * persist the returned token.
 */
export type GitHubTokenProvider = (
  context: GitHubTokenProviderContext,
) => string | Promise<string>;

export interface GitHubRetryOptions {
  readonly maxRetries: number;
  readonly baseDelayMs: number;
  readonly maxDelayMs: number;
  readonly retryableStatusCodes: readonly number[];
}

export interface GitHubClientBaseOptions {
  /**
   * Omit for GitHub.com defaults. When provided, REST, GraphQL, and web
   * endpoints must all be explicitly configured (GitHub Enterprise).
   */
  readonly endpoints?: GitHubEndpoints;
  /** Value used for the X-GitHub-Api-Version request header. */
  readonly apiVersion?: string;
  /** Value used for the User-Agent request header. */
  readonly userAgent?: string;
  /** Consumer-supplied Fetch implementation. Defaults to globalThis.fetch. */
  readonly fetch?: typeof globalThis.fetch;
  /** Per-request timeout in milliseconds. Defaults to 30 seconds. */
  readonly timeoutMs?: number;
  /**
   * Allowed HTTPS hostnames for external download redirects. Exact entries
   * match one hostname; entries prefixed with "." match that DNS suffix.
   */
  readonly downloadHosts?: readonly string[];
  /** Set to false to disable retries. Defaults are documented in README.md. */
  readonly retry?: false | Partial<GitHubRetryOptions>;
}

/**
 * Exactly one credential source is required. The consumer owns token
 * discovery, refresh, authorization, and storage.
 */
export type GitHubClientOptions = GitHubClientBaseOptions &
  (
    | {
        readonly token: string;
        readonly tokenProvider?: never;
      }
    | {
        readonly tokenProvider: GitHubTokenProvider;
        readonly token?: never;
      }
  );
