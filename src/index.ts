export {
  GitHubConfigurationError,
  GitHubCredentialError,
  GitHubApiValidationError,
  GitHubGraphQLError,
  GitHubRateLimitError,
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

export { createGitHubClient } from "./client/github-client.ts";
export type {
  GitHubClient,
  GitHubClientEndpoints,
} from "./client/github-client.ts";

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

export {
  GitHubAbortError,
  GitHubHttpError,
  GitHubPaginationError,
  GitHubRedirectError,
  GitHubResponseError,
  GitHubTimeoutError,
  GitHubTransportError,
} from "./client/github-errors.ts";

export type {
  GitHubHttpErrorOptions,
  GitHubValidationError,
} from "./client/github-errors.ts";

export { createGitHubRestClient } from "./client/rest-client.ts";
export { createGitHubGraphQLClient } from "./client/graphql-client.ts";

export {
  GitHubOperationAlreadyRegisteredError,
  GitHubOperationDefinitionError,
  GitHubOperationInputError,
  GitHubOperationNotFoundError,
  GitHubOperationRegistryError,
} from "./operations/operation-errors.ts";
export { GitHubOperationRegistry } from "./operations/operation-registry.ts";
export {
  GitHubJsonSchemaDefinitionError,
  validateGitHubJsonSchema,
} from "./operations/json-schema.ts";
export type {
  GitHubJsonSchema,
  GitHubJsonSchemaType,
  GitHubJsonSchemaValidationIssue,
} from "./operations/json-schema.ts";
export type {
  GitHubOperationAccess,
  GitHubOperationClient,
  GitHubOperationContext,
  GitHubOperationDefinition,
  GitHubOperationDescriptor,
} from "./operations/operation.ts";
export type {
  GitHubOperationRegistryOptions,
} from "./operations/operation-registry.ts";

export {
  registerIssueOperations,
} from "./operations/issue/issue.operations.ts";
export type {
  GitHubIssuesApi,
  IssueIdentity,
  IssueListInput,
  IssueCreateInput,
  IssueUpdateInput,
  IssueCommentIdentity,
  IssueCommentCreateInput,
  IssueCommentUpdateInput,
  IssueLabelsInput,
  IssueLabelRemoveInput,
  IssueAssigneesInput,
  IssueLockInput,
  IssueReactionInput,
  IssueReactionDeleteInput,
  IssueTransferInput,
  IssuePinInput,
  IssueSubIssueListInput,
  IssueSubIssueAddInput,
  IssueSubIssueRemoveInput,
  IssueSubIssueReprioritizeInput,
  IssueDependencyListInput,
  IssueDependencyChangeInput,
  IssueTypeAssignmentInput,
  IssueTypeRecord,
} from "./operations/issue/issue.operations.ts";
export type {
  GitHubApiRecord,
  GitHubIssue,
  GitHubIssueComment,
  GitHubIssueListItem,
  GitHubPullRequestIssue,
  GitHubIssueType,
} from "./operations/issue/issue.types.ts";

export { registerPullRequestOperations } from "./operations/pull-request/pull-request.operations.ts";
export type {
  GitHubPullRequestsApi,
  PullRequestIdentity,
  PullRequestListInput,
  PullRequestCreateInput,
  PullRequestUpdateInput,
  PullRequestMergeInput,
  PullRequestReviewInput,
  PullRequestReviewersInput,
  PullRequestUpdateBranchInput,
  PullRequestAutoMergeInput,
  PullRequestAutoMergeToggleInput,
  PullRequestRevertInput,
  PullRequestCheckRunsInput,
  PullRequestChecksInput,
  PullRequestCheckSuitesInput,
} from "./operations/pull-request/pull-request.operations.ts";
export type {
  GitHubPullRequest,
  GitHubPullRequestFile,
  GitHubPullRequestReview,
} from "./operations/pull-request/pull-request.types.ts";
