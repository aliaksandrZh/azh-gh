import type { GitHubApiRecord } from "../issue/issue.types.ts";

export type GitHubCheckRunStatus =
  | "queued"
  | "in_progress"
  | "completed"
  | "waiting"
  | "requested"
  | "pending";

export type GitHubCheckRunWritableStatus = "queued" | "in_progress" | "completed";

export type GitHubCheckRunConclusion =
  | "action_required"
  | "cancelled"
  | "failure"
  | "neutral"
  | "success"
  | "skipped"
  | "stale"
  | "timed_out"
  | "startup_failure";

export type GitHubCheckRunConclusionInput = Exclude<
  GitHubCheckRunConclusion,
  "stale"
> | null;

export type GitHubCheckAnnotationLevel = "notice" | "warning" | "failure";

export interface GitHubCheckAnnotationInput {
  readonly path: string;
  readonly start_line: number;
  readonly end_line: number;
  readonly start_column?: number;
  readonly end_column?: number;
  readonly annotation_level: GitHubCheckAnnotationLevel;
  readonly message: string;
  readonly title?: string;
  readonly raw_details?: string;
}

export interface GitHubCheckAnnotation extends GitHubApiRecord {
  readonly path: string;
  readonly start_line: number;
  readonly end_line: number;
  readonly start_column?: number;
  readonly end_column?: number;
  readonly annotation_level: GitHubCheckAnnotationLevel;
  readonly message: string;
  readonly title?: string;
  readonly raw_details?: string;
}

export interface GitHubCheckRunImage {
  readonly alt: string;
  readonly image_url: string;
  readonly caption?: string;
}

export interface GitHubCheckRunAction {
  readonly label: string;
  readonly description: string;
  readonly identifier: string;
}

export interface GitHubCheckRunOutput {
  readonly title: string;
  readonly summary: string;
  readonly text?: string;
  readonly annotations?: readonly GitHubCheckAnnotationInput[];
  readonly images?: readonly GitHubCheckRunImage[];
}

export interface GitHubCheckRun extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly head_sha: string;
  readonly status: GitHubCheckRunStatus;
  readonly conclusion?: GitHubCheckRunConclusion | null;
  readonly details_url?: string | null;
  readonly external_id?: string | null;
  readonly started_at?: string | null;
  readonly completed_at?: string | null;
  readonly html_url?: string;
  readonly check_suite?: GitHubApiRecord;
  readonly output?: GitHubCheckRunOutput;
}

export interface GitHubCheckRunList extends GitHubApiRecord {
  readonly total_count: number;
  readonly check_runs: readonly GitHubCheckRun[];
}

export interface GitHubCheckSuite extends GitHubApiRecord {
  readonly id: number;
  readonly head_sha: string;
  readonly status: "queued" | "in_progress" | "completed";
  readonly conclusion?: string | null;
  readonly before?: string;
  readonly after?: string;
  readonly app?: GitHubApiRecord | null;
  readonly latest_check_runs_count?: number;
  readonly check_runs_url?: string;
  readonly head_branch?: string | null;
  readonly head_commit?: GitHubApiRecord;
  readonly created_at?: string;
  readonly updated_at?: string;
}

export interface GitHubCheckSuiteList extends GitHubApiRecord {
  readonly total_count: number;
  readonly check_suites: readonly GitHubCheckSuite[];
}

export interface GitHubCheckListOptions {
  readonly check_name?: string;
  readonly status?: GitHubCheckRunWritableStatus;
  readonly filter?: "latest" | "all";
  readonly app_id?: number;
  readonly per_page?: number;
  readonly page?: number;
}

export interface GitHubCheckSuiteListOptions {
  readonly app_id?: number;
  readonly check_name?: string;
  readonly per_page?: number;
  readonly page?: number;
}

export interface GitHubCheckRunListForRefInput extends GitHubCheckListOptions {
  readonly owner: string;
  readonly repo: string;
  readonly ref: string;
}

export interface GitHubCheckRunCreateInput {
  readonly owner: string;
  readonly repo: string;
  readonly name: string;
  readonly head_sha: string;
  readonly details_url?: string;
  readonly external_id?: string;
  readonly status?: GitHubCheckRunWritableStatus;
  readonly started_at?: string;
  readonly conclusion?: GitHubCheckRunConclusionInput;
  readonly completed_at?: string;
  readonly output?: GitHubCheckRunOutput;
  readonly actions?: readonly GitHubCheckRunAction[];
}

export interface GitHubCheckRunIdentity {
  readonly owner: string;
  readonly repo: string;
  readonly checkRunId: number;
}

export interface GitHubCheckRunUpdateInput extends GitHubCheckRunIdentity {
  readonly name?: string;
  readonly details_url?: string;
  readonly external_id?: string;
  readonly status?: GitHubCheckRunWritableStatus;
  readonly started_at?: string;
  readonly conclusion?: GitHubCheckRunConclusionInput;
  readonly completed_at?: string;
  readonly output?: GitHubCheckRunOutput;
  readonly actions?: readonly GitHubCheckRunAction[];
}

export interface GitHubCheckRunAnnotationsInput extends GitHubCheckRunIdentity {
  readonly per_page?: number;
  readonly page?: number;
}

export interface GitHubCheckSuiteListForRefInput extends GitHubCheckSuiteListOptions {
  readonly owner: string;
  readonly repo: string;
  readonly ref: string;
}

export interface GitHubCheckSuiteCreateInput {
  readonly owner: string;
  readonly repo: string;
  readonly head_sha: string;
}

export interface GitHubCheckSuiteIdentity {
  readonly owner: string;
  readonly repo: string;
  readonly checkSuiteId: number;
}

export interface GitHubCheckSuiteListRunsInput extends GitHubCheckSuiteIdentity {
  readonly check_name?: string;
  readonly status?: GitHubCheckRunWritableStatus;
  readonly filter?: "latest" | "all";
  readonly per_page?: number;
  readonly page?: number;
}

export interface GitHubCheckSuitePreferencesUpdateInput {
  readonly owner: string;
  readonly repo: string;
  readonly auto_trigger_checks: readonly {
    readonly app_id: number;
    readonly setting: boolean;
  }[];
}
