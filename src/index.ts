export {
  GitHubConfigurationError,
  GitHubCredentialError,
} from "./client/github-errors.ts";

export type {
  GitHubApiKind,
  GitHubClientBaseOptions,
  GitHubClientOptions,
  GitHubEndpoints,
  GitHubRetryOptions,
  GitHubTokenProvider,
  GitHubTokenProviderContext,
} from "./client/github-client-options.ts";

export type {
  GitHubExternalDownloadRequest,
  GitHubGraphQLClient,
  GitHubGraphQLErrorDetail,
  GitHubGraphQLErrorLocation,
  GitHubGraphQLPageInfo,
  GitHubGraphQLPaginationOptions,
  GitHubGraphQLRequest,
  GitHubGraphQLResponse,
  GitHubHttpMethod,
  GitHubPaginationBounds,
  GitHubPaginationResult,
  GitHubQuery,
  GitHubQueryValue,
  GitHubRateLimit,
  GitHubRequestBody,
  GitHubResponseMetadata,
  GitHubRestClient,
  GitHubRestPaginationOptions,
  GitHubRestRequest,
  GitHubRestResponse,
  GitHubRestUploadRequest,
} from "./client/github-api-types.ts";
