export interface GitHubEndpoints {
  readonly restBaseUrl: string | URL;
  readonly graphqlUrl: string | URL;
  readonly webBaseUrl: string | URL;
  /**
   * Release asset upload endpoint. Defaults to uploads.github.com for
   * GitHub.com and the REST endpoint for GitHub Enterprise.
   */
  readonly uploadBaseUrl?: string | URL;
}

export type GitHubApiKind = "rest" | "graphql";

export interface GitHubTokenProviderContext {
  readonly api: GitHubApiKind;
  readonly host: string;
  readonly signal?: AbortSignal;
}

export type GitHubTokenProvider = (
  context: GitHubTokenProviderContext,
) => string | undefined | Promise<string | undefined>;

export interface GitHubRetryOptions {
  readonly maxRetries: number;
  readonly baseDelayMs: number;
  readonly maxDelayMs: number;
  readonly retryableStatusCodes: readonly number[];
}

export interface GitHubSecretEncryptionProvider {
  /**
   * Encrypt a secret with GitHub's LibSodium sealed-box construction.
   * The returned value must be standard Base64 ciphertext.
   */
  seal(
    publicKey: string,
    plaintext: string,
    signal?: AbortSignal,
  ): string | Promise<string>;
}

export interface GitHubClientBaseOptions {
  /**
   * API endpoints for the configured GitHub host.
   *
   * When omitted, GitHub.com endpoints are used. GitHub Enterprise consumers
   * must provide all three endpoints explicitly.
   */
  readonly endpoints?: GitHubEndpoints;
  readonly apiVersion?: string;
  readonly userAgent?: string;
  readonly fetch?: typeof globalThis.fetch;
  readonly timeoutMs?: number;
  /**
   * Allowed hostnames for external download redirects. Exact hostnames are
   * matched exactly; entries starting with "." allow that DNS suffix.
   * Defaults cover GitHub's documented asset and Actions storage hosts.
   */
  readonly downloadHosts?: readonly string[];
  /**
   * Optional caller-owned LibSodium sealed-box implementation for Actions secrets.
   * The package never implements cryptographic primitives itself.
   */
  readonly secretEncryptionProvider?: GitHubSecretEncryptionProvider;
  /**
   * Set to false to disable retries. When enabled, retries apply only to
   * retry-safe requests; mutations are not automatically replayed.
   */
  readonly retry?: false | Partial<GitHubRetryOptions>;
}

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
