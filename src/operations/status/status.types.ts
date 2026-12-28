import type { GitHubApiRecord } from "../issue/issue.types.ts";

export type GitHubCommitStatusState = "error" | "failure" | "pending" | "success";

export interface GitHubCommitStatus extends GitHubApiRecord {
  readonly id: number;
  readonly state: GitHubCommitStatusState;
  readonly description?: string | null;
  readonly target_url?: string | null;
  readonly context: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly creator?: GitHubApiRecord;
  readonly url: string;
}

export interface GitHubCommitCombinedStatus extends GitHubApiRecord {
  readonly state: GitHubCommitStatusState;
  readonly sha: string;
  readonly total_count: number;
  readonly statuses: readonly GitHubCommitStatus[];
  readonly commit_url: string;
  readonly url: string;
}

export interface GitHubCommitStatusTarget {
  readonly owner: string;
  readonly repo: string;
  readonly ref: string;
}

export interface GitHubCommitStatusListInput extends GitHubCommitStatusTarget {
  readonly per_page?: number;
  readonly page?: number;
}

export interface GitHubCommitStatusCreateInput extends GitHubCommitStatusTarget {
  readonly state: GitHubCommitStatusState;
  readonly target_url?: string | null;
  readonly description?: string | null;
  readonly context?: string;
}
