import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  ownerRepoProperties,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubCommitCombinedStatus,
  GitHubCommitStatus,
} from "../github-domain-types.ts";

export type GitHubCommitStatusState = "error" | "failure" | "pending" | "success";

export interface GitHubCommitStatusTarget {
  readonly owner: string;
  readonly repo: string;
  readonly ref: string;
}

export interface GitHubCommitStatusCreateInput extends GitHubCommitStatusTarget {
  readonly state: GitHubCommitStatusState;
  readonly target_url?: string | null;
  readonly description?: string | null;
  readonly context?: string;
}

export interface GitHubCommitStatusesApi {
  getCombined(
    input: GitHubCommitStatusTarget,
    signal?: AbortSignal,
  ): Promise<GitHubCommitCombinedStatus>;
  list(
    input: GitHubCommitStatusTarget & { readonly per_page?: number; readonly page?: number },
    signal?: AbortSignal,
  ): Promise<readonly GitHubCommitStatus[]>;
  create(
    input: GitHubCommitStatusCreateInput,
    signal?: AbortSignal,
  ): Promise<GitHubCommitStatus>;
}

function repositoryPath(input: Pick<GitHubCommitStatusTarget, "owner" | "repo">): string {
  return `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}`;
}

function commitPath(input: GitHubCommitStatusTarget): string {
  return `${repositoryPath(input)}/commits/${encodeURIComponent(input.ref)}`;
}

const targetProperties = {
  ...ownerRepoProperties,
  ref: stringProperty("Commit SHA, branch, or tag name."),
};

const statusStateSchema = {
  type: "string" as const,
  enum: ["error", "failure", "pending", "success"],
  description: "Commit status state.",
};

const statusOperations = [
  {
    name: "github_commit_status_get_combined",
    domain: "status",
    action: "get-combined",
    description: "Get the combined commit status for a reference, including its aggregate state and individual status contexts. Requires Commit statuses read permission.",
    access: "read",
    inputSchema: objectInput(targetProperties, ["owner", "repo", "ref"]),
    execute: async (
      input: GitHubCommitStatusTarget,
      { github, signal },
    ): Promise<GitHubCommitCombinedStatus> => {
      const response = await github.rest.request<GitHubCommitCombinedStatus>({
        path: `${commitPath(input)}/status`,
        signal,
      });
      return response.data as GitHubCommitCombinedStatus;
    },
  },
  {
    name: "github_commit_status_list",
    domain: "status",
    action: "list",
    description: "List commit statuses for a reference in reverse chronological order. Requires Commit statuses read permission.",
    access: "read",
    inputSchema: objectInput(
      {
        ...targetProperties,
        per_page: { type: "integer", minimum: 1, maximum: 100 },
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo", "ref"],
    ),
    execute: async (
      input: GitHubCommitStatusTarget & { readonly per_page?: number; readonly page?: number },
      { github, signal },
    ): Promise<readonly GitHubCommitStatus[]> => {
      const response = await github.rest.request<readonly GitHubCommitStatus[]>({
        path: `${commitPath(input)}/statuses`,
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
    name: "github_commit_status_create",
    domain: "status",
    action: "create",
    description: "Create a commit status context for a reference. Requires Commit statuses write permission; GitHub records the status on the commit and may notify integrations listening for status events.",
    access: "write",
    inputSchema: objectInput(
      {
        ...targetProperties,
        state: statusStateSchema,
        target_url: {
          type: ["string", "null"] as const,
          description: "Optional URL users can open for more details.",
        },
        description: {
          type: ["string", "null"] as const,
          maxLength: 140,
          description: "Short status description, at most 140 characters.",
        },
        context: stringProperty("Status context identifier; defaults to default."),
      },
      ["owner", "repo", "ref", "state"],
    ),
    execute: async (
      input: GitHubCommitStatusCreateInput,
      { github, signal },
    ): Promise<GitHubCommitStatus> => {
      const { owner, repo, ref, ...body } = input;
      const response = await github.rest.request<GitHubCommitStatus>({
        method: "POST",
        path: `${repositoryPath({ owner, repo })}/statuses/${encodeURIComponent(ref)}`,
        body: body as Record<string, unknown>,
        signal,
      });
      return response.data as GitHubCommitStatus;
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerCommitStatusesOperations(
  registry: GitHubOperationRegistry,
): GitHubCommitStatusesApi {
  registry.registerMany(statusOperations);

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
    getCombined: (input, signal) =>
      invoke("github_commit_status_get_combined", input, signal),
    list: (input, signal) =>
      invoke("github_commit_status_list", input, signal),
    create: (input, signal) =>
      invoke("github_commit_status_create", input, signal),
  };
}
