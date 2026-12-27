export { createGitHubClient } from "./client/github.client.ts";

export type {
  GitHubApiKind,
  GitHubClientBaseOptions,
  GitHubClientOptions,
  GitHubEndpoints,
  GitHubRetryOptions,
  GitHubSecretEncryptionProvider,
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
  GitHubRestUploadRequest,
  GitHubExternalDownloadRequest,
} from "./client/github-api-types.ts";

export {
  GitHubAbortError,
  GitHubConfigurationError,
  GitHubCredentialError,
  GitHubHttpError,
  GitHubGraphQLExecutionError,
  GitHubPaginationError,
  GitHubResponseError,
  GitHubRedirectError,
  GitHubTimeoutError,
  GitHubTransportError,
} from "./client/github-errors.ts";

export type {
  GitHubHttpErrorOptions,
  GitHubValidationError,
} from "./client/github-errors.ts";

export { GitHubOperationRegistry } from "./operations/operation-registry.ts";
export {
  GitHubOperationInputError,
  GitHubOperationNotFoundError,
} from "./operations/operation-errors.ts";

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

export type { GitHubRepositoriesApi } from "./operations/repository/repository.operations.ts";

export type {
  GitHubApiRecord,
  GitHubBranch,
  GitHubRepository,
} from "./operations/github-domain-types.ts";

export type { GitHubIssuesApi } from "./operations/issue/issue.operations.ts";

export type {
  GitHubIssue,
  GitHubIssueComment,
} from "./operations/github-domain-types.ts";

export type { GitHubPullRequestsApi } from "./operations/pull-request/pull-request.operations.ts";

export type {
  GitHubPullRequest,
  GitHubPullRequestFile,
  GitHubPullRequestReview,
} from "./operations/github-domain-types.ts";

export type { GitHubReviewsApi } from "./operations/review/review.operations.ts";

export type {
  GitHubReviewComment,
  GitHubReviewThread,
  GitHubReviewThreadComment,
} from "./operations/github-domain-types.ts";

export type { GitHubSearchApi, GitHubSearchInput } from "./operations/search/search.operations.ts";
export type { GitHubSearchResult } from "./operations/search/search.types.ts";

export type { GitHubActionsApi } from "./operations/action/actions.operations.ts";

export type {
  GitHubActionWorkflow,
  GitHubWorkflowArtifact,
  GitHubWorkflowJob,
  GitHubWorkflowRun,
} from "./operations/github-domain-types.ts";



export type { GitHubGistsApi } from "./operations/gist/gist.operations.ts";
export type { GitHubGist } from "./operations/github-domain-types.ts";

export type { GitHubReleasesApi } from "./operations/release/release.operations.ts";
export type { GitHubRelease, GitHubReleaseAsset } from "./operations/github-domain-types.ts";

export type { GitHubDiscussionsApi } from "./operations/discussion/discussion.operations.ts";

export type {
  GitHubDiscussion,
  GitHubDiscussionCategory,
  GitHubDiscussionComment,
} from "./operations/github-domain-types.ts";

export type { GitHubProjectsApi } from "./operations/project/project.operations.ts";
export type { GitHubRulesetsApi } from "./operations/ruleset/ruleset.operations.ts";
export type { GitHubRuleset } from "./operations/github-domain-types.ts";
export type { GitHubSecretsApi } from "./operations/secret/secret.operations.ts";
export type {
  GitHubActionsSecret,
  GitHubActionsSecretList,
  GitHubActionsSecretPublicKey,
} from "./operations/github-domain-types.ts";

export type {
  GitHubProjectV2,
  GitHubProjectV2Field,
  GitHubProjectV2Item,
} from "./operations/github-domain-types.ts";

export {
  createGitHubHttpHandler,
} from "./http/github-http-handler.ts";

export type {
  GitHubHttpHandlerOptions,
} from "./http/github-http-handler.ts";

export {
  createGitHubMcpTools,
  registerGitHubMcpTools,
} from "./mcp/github-mcp-tools.ts";

export type {
  GitHubMcpContent,
  GitHubMcpToolAnnotations,
  GitHubMcpToolDefinition,
  GitHubMcpToolRegistrar,
  GitHubMcpToolResult,
  GitHubMcpTools,
  GitHubMcpToolsOptions,
} from "./mcp/github-mcp-tools.ts";

export type { GitHubUsersApi } from "./operations/user/user.operations.ts";
export type { GitHubOrganizationsApi } from "./operations/organization/organization.operations.ts";

export type {
  GitHubOrganization,
  GitHubTeam,
  GitHubUser,
  GitHubUserEmail,
} from "./operations/github-domain-types.ts";

export type {
  GitHubSshKeysApi,
  GitHubGpgKeysApi,
} from "./operations/key/key.operations.ts";

export type {
  GitHubSshKey,
  GitHubGpgKey,
} from "./operations/github-domain-types.ts";

export type {
  GitHubVariableScope,
  GitHubVariableTarget,
  GitHubVariablesApi,
} from "./operations/variable/variable.operations.ts";

export type { GitHubActionsVariable } from "./operations/github-domain-types.ts";

export type { GitHubLabelsApi } from "./operations/label/label.operations.ts";
export type { GitHubIssueLabel } from "./operations/github-domain-types.ts";

export type { GitHubActionsSecretRepositoryList } from "./operations/github-domain-types.ts";

export type { GitHubCodespacesApi, GitHubCodespaceCreateOptions } from "./operations/codespace/codespace.operations.ts";
export type { GitHubNotificationsApi } from "./operations/notification/notification.operations.ts";
export type {
  GitHubCodespace,
  GitHubCodespaceDefaultAttributes,
  GitHubCodespaceDevcontainer,
  GitHubCodespaceDevcontainerList,
  GitHubCodespaceExport,
  GitHubCodespaceList,
  GitHubCodespaceMachine,
  GitHubCodespaceMachineList,
  GitHubCodespacePermissionCheck,
  GitHubNotificationThread,
  GitHubNotificationSubscription,
} from "./operations/github-domain-types.ts";

export type {
  GitHubWebhooksApi,
  GitHubWebhookScopeApi,
  GitHubRepositoryWebhooksApi,
  GitHubRepositoryWebhookTarget,
  GitHubOrganizationWebhookTarget,
  GitHubWebhookConfigInput,
  GitHubOrganizationWebhookConfigInput,
  GitHubRepositoryWebhookUpdateInput,
  GitHubOrganizationWebhookUpdateInput,
  GitHubWebhookDeliveryListOptions,
} from "./operations/webhook/webhook.operations.ts";
export type {
  GitHubWebhook,
  GitHubWebhookConfig,
  GitHubWebhookDelivery,
} from "./operations/github-domain-types.ts";

export type {
  GitHubDeploymentsApi,
  GitHubDeploymentTarget,
  GitHubDeploymentListOptions,
  GitHubDeploymentCreateInput,
  GitHubDeploymentIdentity,
  GitHubDeploymentStatusCreateInput,
  GitHubDeploymentStatusState,
} from "./operations/deployment/deployment.operations.ts";
export type {
  GitHubDeployment,
  GitHubDeploymentStatus,
} from "./operations/github-domain-types.ts";

export type {
  GitHubEnvironmentsApi,
  GitHubEnvironmentTarget,
  GitHubEnvironmentIdentity,
  GitHubEnvironmentReviewer,
  GitHubEnvironmentDeploymentBranchPolicy,
  GitHubEnvironmentCreateOrUpdateInput,
  GitHubEnvironmentBranchPolicyIdentity,
  GitHubEnvironmentBranchPolicyInput,
  GitHubEnvironmentBranchPolicyUpdateInput,
} from "./operations/environment/environment.operations.ts";
export type {
  GitHubDeploymentEnvironment,
  GitHubDeploymentEnvironmentList,
  GitHubDeploymentBranchPolicy,
  GitHubDeploymentBranchPolicyList,
} from "./operations/github-domain-types.ts";

export type {
  GitHubChecksApi,
  GitHubCheckRunsApi,
  GitHubCheckSuitesApi,
  GitHubCheckRunStatus,
  GitHubCheckRunConclusion,
  GitHubCheckAnnotationLevel,
  GitHubCheckAnnotationInput,
  GitHubCheckRunImage,
  GitHubCheckRunAction,
  GitHubCheckRunOutput,
  GitHubCheckRunCreateInput,
  GitHubCheckRunUpdateInput,
  GitHubCheckListOptions,
  GitHubCheckSuiteListOptions,
} from "./operations/check/check.operations.ts";
export type {
  GitHubCheckAnnotation,
  GitHubCheckRun,
  GitHubCheckRunList,
  GitHubCheckRunOutput as GitHubCheckRunOutputData,
  GitHubCheckSuite,
  GitHubCheckSuiteList,
} from "./operations/github-domain-types.ts";

export type {
  GitHubCommitStatusesApi,
  GitHubCommitStatusTarget,
  GitHubCommitStatusCreateInput,
  GitHubCommitStatusState,
} from "./operations/status/status.operations.ts";
export type {
  GitHubCommitStatus,
  GitHubCommitCombinedStatus,
} from "./operations/github-domain-types.ts";

export type { GitHubReleaseAssetUploadInput } from "./operations/release/release.operations.ts";

export type {
  GitHubPackagesApi,
  GitHubPackageScopeApi,
  GitHubPackageType,
  GitHubPackageVisibility,
  GitHubPackageVersionState,
  GitHubOrganizationPackageTarget,
  GitHubAuthenticatedUserPackageTarget,
  GitHubUserPackageTarget,
  GitHubPackageIdentity,
  GitHubPackageVersionIdentity,
  GitHubPackageListOptions,
  GitHubPackageVersionListOptions,
  GitHubPackageRestoreOptions,
} from "./operations/package/package.operations.ts";
export type {
  GitHubPackage,
  GitHubPackageVersion,
} from "./operations/github-domain-types.ts";

export type {
  GitHubAttestationsApi,
  GitHubRepositoryAttestationsApi,
  GitHubAttestationScopeApi,
  GitHubOrganizationAttestationsApi,
  GitHubRepositoryAttestationTarget,
  GitHubOrganizationAttestationTarget,
  GitHubUserAttestationTarget,
  GitHubAttestationListOptions,
  GitHubAttestationSubjectDigestInput,
  GitHubAttestationBulkInput,
  GitHubAttestationDeleteByIdInput,
  GitHubRepositoryAttestationCreateInput,
} from "./operations/attestation/attestation.operations.ts";
export type {
  GitHubAttestation,
  GitHubAttestationList,
  GitHubAttestationCreated,
  GitHubAttestationRepository,
  GitHubSigstoreBundle,
} from "./operations/github-domain-types.ts";
