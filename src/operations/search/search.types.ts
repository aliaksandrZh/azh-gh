import type { GitHubApiRecord } from "../github-domain-types.ts";

export interface GitHubSearchResult<TItem extends GitHubApiRecord = GitHubApiRecord> {
  readonly total_count: number;
  readonly incomplete_results: boolean;
  readonly items: readonly TItem[];
}
