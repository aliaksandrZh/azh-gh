import type {
  GitHubApiRecord,
  GitHubIssue,
} from "../issue/issue.types.ts";

export type { GitHubApiRecord } from "../issue/issue.types.ts";

export interface GitHubPullRequest extends GitHubIssue {
  readonly draft: boolean;
  readonly head: GitHubApiRecord;
  readonly base: GitHubApiRecord;
  readonly merged?: boolean;
  readonly mergeable?: boolean | null;
  readonly merge_commit_sha?: string | null;
}

export interface GitHubPullRequestFile extends GitHubApiRecord {
  readonly filename: string;
  readonly status: string;
  readonly additions: number;
  readonly deletions: number;
  readonly changes: number;
  readonly patch?: string;
}

export interface GitHubPullRequestReview extends GitHubApiRecord {
  readonly id: number;
  readonly state: string;
  readonly body: string;
  readonly html_url: string;
}
