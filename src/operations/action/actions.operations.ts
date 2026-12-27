import { GitHubAbortError, GitHubTimeoutError } from "../../client/github-errors.ts";
import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  ownerRepoProperties,
  stringProperty,
} from "../input-schema.ts";
import { repositoryPath } from "../github-paths.ts";
import type {
  GitHubActionWorkflow,
  GitHubApiRecord,
  GitHubWorkflowArtifact,
  GitHubWorkflowJob,
  GitHubWorkflowRun,
} from "../github-domain-types.ts";

type RepositoryCoordinates = {
  readonly owner: string;
  readonly repo: string;
};

type WorkflowIdentity = RepositoryCoordinates & {
  readonly workflowId: string;
};

type RunIdentity = RepositoryCoordinates & {
  readonly runId: number;
};

type JobIdentity = RepositoryCoordinates & {
  readonly jobId: number;
};

type WorkflowListInput = RepositoryCoordinates & {
  readonly per_page?: number;
  readonly page?: number;
};

type WorkflowDispatchInput = WorkflowIdentity & {
  readonly ref: string;
  readonly inputs?: Readonly<Record<string, string | number | boolean>>;
};

type WorkflowRunListInput = RepositoryCoordinates & {
  readonly workflowId?: string;
  readonly branch?: string;
  readonly event?: string;
  readonly status?: string;
  readonly actor?: string;
  readonly per_page?: number;
  readonly page?: number;
};

type RunList = {
  readonly total_count: number;
  readonly workflow_runs: readonly GitHubWorkflowRun[];
};

type WorkflowList = {
  readonly total_count: number;
  readonly workflows: readonly GitHubActionWorkflow[];
};

type JobList = {
  readonly total_count: number;
  readonly jobs: readonly GitHubWorkflowJob[];
};

type ArtifactList = {
  readonly total_count: number;
  readonly artifacts: readonly GitHubWorkflowArtifact[];
};

type JobListInput = RunIdentity & {
  readonly filter?: "latest" | "all";
  readonly per_page?: number;
  readonly page?: number;
};

type ArtifactListInput = RepositoryCoordinates & {
  readonly runId?: number;
  readonly per_page?: number;
  readonly page?: number;
};

export interface GitHubActionsApi {
  listWorkflows(input: WorkflowListInput, signal?: AbortSignal): Promise<WorkflowList>;
  getWorkflow(input: WorkflowIdentity, signal?: AbortSignal): Promise<GitHubActionWorkflow>;
  dispatchWorkflow(input: WorkflowDispatchInput, signal?: AbortSignal): Promise<void>;
  enableWorkflow(input: WorkflowIdentity, signal?: AbortSignal): Promise<void>;
  disableWorkflow(input: WorkflowIdentity, signal?: AbortSignal): Promise<void>;
  listRuns(input: WorkflowRunListInput, signal?: AbortSignal): Promise<RunList>;
  getRun(input: RunIdentity, signal?: AbortSignal): Promise<GitHubWorkflowRun>;
  cancelRun(input: RunIdentity, signal?: AbortSignal): Promise<void>;
  rerun(input: RunIdentity, signal?: AbortSignal): Promise<void>;
  rerunFailedJobs(input: RunIdentity, signal?: AbortSignal): Promise<void>;
  listJobs(input: JobListInput, signal?: AbortSignal): Promise<JobList>;
  getJob(input: JobIdentity, signal?: AbortSignal): Promise<GitHubWorkflowJob>;
  listArtifacts(input: ArtifactListInput, signal?: AbortSignal): Promise<ArtifactList>;
  downloadArtifact(
    input: RepositoryCoordinates & { readonly artifactId: number },
    signal?: AbortSignal,
  ): Promise<Response>;
  downloadRunLogs(input: RunIdentity, signal?: AbortSignal): Promise<Response>;
  watchRun(
    input: RunIdentity & { readonly intervalMs?: number; readonly timeoutMs?: number },
    signal?: AbortSignal,
  ): Promise<GitHubWorkflowRun>;
}

const workflowIdentitySchema = objectInput(
  {
    ...ownerRepoProperties,
    workflowId: stringProperty("Workflow ID or workflow file name."),
  },
  ["owner", "repo", "workflowId"],
);

const runIdentitySchema = objectInput(
  {
    ...ownerRepoProperties,
    runId: integerProperty("Workflow run ID."),
  },
  ["owner", "repo", "runId"],
);

const workflowOperations = [
  {
    name: "github_actions_list_workflows",
    domain: "actions",
    action: "list-workflows",
    description: "List workflows configured in a repository.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        per_page: integerProperty("Number of workflows per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: WorkflowListInput,
      { github, signal },
    ): Promise<WorkflowList> => {
      const response = await github.rest.request<WorkflowList>({
        path: `${repositoryPath(input)}/actions/workflows`,
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as WorkflowList;
    },
  },
  {
    name: "github_actions_get_workflow",
    domain: "actions",
    action: "get-workflow",
    description: "Get workflow metadata by workflow ID or workflow file name.",
    access: "read",
    inputSchema: workflowIdentitySchema,
    execute: async (
      input: WorkflowIdentity,
      { github, signal },
    ): Promise<GitHubActionWorkflow> => {
      const response = await github.rest.request<GitHubActionWorkflow>({
        path: `${repositoryPath(input)}/actions/workflows/${encodeURIComponent(input.workflowId)}`,
        signal,
      });
      return response.data as GitHubActionWorkflow;
    },
  },
  {
    name: "github_actions_dispatch_workflow",
    domain: "actions",
    action: "dispatch-workflow",
    description: "Dispatch a workflow run on the supplied branch, tag, or commit ref.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        workflowId: stringProperty("Workflow ID or workflow file name."),
        ref: stringProperty("Branch, tag, or commit SHA to run the workflow against."),
        inputs: {
          type: "object",
          description: "Optional workflow_dispatch inputs.",
        },
      },
      ["owner", "repo", "workflowId", "ref"],
    ),
    execute: async (
      input: WorkflowDispatchInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "POST",
        path: `${repositoryPath(input)}/actions/workflows/${encodeURIComponent(input.workflowId)}/dispatches`,
        body: {
          ref: input.ref,
          ...(input.inputs === undefined ? {} : { inputs: input.inputs }),
        },
        signal,
      });
    },
  },
  {
    name: "github_actions_enable_workflow",
    domain: "actions",
    action: "enable-workflow",
    description: "Enable a disabled workflow.",
    access: "write",
    inputSchema: workflowIdentitySchema,
    execute: async (
      input: WorkflowIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "PUT",
        path: `${repositoryPath(input)}/actions/workflows/${encodeURIComponent(input.workflowId)}/enable`,
        signal,
      });
    },
  },
  {
    name: "github_actions_disable_workflow",
    domain: "actions",
    action: "disable-workflow",
    description: "Disable a workflow in a repository.",
    access: "write",
    inputSchema: workflowIdentitySchema,
    execute: async (
      input: WorkflowIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "PUT",
        path: `${repositoryPath(input)}/actions/workflows/${encodeURIComponent(input.workflowId)}/disable`,
        signal,
      });
    },
  },
  {
    name: "github_actions_list_runs",
    domain: "actions",
    action: "list-runs",
    description: "List workflow runs, optionally filtered by workflow, branch, event, status, or actor.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        workflowId: stringProperty("Optional workflow ID or filename."),
        branch: stringProperty("Filter by branch."),
        event: stringProperty("Filter by event type."),
        status: stringProperty("Filter by run status."),
        actor: stringProperty("Filter by GitHub username."),
        per_page: integerProperty("Number of runs per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: WorkflowRunListInput,
      { github, signal },
    ): Promise<RunList> => {
      const path = input.workflowId === undefined
        ? `${repositoryPath(input)}/actions/runs`
        : `${repositoryPath(input)}/actions/workflows/${encodeURIComponent(input.workflowId)}/runs`;
      const query: Record<string, string | number> = {};
      for (const [key, value] of Object.entries(input)) {
        if (value === undefined || key === "owner" || key === "repo" || key === "workflowId") continue;
        query[key] = value;
      }
      const response = await github.rest.request<RunList>({
        path,
        query,
        signal,
      });
      return response.data as RunList;
    },
  },
  {
    name: "github_actions_get_run",
    domain: "actions",
    action: "get-run",
    description: "Get workflow run metadata and conclusion.",
    access: "read",
    inputSchema: runIdentitySchema,
    execute: async (
      input: RunIdentity,
      { github, signal },
    ): Promise<GitHubWorkflowRun> => {
      const response = await github.rest.request<GitHubWorkflowRun>({
        path: `${repositoryPath(input)}/actions/runs/${input.runId}`,
        signal,
      });
      return response.data as GitHubWorkflowRun;
    },
  },
  {
    name: "github_actions_cancel_run",
    domain: "actions",
    action: "cancel-run",
    description: "Cancel an in-progress workflow run.",
    access: "write",
    inputSchema: runIdentitySchema,
    execute: async (
      input: RunIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "POST",
        path: `${repositoryPath(input)}/actions/runs/${input.runId}/cancel`,
        signal,
      });
    },
  },
  {
    name: "github_actions_rerun",
    domain: "actions",
    action: "rerun",
    description: "Re-run all jobs in a workflow run.",
    access: "write",
    inputSchema: runIdentitySchema,
    execute: async (
      input: RunIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "POST",
        path: `${repositoryPath(input)}/actions/runs/${input.runId}/rerun`,
        signal,
      });
    },
  },
  {
    name: "github_actions_rerun_failed_jobs",
    domain: "actions",
    action: "rerun-failed-jobs",
    description: "Re-run only failed jobs in a workflow run.",
    access: "write",
    inputSchema: runIdentitySchema,
    execute: async (
      input: RunIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "POST",
        path: `${repositoryPath(input)}/actions/runs/${input.runId}/rerun-failed-jobs`,
        signal,
      });
    },
  },
  {
    name: "github_actions_list_jobs",
    domain: "actions",
    action: "list-jobs",
    description: "List jobs for a workflow run.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        runId: integerProperty("Workflow run ID."),
        filter: { type: "string", enum: ["latest", "all"] },
        per_page: integerProperty("Number of jobs per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo", "runId"],
    ),
    execute: async (
      input: JobListInput,
      { github, signal },
    ): Promise<JobList> => {
      const response = await github.rest.request<JobList>({
        path: `${repositoryPath(input)}/actions/runs/${input.runId}/jobs`,
        query: {
          ...(input.filter === undefined ? {} : { filter: input.filter }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as JobList;
    },
  },
  {
    name: "github_actions_get_job",
    domain: "actions",
    action: "get-job",
    description: "Get an Actions job and its step metadata.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        jobId: integerProperty("Workflow job ID."),
      },
      ["owner", "repo", "jobId"],
    ),
    execute: async (
      input: JobIdentity,
      { github, signal },
    ): Promise<GitHubWorkflowJob> => {
      const response = await github.rest.request<GitHubWorkflowJob>({
        path: `${repositoryPath(input)}/actions/jobs/${input.jobId}`,
        signal,
      });
      return response.data as GitHubWorkflowJob;
    },
  },
  {
    name: "github_actions_list_artifacts",
    domain: "actions",
    action: "list-artifacts",
    description: "List artifacts for a repository or a specific workflow run.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        runId: integerProperty("Optional workflow run ID."),
        per_page: integerProperty("Number of artifacts per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: ArtifactListInput,
      { github, signal },
    ): Promise<ArtifactList> => {
      const path = input.runId === undefined
        ? `${repositoryPath(input)}/actions/artifacts`
        : `${repositoryPath(input)}/actions/runs/${input.runId}/artifacts`;
      const response = await github.rest.request<ArtifactList>({
        path,
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as ArtifactList;
    },
  },
  {
    name: "github_actions_watch_run",
    domain: "actions",
    action: "watch-run",
    description: "Poll a workflow run until it completes. Polling is bounded by timeoutMs and can be cancelled.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        runId: integerProperty("Workflow run ID."),
        intervalMs: integerProperty("Polling interval in milliseconds.", 250),
        timeoutMs: integerProperty("Maximum time to wait in milliseconds.", 1_000),
      },
      ["owner", "repo", "runId"],
    ),
    execute: async (
      input: RunIdentity & { readonly intervalMs?: number; readonly timeoutMs?: number },
      { github, signal },
    ): Promise<GitHubWorkflowRun> => {
      const intervalMs = input.intervalMs ?? 5_000;
      const timeoutMs = input.timeoutMs ?? 300_000;
      if (intervalMs < 250 || intervalMs > 60_000) {
        throw new Error("intervalMs must be between 250 and 60000");
      }
      if (timeoutMs < intervalMs || timeoutMs > 600_000) {
        throw new Error("timeoutMs must be between intervalMs and 600000");
      }

      const deadline = Date.now() + timeoutMs;
      while (true) {
        if (signal?.aborted) throw new GitHubAbortError();
        const response = await github.rest.request<GitHubWorkflowRun>({
          path: `${repositoryPath(input)}/actions/runs/${input.runId}`,
          signal,
        });
        const run = response.data as GitHubWorkflowRun;
        if (run.status === "completed") return run;

        const remainingMs = deadline - Date.now();
        if (remainingMs <= 0) throw new GitHubTimeoutError(timeoutMs);
        await waitForNextPoll(Math.min(intervalMs, remainingMs), signal);
      }
    },
  },
  {
    name: "github_actions_download_artifact",
    domain: "actions",
    action: "download-artifact",
    description: "Download an Actions artifact archive. Redirects are validated and GitHub credentials are never forwarded to storage hosts.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        artifactId: integerProperty("Artifact ID."),
      },
      ["owner", "repo", "artifactId"],
    ),
    execute: async (
      input: RepositoryCoordinates & { readonly artifactId: number },
      { github, signal },
    ): Promise<Response> => {
      return github.rest.download({
        path: `${repositoryPath(input)}/actions/artifacts/${input.artifactId}/zip`,
        signal,
      });
    },
  },
  {
    name: "github_actions_download_run_logs",
    domain: "actions",
    action: "download-run-logs",
    description: "Download the logs archive for a workflow run. Redirects are validated and GitHub credentials are never forwarded to storage hosts.",
    access: "read",
    inputSchema: runIdentitySchema,
    execute: async (
      input: RunIdentity,
      { github, signal },
    ): Promise<Response> => {
      return github.rest.download({
        path: `${repositoryPath(input)}/actions/runs/${input.runId}/logs`,
        signal,
      });
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerActionsOperations(
  registry: GitHubOperationRegistry,
): GitHubActionsApi {
  registry.registerMany(workflowOperations);
  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    listWorkflows: (input, signal) =>
      invoke("github_actions_list_workflows", input, signal),
    getWorkflow: (input, signal) =>
      invoke("github_actions_get_workflow", input, signal),
    dispatchWorkflow: (input, signal) =>
      invoke("github_actions_dispatch_workflow", input, signal),
    enableWorkflow: (input, signal) =>
      invoke("github_actions_enable_workflow", input, signal),
    disableWorkflow: (input, signal) =>
      invoke("github_actions_disable_workflow", input, signal),
    listRuns: (input, signal) =>
      invoke("github_actions_list_runs", input, signal),
    getRun: (input, signal) =>
      invoke("github_actions_get_run", input, signal),
    cancelRun: (input, signal) =>
      invoke("github_actions_cancel_run", input, signal),
    rerun: (input, signal) =>
      invoke("github_actions_rerun", input, signal),
    rerunFailedJobs: (input, signal) =>
      invoke("github_actions_rerun_failed_jobs", input, signal),
    listJobs: (input, signal) =>
      invoke("github_actions_list_jobs", input, signal),
    getJob: (input, signal) =>
      invoke("github_actions_get_job", input, signal),
    listArtifacts: (input, signal) =>
      invoke("github_actions_list_artifacts", input, signal),
    downloadArtifact: (input, signal) =>
      invoke("github_actions_download_artifact", input, signal),
    downloadRunLogs: (input, signal) =>
      invoke("github_actions_download_run_logs", input, signal),
    watchRun: (input, signal) =>
      invoke("github_actions_watch_run", input, signal),
  };
}


function waitForNextPoll(
  delayMs: number,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new GitHubAbortError());
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);
    const onAbort = (): void => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      reject(new GitHubAbortError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
