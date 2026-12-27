export { createGitHubClient } from "./client/github.client.ts";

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
  GitHubClient,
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
} from "./client/github-api-types.ts";

export {
  GitHubAbortError,
  GitHubConfigurationError,
  GitHubCredentialError,
  GitHubHttpError,
  GitHubGraphQLExecutionError,
  GitHubPaginationError,
  GitHubResponseError,
  GitHubTimeoutError,
  GitHubTransportError,
} from "./client/github-errors.ts";

export type {
  GitHubHttpErrorOptions,
  GitHubValidationError,
} from "./client/github-errors.ts";
