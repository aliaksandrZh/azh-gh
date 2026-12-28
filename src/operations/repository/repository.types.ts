import type { GitHubApiRecord } from "../issue/issue.types.ts";

export interface GitHubRepository extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly full_name: string;
  readonly html_url: string;
  readonly private?: boolean;
  readonly default_branch?: string;
  readonly archived?: boolean;
}
export interface GitHubBranch extends GitHubApiRecord {
  readonly name: string;
  readonly commit: GitHubApiRecord & { readonly sha: string };
  readonly protected?: boolean;
}
export interface GitHubGitRef extends GitHubApiRecord {
  readonly ref: string;
  readonly object: GitHubApiRecord & { readonly sha: string; readonly type: string; readonly url: string };
}
export interface GitHubRepositoryContentItem extends GitHubApiRecord {
  readonly name: string;
  readonly path: string;
  readonly sha: string;
  readonly type: "file" | "dir" | "symlink" | "submodule";
  readonly size?: number;
  readonly download_url?: string | null;
  readonly encoding?: string;
  readonly content?: string;
}
export type GitHubRepositoryContent = GitHubRepositoryContentItem | readonly GitHubRepositoryContentItem[];
export interface GitHubRepositoryTag extends GitHubApiRecord {
  readonly name: string;
  readonly commit: GitHubApiRecord & { readonly sha: string };
  readonly zipball_url?: string;
  readonly tarball_url?: string;
}
export interface GitHubRepositoryCommit extends GitHubApiRecord {
  readonly sha: string;
  readonly commit: GitHubApiRecord;
}
export interface GitHubRepositoryComparison extends GitHubApiRecord {
  readonly status: string;
  readonly ahead_by: number;
  readonly behind_by: number;
  readonly total_commits: number;
  readonly commits: readonly GitHubRepositoryCommit[];
}
export interface GitHubRepositoryCollaborator extends GitHubApiRecord {
  readonly login: string;
  readonly permissions?: Readonly<Record<string, boolean>>;
}
export interface GitHubRepositoryDeployKey extends GitHubApiRecord {
  readonly id: number;
  readonly key: string;
  readonly title: string;
  readonly read_only: boolean;
}
export interface GitHubRepositoryAutolink extends GitHubApiRecord {
  readonly id: number;
  readonly key_prefix: string;
  readonly url_template: string;
  readonly is_alphanumeric: boolean;
}
export interface GitHubRepositoryContributor extends GitHubApiRecord {
  readonly login?: string;
  readonly contributions: number;
}
export interface GitHubRepositorySearchResult extends GitHubApiRecord {
  readonly total_count: number;
  readonly incomplete_results: boolean;
  readonly items: readonly GitHubRepository[];
}
