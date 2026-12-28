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
  GitHubCommitCombinedStatus,
  GitHubCommitStatus,
  GitHubCommitStatusCreateInput,
  GitHubCommitStatusListInput,
  GitHubCommitStatusTarget,
} from "./status.types.ts";

export type {
  GitHubCommitCombinedStatus,
  GitHubCommitStatus,
  GitHubCommitStatusCreateInput,
  GitHubCommitStatusListInput,
  GitHubCommitStatusState,
  GitHubCommitStatusTarget,
} from "./status.types.ts";

export interface GitHubCommitStatusesApi {
  getCombined(
    input: GitHubCommitStatusListInput,
    signal?: AbortSignal,
  ): Promise<GitHubCommitCombinedStatus>;
  list(
    input: GitHubCommitStatusListInput,
    signal?: AbortSignal,
  ): Promise<readonly GitHubCommitStatus[]>;
  create(
    input: GitHubCommitStatusCreateInput,
    signal?: AbortSignal,
  ): Promise<GitHubCommitStatus>;
}

function commitPath(input: Pick<GitHubCommitStatusTarget, "owner" | "repo" | "ref">): string {
  return repositoryPath(input) + "/commits/" + encodeURIComponent(input.ref);
}

const targetProperties = {
  ...ownerRepoProperties,
  ref: stringProperty("Commit SHA, branch name, or tag name."),
};

const paginationProperties = {
  per_page: {
    type: "integer" as const,
    minimum: 1,
    maximum: 100,
    description: "Number of results per page (1-100).",
  },
  page: integerProperty("Page number.", 1),
};

const statusStateSchema = {
  type: "string" as const,
  enum: ["error", "failure", "pending", "success"],
  description: "Legacy commit status state.",
};

const statusOperations = [
  {
    name: "github_commit_status_get_combined",
    domain: "status",
    action: "get-combined",
    description: "Get the combined legacy commit status for a reference, including its aggregate state and latest status contexts. Users need repository pull access; GitHub App and fine-grained personal access tokens require Commit statuses: read. Public repository status can be read anonymously.",
    access: "read",
    inputSchema: objectInput(
      {
        ...targetProperties,
        ...paginationProperties,
      },
      ["owner", "repo", "ref"],
    ),
    execute: async (
      input: GitHubCommitStatusListInput,
      { github, signal },
    ): Promise<GitHubCommitCombinedStatus> => {
      const response = await github.rest.request<GitHubCommitCombinedStatus>({
        path: commitPath(input) + "/status",
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as GitHubCommitCombinedStatus;
    },
  },
  {
    name: "github_commit_status_list",
    domain: "status",
    action: "list",
    description: "List legacy commit statuses for a reference in reverse chronological order. Users need repository pull access; GitHub App and fine-grained personal access tokens require Commit statuses: read. Public repository status can be read anonymously.",
    access: "read",
    inputSchema: objectInput(
      {
        ...targetProperties,
        ...paginationProperties,
      },
      ["owner", "repo", "ref"],
    ),
    execute: async (
      input: GitHubCommitStatusListInput,
      { github, signal },
    ): Promise<readonly GitHubCommitStatus[]> => {
      const response = await github.rest.request<readonly GitHubCommitStatus[]>({
        path: commitPath(input) + "/statuses",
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
    description: "Create a legacy commit status context for a reference. Requires push access; GitHub App and fine-grained personal access tokens require Commit statuses: write. OAuth Apps can use the repo:status scope for targeted status access.",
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
          description: "Optional short description, at most 140 characters.",
        },
        context: {
          type: "string" as const,
          description: "Status context identifier; defaults to default.",
        },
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
        path: repositoryPath({ owner, repo }) + "/statuses/" + encodeURIComponent(ref),
        body,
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
