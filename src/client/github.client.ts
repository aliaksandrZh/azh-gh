import type {
  GitHubClient,
} from "./github-api-types.ts";
import type {
  GitHubClientOptions,
} from "./github-client-options.ts";
import { normalizeGitHubClientOptions } from "./github-client-config.ts";
import { createGitHubGraphQLClientFromNormalized } from "./graphql-client.ts";
import { createGitHubRestClientFromNormalized } from "./rest-client.ts";

/**
 * Creates one GitHub client bound to a single configured GitHub host.
 *
 * The consumer supplies credentials and configuration. This factory does
 * not read environment variables, discover credentials, or start a server.
 */
export function createGitHubClient(options: GitHubClientOptions): GitHubClient {
  const normalized = normalizeGitHubClientOptions(options);

  return {
    rest: createGitHubRestClientFromNormalized(normalized),
    graphql: createGitHubGraphQLClientFromNormalized(normalized),
    endpoints: {
      restBaseUrl: new URL(normalized.restBaseUrl),
      graphqlUrl: new URL(normalized.graphqlUrl),
      webBaseUrl: new URL(normalized.webBaseUrl),
    },
  };
}
