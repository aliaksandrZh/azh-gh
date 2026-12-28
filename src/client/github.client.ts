import type {
  GitHubClient,
} from "./github-api-types.ts";
import type {
  GitHubClientOptions,
} from "./github-client-options.ts";
import { normalizeGitHubClientOptions } from "./github-client-config.ts";
import { createGitHubGraphQLClientFromNormalized } from "./graphql-client.ts";
import { createGitHubRestClientFromNormalized } from "./rest-client.ts";
import { GitHubOperationRegistry } from "../operations/operation-registry.ts";
import { registerRepositoryOperations } from "../operations/repository/repository.operations.ts";
import { registerIssueOperations } from "../operations/issue/issue.operations.ts";
import { registerPullRequestOperations } from "../operations/pull-request/pull-request.operations.ts";
import { registerReviewOperations } from "../operations/review/review.operations.ts";
import { registerSearchOperations } from "../operations/search/search.operations.ts";
import { registerActionsOperations } from "../operations/action/actions.operations.ts";
import { registerGistOperations } from "../operations/gist/gist.operations.ts";
import { registerReleaseOperations } from "../operations/release/release.operations.ts";
import { registerDiscussionOperations } from "../operations/discussion/discussion.operations.ts";
import { registerProjectOperations } from "../operations/project/project.operations.ts";
import { registerUserOperations } from "../operations/user/user.operations.ts";
import { registerOrganizationOperations } from "../operations/organization/organization.operations.ts";
import { registerKeyOperations } from "../operations/key/key.operations.ts";
import { registerVariableOperations } from "../operations/variable/variable.operations.ts";
import { registerLabelOperations } from "../operations/label/label.operations.ts";
import { registerMilestoneOperations } from "../operations/milestone/milestone.operations.ts";
import { registerRulesetOperations } from "../operations/ruleset/ruleset.operations.ts";
import { registerSecretOperations } from "../operations/secret/secret.operations.ts";
import { registerCodespacesOperations } from "../operations/codespace/codespace.operations.ts";
import { registerNotificationOperations } from "../operations/notification/notification.operations.ts";
import { registerWebhooksOperations } from "../operations/webhook/webhook.operations.ts";
import { registerDeploymentOperations } from "../operations/deployment/deployment.operations.ts";
import { registerEnvironmentsOperations } from "../operations/environment/environment.operations.ts";
import { registerChecksOperations } from "../operations/check/check.operations.ts";
import { registerCommitStatusesOperations } from "../operations/status/status.operations.ts";
import { registerPackagesOperations } from "../operations/package/package.operations.ts";
import { registerAttestationsOperations } from "../operations/attestation/attestation.operations.ts";

/**
 * Creates one GitHub client bound to a single configured GitHub host.
 *
 * The consumer supplies credentials and configuration. This factory does
 * not read environment variables, discover credentials, or start a server.
 */
export function createGitHubClient(options: GitHubClientOptions): GitHubClient {
  const normalized = normalizeGitHubClientOptions(options);

  const rest = createGitHubRestClientFromNormalized(normalized);
  const graphql = createGitHubGraphQLClientFromNormalized(normalized);
  const operations = new GitHubOperationRegistry({
    github: {
      rest,
      graphql,
      ...(options.secretEncryptionProvider === undefined
        ? {}
        : { secretEncryptionProvider: options.secretEncryptionProvider }),
    },
  });
  const repositories = registerRepositoryOperations(operations);
  const issues = registerIssueOperations(operations);
  const pullRequests = registerPullRequestOperations(operations);
  const reviews = registerReviewOperations(operations);
  const search = registerSearchOperations(operations);
  const actions = registerActionsOperations(operations);
  const gists = registerGistOperations(operations);
  const releases = registerReleaseOperations(operations);
  const discussions = registerDiscussionOperations(operations);
  const projects = registerProjectOperations(operations);
  const users = registerUserOperations(operations);
  const organizations = registerOrganizationOperations(operations);
  const { sshKeys, gpgKeys } = registerKeyOperations(operations);
  const variables = registerVariableOperations(operations);
  const labels = registerLabelOperations(operations);
  const milestones = registerMilestoneOperations(operations);
  const rulesets = registerRulesetOperations(operations);
  const secrets = registerSecretOperations(operations);
  const codespaces = registerCodespacesOperations(operations);
  const notifications = registerNotificationOperations(operations);
  const webhooks = registerWebhooksOperations(operations);
  const deployments = registerDeploymentOperations(operations);
  const environments = registerEnvironmentsOperations(operations);
  const checks = registerChecksOperations(operations);
  const commitStatuses = registerCommitStatusesOperations(operations);
  const packages = registerPackagesOperations(operations);
  const attestations = registerAttestationsOperations(operations);

  return {
    rest,
    graphql,
    operations,
    repositories,
    issues,
    pullRequests,
    reviews,
    search,
    actions,
    gists,
    releases,
    discussions,
    projects,
    users,
    organizations,
    sshKeys,
    gpgKeys,
    variables,
    labels,
    milestones,
    rulesets,
    secrets,
    codespaces,
    notifications,
    webhooks,
    deployments,
    environments,
    checks,
    commitStatuses,
    packages,
    attestations,
    endpoints: {
      restBaseUrl: new URL(normalized.restBaseUrl),
      graphqlUrl: new URL(normalized.graphqlUrl),
      webBaseUrl: new URL(normalized.webBaseUrl),
    },
  };
}
