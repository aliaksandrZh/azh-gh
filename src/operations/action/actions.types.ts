import type { GitHubApiRecord } from "../issue/issue.types.ts";

export interface GitHubActionsRepositoryCoordinates {
  readonly owner: string;
  readonly repo: string;
}
export interface GitHubActionsWorkflowIdentity extends GitHubActionsRepositoryCoordinates {
  readonly workflowId: string;
}
export interface GitHubActionsRunIdentity extends GitHubActionsRepositoryCoordinates {
  readonly runId: number;
}
export interface GitHubActionsRunAttemptIdentity extends GitHubActionsRunIdentity {
  readonly attemptNumber: number;
}
export interface GitHubActionsJobIdentity extends GitHubActionsRepositoryCoordinates {
  readonly jobId: number;
}
export interface GitHubActionsWorkflowListInput extends GitHubActionsRepositoryCoordinates {
  readonly per_page?: number;
  readonly page?: number;
}
export interface GitHubActionsWorkflowDispatchInput extends GitHubActionsWorkflowIdentity {
  readonly ref: string;
  readonly inputs?: Readonly<Record<string, string | number | boolean>>;
}
export interface GitHubActionsRunListInput extends GitHubActionsRepositoryCoordinates {
  readonly workflowId?: string;
  readonly branch?: string;
  readonly event?: string;
  readonly status?: string;
  readonly actor?: string;
  readonly created?: string;
  readonly check_suite_id?: number;
  readonly head_sha?: string;
  readonly exclude_pull_requests?: boolean;
  readonly per_page?: number;
  readonly page?: number;
}
export interface GitHubActionsRunGetInput extends GitHubActionsRunIdentity {
  readonly exclude_pull_requests?: boolean;
}
export interface GitHubActionsRunRerunInput extends GitHubActionsRunIdentity {
  readonly enable_debug_logging?: boolean;
}
export interface GitHubActionsJobRerunInput extends GitHubActionsJobIdentity {
  readonly enable_debug_logging?: boolean;
  readonly enable_debugger?: boolean;
}
export interface GitHubActionsPendingDeploymentReviewInput extends GitHubActionsRunIdentity {
  readonly environment_ids: readonly number[];
  readonly state: "approved" | "rejected";
  readonly comment: string;
}
export interface GitHubActionsJobListInput extends GitHubActionsRunIdentity {
  readonly filter?: "latest" | "all";
  readonly per_page?: number;
  readonly page?: number;
}
export interface GitHubActionsArtifactListInput extends GitHubActionsRepositoryCoordinates {
  readonly runId?: number;
  readonly per_page?: number;
  readonly page?: number;
}
export interface GitHubActionsRunAttemptGetInput extends GitHubActionsRunAttemptIdentity {
  readonly exclude_pull_requests?: boolean;
}
export interface GitHubActionsRunAttemptJobsInput extends GitHubActionsRunAttemptIdentity {
  readonly per_page?: number;
  readonly page?: number;
}
export interface GitHubActionsArtifactDownloadInput extends GitHubActionsRepositoryCoordinates {
  readonly artifactId: number;
}
export interface GitHubActionsWatchRunInput extends GitHubActionsRunIdentity {
  readonly intervalMs?: number;
  readonly timeoutMs?: number;
}

export type GitHubActionsRunStatus = "queued" | "in_progress" | "completed";
export type GitHubActionsRunConclusion =
  | "success" | "failure" | "neutral" | "cancelled" | "skipped"
  | "timed_out" | "action_required" | "stale" | "startup_failure" | null;

export interface GitHubActionWorkflow extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly path: string;
  readonly state: string;
  readonly html_url: string;
}
export interface GitHubWorkflowRun extends GitHubApiRecord {
  readonly id: number;
  readonly run_number: number;
  readonly run_attempt?: number;
  readonly workflow_id: number;
  readonly status: GitHubActionsRunStatus | string;
  readonly conclusion: GitHubActionsRunConclusion;
  readonly html_url: string;
}
export interface GitHubWorkflowJobStep extends GitHubApiRecord {
  readonly name: string;
  readonly status: string;
  readonly conclusion: GitHubActionsRunConclusion;
  readonly number: number;
}
export interface GitHubWorkflowJob extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly run_id?: number;
  readonly run_attempt?: number;
  readonly status: GitHubActionsRunStatus | string;
  readonly conclusion: GitHubActionsRunConclusion;
  readonly html_url: string;
  readonly steps?: readonly GitHubWorkflowJobStep[];
}
export interface GitHubWorkflowArtifact extends GitHubApiRecord {
  readonly id: number;
  readonly name: string;
  readonly size_in_bytes: number;
  readonly expired: boolean;
  readonly archive_download_url: string;
  readonly expires_at?: string;
}
export interface GitHubActionsWorkflowList {
  readonly total_count: number;
  readonly workflows: readonly GitHubActionWorkflow[];
}
export interface GitHubActionsRunList {
  readonly total_count: number;
  readonly workflow_runs: readonly GitHubWorkflowRun[];
}
export interface GitHubActionsJobList {
  readonly total_count: number;
  readonly jobs: readonly GitHubWorkflowJob[];
}
export interface GitHubActionsArtifactList {
  readonly total_count: number;
  readonly artifacts: readonly GitHubWorkflowArtifact[];
}
export interface GitHubActionsRunApproval extends GitHubApiRecord {
  readonly state: string;
  readonly comment?: string | null;
}
export interface GitHubActionsPendingDeployment extends GitHubApiRecord {
  readonly environment: GitHubApiRecord;
  readonly wait_timer: number;
  readonly current_user_can_approve: boolean;
}

export interface GitHubActionsApi {
  listWorkflows(input: GitHubActionsWorkflowListInput, signal?: AbortSignal): Promise<GitHubActionsWorkflowList>;
  getWorkflow(input: GitHubActionsWorkflowIdentity, signal?: AbortSignal): Promise<GitHubActionWorkflow>;
  dispatchWorkflow(input: GitHubActionsWorkflowDispatchInput, signal?: AbortSignal): Promise<void>;
  enableWorkflow(input: GitHubActionsWorkflowIdentity, signal?: AbortSignal): Promise<void>;
  disableWorkflow(input: GitHubActionsWorkflowIdentity, signal?: AbortSignal): Promise<void>;
  listRuns(input: GitHubActionsRunListInput, signal?: AbortSignal): Promise<GitHubActionsRunList>;
  getRun(input: GitHubActionsRunGetInput, signal?: AbortSignal): Promise<GitHubWorkflowRun>;
  cancelRun(input: GitHubActionsRunIdentity, signal?: AbortSignal): Promise<void>;
  rerun(input: GitHubActionsRunRerunInput, signal?: AbortSignal): Promise<void>;
  rerunFailedJobs(input: GitHubActionsRunRerunInput, signal?: AbortSignal): Promise<void>;
  forceCancelRun(input: GitHubActionsRunIdentity, signal?: AbortSignal): Promise<void>;
  deleteRun(input: GitHubActionsRunIdentity, signal?: AbortSignal): Promise<void>;
  deleteRunLogs(input: GitHubActionsRunIdentity, signal?: AbortSignal): Promise<void>;
  approveRun(input: GitHubActionsRunIdentity, signal?: AbortSignal): Promise<void>;
  getRunApprovals(input: GitHubActionsRunIdentity, signal?: AbortSignal): Promise<readonly GitHubActionsRunApproval[]>;
  getPendingDeployments(input: GitHubActionsRunIdentity, signal?: AbortSignal): Promise<readonly GitHubActionsPendingDeployment[]>;
  reviewPendingDeployments(input: GitHubActionsPendingDeploymentReviewInput, signal?: AbortSignal): Promise<void>;
  getRunAttempt(input: GitHubActionsRunAttemptGetInput, signal?: AbortSignal): Promise<GitHubWorkflowRun>;
  listJobsForRunAttempt(input: GitHubActionsRunAttemptJobsInput, signal?: AbortSignal): Promise<GitHubActionsJobList>;
  downloadRunAttemptLogs(input: GitHubActionsRunAttemptIdentity, signal?: AbortSignal): Promise<Response>;
  rerunJob(input: GitHubActionsJobRerunInput, signal?: AbortSignal): Promise<void>;
  listJobs(input: GitHubActionsJobListInput, signal?: AbortSignal): Promise<GitHubActionsJobList>;
  getJob(input: GitHubActionsJobIdentity, signal?: AbortSignal): Promise<GitHubWorkflowJob>;
  listArtifacts(input: GitHubActionsArtifactListInput, signal?: AbortSignal): Promise<GitHubActionsArtifactList>;
  downloadArtifact(input: GitHubActionsArtifactDownloadInput, signal?: AbortSignal): Promise<Response>;
  downloadRunLogs(input: GitHubActionsRunIdentity, signal?: AbortSignal): Promise<Response>;
  downloadJobLogs(input: GitHubActionsJobIdentity, signal?: AbortSignal): Promise<Response>;
  watchRun(input: GitHubActionsWatchRunInput, signal?: AbortSignal): Promise<GitHubWorkflowRun>;
}
