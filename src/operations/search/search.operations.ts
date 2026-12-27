import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  stringProperty,
} from "../input-schema.ts";
import type { GitHubApiRecord } from "../github-domain-types.ts";
import type { GitHubSearchResult } from "./search.types.ts";

type SearchInput = {
  readonly query: string;
  readonly sort?: string;
  readonly order?: "asc" | "desc";
  readonly per_page?: number;
  readonly page?: number;
};

export interface GitHubSearchApi {
  repositories(input: SearchInput, signal?: AbortSignal): Promise<GitHubSearchResult>;
  code(input: SearchInput, signal?: AbortSignal): Promise<GitHubSearchResult>;
  issues(input: SearchInput, signal?: AbortSignal): Promise<GitHubSearchResult>;
  pullRequests(input: SearchInput, signal?: AbortSignal): Promise<GitHubSearchResult>;
  commits(input: SearchInput, signal?: AbortSignal): Promise<GitHubSearchResult>;
  users(input: SearchInput, signal?: AbortSignal): Promise<GitHubSearchResult>;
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

function createSearchOperation<TName extends string>(
  name: TName,
  action: string,
  description: string,
  endpoint: string,
): GitHubOperationDefinition<SearchInput, GitHubSearchResult> {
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
          q: input.query,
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
    "Search pull requests using GitHub issue search qualifiers; the operation adds is:pr.",
    "/search/issues",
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
].map((operation, index) => {
  if (operation.name !== "github_search_pull_requests") return operation;
  return {
    ...operation,
    execute: async (
      input: SearchInput,
      { github, signal }: Parameters<typeof operation.execute>[1],
    ): Promise<GitHubSearchResult> => {
      const query = /(^|\s)is:pr(\s|$)/.test(input.query)
        ? input.query
        : `${input.query} is:pr`;
      const response = await github.rest.request<GitHubSearchResult>({
        path: "/search/issues",
        query: {
          q: query,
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
}) satisfies readonly GitHubOperationDefinition<never, unknown>[];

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
