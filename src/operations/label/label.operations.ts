import { GitHubOperationInputError } from "../operation-errors.ts";
import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  objectInput,
  ownerRepoProperties,
  stringProperty,
} from "../input-schema.ts";
import { repositoryPath } from "../github-paths.ts";
import type {
  GitHubLabel,
  GitHubLabelCreateInput,
  GitHubLabelIdentity,
  GitHubLabelListInput,
  GitHubLabelUpdateInput,
} from "./label.types.ts";

export interface GitHubLabelsApi {
  list(input: GitHubLabelListInput, signal?: AbortSignal): Promise<readonly GitHubLabel[]>;
  get(input: GitHubLabelIdentity, signal?: AbortSignal): Promise<GitHubLabel>;
  create(input: GitHubLabelCreateInput, signal?: AbortSignal): Promise<GitHubLabel>;
  update(input: GitHubLabelUpdateInput, signal?: AbortSignal): Promise<GitHubLabel>;
  delete(input: GitHubLabelIdentity, signal?: AbortSignal): Promise<void>;
}

const labelIdentityProperties = {
  ...ownerRepoProperties,
  name: stringProperty("Current repository label name."),
};

const labelDescriptionProperty = {
  type: "string",
  description: "Label description. GitHub allows at most 100 characters.",
  maxLength: 100,
} as const;

const labelOperations = [
  {
    name: "github_label_list",
    domain: "label",
    action: "list",
    description: "List all labels configured for a repository.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        per_page: {
          type: "integer",
          description: "Number of labels per page (1-100); defaults to 100.",
          minimum: 1,
          maximum: 100,
        },
        page: {
          type: "integer",
          description: "First page number to fetch.",
          minimum: 1,
        },
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: GitHubLabelListInput,
      { github, signal },
    ): Promise<readonly GitHubLabel[]> => {
      const result = await github.rest.paginate<readonly GitHubLabel[], GitHubLabel>(
        {
          path: `${repositoryPath(input)}/labels`,
          query: {
            per_page: input.per_page ?? 100,
            ...(input.page === undefined ? {} : { page: input.page }),
          },
          signal,
        },
        {
          maxPages: 10,
          maxItems: 1_000,
          getItems: page => page,
        },
      );
      return result.items;
    },
  },
  {
    name: "github_label_get",
    domain: "label",
    action: "get",
    description: "Get a repository label by its current name.",
    access: "read",
    inputSchema: objectInput(
      labelIdentityProperties,
      ["owner", "repo", "name"],
    ),
    execute: async (
      input: GitHubLabelIdentity,
      { github, signal },
    ): Promise<GitHubLabel> => {
      assertLabelName("github_label_get", "name", input.name);
      const response = await github.rest.request<GitHubLabel>({
        path: `${repositoryPath(input)}/labels/${encodeURIComponent(input.name)}`,
        signal,
      });
      return response.data as GitHubLabel;
    },
  },
  {
    name: "github_label_create",
    domain: "label",
    action: "create",
    description: "Create a repository label with a name and hexadecimal color.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        name: stringProperty("Label name."),
        color: stringProperty("Six-digit hexadecimal RGB color without #."),
        description: labelDescriptionProperty,
      },
      ["owner", "repo", "name", "color"],
    ),
    execute: async (
      input: GitHubLabelCreateInput,
      { github, signal },
    ): Promise<GitHubLabel> => {
      assertLabelName("github_label_create", "name", input.name);
      assertLabelColor("github_label_create", input.color);
      const response = await github.rest.request<GitHubLabel>({
        method: "POST",
        path: `${repositoryPath(input)}/labels`,
        body: {
          name: input.name,
          color: input.color,
          ...(input.description === undefined ? {} : { description: input.description }),
        },
        signal,
      });
      return response.data as GitHubLabel;
    },
  },
  {
    name: "github_label_update",
    domain: "label",
    action: "update",
    description: "Rename a repository label or update its color or description.",
    access: "write",
    inputSchema: objectInput(
      {
        ...labelIdentityProperties,
        newName: stringProperty("Replacement label name."),
        color: stringProperty("Six-digit hexadecimal RGB color without #."),
        description: labelDescriptionProperty,
      },
      ["owner", "repo", "name"],
    ),
    execute: async (
      input: GitHubLabelUpdateInput,
      { github, signal },
    ): Promise<GitHubLabel> => {
      assertLabelName("github_label_update", "name", input.name);
      if (input.newName !== undefined) {
        assertLabelName("github_label_update", "newName", input.newName);
      }
      if (input.color !== undefined) {
        assertLabelColor("github_label_update", input.color);
      }
      if (
        input.newName === undefined &&
        input.color === undefined &&
        input.description === undefined
      ) {
        throw new GitHubOperationInputError("github_label_update", [{
          path: "$",
          message: "At least one of newName, color, or description must be provided",
        }]);
      }

      const body: Record<string, string> = {};
      if (input.newName !== undefined) body.new_name = input.newName;
      if (input.color !== undefined) body.color = input.color;
      if (input.description !== undefined) body.description = input.description;

      const response = await github.rest.request<GitHubLabel>({
        method: "PATCH",
        path: `${repositoryPath(input)}/labels/${encodeURIComponent(input.name)}`,
        body,
        signal,
      });
      return response.data as GitHubLabel;
    },
  },
  {
    name: "github_label_delete",
    domain: "label",
    action: "delete",
    description: "Delete a label from a repository.",
    access: "destructive",
    inputSchema: objectInput(
      labelIdentityProperties,
      ["owner", "repo", "name"],
    ),
    execute: async (
      input: GitHubLabelIdentity,
      { github, signal },
    ): Promise<void> => {
      assertLabelName("github_label_delete", "name", input.name);
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/labels/${encodeURIComponent(input.name)}`,
        signal,
      });
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

function assertLabelName(
  operationName: string,
  field: "name" | "newName",
  value: string,
): void {
  if (value.trim().length === 0) {
    throw new GitHubOperationInputError(operationName, [{
      path: "$." + field,
      message: "Label names must not be empty or whitespace-only",
    }]);
  }
}

function assertLabelColor(operationName: string, value: string): void {
  if (!/^[0-9a-fA-F]{6}$/.test(value)) {
    throw new GitHubOperationInputError(operationName, [{
      path: "$.color",
      message: "Color must be a six-digit hexadecimal RGB value without #",
    }]);
  }
}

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
