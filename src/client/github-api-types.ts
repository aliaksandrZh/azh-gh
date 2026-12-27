import type { GitHubApiKind } from "./github-client-options.ts";
import type { GitHubOperationRegistry } from "../operations/operation-registry.ts";
import type { GitHubRepositoriesApi } from "../operations/repository/repository.operations.ts";
import type { GitHubIssuesApi } from "../operations/issue/issue.operations.ts";
import type { GitHubPullRequestsApi } from "../operations/pull-request/pull-request.operations.ts";
import type { GitHubReviewsApi } from "../operations/review/review.operations.ts";
import type { GitHubSearchApi } from "../operations/search/search.operations.ts";
import type { GitHubActionsApi } from "../operations/action/actions.operations.ts";
import type { GitHubGistsApi } from "../operations/gist/gist.operations.ts";
import type { GitHubReleasesApi } from "../operations/release/release.operations.ts";
import type { GitHubDiscussionsApi } from "../operations/discussion/discussion.operations.ts";
import type { GitHubProjectsApi } from "../operations/project/project.operations.ts";
import type { GitHubUsersApi } from "../operations/user/user.operations.ts";
import type { GitHubOrganizationsApi } from "../operations/organization/organization.operations.ts";
import type { GitHubSshKeysApi, GitHubGpgKeysApi } from "../operations/key/key.operations.ts";
import type { GitHubVariablesApi } from "../operations/variable/variable.operations.ts";
import type { GitHubLabelsApi } from "../operations/label/label.operations.ts";
import type { GitHubMilestonesApi } from "../operations/milestone/milestone.operations.ts";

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

export interface GitHubRestRequest {
  /** API-relative path, for example `/repos/octo-org/octo-repo/issues`. */
  readonly path: string;
  readonly method?: GitHubHttpMethod;
  readonly query?: GitHubQuery;
  readonly headers?: HeadersInit;
  readonly body?: GitHubRequestBody;
  readonly signal?: AbortSignal;
}

export interface GitHubRateLimit {
  readonly limit: number | null;
  readonly remaining: number | null;
  readonly used: number | null;
  readonly resetAt: Date | null;
  readonly resource: string | null;
  readonly retryAfterMs: number | null;
}

export interface GitHubResponseMetadata {
  readonly api: GitHubApiKind;
  readonly status: number;
  readonly headers: Headers;
  readonly requestId: string | null;
  readonly rateLimit: GitHubRateLimit | null;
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
  /** Binary file contents. Stream bodies are supported by the Node fetch implementation. */
  readonly body: BodyInit;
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

export interface GitHubExternalDownloadRequest {
  /** Signed URL returned by a trusted GitHub API response, such as an attestation bundle URL. */
  readonly url: string | URL;
  readonly signal?: AbortSignal;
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

  /**
   * Uploads binary content to the configured GitHub uploads endpoint.
   * The endpoint is consumer-configured/trusted and receives the consumer's
   * GitHub token; arbitrary URLs are not accepted.
   */
  upload<TData = unknown>(
    request: GitHubRestUploadRequest,
  ): Promise<GitHubRestResponse<TData>>;

  /**
   * Downloads a GitHub resource that may redirect to an external signed URL.
   * External redirect hosts are validated and never receive GitHub credentials.
   */
  download(request: GitHubRestRequest): Promise<Response>;

  /**
   * Downloads a signed external URL without sending GitHub credentials.
   * The initial URL and every redirect must use an allowed HTTPS download host.
   */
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

import type { GitHubCodespacesApi } from "../operations/codespace/codespace.operations.ts";
import type { GitHubNotificationsApi } from "../operations/notification/notification.operations.ts";
import type { GitHubWebhooksApi } from "../operations/webhook/webhook.operations.ts";
import type { GitHubDeploymentsApi } from "../operations/deployment/deployment.operations.ts";
import type { GitHubEnvironmentsApi } from "../operations/environment/environment.operations.ts";
import type { GitHubChecksApi } from "../operations/check/check.operations.ts";
import type { GitHubCommitStatusesApi } from "../operations/status/status.operations.ts";
import type { GitHubPackagesApi } from "../operations/package/package.operations.ts";
import type { GitHubAttestationsApi } from "../operations/attestation/attestation.operations.ts";
import type { GitHubRulesetsApi } from "../operations/ruleset/ruleset.operations.ts";
import type { GitHubSecretsApi } from "../operations/secret/secret.operations.ts";

export interface GitHubClient {
  readonly rest: GitHubRestClient;
  readonly graphql: GitHubGraphQLClient;
  readonly operations: GitHubOperationRegistry;
  readonly repositories: GitHubRepositoriesApi;
  readonly issues: GitHubIssuesApi;
  readonly pullRequests: GitHubPullRequestsApi;
  readonly reviews: GitHubReviewsApi;
  readonly search: GitHubSearchApi;
  readonly actions: GitHubActionsApi;
  readonly gists: GitHubGistsApi;
  readonly releases: GitHubReleasesApi;
  readonly discussions: GitHubDiscussionsApi;
  readonly projects: GitHubProjectsApi;
  readonly users: GitHubUsersApi;
  readonly organizations: GitHubOrganizationsApi;
  readonly sshKeys: GitHubSshKeysApi;
  readonly gpgKeys: GitHubGpgKeysApi;
  readonly variables: GitHubVariablesApi;
  readonly labels: GitHubLabelsApi;
  readonly milestones: GitHubMilestonesApi;
  readonly rulesets: GitHubRulesetsApi;
  readonly secrets: GitHubSecretsApi;
  readonly codespaces: GitHubCodespacesApi;
  readonly notifications: GitHubNotificationsApi;
  readonly webhooks: GitHubWebhooksApi;
  readonly deployments: GitHubDeploymentsApi;
  readonly environments: GitHubEnvironmentsApi;
  readonly checks: GitHubChecksApi;
  readonly commitStatuses: GitHubCommitStatusesApi;
  readonly packages: GitHubPackagesApi;
  readonly attestations: GitHubAttestationsApi;
  readonly endpoints: Readonly<{
    restBaseUrl: URL;
    graphqlUrl: URL;
    webBaseUrl: URL;
  }>;
}
