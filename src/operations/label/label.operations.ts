import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  ownerRepoProperties,
  stringProperty,
} from "../input-schema.ts";
import { repositoryPath } from "../github-paths.ts";
import type { GitHubIssueLabel } from "../github-domain-types.ts";

type RepositoryCoordinates = { readonly owner: string; readonly repo: string };
type LabelIdentity = RepositoryCoordinates & { readonly name: string };
type LabelCreateInput = RepositoryCoordinates & {
  readonly name: string;
  readonly color: string;
  readonly description?: string;
};
type LabelUpdateInput = LabelIdentity & {
  readonly newName?: string;
  readonly color?: string;
  readonly description?: string;
};
type LabelListInput = RepositoryCoordinates & {
  readonly per_page?: number;
  readonly page?: number;
};

export interface GitHubLabelsApi {
  list(input: LabelListInput, signal?: AbortSignal): Promise<readonly GitHubIssueLabel[]>;
  get(input: LabelIdentity, signal?: AbortSignal): Promise<GitHubIssueLabel>;
  create(input: LabelCreateInput, signal?: AbortSignal): Promise<GitHubIssueLabel>;
  update(input: LabelUpdateInput, signal?: AbortSignal): Promise<GitHubIssueLabel>;
  delete(input: LabelIdentity, signal?: AbortSignal): Promise<void>;
}

const labelOperations = [
  {
    name: "github_label_list",
    domain: "label",
    action: "list",
    description: "List labels configured for a repository.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        per_page: integerProperty("Number of labels per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: LabelListInput,
      { github, signal },
    ): Promise<readonly GitHubIssueLabel[]> => {
      const response = await github.rest.request<readonly GitHubIssueLabel[]>({
        path: `${repositoryPath(input)}/labels`,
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
    name: "github_label_get",
    domain: "label",
    action: "get",
    description: "Get a repository label by name.",
    access: "read",
    inputSchema: objectInput(
      { ...ownerRepoProperties, name: stringProperty("Label name.") },
      ["owner", "repo", "name"],
    ),
    execute: async (
      input: LabelIdentity,
      { github, signal },
    ): Promise<GitHubIssueLabel> => {
      const response = await github.rest.request<GitHubIssueLabel>({
        path: `${repositoryPath(input)}/labels/${encodeURIComponent(input.name)}`,
        signal,
      });
      return response.data as GitHubIssueLabel;
    },
  },
  {
    name: "github_label_create",
    domain: "label",
    action: "create",
    description: "Create a repository label.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        name: stringProperty("Label name."),
        color: stringProperty("Hex RGB color without #."),
        description: stringProperty("Optional label description.", 0),
      },
      ["owner", "repo", "name", "color"],
    ),
    execute: async (
      input: LabelCreateInput,
      { github, signal },
    ): Promise<GitHubIssueLabel> => {
      const response = await github.rest.request<GitHubIssueLabel>({
        method: "POST",
        path: `${repositoryPath(input)}/labels`,
        body: {
          name: input.name,
          color: input.color,
          ...(input.description === undefined ? {} : { description: input.description }),
        },
        signal,
      });
      return response.data as GitHubIssueLabel;
    },
  },
  {
    name: "github_label_update",
    domain: "label",
    action: "update",
    description: "Rename or update the color/description of a repository label.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        name: stringProperty("Current label name."),
        newName: stringProperty("Optional replacement label name."),
        color: stringProperty("Replacement hex RGB color without #."),
        description: stringProperty("Replacement label description.", 0),
      },
      ["owner", "repo", "name"],
    ),
    execute: async (
      input: LabelUpdateInput,
      { github, signal },
    ): Promise<GitHubIssueLabel> => {
      const body: Record<string, string> = {};
      if (input.newName !== undefined) body.new_name = input.newName;
      if (input.color !== undefined) body.color = input.color;
      if (input.description !== undefined) body.description = input.description;
      if (Object.keys(body).length === 0) {
        throw new Error("At least one label field must be provided for update");
      }
      const response = await github.rest.request<GitHubIssueLabel>({
        method: "PATCH",
        path: `${repositoryPath(input)}/labels/${encodeURIComponent(input.name)}`,
        body,
        signal,
      });
      return response.data as GitHubIssueLabel;
    },
  },
  {
    name: "github_label_delete",
    domain: "label",
    action: "delete",
    description: "Delete a label from a repository.",
    access: "destructive",
    inputSchema: objectInput(
      { ...ownerRepoProperties, name: stringProperty("Label name.") },
      ["owner", "repo", "name"],
    ),
    execute: async (
      input: LabelIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/labels/${encodeURIComponent(input.name)}`,
        signal,
      });
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerLabelOperations(
  registry: GitHubOperationRegistry,
): GitHubLabelsApi {
  registry.registerMany(labelOperations);
  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    list: (input, signal) =>
      invoke("github_label_list", input, signal),
    get: (input, signal) =>
      invoke("github_label_get", input, signal),
    create: (input, signal) =>
      invoke("github_label_create", input, signal),
    update: (input, signal) =>
      invoke("github_label_update", input, signal),
    delete: (input, signal) =>
      invoke("github_label_delete", input, signal),
  };
}
