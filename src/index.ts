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

export { createGitHubHttpHandler } from "./http/github-http-handler.ts";
export type { GitHubHttpHandlerOptions } from "./http/github-http-handler.ts";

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

export { registerReviewOperations } from "./operations/review/review.operations.ts";
export type {
  GitHubReviewsApi,
  ReviewPullRequestIdentity,
  ReviewCommentIdentity,
  ReviewDismissInput,
  ReviewInlineCommentCreateInput,
  ReviewCommentReplyInput,
  ReviewCommentUpdateInput,
  ReviewThreadIdentity,
  ReviewCommentReactionInput,
  ReviewCommentReactionDeleteInput,
} from "./operations/review/review.operations.ts";
export type {
  GitHubReviewComment,
  GitHubReviewThread,
  GitHubReviewThreadComment,
  GitHubReviewReaction,
  GitHubReviewReactionContent,
  GitHubReviewDismissal,
  GitHubReviewThreadResolution,
} from "./operations/review/review.types.ts";

export { registerRepositoryOperations } from "./operations/repository/repository.operations.ts";
export type {
  GitHubRepositoriesApi,
  RepositoryIdentity,
  RepositoryListInput,
  RepositoryCreateInput,
  RepositoryUpdateInput,
  RepositoryForkInput,
  BranchListInput,
  BranchIdentity,
  BranchCreateInput,
  RepositoryCompareInput,
  RepositoryContentInput,
  RepositoryFileWriteInput,
  RepositoryFileDeleteInput,
  RepositoryTopicsInput,
  RepositorySearchInput,
  RepositoryRenameInput,
  RepositoryArchiveInput,
  RepositorySyncForkInput,
  RepositoryTagListInput,
  RepositoryCommitListInput,
  RepositoryCommitInput,
  RepositoryRefInput,
  RepositoryCreateRefInput,
  RepositoryUpdateRefInput,
  CollaboratorListInput,
  CollaboratorInput,
  DeployKeyCreateInput,
  DeployKeyDeleteInput,
  AutolinkCreateInput,
  AutolinkDeleteInput,
  BranchProtectionInput,
  RepositoryContributorListInput,
  RepositorySecurityInput,
} from "./operations/repository/repository.operations.ts";
export type {
  GitHubRepository,
  GitHubBranch,
  GitHubGitRef,
  GitHubRepositoryContentItem,
  GitHubRepositoryContent,
  GitHubRepositoryTag,
  GitHubRepositoryCommit,
  GitHubRepositoryComparison,
  GitHubRepositoryCollaborator,
  GitHubRepositoryDeployKey,
  GitHubRepositoryAutolink,
  GitHubRepositoryContributor,
  GitHubRepositorySearchResult,
} from "./operations/repository/repository.types.ts";

export { registerSearchOperations } from "./operations/search/search.operations.ts";
export type {
  GitHubSearchApi,
} from "./operations/search/search.operations.ts";
export type {
  GitHubSearchInput,
  GitHubSearchOrder,
  GitHubSearchRepositoriesInput,
  GitHubSearchCodeInput,
  GitHubSearchIssuesInput,
  GitHubSearchPullRequestsInput,
  GitHubSearchCommitsInput,
  GitHubSearchUsersInput,
  GitHubSearchRepositoriesSort,
  GitHubSearchCodeSort,
  GitHubSearchIssuesSort,
  GitHubSearchCommitsSort,
  GitHubSearchUsersSort,
  GitHubSearchResult,
  GitHubCodeSearchItem,
  GitHubCommitSearchItem,
  GitHubUserSearchItem,
  GitHubIssueSearchItem,
  GitHubPullRequestSearchItem,
} from "./operations/search/search.types.ts";

export {
  GitHubDiscussionGraphQLError,
  registerDiscussionOperations,
} from "./operations/discussion/discussion.operations.ts";
export type {
  GitHubDiscussionsApi,
} from "./operations/discussion/discussion.operations.ts";
export type {
  GitHubDiscussion,
  GitHubDiscussionCategory,
  GitHubDiscussionComment,
  GitHubDiscussionReaction,
  GitHubDiscussionReactionContent,
  GitHubDiscussionPaginationResult,
  GitHubDiscussionRepositoryInput,
  GitHubDiscussionIdentity,
  GitHubDiscussionListInput,
  GitHubDiscussionCreateInput,
  GitHubDiscussionUpdateInput,
  GitHubDiscussionNodeIdentity,
  GitHubDiscussionCommentCreateInput,
  GitHubDiscussionCommentReplyInput,
  GitHubDiscussionCommentIdentity,
  GitHubDiscussionCommentUpdateInput,
  GitHubDiscussionAnswerInput,
  GitHubDiscussionReactionListInput,
  GitHubDiscussionReactionInput,
} from "./operations/discussion/discussion.types.ts";

export {
  GitHubProjectGraphQLError,
  registerProjectOperations,
} from "./operations/project/project.operations.ts";
export type {
  GitHubProjectsApi,
} from "./operations/project/project.operations.ts";
export type {
  GitHubProjectOwnerType,
  GitHubProjectV2,
  GitHubProjectV2BaseField,
  GitHubProjectV2Field,
  GitHubProjectV2SingleSelectField,
  GitHubProjectV2MultiSelectField,
  GitHubProjectV2IterationField,
  GitHubProjectV2FieldConfiguration,
  GitHubProjectV2SingleSelectOption,
  GitHubProjectV2IssueContent,
  GitHubProjectV2PullRequestContent,
  GitHubProjectV2DraftIssueContent,
  GitHubProjectV2ItemContent,
  GitHubProjectV2Item,
  GitHubProjectsPaginationResult,
  GitHubProjectOwnerInput,
  GitHubProjectIdentity,
  GitHubProjectCreateInput,
  GitHubProjectUpdateInput,
  GitHubProjectNodeIdentity,
  GitHubProjectItemIdentity,
  GitHubProjectItemAddInput,
  GitHubProjectFieldValue,
  GitHubProjectItemFieldUpdateInput,
  GitHubProjectDraftIssueCreateInput,
  GitHubProjectItemPositionInput,
  GitHubProjectV2SingleSelectFieldOptionInput,
  GitHubProjectV2Iteration,
  GitHubProjectV2IterationInput,
  GitHubProjectV2IterationFieldConfigurationInput,
  GitHubProjectFieldCreateInput,
  GitHubProjectFieldIdentity,
  GitHubProjectFieldUpdateInput,
  GitHubProjectRepositoryInput,
  GitHubProjectCopyInput,
} from "./operations/project/project.types.ts";

export { registerLabelOperations } from "./operations/label/label.operations.ts";

export { registerChecksOperations } from "./operations/check/check.operations.ts";
export type {
  GitHubChecksApi,
  GitHubCheckRunsApi,
  GitHubCheckSuitesApi,
} from "./operations/check/check.operations.ts";
export type {
  GitHubCheckAnnotation,
  GitHubCheckAnnotationInput,
  GitHubCheckAnnotationLevel,
  GitHubCheckListOptions,
  GitHubCheckRun,
  GitHubCheckRunAction,
  GitHubCheckRunAnnotationsInput,
  GitHubCheckRunConclusion,
  GitHubCheckRunConclusionInput,
  GitHubCheckRunCreateInput,
  GitHubCheckRunImage,
  GitHubCheckRunList,
  GitHubCheckRunListForRefInput,
  GitHubCheckRunOutput,
  GitHubCheckRunStatus,
  GitHubCheckRunUpdateInput,
  GitHubCheckRunWritableStatus,
  GitHubCheckSuite,
  GitHubCheckSuiteCreateInput,
  GitHubCheckSuiteIdentity,
  GitHubCheckSuiteList,
  GitHubCheckSuiteListForRefInput,
  GitHubCheckSuiteListOptions,
  GitHubCheckSuiteListRunsInput,
  GitHubCheckSuitePreferencesUpdateInput,
} from "./operations/check/check.types.ts";

export { registerCommitStatusesOperations } from "./operations/status/status.operations.ts";
export type {
  GitHubCommitStatusesApi,
} from "./operations/status/status.operations.ts";
export type {
  GitHubCommitCombinedStatus,
  GitHubCommitStatus,
  GitHubCommitStatusCreateInput,
  GitHubCommitStatusListInput,
  GitHubCommitStatusState,
  GitHubCommitStatusTarget,
} from "./operations/status/status.types.ts";

export type {
  GitHubLabelsApi,
} from "./operations/label/label.operations.ts";
export type {
  GitHubLabel,
  GitHubLabelActor,
  GitHubLabelIdentity,
  GitHubLabelListInput,
  GitHubLabelCreateInput,
  GitHubLabelUpdateInput,
} from "./operations/label/label.types.ts";

export { registerActionsOperations } from "./operations/action/actions.operations.ts";
export type { GitHubActionsApi } from "./operations/action/actions.types.ts";
export type {
  GitHubActionWorkflow,
  GitHubWorkflowRun,
  GitHubWorkflowJob,
  GitHubWorkflowJobStep,
  GitHubWorkflowArtifact,
  GitHubActionsRunStatus,
  GitHubActionsRunConclusion,
  GitHubActionsRepositoryCoordinates,
  GitHubActionsWorkflowIdentity,
  GitHubActionsRunIdentity,
  GitHubActionsRunAttemptIdentity,
  GitHubActionsJobIdentity,
  GitHubActionsWorkflowListInput,
  GitHubActionsWorkflowDispatchInput,
  GitHubActionsRunListInput,
  GitHubActionsRunGetInput,
  GitHubActionsRunRerunInput,
  GitHubActionsJobRerunInput,
  GitHubActionsPendingDeploymentReviewInput,
  GitHubActionsJobListInput,
  GitHubActionsArtifactListInput,
  GitHubActionsRunAttemptGetInput,
  GitHubActionsRunAttemptJobsInput,
  GitHubActionsArtifactDownloadInput,
  GitHubActionsWatchRunInput,
  GitHubActionsWorkflowList,
  GitHubActionsRunList,
  GitHubActionsJobList,
  GitHubActionsArtifactList,
  GitHubActionsRunApproval,
  GitHubActionsPendingDeployment,
} from "./operations/action/actions.types.ts";

export { createGitHubMcpTools, registerGitHubMcpTools } from "./mcp/github-mcp-tools.ts";
export type {
  GitHubMcpContent,
  GitHubMcpToolAnnotations,
  GitHubMcpToolDefinition,
  GitHubMcpToolRegistrar,
  GitHubMcpToolResult,
  GitHubMcpTools,
  GitHubMcpToolsOptions,
} from "./mcp/github-mcp-tools.ts";

export { resolveGitHubToken, runGitHubMcpStdioBin } from "./mcp/stdio-bin.ts";
export type {
  GitHubMcpStdioBinOptions,
} from "./mcp/stdio-bin.ts";
export { startGitHubMcpStdioServer } from "./mcp/stdio-server.ts";
export type {
  GitHubMcpStdioServer,
  GitHubMcpStdioServerInfo,
  GitHubMcpStdioServerOptions,
} from "./mcp/stdio-server.ts";
