import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import { objectInput, stringProperty } from "../input-schema.ts";
import type { GitHubJsonSchema } from "../json-schema.ts";
import type { GitHubApiRecord } from "../issue/issue.types.ts";
import type { GitHubRepository } from "../repository/repository.types.ts";
import type {
  GitHubIssueSearchItem,
  GitHubPullRequestSearchItem,
  GitHubCodeSearchItem,
  GitHubCommitSearchItem,
  GitHubUserSearchItem,
  GitHubSearchInput,
  GitHubSearchRepositoriesInput,
  GitHubSearchCodeInput,
  GitHubSearchIssuesInput,
  GitHubSearchPullRequestsInput,
  GitHubSearchCommitsInput,
  GitHubSearchUsersInput,
  GitHubSearchResult,
  GitHubSearchRepositoriesSort,
  GitHubSearchCodeSort,
  GitHubSearchIssuesSort,
  GitHubSearchCommitsSort,
  GitHubSearchUsersSort,
} from "./search.types.ts";

export interface GitHubSearchApi {
  repositories(
    input: GitHubSearchRepositoriesInput,
    signal?: AbortSignal,
  ): Promise<GitHubSearchResult<GitHubRepository>>;
  code(
    input: GitHubSearchCodeInput,
    signal?: AbortSignal,
  ): Promise<GitHubSearchResult<GitHubCodeSearchItem>>;
  issues(
    input: GitHubSearchIssuesInput,
    signal?: AbortSignal,
  ): Promise<GitHubSearchResult<GitHubIssueSearchItem>>;
  pullRequests(
    input: GitHubSearchPullRequestsInput,
    signal?: AbortSignal,
  ): Promise<GitHubSearchResult<GitHubPullRequestSearchItem>>;
  commits(
    input: GitHubSearchCommitsInput,
    signal?: AbortSignal,
  ): Promise<GitHubSearchResult<GitHubCommitSearchItem>>;
  users(
    input: GitHubSearchUsersInput,
    signal?: AbortSignal,
  ): Promise<GitHubSearchResult<GitHubUserSearchItem>>;
}

interface SearchOperationOptions<TInput extends GitHubSearchInput> {
  readonly name: string;
  readonly action: string;
  readonly description: string;
  readonly endpoint: string;
  readonly sortValues: readonly string[];
  readonly qualifier?: "issue" | "pr";
  readonly issueSearchOptions?: boolean;
  readonly getAdditionalQuery?: (input: TInput) => Readonly<Record<string, string | boolean>>;
}

function createSearchInputSchema(
  sortValues: readonly string[],
  issueSearchOptions = false,
): GitHubJsonSchema {
  return objectInput(
    {
      query: stringProperty("GitHub search keywords and qualifiers."),
      sort: {
        type: "string",
        description: "Endpoint-specific sort field.",
        enum: sortValues,
      },
      order: {
        type: "string",
        description: "Sort direction. GitHub ignores this unless sort is provided.",
        enum: ["asc", "desc"],
      },
      per_page: {
        type: "integer",
        description: "Number of results per page (GitHub maximum: 100).",
        minimum: 1,
        maximum: 100,
      },
      page: {
        type: "integer",
        description: "One-based page number. Search endpoints expose at most 1,000 results.",
        minimum: 1,
      },
      ...(issueSearchOptions
        ? {
            advanced_search: {
              type: "boolean",
              description: "Enable GitHub's advanced issue-search syntax.",
            },
            search_type: {
              type: "string",
              description: "Issue search mode.",
              enum: ["semantic", "hybrid"],
            },
          }
        : {}),
    },
    ["query"],
  );
}

function createSearchOperation<
  TInput extends GitHubSearchInput,
  TItem extends GitHubApiRecord,
>(
  options: SearchOperationOptions<TInput>,
): GitHubOperationDefinition<TInput, GitHubSearchResult<TItem>> {
  return {
    name: options.name,
    domain: "search",
    action: options.action,
    description: options.description,
    access: "read",
    inputSchema: createSearchInputSchema(
      options.sortValues,
      options.issueSearchOptions,
    ),
    execute: async (input, { github, signal }): Promise<GitHubSearchResult<TItem>> => {
      const query = options.qualifier === undefined
        ? input.query
        : ensureSearchKind(input.query, options.qualifier);
      const response = await github.rest.request<GitHubSearchResult<TItem>>({
        path: options.endpoint,
        query: {
          q: query,
          ...(input.sort === undefined ? {} : { sort: input.sort }),
          ...(input.order === undefined ? {} : { order: input.order }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
          ...(options.getAdditionalQuery?.(input) ?? {}),
        },
        signal,
      });
      return response.data as GitHubSearchResult<TItem>;
    },
  };
}

/**
 * Add the resource kind required by GitHub App user-token issue search only
 * when the caller has not already supplied an explicit issue/PR qualifier.
 */
function ensureSearchKind(query: string, kind: "issue" | "pr"): string {
  if (/(?:^|\s)is:(?:issue|pr|pull-request)(?=\s|$)/i.test(query)) {
    return query;
  }
  return query + " is:" + kind;
}

const issueSearchOptions = (input: GitHubSearchIssuesInput) => ({
  ...(input.advanced_search === undefined
    ? {}
    : { advanced_search: input.advanced_search }),
  ...(input.search_type === undefined ? {} : { search_type: input.search_type }),
});

const searchOperations = [
  createSearchOperation<GitHubSearchRepositoriesInput, GitHubRepository>({
    name: "github_search_repositories",
    action: "repositories",
    description: "Search repositories using GitHub repository qualifiers.",
    endpoint: "/search/repositories",
    sortValues: [
      "stars",
      "forks",
      "help-wanted-issues",
      "updated",
    ] satisfies readonly GitHubSearchRepositoriesSort[],
  }),
  createSearchOperation<GitHubSearchCodeInput, GitHubCodeSearchItem>({
    name: "github_search_code",
    action: "code",
    description: "Search code using GitHub code-search qualifiers.",
    endpoint: "/search/code",
    sortValues: ["indexed"] satisfies readonly GitHubSearchCodeSort[],
  }),
  createSearchOperation<GitHubSearchIssuesInput, GitHubIssueSearchItem>({
    name: "github_search_issues",
    action: "issues",
    description: "Search issues using GitHub issue-search qualifiers.",
    endpoint: "/search/issues",
    sortValues: [
      "comments",
      "reactions",
      "reactions-+1",
      "reactions--1",
      "reactions-smile",
      "reactions-thinking_face",
      "reactions-heart",
      "reactions-tada",
      "interactions",
      "created",
      "updated",
    ] satisfies readonly GitHubSearchIssuesSort[],
    qualifier: "issue",
    issueSearchOptions: true,
    getAdditionalQuery: issueSearchOptions,
  }),
  createSearchOperation<GitHubSearchPullRequestsInput, GitHubPullRequestSearchItem>({
    name: "github_search_pull_requests",
    action: "pull-requests",
    description: "Search pull requests using GitHub issue-search qualifiers.",
    endpoint: "/search/issues",
    sortValues: [
      "comments",
      "reactions",
      "reactions-+1",
      "reactions--1",
      "reactions-smile",
      "reactions-thinking_face",
      "reactions-heart",
      "reactions-tada",
      "interactions",
      "created",
      "updated",
    ] satisfies readonly GitHubSearchIssuesSort[],
    qualifier: "pr",
    issueSearchOptions: true,
    getAdditionalQuery: issueSearchOptions,
  }),
  createSearchOperation<GitHubSearchCommitsInput, GitHubCommitSearchItem>({
    name: "github_search_commits",
    action: "commits",
    description: "Search commits using GitHub commit-search qualifiers.",
    endpoint: "/search/commits",
    sortValues: [
      "author-date",
      "committer-date",
    ] satisfies readonly GitHubSearchCommitsSort[],
  }),
  createSearchOperation<GitHubSearchUsersInput, GitHubUserSearchItem>({
    name: "github_search_users",
    action: "users",
    description: "Search public GitHub users using GitHub user-search qualifiers.",
    endpoint: "/search/users",
    sortValues: [
      "followers",
      "repositories",
      "joined",
    ] satisfies readonly GitHubSearchUsersSort[],
  }),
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
