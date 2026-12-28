import type { GitHubApiKind } from "./github-client-options.ts";

export type GitHubHttpMethod =
  | "GET"
  | "HEAD"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE";

export type GitHubQueryValue =
  | string
  | number
  | boolean
  | readonly (string | number | boolean)[];

export type GitHubQuery =
  | URLSearchParams
  | Readonly<Record<string, GitHubQueryValue | null | undefined>>;

export type GitHubRequestBody =
  | BodyInit
  | Readonly<Record<string, unknown>>
  | readonly unknown[]
  | null;

export interface GitHubRateLimit {
  readonly limit: number | null;
  readonly remaining: number | null;
  readonly used: number | null;
  readonly resetAt: Date | null;
  readonly resource: string | null;
  /** Identifies GitHub's primary or secondary rate-limit response when known. */
  readonly kind?: "primary" | "secondary" | null;
  /** Parsed Retry-After value, in milliseconds. */
  readonly retryAfterMs: number | null;
}

export interface GitHubResponseMetadata {
  readonly api: GitHubApiKind;
  readonly status: number;
  readonly headers: Headers;
  readonly requestId: string | null;
  readonly rateLimit: GitHubRateLimit | null;
}

export interface GitHubRestRequest {
  /** API-relative path, for example /repos/octo-org/octo-repo/issues. */
  readonly path: string;
  readonly method?: GitHubHttpMethod;
  readonly query?: GitHubQuery;
  readonly headers?: HeadersInit;
  readonly body?: GitHubRequestBody;
  readonly signal?: AbortSignal;
}

export interface GitHubRestResponse<TData> extends GitHubResponseMetadata {
  readonly api: "rest";
  readonly data: TData | undefined;
}

export interface GitHubRestUploadRequest {
  /** API-relative upload path. */
  readonly path: string;
  readonly query?: GitHubQuery;
  /** MIME type of the uploaded file contents. */
  readonly contentType: string;
  /** Binary file contents. */
  readonly body: BodyInit;
  readonly signal?: AbortSignal;
}

export interface GitHubExternalDownloadRequest {
  /** Signed URL returned by a trusted GitHub API response. */
  readonly url: string | URL;
  readonly signal?: AbortSignal;
}

export interface GitHubPaginationBounds {
  readonly maxPages?: number;
  readonly maxItems?: number;
}

export interface GitHubPaginationResult<TItem> {
  readonly items: readonly TItem[];
  readonly pages: number;
  readonly hasMore: boolean;
  /** True when a page/item bound stopped pagination before all data was returned. */
  readonly truncated: boolean;
  readonly nextUrl: string | null;
  /** GraphQL cursor for the next page, when using GraphQL pagination. */
  readonly nextCursor?: string | null;
  /** GraphQL errors accumulated across pages, including errors accompanying partial data. */
  readonly errors?: readonly GitHubGraphQLErrorDetail[];
}

export interface GitHubRestPaginationOptions<TPage, TItem>
  extends GitHubPaginationBounds {
  /** Extract items from one REST page. Defaults to treating the page as an array. */
  readonly getItems?: (page: TPage) => readonly TItem[];
}

export interface GitHubRestClient {
  request<TData = unknown>(
    request: GitHubRestRequest,
  ): Promise<GitHubRestResponse<TData>>;

  /**
   * Returns the upstream response without consuming its body. The caller
   * owns and must consume or cancel the returned response body.
   */
  requestRaw(request: GitHubRestRequest): Promise<Response>;

  /** Uploads binary content through the configured trusted upload endpoint. */
  upload<TData = unknown>(
    request: GitHubRestUploadRequest,
  ): Promise<GitHubRestResponse<TData>>;

  /** Downloads a GitHub resource that may redirect to an allowlisted host. */
  download(request: GitHubRestRequest): Promise<Response>;

  /** Downloads an allowlisted external URL without sending GitHub credentials. */
  downloadUrl(request: GitHubExternalDownloadRequest): Promise<Response>;

  paginate<TPage = unknown, TItem = unknown>(
    request: GitHubRestRequest,
    options?: GitHubRestPaginationOptions<TPage, TItem>,
  ): Promise<GitHubPaginationResult<TItem>>;
}

export interface GitHubGraphQLRequest {
  readonly query: string;
  readonly operationName?: string;
  readonly variables?: Readonly<Record<string, unknown>>;
  readonly headers?: HeadersInit;
  readonly signal?: AbortSignal;
}

export interface GitHubGraphQLErrorLocation {
  readonly line: number;
  readonly column: number;
}

export interface GitHubGraphQLErrorDetail {
  readonly message: string;
  readonly locations?: readonly GitHubGraphQLErrorLocation[];
  readonly path?: readonly (string | number)[];
  readonly extensions?: Readonly<Record<string, unknown>>;
}

export interface GitHubGraphQLResponse<TData> extends GitHubResponseMetadata {
  readonly api: "graphql";
  /** Partial data is retained when GitHub returns data together with errors. */
  readonly data: TData | null;
  readonly errors: readonly GitHubGraphQLErrorDetail[];
}

export interface GitHubGraphQLPageInfo {
  readonly endCursor: string | null;
  readonly hasNextPage: boolean;
}

export interface GitHubGraphQLPaginationOptions<TData, TItem>
  extends GitHubPaginationBounds {
  readonly getItems: (data: TData) => readonly TItem[];
  readonly getPageInfo: (data: TData) => GitHubGraphQLPageInfo;
  readonly withCursor: (
    variables: Readonly<Record<string, unknown>>,
    cursor: string,
  ) => Readonly<Record<string, unknown>>;
}

export interface GitHubGraphQLClient {
  request<TData = unknown>(
    request: GitHubGraphQLRequest,
  ): Promise<GitHubGraphQLResponse<TData>>;

  paginate<TData, TItem>(
    request: GitHubGraphQLRequest,
    options: GitHubGraphQLPaginationOptions<TData, TItem>,
  ): Promise<GitHubPaginationResult<TItem>>;
}
