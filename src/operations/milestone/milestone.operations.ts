import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  ownerRepoProperties,
  stringProperty,
} from "../input-schema.ts";
import { repositoryPath } from "../github-paths.ts";
import type { GitHubMilestone } from "../github-domain-types.ts";

type RepositoryCoordinates = { readonly owner: string; readonly repo: string };
type MilestoneIdentity = RepositoryCoordinates & { readonly milestoneNumber: number };
type MilestoneListInput = RepositoryCoordinates & {
  readonly state?: "open" | "closed" | "all";
  readonly sort?: "due_on" | "completeness";
  readonly direction?: "asc" | "desc";
  readonly per_page?: number;
  readonly page?: number;
};
type MilestoneCreateInput = RepositoryCoordinates & {
  readonly title: string;
  readonly state?: "open" | "closed";
  readonly description?: string;
  readonly due_on?: string;
};
type MilestoneUpdateInput = MilestoneIdentity & {
  readonly title?: string;
  readonly state?: "open" | "closed";
  readonly description?: string;
  readonly due_on?: string | null;
};

export interface GitHubMilestonesApi {
  list(input: MilestoneListInput, signal?: AbortSignal): Promise<readonly GitHubMilestone[]>;
  get(input: MilestoneIdentity, signal?: AbortSignal): Promise<GitHubMilestone>;
  create(input: MilestoneCreateInput, signal?: AbortSignal): Promise<GitHubMilestone>;
  update(input: MilestoneUpdateInput, signal?: AbortSignal): Promise<GitHubMilestone>;
  delete(input: MilestoneIdentity, signal?: AbortSignal): Promise<void>;
}

const milestoneIdentitySchema = objectInput(
  {
    ...ownerRepoProperties,
    milestoneNumber: integerProperty("Milestone number."),
  },
  ["owner", "repo", "milestoneNumber"],
);

const milestoneOperations = [
  {
    name: "github_milestone_list",
    domain: "milestone",
    action: "list",
    description: "List repository milestones with optional state and sorting filters.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        state: { type: "string", enum: ["open", "closed", "all"] },
        sort: { type: "string", enum: ["due_on", "completeness"] },
        direction: { type: "string", enum: ["asc", "desc"] },
        per_page: integerProperty("Number of milestones per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: MilestoneListInput,
      { github, signal },
    ): Promise<readonly GitHubMilestone[]> => {
      const response = await github.rest.request<readonly GitHubMilestone[]>({
        path: `${repositoryPath(input)}/milestones`,
        query: {
          ...(input.state === undefined ? {} : { state: input.state }),
          ...(input.sort === undefined ? {} : { sort: input.sort }),
          ...(input.direction === undefined ? {} : { direction: input.direction }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_milestone_get",
    domain: "milestone",
    action: "get",
    description: "Get a repository milestone by number.",
    access: "read",
    inputSchema: milestoneIdentitySchema,
    execute: async (
      input: MilestoneIdentity,
      { github, signal },
    ): Promise<GitHubMilestone> => {
      const response = await github.rest.request<GitHubMilestone>({
        path: `${repositoryPath(input)}/milestones/${input.milestoneNumber}`,
        signal,
      });
      return response.data as GitHubMilestone;
    },
  },
  {
    name: "github_milestone_create",
    domain: "milestone",
    action: "create",
    description: "Create a repository milestone.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        title: stringProperty("Milestone title."),
        state: { type: "string", enum: ["open", "closed"] },
        description: stringProperty("Milestone description.", 0),
        due_on: stringProperty("Due date/time in ISO 8601 format."),
      },
      ["owner", "repo", "title"],
    ),
    execute: async (
      input: MilestoneCreateInput,
      { github, signal },
    ): Promise<GitHubMilestone> => {
      const body: Record<string, string> = { title: input.title };
      if (input.state !== undefined) body.state = input.state;
      if (input.description !== undefined) body.description = input.description;
      if (input.due_on !== undefined) body.due_on = input.due_on;
      const response = await github.rest.request<GitHubMilestone>({
        method: "POST",
        path: `${repositoryPath(input)}/milestones`,
        body,
        signal,
      });
      return response.data as GitHubMilestone;
    },
  },
  {
    name: "github_milestone_update",
    domain: "milestone",
    action: "update",
    description: "Update a repository milestone.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        milestoneNumber: integerProperty("Milestone number."),
        title: stringProperty("Replacement title."),
        state: { type: "string", enum: ["open", "closed"] },
        description: stringProperty("Replacement description.", 0),
        due_on: stringProperty("Replacement due date/time; null clears the due date."),
      },
      ["owner", "repo", "milestoneNumber"],
    ),
    execute: async (
      input: MilestoneUpdateInput,
      { github, signal },
    ): Promise<GitHubMilestone> => {
      const body: Record<string, unknown> = {};
      for (const key of ["title", "state", "description", "due_on"] as const) {
        const value = input[key];
        if (value !== undefined) body[key] = value;
      }
      if (Object.keys(body).length === 0) {
        throw new Error("At least one milestone field must be provided for update");
      }
      const response = await github.rest.request<GitHubMilestone>({
        method: "PATCH",
        path: `${repositoryPath(input)}/milestones/${input.milestoneNumber}`,
        body,
        signal,
      });
      return response.data as GitHubMilestone;
    },
  },
  {
    name: "github_milestone_delete",
    domain: "milestone",
    action: "delete",
    description: "Delete a repository milestone.",
    access: "destructive",
    inputSchema: milestoneIdentitySchema,
    execute: async (
      input: MilestoneIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/milestones/${input.milestoneNumber}`,
        signal,
      });
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerMilestoneOperations(
  registry: GitHubOperationRegistry,
): GitHubMilestonesApi {
  registry.registerMany(milestoneOperations);
  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    list: (input, signal) =>
      invoke("github_milestone_list", input, signal),
    get: (input, signal) =>
      invoke("github_milestone_get", input, signal),
    create: (input, signal) =>
      invoke("github_milestone_create", input, signal),
    update: (input, signal) =>
      invoke("github_milestone_update", input, signal),
    delete: (input, signal) =>
      invoke("github_milestone_delete", input, signal),
  };
}
