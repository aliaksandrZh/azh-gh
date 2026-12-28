import type {
  GitHubClientOptions,
} from "./github-client-options.ts";
import type {
  GitHubGraphQLClient,
  GitHubRestClient,
} from "./github-api-types.ts";
import {
  normalizeGitHubClientOptions,
  type NormalizedGitHubClientOptions,
} from "./github-client-config.ts";
import { createGitHubRestClientFromNormalized } from "./rest-client.ts";
import { createGitHubGraphQLClientFromNormalized } from "./graphql-client.ts";
import { GitHubOperationRegistry } from "../operations/operation-registry.ts";
import { registerIssueOperations, type GitHubIssuesApi } from "../operations/issue/issue.operations.ts";
import { registerPullRequestOperations, type GitHubPullRequestsApi } from "../operations/pull-request/pull-request.operations.ts";
import { registerRepositoryOperations, type GitHubRepositoriesApi } from "../operations/repository/repository.operations.ts";
import { registerReviewOperations, type GitHubReviewsApi } from "../operations/review/review.operations.ts";
import { registerDiscussionOperations, type GitHubDiscussionsApi } from "../operations/discussion/discussion.operations.ts";
import { registerProjectOperations, type GitHubProjectsApi } from "../operations/project/project.operations.ts";
import { registerLabelOperations, type GitHubLabelsApi } from "../operations/label/label.operations.ts";
import { registerSearchOperations, type GitHubSearchApi } from "../operations/search/search.operations.ts";
import { registerChecksOperations, type GitHubChecksApi } from "../operations/check/check.operations.ts";
import { registerCommitStatusesOperations, type GitHubCommitStatusesApi } from "../operations/status/status.operations.ts";
import { registerActionsOperations } from "../operations/action/actions.operations.ts";
import type { GitHubActionsApi } from "../operations/action/actions.types.ts";

export interface GitHubClientEndpoints {
  readonly restBaseUrl: string;
  readonly graphqlUrl: string;
  readonly webBaseUrl: string;
  readonly uploadBaseUrl: string;
}

/**
 * A configured set of GitHub API clients and the canonical operation registry.
 * The consumer retains ownership of credentials and server lifecycles.
 */
export interface GitHubClient {
  readonly rest: GitHubRestClient;
  readonly graphql: GitHubGraphQLClient;
  readonly operations: GitHubOperationRegistry;
  readonly repositories: GitHubRepositoriesApi;
  readonly issues: GitHubIssuesApi;
  readonly pullRequests: GitHubPullRequestsApi;
  readonly reviews: GitHubReviewsApi;
  readonly search: GitHubSearchApi;
  readonly discussions: GitHubDiscussionsApi;
  readonly projects: GitHubProjectsApi;
  readonly labels: GitHubLabelsApi;
  readonly checks: GitHubChecksApi;
  readonly commitStatuses: GitHubCommitStatusesApi;
  readonly actions: GitHubActionsApi;
  readonly endpoints: GitHubClientEndpoints;
}

/**
 * Creates REST and GraphQL clients from one validated configuration and
 * composes them with a single operation registry.
 */
export function createGitHubClient(options: GitHubClientOptions): GitHubClient {
  const normalized = normalizeGitHubClientOptions(options);
  const rest = createGitHubRestClientFromNormalized(normalized);
  const graphql = createGitHubGraphQLClientFromNormalized(normalized);
  const operations = new GitHubOperationRegistry({ github: { rest, graphql } });
  const repositories = registerRepositoryOperations(operations);
  const issues = registerIssueOperations(operations);
  const pullRequests = registerPullRequestOperations(operations);
  const reviews = registerReviewOperations(operations);
  const search = registerSearchOperations(operations);
  const discussions = registerDiscussionOperations(operations);
  const projects = registerProjectOperations(operations);
  const labels = registerLabelOperations(operations);
  const checks = registerChecksOperations(operations);
  const commitStatuses = registerCommitStatusesOperations(operations);
  const actions = registerActionsOperations(operations);

  return Object.freeze({
    rest,
    graphql,
    operations,
    repositories,
    issues,
    pullRequests,
    reviews,
    search,
    discussions,
    projects,
    labels,
    checks,
    commitStatuses,
    actions,
    endpoints: createEndpointSnapshot(normalized),
  });
}

function createEndpointSnapshot(
  options: NormalizedGitHubClientOptions,
): GitHubClientEndpoints {
  return Object.freeze({
    restBaseUrl: options.restBaseUrl.toString(),
    graphqlUrl: options.graphqlUrl.toString(),
    webBaseUrl: options.webBaseUrl.toString(),
    uploadBaseUrl: options.uploadBaseUrl.toString(),
  });
}
