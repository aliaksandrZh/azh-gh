import type { GitHubApiRecord } from "../issue/issue.types.ts";
import type { GitHubIssueListItem, GitHubPullRequestIssue } from "../issue/issue.types.ts";
import type { GitHubRepository } from "../repository/repository.types.ts";

export type GitHubSearchOrder = "asc" | "desc";
export type GitHubSearchRepositoriesSort = "stars" | "forks" | "help-wanted-issues" | "updated";
export type GitHubSearchCodeSort = "indexed";
export type GitHubSearchIssuesSort =
  | "comments"
  | "reactions"
  | "reactions-+1"
  | "reactions--1"
  | "reactions-smile"
  | "reactions-thinking_face"
  | "reactions-heart"
  | "reactions-tada"
  | "interactions"
  | "created"
  | "updated";
export type GitHubSearchCommitsSort = "author-date" | "committer-date";
export type GitHubSearchUsersSort = "followers" | "repositories" | "joined";

export interface GitHubSearchInput<TSort extends string = string> {
  /** GitHub search keywords and qualifiers. Qualifiers are passed through unchanged. */
  readonly query: string;
  readonly sort?: TSort;
  readonly order?: GitHubSearchOrder;
  /** GitHub accepts 1–100 results per search page. */
  readonly per_page?: number;
  /** One-based result page. GitHub exposes at most 1,000 results for a search. */
  readonly page?: number;
}

export type GitHubSearchRepositoriesInput =
  GitHubSearchInput<GitHubSearchRepositoriesSort>;
export type GitHubSearchCodeInput = GitHubSearchInput<GitHubSearchCodeSort>;
export interface GitHubSearchIssuesInput
  extends GitHubSearchInput<GitHubSearchIssuesSort> {
  /** Enable GitHub's advanced issue-search syntax. */
  readonly advanced_search?: boolean;
  /** Use semantic or hybrid search instead of the default lexical search. */
  readonly search_type?: "semantic" | "hybrid";
}
export type GitHubSearchPullRequestsInput = GitHubSearchIssuesInput;
export type GitHubSearchCommitsInput =
  GitHubSearchInput<GitHubSearchCommitsSort>;
export type GitHubSearchUsersInput = GitHubSearchInput<GitHubSearchUsersSort>;

export interface GitHubSearchResult<
  TItem extends GitHubApiRecord = GitHubApiRecord,
> extends GitHubApiRecord {
  readonly total_count: number;
  /** True when GitHub reports that its search result set may be incomplete. */
  readonly incomplete_results: boolean;
  readonly items: readonly TItem[];
  /** Present when issue search uses semantic or hybrid search. */
  readonly search_type?: "semantic" | "hybrid";
}

export interface GitHubCodeSearchItem extends GitHubApiRecord {
  readonly name: string;
  readonly path: string;
  readonly sha: string;
  readonly url: string;
  readonly html_url: string;
  readonly repository: GitHubRepository;
}

export interface GitHubCommitSearchItem extends GitHubApiRecord {
  readonly sha: string;
  readonly url: string;
  readonly html_url: string;
  readonly commit: GitHubApiRecord & { readonly message: string };
  readonly repository: GitHubRepository;
}

export interface GitHubUserSearchItem extends GitHubApiRecord {
  readonly login: string;
  readonly id: number;
  readonly node_id: string;
  readonly html_url: string;
}

export type GitHubIssueSearchItem = GitHubIssueListItem;
export type GitHubPullRequestSearchItem = GitHubPullRequestIssue;
