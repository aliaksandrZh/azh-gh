import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  booleanProperty,
  integerProperty,
  objectInput,
  ownerRepoProperties,
  stringArrayProperty,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubCheckAnnotation,
  GitHubCheckRun,
  GitHubCheckRunList,
  GitHubCheckSuite,
  GitHubCheckSuiteList,
} from "../github-domain-types.ts";

export type GitHubCheckRunStatus =
  | "queued"
  | "in_progress"
  | "completed"
  | "waiting"
  | "requested"
  | "pending";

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

export interface GitHubCheckRunCreateInput {
  readonly owner: string;
  readonly repo: string;
  readonly name: string;
  readonly head_sha: string;
  readonly details_url?: string;
  readonly external_id?: string;
  readonly status?: GitHubCheckRunStatus;
  readonly started_at?: string;
  readonly conclusion?: GitHubCheckRunConclusion | null;
  readonly completed_at?: string;
  readonly output?: GitHubCheckRunOutput;
  readonly actions?: readonly GitHubCheckRunAction[];
}

export interface GitHubCheckRunUpdateInput {
  readonly owner: string;
  readonly repo: string;
  readonly checkRunId: number;
  readonly name?: string;
  readonly details_url?: string;
  readonly external_id?: string;
  readonly status?: GitHubCheckRunStatus;
  readonly started_at?: string;
  readonly conclusion?: GitHubCheckRunConclusion | null;
  readonly completed_at?: string;
  readonly output?: GitHubCheckRunOutput;
  readonly actions?: readonly GitHubCheckRunAction[];
}

export interface GitHubCheckListOptions {
  readonly check_name?: string;
  readonly status?: "queued" | "in_progress" | "completed";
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

export interface GitHubCheckRunsApi {
  listForRef(
    input: {
      readonly owner: string;
      readonly repo: string;
      readonly ref: string;
    } & GitHubCheckListOptions,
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
    input: {
      readonly owner: string;
      readonly repo: string;
      readonly checkRunId: number;
      readonly per_page?: number;
      readonly page?: number;
    },
    signal?: AbortSignal,
  ): Promise<readonly GitHubCheckAnnotation[]>;
  rerequest(
    input: { readonly owner: string; readonly repo: string; readonly checkRunId: number },
    signal?: AbortSignal,
  ): Promise<void>;
}

export interface GitHubCheckSuitesApi {
  listForRef(
    input: {
      readonly owner: string;
      readonly repo: string;
      readonly ref: string;
    } & GitHubCheckSuiteListOptions,
    signal?: AbortSignal,
  ): Promise<GitHubCheckSuiteList>;
  create(
    input: { readonly owner: string; readonly repo: string; readonly head_sha: string },
    signal?: AbortSignal,
  ): Promise<GitHubCheckSuite>;
  get(
    input: { readonly owner: string; readonly repo: string; readonly checkSuiteId: number },
    signal?: AbortSignal,
  ): Promise<GitHubCheckSuite>;
  listRuns(
    input: {
      readonly owner: string;
      readonly repo: string;
      readonly checkSuiteId: number;
      readonly check_name?: string;
      readonly status?: "queued" | "in_progress" | "completed";
      readonly filter?: "latest" | "all";
      readonly per_page?: number;
      readonly page?: number;
    },
    signal?: AbortSignal,
  ): Promise<GitHubCheckRunList>;
  rerequest(
    input: { readonly owner: string; readonly repo: string; readonly checkSuiteId: number },
    signal?: AbortSignal,
  ): Promise<void>;
  updatePreferences(
    input: {
      readonly owner: string;
      readonly repo: string;
      readonly auto_trigger_checks: readonly {
        readonly app_id: number;
        readonly setting: boolean;
      }[];
    },
    signal?: AbortSignal,
  ): Promise<void>;
}

export interface GitHubChecksApi {
  readonly runs: GitHubCheckRunsApi;
  readonly suites: GitHubCheckSuitesApi;
}

type CheckInput = Record<string, unknown>;

function repositoryPath(input: CheckInput): string {
  const owner = input.owner;
  const repo = input.repo;
  if (typeof owner !== "string" || owner.length === 0 || typeof repo !== "string" || repo.length === 0) {
    throw new Error("Check operation requires owner and repo");
  }
  return `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}

function requiredId(input: CheckInput, key: string): number {
  const value = input[key];
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new Error(`${key} must be a positive integer`);
  }
  return value;
}

function checkRunPath(input: CheckInput): string {
  return `${repositoryPath(input)}/check-runs/${requiredId(input, "checkRunId")}`;
}

function checkSuitePath(input: CheckInput): string {
  return `${repositoryPath(input)}/check-suites/${requiredId(input, "checkSuiteId")}`;
}

const checkRunStatusSchema = {
  type: "string" as const,
  enum: ["queued", "in_progress", "completed", "waiting", "requested", "pending"],
  description: "Check run lifecycle state. Some states are reserved for GitHub Actions.",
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
    "stale",
    "timed_out",
    "startup_failure",
    null,
  ],
  description: "Final check conclusion; required when status is completed.",
};

const annotationInputSchema = {
  type: "object" as const,
  properties: {
    path: stringProperty("Repository-relative file path."),
    start_line: integerProperty("Starting line number."),
    end_line: integerProperty("Ending line number."),
    start_column: integerProperty("Optional starting column."),
    end_column: integerProperty("Optional ending column."),
    annotation_level: {
      type: "string" as const,
      enum: ["notice", "warning", "failure"],
    },
    message: stringProperty("Annotation message."),
    title: stringProperty("Optional short annotation title."),
    raw_details: stringProperty("Optional unformatted annotation details.", 0),
  },
  required: ["path", "start_line", "end_line", "annotation_level", "message"],
  additionalProperties: true,
};

const checkOutputSchema = {
  type: "object" as const,
  properties: {
    title: stringProperty("Check output title."),
    summary: stringProperty("Markdown summary of the check result.", 0),
    text: stringProperty("Optional extended text or Markdown.", 0),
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
          image_url: stringProperty("Image URL."),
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

const checkActionSchema = {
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
  status: checkRunStatusSchema,
  started_at: stringProperty("ISO 8601 timestamp when the check started."),
  conclusion: checkConclusionSchema,
  completed_at: stringProperty("ISO 8601 completion timestamp."),
  output: checkOutputSchema,
  actions: {
    type: "array" as const,
    maxItems: 3,
    items: checkActionSchema,
  },
};

const checkRunUpdateFields = {
  ...checkRunFields,
  head_sha: undefined,
};

const checkRunIdentityProperties = {
  ...ownerRepoProperties,
  checkRunId: integerProperty("Check run ID."),
};

const checkSuiteIdentityProperties = {
  ...ownerRepoProperties,
  checkSuiteId: integerProperty("Check suite ID."),
};

const checkOperations = [
  {
    name: "github_check_run_list_for_ref",
    domain: "check",
    action: "list-runs-for-ref",
    description: "List check runs for a commit ref. Requires Checks read permission on a GitHub App, installation, or user token; PAT/OAuth tokens can read.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        ref: stringProperty("Branch, tag, or commit SHA."),
        check_name: stringProperty("Filter by check run name."),
        status: {
          type: "string",
          enum: ["queued", "in_progress", "completed"],
          description: "Filter check runs by status.",
        },
        filter: {
          type: "string",
          enum: ["latest", "all"],
          description: "Return only the latest check suite results or all results.",
        },
        app_id: integerProperty("Filter by GitHub App ID."),
        per_page: { type: "integer", minimum: 1, maximum: 100 },
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo", "ref"],
    ),
    execute: async (
      input: CheckInput,
      { github, signal },
    ): Promise<GitHubCheckRunList> => {
      const response = await github.rest.request<GitHubCheckRunList>({
        path: `${repositoryPath(input)}/commits/${encodeURIComponent(String(input.ref))}/check-runs`,
        query: {
          ...(input.check_name === undefined ? {} : { check_name: input.check_name as string }),
          ...(input.status === undefined ? {} : { status: input.status as string }),
          ...(input.filter === undefined ? {} : { filter: input.filter as string }),
          ...(input.app_id === undefined ? {} : { app_id: input.app_id as number }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page as number }),
          ...(input.page === undefined ? {} : { page: input.page as number }),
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
    description: "Create a check run for a commit. Write access is restricted to GitHub App authentication with Checks write permission; PAT and OAuth tokens cannot create check runs.",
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
      const { owner, repo, ...body } = input;
      const response = await github.rest.request<GitHubCheckRun>({
        method: "POST",
        path: `${repositoryPath({ owner, repo })}/check-runs`,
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
    description: "Get a check run by ID. Requires Checks read permission.",
    access: "read",
    inputSchema: objectInput(checkRunIdentityProperties, ["owner", "repo", "checkRunId"]),
    execute: async (
      input: CheckInput,
      { github, signal },
    ): Promise<GitHubCheckRun> => {
      const response = await github.rest.request<GitHubCheckRun>({
        path: checkRunPath(input),
        signal,
      });
      return response.data as GitHubCheckRun;
    },
  },
  {
    name: "github_check_run_update",
    domain: "check",
    action: "update-run",
    description: "Update a check run. Write access is restricted to GitHub App authentication with Checks write permission; PAT and OAuth tokens cannot update check runs.",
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
      const { owner, repo, checkRunId, ...body } = input;
      const response = await github.rest.request<GitHubCheckRun>({
        method: "PATCH",
        path: checkRunPath({ owner, repo, checkRunId }),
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
    description: "List file annotations produced by a check run. Requires Checks read permission.",
    access: "read",
    inputSchema: objectInput(
      {
        ...checkRunIdentityProperties,
        per_page: { type: "integer", minimum: 1, maximum: 100 },
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo", "checkRunId"],
    ),
    execute: async (
      input: CheckInput,
      { github, signal },
    ): Promise<readonly GitHubCheckAnnotation[]> => {
      const response = await github.rest.request<readonly GitHubCheckAnnotation[]>({
        path: `${checkRunPath(input)}/annotations`,
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page as number }),
          ...(input.page === undefined ? {} : { page: input.page as number }),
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
    description: "Request that GitHub reruns a check run. Requires a GitHub App token with Checks write permission.",
    access: "write",
    inputSchema: objectInput(checkRunIdentityProperties, ["owner", "repo", "checkRunId"]),
    execute: async (
      input: CheckInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "POST",
        path: `${checkRunPath(input)}/rerequest`,
        signal,
      });
    },
  },
  {
    name: "github_check_suite_list_for_ref",
    domain: "check",
    action: "list-suites-for-ref",
    description: "List check suites for a commit ref. Requires Checks read permission.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        ref: stringProperty("Branch, tag, or commit SHA."),
        app_id: integerProperty("Filter by GitHub App ID."),
        check_name: stringProperty("Filter by check run name."),
        per_page: { type: "integer", minimum: 1, maximum: 100 },
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo", "ref"],
    ),
    execute: async (
      input: CheckInput,
      { github, signal },
    ): Promise<GitHubCheckSuiteList> => {
      const response = await github.rest.request<GitHubCheckSuiteList>({
        path: `${repositoryPath(input)}/commits/${encodeURIComponent(String(input.ref))}/check-suites`,
        query: {
          ...(input.app_id === undefined ? {} : { app_id: input.app_id as number }),
          ...(input.check_name === undefined ? {} : { check_name: input.check_name as string }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page as number }),
          ...(input.page === undefined ? {} : { page: input.page as number }),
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
    description: "Create a check suite for a commit. Write access is restricted to GitHub App authentication with Checks write permission.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        head_sha: stringProperty("Commit SHA for the check suite."),
      },
      ["owner", "repo", "head_sha"],
    ),
    execute: async (
      input: { readonly owner: string; readonly repo: string; readonly head_sha: string },
      { github, signal },
    ): Promise<GitHubCheckSuite> => {
      const { owner, repo, head_sha } = input;
      const response = await github.rest.request<GitHubCheckSuite>({
        method: "POST",
        path: `${repositoryPath({ owner, repo })}/check-suites`,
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
    description: "Get a check suite. Requires Checks read permission.",
    access: "read",
    inputSchema: objectInput(checkSuiteIdentityProperties, ["owner", "repo", "checkSuiteId"]),
    execute: async (
      input: CheckInput,
      { github, signal },
    ): Promise<GitHubCheckSuite> => {
      const response = await github.rest.request<GitHubCheckSuite>({
        path: checkSuitePath(input),
        signal,
      });
      return response.data as GitHubCheckSuite;
    },
  },
  {
    name: "github_check_suite_list_runs",
    domain: "check",
    action: "list-runs",
    description: "List check runs belonging to a check suite. Requires Checks read permission.",
    access: "read",
    inputSchema: objectInput(
      {
        ...checkSuiteIdentityProperties,
        check_name: stringProperty("Filter by check run name."),
        status: {
          type: "string",
          enum: ["queued", "in_progress", "completed"],
        },
        filter: {
          type: "string",
          enum: ["latest", "all"],
        },
        per_page: { type: "integer", minimum: 1, maximum: 100 },
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo", "checkSuiteId"],
    ),
    execute: async (
      input: CheckInput,
      { github, signal },
    ): Promise<GitHubCheckRunList> => {
      const response = await github.rest.request<GitHubCheckRunList>({
        path: `${checkSuitePath(input)}/check-runs`,
        query: {
          ...(input.check_name === undefined ? {} : { check_name: input.check_name as string }),
          ...(input.status === undefined ? {} : { status: input.status as string }),
          ...(input.filter === undefined ? {} : { filter: input.filter as string }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page as number }),
          ...(input.page === undefined ? {} : { page: input.page as number }),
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
    description: "Request that GitHub reruns all checks in a suite. Requires a GitHub App token with Checks write permission.",
    access: "write",
    inputSchema: objectInput(checkSuiteIdentityProperties, ["owner", "repo", "checkSuiteId"]),
    execute: async (
      input: CheckInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "POST",
        path: `${checkSuitePath(input)}/rerequest`,
        signal,
      });
    },
  },
  {
    name: "github_check_suite_update_preferences",
    domain: "check",
    action: "update-suite-preferences",
    description: "Enable or disable automatic check suite triggers for selected GitHub Apps. Write access requires a GitHub App token with repository Checks write permission.",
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
              setting: booleanProperty("Whether this app's checks should run automatically."),
            },
            required: ["app_id", "setting"],
            additionalProperties: false,
          },
        },
      },
      ["owner", "repo", "auto_trigger_checks"],
    ),
    execute: async (
      input: {
        readonly owner: string;
        readonly repo: string;
        readonly auto_trigger_checks: readonly { readonly app_id: number; readonly setting: boolean }[];
      },
      { github, signal },
    ): Promise<void> => {
      const { owner, repo, auto_trigger_checks } = input;
      await github.rest.request({
        method: "PATCH",
        path: `${repositoryPath({ owner, repo })}/check-suites/preferences`,
        body: { auto_trigger_checks },
        signal,
      });
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerChecksOperations(
  registry: GitHubOperationRegistry,
): GitHubChecksApi {
  registry.registerMany(checkOperations);

  const invoke = <TOutput>(
    name: string,
    input: object,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(
    name,
    input as Record<string, unknown>,
    signal,
  );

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
