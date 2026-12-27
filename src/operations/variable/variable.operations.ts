import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  objectInput,
  stringProperty,
} from "../input-schema.ts";
import type { GitHubActionsVariable } from "../github-domain-types.ts";

export type GitHubVariableScope = "repository" | "organization" | "environment";

export type GitHubVariableTarget = {
  readonly scope: GitHubVariableScope;
  readonly owner: string;
  readonly repo?: string;
  readonly environment?: string;
};

type VariableIdentity = GitHubVariableTarget & { readonly name: string };
type VariableSetInput = VariableIdentity & { readonly value: string };
type VariableListResult = {
  readonly total_count: number;
  readonly variables: readonly GitHubActionsVariable[];
};

export interface GitHubVariablesApi {
  list(input: GitHubVariableTarget, signal?: AbortSignal): Promise<VariableListResult>;
  get(input: VariableIdentity, signal?: AbortSignal): Promise<GitHubActionsVariable>;
  set(input: VariableSetInput, signal?: AbortSignal): Promise<void>;
  delete(input: VariableIdentity, signal?: AbortSignal): Promise<void>;
}

function variableCollectionPath(input: GitHubVariableTarget): string {
  const owner = encodeURIComponent(input.owner);
  if (input.scope === "organization") {
    if (input.repo !== undefined || input.environment !== undefined) {
      throw new Error("Organization variable scope does not accept repo or environment");
    }
    return `/orgs/${owner}/actions/variables`;
  }

  if (typeof input.repo !== "string" || input.repo === "") {
    throw new Error("Repository and environment variable scopes require repo");
  }
  const repo = encodeURIComponent(input.repo);
  if (input.scope === "repository") {
    if (input.environment !== undefined) {
      throw new Error("Repository variable scope does not accept environment");
    }
    return `/repos/${owner}/${repo}/actions/variables`;
  }

  if (typeof input.environment !== "string" || input.environment === "") {
    throw new Error("Environment variable scope requires environment");
  }
  return `/repos/${owner}/${repo}/environments/${encodeURIComponent(input.environment)}/variables`;
}

function variablePath(input: VariableIdentity): string {
  return `${variableCollectionPath(input)}/${encodeURIComponent(input.name)}`;
}

const variableTargetProperties = {
  scope: { type: "string" as const, enum: ["repository", "organization", "environment"] },
  owner: stringProperty("Repository owner or organization login."),
  repo: stringProperty("Repository name for repository/environment scope."),
  environment: stringProperty("Environment name for environment scope."),
};

const variableOperations = [
  {
    name: "github_variable_list",
    domain: "variable",
    action: "list",
    description: "List Actions variables at repository, organization, or environment scope.",
    access: "read",
    inputSchema: objectInput(variableTargetProperties, ["scope", "owner"]),
    execute: async (
      input: GitHubVariableTarget,
      { github, signal },
    ): Promise<VariableListResult> => {
      const response = await github.rest.request<VariableListResult>({
        path: variableCollectionPath(input),
        signal,
      });
      return response.data as VariableListResult;
    },
  },
  {
    name: "github_variable_get",
    domain: "variable",
    action: "get",
    description: "Get an Actions variable's metadata and value.",
    access: "read",
    inputSchema: objectInput(
      {
        ...variableTargetProperties,
        name: stringProperty("Variable name."),
      },
      ["scope", "owner", "name"],
    ),
    execute: async (
      input: VariableIdentity,
      { github, signal },
    ): Promise<GitHubActionsVariable> => {
      const response = await github.rest.request<GitHubActionsVariable>({
        path: variablePath(input),
        signal,
      });
      return response.data as GitHubActionsVariable;
    },
  },
  {
    name: "github_variable_set",
    domain: "variable",
    action: "set",
    description: "Create or update an Actions variable at repository, organization, or environment scope.",
    access: "write",
    inputSchema: objectInput(
      {
        ...variableTargetProperties,
        name: stringProperty("Variable name."),
        value: stringProperty("Variable value.", 0),
      },
      ["scope", "owner", "name", "value"],
    ),
    execute: async (
      input: VariableSetInput,
      { github, signal },
    ): Promise<void> => {
      const collectionPath = variableCollectionPath(input);
      const identityPath = variablePath(input);
      const existing = await github.rest.request<GitHubActionsVariable>({
        method: "GET",
        path: identityPath,
        signal,
      }).catch(error => {
        if (typeof error === "object" && error !== null && "status" in error && error.status === 404) {
          return null;
        }
        throw error;
      });

      if (existing === null) {
        await github.rest.request({
          method: "POST",
          path: collectionPath,
          body: { name: input.name, value: input.value },
          signal,
        });
        return;
      }

      await github.rest.request({
        method: "PATCH",
        path: identityPath,
        body: { name: input.name, value: input.value },
        signal,
      });
    },
  },
  {
    name: "github_variable_delete",
    domain: "variable",
    action: "delete",
    description: "Delete an Actions variable at repository, organization, or environment scope.",
    access: "destructive",
    inputSchema: objectInput(
      {
        ...variableTargetProperties,
        name: stringProperty("Variable name."),
      },
      ["scope", "owner", "name"],
    ),
    execute: async (
      input: VariableIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: variablePath(input),
        signal,
      });
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerVariableOperations(
  registry: GitHubOperationRegistry,
): GitHubVariablesApi {
  registry.registerMany(variableOperations);
  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    list: (input, signal) =>
      invoke("github_variable_list", input, signal),
    get: (input, signal) =>
      invoke("github_variable_get", input, signal),
    set: (input, signal) =>
      invoke("github_variable_set", input, signal),
    delete: (input, signal) =>
      invoke("github_variable_delete", input, signal),
  };
}
