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
  readonly issues: GitHubIssuesApi;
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
  const issues = registerIssueOperations(operations);

  return Object.freeze({
    rest,
    graphql,
    operations,
    issues,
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
