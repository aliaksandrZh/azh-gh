import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  stringProperty,
} from "../input-schema.ts";
import type { GitHubSearchResult } from "./search.types.ts";

export type GitHubGitHubSearchInput = {
  readonly query: string;
  readonly sort?: string;
  readonly order?: "asc" | "desc";
  readonly per_page?: number;
  readonly page?: number;
};

export interface GitHubSearchApi {
  repositories(input: GitHubSearchInput, signal?: AbortSignal): Promise<GitHubSearchResult>;
  code(input: GitHubSearchInput, signal?: AbortSignal): Promise<GitHubSearchResult>;
  issues(input: GitHubSearchInput, signal?: AbortSignal): Promise<GitHubSearchResult>;
  pullRequests(input: GitHubSearchInput, signal?: AbortSignal): Promise<GitHubSearchResult>;
  commits(input: GitHubSearchInput, signal?: AbortSignal): Promise<GitHubSearchResult>;
  users(input: GitHubSearchInput, signal?: AbortSignal): Promise<GitHubSearchResult>;
}

const searchSchema = objectInput(
  {
    query: stringProperty("GitHub search query, including qualifiers."),
    sort: stringProperty("Optional endpoint-specific sort field."),
    order: { type: "string", enum: ["asc", "desc"] },
    per_page: integerProperty("Number of results per page.", 1),
    page: integerProperty("Page number.", 1),
  },
  ["query"],
);

function createSearchOperation(
  name: string,
  action: string,
  description: string,
  endpoint: string,
  transformQuery: (query: string) => string = query => query,
): GitHubOperationDefinition<GitHubSearchInput, GitHubSearchResult> {
  return {
    name,
    domain: "search",
    action,
    description,
    access: "read",
    inputSchema: searchSchema,
    execute: async (
      input,
      { github, signal },
    ): Promise<GitHubSearchResult> => {
      const response = await github.rest.request<GitHubSearchResult>({
        path: endpoint,
        query: {
          q: transformQuery(input.query),
          ...(input.sort === undefined ? {} : { sort: input.sort }),
          ...(input.order === undefined ? {} : { order: input.order }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as GitHubSearchResult;
    },
  };
}

const searchOperations = [
  createSearchOperation(
    "github_search_repositories",
    "repositories",
    "Search repositories by name, description, topics, language, and GitHub qualifiers.",
    "/search/repositories",
  ),
  createSearchOperation(
    "github_search_code",
    "code",
    "Search code across repositories visible to the authenticated user.",
    "/search/code",
  ),
  createSearchOperation(
    "github_search_issues",
    "issues",
    "Search issues using GitHub issue search qualifiers.",
    "/search/issues",
  ),
  createSearchOperation(
    "github_search_pull_requests",
    "pull-requests",
    "Search pull requests using GitHub issue search qualifiers.",
    "/search/issues",
    query => /(^|\\s)is:pr(\\s|$)/.test(query) ? query : `${query} is:pr`,
  ),
  createSearchOperation(
    "github_search_commits",
    "commits",
    "Search commits using GitHub commit search qualifiers.",
    "/search/commits",
  ),
  createSearchOperation(
    "github_search_users",
    "users",
    "Search GitHub users and organizations.",
    "/search/users",
  ),
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerSearchOperations(
  registry: GitHubOperationRegistry,
): GitHubSearchApi {
  registry.registerMany(searchOperations);
  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    repositories: (input, signal) =>
      invoke("github_search_repositories", input, signal),
    code: (input, signal) =>
      invoke("github_search_code", input, signal),
    issues: (input, signal) =>
      invoke("github_search_issues", input, signal),
    pullRequests: (input, signal) =>
      invoke("github_search_pull_requests", input, signal),
    commits: (input, signal) =>
      invoke("github_search_commits", input, signal),
    users: (input, signal) =>
      invoke("github_search_users", input, signal),
  };
}
