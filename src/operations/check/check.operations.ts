import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import { GitHubOperationInputError } from "../operation-errors.ts";
import {
  integerProperty,
  objectInput,
  ownerRepoProperties,
  stringProperty,
} from "../input-schema.ts";
import { repositoryPath } from "../github-paths.ts";
import type {
  GitHubCheckAnnotation,
  GitHubCheckRun,
  GitHubCheckRunIdentity,
  GitHubCheckRunAnnotationsInput,
  GitHubCheckRunCreateInput,
  GitHubCheckRunList,
  GitHubCheckRunListForRefInput,
  GitHubCheckRunUpdateInput,
  GitHubCheckSuite,
  GitHubCheckSuiteCreateInput,
  GitHubCheckSuiteIdentity,
  GitHubCheckSuiteList,
  GitHubCheckSuiteListForRefInput,
  GitHubCheckSuiteListRunsInput,
  GitHubCheckSuitePreferencesUpdateInput,
} from "./check.types.ts";

export type {
  GitHubCheckAnnotation,
  GitHubCheckAnnotationInput,
  GitHubCheckAnnotationLevel,
  GitHubCheckListOptions,
  GitHubCheckRun,
  GitHubCheckRunAction,
  GitHubCheckRunConclusion,
  GitHubCheckRunConclusionInput,
  GitHubCheckRunCreateInput,
  GitHubCheckRunImage,
  GitHubCheckRunList,
  GitHubCheckRunListForRefInput,
  GitHubCheckRunOutput,
  GitHubCheckRunStatus,
  GitHubCheckRunUpdateInput,
  GitHubCheckRunWritableStatus,
  GitHubCheckSuite,
  GitHubCheckSuiteCreateInput,
  GitHubCheckSuiteIdentity,
  GitHubCheckSuiteList,
  GitHubCheckSuiteListForRefInput,
  GitHubCheckSuiteListOptions,
  GitHubCheckSuiteListRunsInput,
  GitHubCheckSuitePreferencesUpdateInput,
  GitHubCheckRunAnnotationsInput,
} from "./check.types.ts";

export interface GitHubCheckRunsApi {
  listForRef(
    input: GitHubCheckRunListForRefInput,
    signal?: AbortSignal,
  ): Promise<GitHubCheckRunList>;
  create(
    input: GitHubCheckRunCreateInput,
    signal?: AbortSignal,
  ): Promise<GitHubCheckRun>;
  get(
    input: { readonly owner: string; readonly repo: string; readonly checkRunId: number },
    signal?: AbortSignal,
  ): Promise<GitHubCheckRun>;
  update(input: GitHubCheckRunUpdateInput, signal?: AbortSignal): Promise<GitHubCheckRun>;
  listAnnotations(
    input: GitHubCheckRunAnnotationsInput,
    signal?: AbortSignal,
  ): Promise<readonly GitHubCheckAnnotation[]>;
  rerequest(
    input: { readonly owner: string; readonly repo: string; readonly checkRunId: number },
    signal?: AbortSignal,
  ): Promise<void>;
}

export interface GitHubCheckSuitesApi {
  listForRef(
    input: GitHubCheckSuiteListForRefInput,
    signal?: AbortSignal,
  ): Promise<GitHubCheckSuiteList>;
  create(
    input: GitHubCheckSuiteCreateInput,
    signal?: AbortSignal,
  ): Promise<GitHubCheckSuite>;
  get(
    input: GitHubCheckSuiteIdentity,
    signal?: AbortSignal,
  ): Promise<GitHubCheckSuite>;
  listRuns(
    input: GitHubCheckSuiteListRunsInput,
    signal?: AbortSignal,
  ): Promise<GitHubCheckRunList>;
  rerequest(input: GitHubCheckSuiteIdentity, signal?: AbortSignal): Promise<void>;
  updatePreferences(
    input: GitHubCheckSuitePreferencesUpdateInput,
    signal?: AbortSignal,
  ): Promise<void>;
}

export interface GitHubChecksApi {
  readonly runs: GitHubCheckRunsApi;
  readonly suites: GitHubCheckSuitesApi;
}

type CheckInput = Record<string, unknown>;

const checkRunWritableStatusSchema = {
  type: "string" as const,
  enum: ["queued", "in_progress", "completed"],
  description: "Writable check run status. GitHub Actions reserves requested, waiting, and pending.",
};

const checkConclusionSchema = {
  type: ["string", "null"] as const,
  enum: [
    "action_required",
    "cancelled",
    "failure",
    "neutral",
    "success",
    "skipped",
    "timed_out",
    "startup_failure",
    null,
  ],
  description: "Final check conclusion. GitHub alone can set stale; null clears a conclusion before completion.",
};

const annotationInputSchema = {
  type: "object" as const,
  properties: {
    path: stringProperty("Repository-relative file path."),
    start_line: integerProperty("Starting line number."),
    end_line: integerProperty("Ending line number."),
    start_column: integerProperty("Starting column on a single-line annotation."),
    end_column: integerProperty("Ending column on a single-line annotation."),
    annotation_level: {
      type: "string" as const,
      enum: ["notice", "warning", "failure"],
    },
    message: stringProperty("Short annotation message."),
    title: {
      type: "string" as const,
      maxLength: 255,
      description: "Optional annotation title.",
    },
    raw_details: {
      type: "string" as const,
      maxLength: 65_536,
      description: "Optional unformatted annotation details.",
    },
  },
  required: ["path", "start_line", "end_line", "annotation_level", "message"],
  additionalProperties: false,
};

const checkRunOutputSchema = {
  type: "object" as const,
  properties: {
    title: stringProperty("Check output title."),
    summary: {
      type: "string" as const,
      description: "Markdown summary of the check result.",
    },
    text: {
      type: "string" as const,
      description: "Optional extended text or Markdown.",
    },
    annotations: {
      type: "array" as const,
      maxItems: 50,
      items: annotationInputSchema,
      description: "Up to 50 annotations per request. Send further annotations in subsequent updates.",
    },
    images: {
      type: "array" as const,
      items: {
        type: "object" as const,
        properties: {
          alt: stringProperty("Accessible description of the image."),
          image_url: stringProperty("Full image URL."),
          caption: stringProperty("Optional image caption.", 0),
        },
        required: ["alt", "image_url"],
        additionalProperties: false,
      },
    },
  },
  required: ["title", "summary"],
  additionalProperties: false,
};

const checkRunActionSchema = {
  type: "object" as const,
  properties: {
    label: stringProperty("Button label."),
    description: stringProperty("Short action description."),
    identifier: stringProperty("Action identifier returned when the user clicks the button."),
  },
  required: ["label", "description", "identifier"],
  additionalProperties: false,
};

const checkRunFields = {
  name: stringProperty("Name of the check run."),
  head_sha: stringProperty("Commit SHA to associate with the check run."),
  details_url: stringProperty("URL users can open for more details."),
  external_id: stringProperty("Opaque external system identifier."),
  status: checkRunWritableStatusSchema,
  started_at: stringProperty("ISO 8601 timestamp when the check started."),
  conclusion: checkConclusionSchema,
  completed_at: stringProperty("ISO 8601 completion timestamp."),
  output: checkRunOutputSchema,
  actions: {
    type: "array" as const,
    maxItems: 3,
    items: checkRunActionSchema,
  },
};

const checkRunIdentityProperties = {
  ...ownerRepoProperties,
  checkRunId: integerProperty("Check run ID."),
};

const checkSuiteIdentityProperties = {
  ...ownerRepoProperties,
  checkSuiteId: integerProperty("Check suite ID."),
};

const paginationProperties = {
  per_page: {
    type: "integer" as const,
    minimum: 1,
    maximum: 100,
    description: "Number of results per page (1-100).",
  },
  page: integerProperty("Page number."),
};

const checkRunListFilters = {
  check_name: stringProperty("Filter by check run name."),
  status: checkRunWritableStatusSchema,
  filter: {
    type: "string" as const,
    enum: ["latest", "all"],
    description: "Return only the latest check suite results or all results.",
  },
  app_id: integerProperty("Filter by GitHub App ID."),
  ...paginationProperties,
};

const checkOperations = [
  {
    name: "github_check_run_list_for_ref",
    domain: "check",
    action: "list-runs-for-ref",
    description: "List check runs for a branch, tag, or commit SHA. GitHub App tokens require the Checks: read repository permission; authenticated users can read checks when their credential can access the repository.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        ref: stringProperty("Branch, tag, or commit SHA."),
        ...checkRunListFilters,
      },
      ["owner", "repo", "ref"],
    ),
    execute: async (
      input: GitHubCheckRunListForRefInput,
      { github, signal },
    ): Promise<GitHubCheckRunList> => {
      const response = await github.rest.request<GitHubCheckRunList>({
        path: repositoryPath(input) + "/commits/" + encodeURIComponent(input.ref) + "/check-runs",
        query: {
          ...(input.check_name === undefined ? {} : { check_name: input.check_name }),
          ...(input.status === undefined ? {} : { status: input.status }),
          ...(input.filter === undefined ? {} : { filter: input.filter }),
          ...(input.app_id === undefined ? {} : { app_id: input.app_id }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as GitHubCheckRunList;
    },
  },
  {
    name: "github_check_run_create",
    domain: "check",
    action: "create-run",
    description: "Create a check run. GitHub restricts Checks API writes to GitHub Apps; requires the Checks: write repository permission. OAuth Apps and authenticated user tokens cannot create check runs.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        ...checkRunFields,
      },
      ["owner", "repo", "name", "head_sha"],
    ),
    execute: async (
      input: GitHubCheckRunCreateInput,
      { github, signal },
    ): Promise<GitHubCheckRun> => {
      assertRunLifecycle("github_check_run_create", input);
      assertAnnotations("github_check_run_create", input.output?.annotations);
      const { owner, repo, ...body } = input;
      const response = await github.rest.request<GitHubCheckRun>({
        method: "POST",
        path: repositoryPath({ owner, repo }) + "/check-runs",
        body,
        signal,
      });
      return response.data as GitHubCheckRun;
    },
  },
  {
    name: "github_check_run_get",
    domain: "check",
    action: "get-run",
    description: "Get a check run by ID. GitHub App tokens require the Checks: read repository permission; authenticated users can read checks when their credential can access the repository.",
    access: "read",
    inputSchema: objectInput(checkRunIdentityProperties, ["owner", "repo", "checkRunId"]),
    execute: async (
      input: CheckInput & { readonly owner: string; readonly repo: string; readonly checkRunId: number },
      { github, signal },
    ): Promise<GitHubCheckRun> => {
      const response = await github.rest.request<GitHubCheckRun>({
        path: repositoryPath(input) + "/check-runs/" + input.checkRunId,
        signal,
      });
      return response.data as GitHubCheckRun;
    },
  },
  {
    name: "github_check_run_update",
    domain: "check",
    action: "update-run",
    description: "Update a check run. GitHub restricts Checks API writes to GitHub Apps; requires the Checks: write repository permission. OAuth Apps and authenticated user tokens cannot update check runs.",
    access: "write",
    inputSchema: objectInput(
      {
        ...checkRunIdentityProperties,
        name: checkRunFields.name,
        details_url: checkRunFields.details_url,
        external_id: checkRunFields.external_id,
        status: checkRunFields.status,
        started_at: checkRunFields.started_at,
        conclusion: checkRunFields.conclusion,
        completed_at: checkRunFields.completed_at,
        output: checkRunFields.output,
        actions: checkRunFields.actions,
      },
      ["owner", "repo", "checkRunId"],
    ),
    execute: async (
      input: GitHubCheckRunUpdateInput,
      { github, signal },
    ): Promise<GitHubCheckRun> => {
      assertRunLifecycle("github_check_run_update", input);
      assertAnnotations("github_check_run_update", input.output?.annotations);
      const { owner, repo, checkRunId, ...body } = input;
      if (Object.keys(body).length === 0) {
        throw inputError("github_check_run_update", "$", "At least one check run field must be provided");
      }
      const response = await github.rest.request<GitHubCheckRun>({
        method: "PATCH",
        path: repositoryPath({ owner, repo }) + "/check-runs/" + checkRunId,
        body,
        signal,
      });
      return response.data as GitHubCheckRun;
    },
  },
  {
    name: "github_check_run_list_annotations",
    domain: "check",
    action: "list-annotations",
    description: "List annotations produced by a check run. GitHub App tokens require the Checks: read repository permission; authenticated users can read checks when their credential can access the repository.",
    access: "read",
    inputSchema: objectInput(
      {
        ...checkRunIdentityProperties,
        ...paginationProperties,
      },
      ["owner", "repo", "checkRunId"],
    ),
    execute: async (
      input: GitHubCheckRunAnnotationsInput,
      { github, signal },
    ): Promise<readonly GitHubCheckAnnotation[]> => {
      const response = await github.rest.request<readonly GitHubCheckAnnotation[]>({
        path: repositoryPath(input) + "/check-runs/" + input.checkRunId + "/annotations",
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_check_run_rerequest",
    domain: "check",
    action: "rerequest-run",
    description: "Request that GitHub reruns a check run. GitHub restricts Checks API writes to GitHub Apps; requires the Checks: write repository permission. OAuth Apps and authenticated user tokens cannot use this endpoint.",
    access: "write",
    inputSchema: objectInput(checkRunIdentityProperties, ["owner", "repo", "checkRunId"]),
    execute: async (
      input: GitHubCheckRunIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "POST",
        path: repositoryPath(input) + "/check-runs/" + input.checkRunId + "/rerequest",
        signal,
      });
    },
  },
  {
    name: "github_check_suite_list_for_ref",
    domain: "check",
    action: "list-suites-for-ref",
    description: "List check suites for a branch, tag, or commit SHA. GitHub App tokens require the Checks: read repository permission; authenticated users can read checks when their credential can access the repository.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        ref: stringProperty("Branch, tag, or commit SHA."),
        app_id: integerProperty("Filter by GitHub App ID."),
        check_name: stringProperty("Filter by check run name."),
        ...paginationProperties,
      },
      ["owner", "repo", "ref"],
    ),
    execute: async (
      input: GitHubCheckSuiteListForRefInput,
      { github, signal },
    ): Promise<GitHubCheckSuiteList> => {
      const response = await github.rest.request<GitHubCheckSuiteList>({
        path: repositoryPath(input) + "/commits/" + encodeURIComponent(input.ref) + "/check-suites",
        query: {
          ...(input.app_id === undefined ? {} : { app_id: input.app_id }),
          ...(input.check_name === undefined ? {} : { check_name: input.check_name }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as GitHubCheckSuiteList;
    },
  },
  {
    name: "github_check_suite_create",
    domain: "check",
    action: "create-suite",
    description: "Create a check suite manually. GitHub restricts Checks API writes to GitHub Apps; requires the Checks: write repository permission. OAuth Apps and personal access tokens (classic) cannot use this endpoint.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        head_sha: stringProperty("Commit SHA for the check suite."),
      },
      ["owner", "repo", "head_sha"],
    ),
    execute: async (
      input: GitHubCheckSuiteCreateInput,
      { github, signal },
    ): Promise<GitHubCheckSuite> => {
      const { owner, repo, head_sha } = input;
      const response = await github.rest.request<GitHubCheckSuite>({
        method: "POST",
        path: repositoryPath({ owner, repo }) + "/check-suites",
        body: { head_sha },
        signal,
      });
      return response.data as GitHubCheckSuite;
    },
  },
  {
    name: "github_check_suite_get",
    domain: "check",
    action: "get-suite",
    description: "Get a check suite by ID. GitHub App tokens require the Checks: read repository permission; authenticated users can read checks when their credential can access the repository.",
    access: "read",
    inputSchema: objectInput(checkSuiteIdentityProperties, ["owner", "repo", "checkSuiteId"]),
    execute: async (
      input: GitHubCheckSuiteIdentity,
      { github, signal },
    ): Promise<GitHubCheckSuite> => {
      const response = await github.rest.request<GitHubCheckSuite>({
        path: repositoryPath(input) + "/check-suites/" + input.checkSuiteId,
        signal,
      });
      return response.data as GitHubCheckSuite;
    },
  },
  {
    name: "github_check_suite_list_runs",
    domain: "check",
    action: "list-runs",
    description: "List check runs belonging to a check suite. GitHub App tokens require the Checks: read repository permission; authenticated users can read checks when their credential can access the repository.",
    access: "read",
    inputSchema: objectInput(
      {
        ...checkSuiteIdentityProperties,
        check_name: stringProperty("Filter by check run name."),
        status: checkRunWritableStatusSchema,
        filter: {
          type: "string" as const,
          enum: ["latest", "all"],
          description: "Return only the latest check suite results or all results.",
        },
        ...paginationProperties,
      },
      ["owner", "repo", "checkSuiteId"],
    ),
    execute: async (
      input: GitHubCheckSuiteListRunsInput,
      { github, signal },
    ): Promise<GitHubCheckRunList> => {
      const response = await github.rest.request<GitHubCheckRunList>({
        path: repositoryPath(input) + "/check-suites/" + input.checkSuiteId + "/check-runs",
        query: {
          ...(input.check_name === undefined ? {} : { check_name: input.check_name }),
          ...(input.status === undefined ? {} : { status: input.status }),
          ...(input.filter === undefined ? {} : { filter: input.filter }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as GitHubCheckRunList;
    },
  },
  {
    name: "github_check_suite_rerequest",
    domain: "check",
    action: "rerequest-suite",
    description: "Request that GitHub reruns all checks in a suite. GitHub restricts Checks API writes to GitHub Apps; requires the Checks: write repository permission. OAuth Apps and authenticated user tokens cannot use this endpoint.",
    access: "write",
    inputSchema: objectInput(checkSuiteIdentityProperties, ["owner", "repo", "checkSuiteId"]),
    execute: async (
      input: GitHubCheckSuiteIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "POST",
        path: repositoryPath(input) + "/check-suites/" + input.checkSuiteId + "/rerequest",
        signal,
      });
    },
  },
  {
    name: "github_check_suite_update_preferences",
    domain: "check",
    action: "update-suite-preferences",
    description: "Change automatic check suite triggers. GitHub restricts Checks API writes to GitHub Apps; requires the Checks: write repository permission. OAuth Apps and authenticated user tokens cannot use this endpoint.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        auto_trigger_checks: {
          type: "array",
          items: {
            type: "object",
            properties: {
              app_id: integerProperty("GitHub App ID."),
              setting: {
                type: "boolean" as const,
                description: "Whether this app's checks should run automatically.",
              },
            },
            required: ["app_id", "setting"],
            additionalProperties: false,
          },
        },
      },
      ["owner", "repo", "auto_trigger_checks"],
    ),
    execute: async (
      input: GitHubCheckSuitePreferencesUpdateInput,
      { github, signal },
    ): Promise<void> => {
      const { owner, repo, auto_trigger_checks } = input;
      await github.rest.request({
        method: "PATCH",
        path: repositoryPath({ owner, repo }) + "/check-suites/preferences",
        body: { auto_trigger_checks },
        signal,
      });
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

function inputError(
  operationName: string,
  path: string,
  message: string,
): GitHubOperationInputError {
  return new GitHubOperationInputError(operationName, [{ path, message }]);
}

function assertRunLifecycle(
  operationName: string,
  input: {
    readonly status?: string;
    readonly conclusion?: string | null;
    readonly completed_at?: string;
  },
): void {
  if (
    (input.status === "completed" || input.completed_at !== undefined) &&
    input.conclusion == null
  ) {
    throw inputError(
      operationName,
      "$.conclusion",
      "A conclusion is required when completing a check run",
    );
  }
}

function assertAnnotations(
  operationName: string,
  annotations: readonly {
    readonly start_line: number;
    readonly end_line: number;
    readonly start_column?: number;
    readonly end_column?: number;
  }[] | undefined,
): void {
  if (annotations === undefined) return;

  for (const [index, annotation] of annotations.entries()) {
    if (annotation.end_line < annotation.start_line) {
      throw inputError(
        operationName,
        "$.output.annotations[" + index + "].end_line",
        "end_line must be greater than or equal to start_line",
      );
    }
    if (
      annotation.start_line !== annotation.end_line &&
      (annotation.start_column !== undefined || annotation.end_column !== undefined)
    ) {
      throw inputError(
        operationName,
        "$.output.annotations[" + index + "]",
        "Column positions are supported only for single-line annotations",
      );
    }
  }
}

export function registerChecksOperations(
  registry: GitHubOperationRegistry,
): GitHubChecksApi {
  registry.registerMany(checkOperations);

  const invoke = <TOutput>(
    name: string,
    input: object,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    runs: {
      listForRef: (input, signal) =>
        invoke("github_check_run_list_for_ref", input, signal),
      create: (input, signal) =>
        invoke("github_check_run_create", input, signal),
      get: (input, signal) =>
        invoke("github_check_run_get", input, signal),
      update: (input, signal) =>
        invoke("github_check_run_update", input, signal),
      listAnnotations: (input, signal) =>
        invoke("github_check_run_list_annotations", input, signal),
      rerequest: (input, signal) =>
        invoke("github_check_run_rerequest", input, signal),
    },
    suites: {
      listForRef: (input, signal) =>
        invoke("github_check_suite_list_for_ref", input, signal),
      create: (input, signal) =>
        invoke("github_check_suite_create", input, signal),
      get: (input, signal) =>
        invoke("github_check_suite_get", input, signal),
      listRuns: (input, signal) =>
        invoke("github_check_suite_list_runs", input, signal),
      rerequest: (input, signal) =>
        invoke("github_check_suite_rerequest", input, signal),
      updatePreferences: (input, signal) =>
        invoke("github_check_suite_update_preferences", input, signal),
    },
  };
}
