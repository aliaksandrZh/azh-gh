export type GitHubApiRecord = Record<string, unknown>;

export interface GitHubIssue extends GitHubApiRecord {
  readonly id: number;
  readonly node_id?: string;
  readonly number: number;
  readonly title: string;
  readonly state: "open" | "closed";
  readonly html_url: string;
  readonly body?: string | null;
  readonly pull_request?: never;
}

export interface GitHubIssueComment extends GitHubApiRecord {
  readonly id: number;
  readonly body: string;
  readonly html_url: string;
}

export interface GitHubIssueType extends GitHubApiRecord {
  readonly id: number;
  readonly node_id: string;
  readonly name: string;
  readonly is_enabled: boolean;
}

/** GitHub's shared issue list endpoint also returns pull requests. */
export interface GitHubPullRequestIssue extends Omit<GitHubIssue, "pull_request"> {
  readonly pull_request: Readonly<Record<string, unknown>>;
}

export type GitHubIssueListItem = GitHubIssue | GitHubPullRequestIssue;
