import type { GitHubApiRecord } from "../issue/issue.types.ts";

export type GitHubReviewReactionContent =
  | "+1"
  | "-1"
  | "laugh"
  | "confused"
  | "heart"
  | "hooray"
  | "rocket"
  | "eyes";

export interface GitHubReviewComment extends GitHubApiRecord {
  readonly id: number;
  readonly body: string;
  readonly path: string;
  readonly html_url: string;
  readonly line?: number | null;
  readonly side?: "LEFT" | "RIGHT";
  readonly start_line?: number | null;
  readonly start_side?: "LEFT" | "RIGHT";
  readonly commit_id?: string;
  readonly pull_request_review_id?: number;
  readonly in_reply_to_id?: number;
}

export interface GitHubReviewThreadComment extends GitHubApiRecord {
  readonly id: string;
  readonly databaseId: number | null;
  readonly body: string;
  readonly path: string;
  readonly line?: number | null;
  readonly side?: "LEFT" | "RIGHT";
  readonly url: string;
}

export interface GitHubReviewThread extends GitHubApiRecord {
  readonly id: string;
  readonly isResolved: boolean;
  readonly isOutdated: boolean;
  readonly path: string;
  readonly line?: number | null;
  readonly startLine?: number | null;
  readonly comments: {
    readonly nodes: readonly GitHubReviewThreadComment[];
  };
}

export interface GitHubReviewReaction extends GitHubApiRecord {
  readonly id: number;
  readonly content: GitHubReviewReactionContent;
}

export interface GitHubReviewDismissal extends GitHubApiRecord {
  readonly id: string;
  readonly state: string;
}

export interface GitHubReviewThreadResolution extends GitHubApiRecord {
  readonly id: string;
  readonly isResolved: boolean;
}
