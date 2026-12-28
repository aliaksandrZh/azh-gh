import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  booleanProperty,
  integerProperty,
  objectInput,
  ownerRepoProperties,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubDeploymentBranchPolicy,
  GitHubDeploymentBranchPolicyList,
  GitHubDeploymentEnvironment,
  GitHubDeploymentEnvironmentList,
} from "../github-domain-types.ts";

export interface GitHubEnvironmentTarget {
  readonly owner: string;
  readonly repo: string;
}

export interface GitHubEnvironmentIdentity extends GitHubEnvironmentTarget {
  readonly environmentName: string;
}

export interface GitHubEnvironmentReviewer {
  readonly type: "User" | "Team";
  readonly id: number;
}

export interface GitHubEnvironmentDeploymentBranchPolicy {
  readonly protected_branches: boolean;
  readonly custom_branch_policies: boolean;
}

export interface GitHubEnvironmentCreateOrUpdateInput extends GitHubEnvironmentIdentity {
  readonly wait_timer?: number;
  readonly prevent_self_review?: boolean;
  readonly reviewers?: readonly GitHubEnvironmentReviewer[] | null;
  readonly deployment_branch_policy?: GitHubEnvironmentDeploymentBranchPolicy | null;
}

export interface GitHubEnvironmentBranchPolicyIdentity extends GitHubEnvironmentIdentity {
  readonly policyId: number;
}

export interface GitHubEnvironmentBranchPolicyInput extends GitHubEnvironmentIdentity {
  readonly name: string;
  readonly type?: "branch" | "tag";
}

export interface GitHubEnvironmentBranchPolicyUpdateInput
  extends GitHubEnvironmentBranchPolicyIdentity {
  readonly name: string;
}

export interface GitHubEnvironmentsApi {
  list(
    input: GitHubEnvironmentTarget & { readonly per_page?: number; readonly page?: number },
    signal?: AbortSignal,
  ): Promise<GitHubDeploymentEnvironmentList>;
  get(
    input: GitHubEnvironmentIdentity,
    signal?: AbortSignal,
  ): Promise<GitHubDeploymentEnvironment>;
  createOrUpdate(
    input: GitHubEnvironmentCreateOrUpdateInput,
    signal?: AbortSignal,
  ): Promise<GitHubDeploymentEnvironment>;
  delete(
    input: GitHubEnvironmentIdentity,
    signal?: AbortSignal,
  ): Promise<void>;
  listBranchPolicies(
    input: GitHubEnvironmentIdentity & { readonly per_page?: number; readonly page?: number },
    signal?: AbortSignal,
  ): Promise<GitHubDeploymentBranchPolicyList>;
  createBranchPolicy(
    input: GitHubEnvironmentBranchPolicyInput,
    signal?: AbortSignal,
  ): Promise<GitHubDeploymentBranchPolicy>;
  getBranchPolicy(
    input: GitHubEnvironmentBranchPolicyIdentity,
    signal?: AbortSignal,
  ): Promise<GitHubDeploymentBranchPolicy>;
  updateBranchPolicy(
    input: GitHubEnvironmentBranchPolicyUpdateInput,
    signal?: AbortSignal,
  ): Promise<GitHubDeploymentBranchPolicy>;
  deleteBranchPolicy(
    input: GitHubEnvironmentBranchPolicyIdentity,
    signal?: AbortSignal,
  ): Promise<void>;
}

function repositoryPath(input: GitHubEnvironmentTarget): string {
  return `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}`;
}

function environmentPath(input: GitHubEnvironmentIdentity): string {
  return `${repositoryPath(input)}/environments/${encodeURIComponent(input.environmentName)}`;
}

function branchPoliciesPath(input: GitHubEnvironmentIdentity): string {
  return `${environmentPath(input)}/deployment-branch-policies`;
}

function branchPolicyPath(input: GitHubEnvironmentBranchPolicyIdentity): string {
  return `${branchPoliciesPath(input)}/${input.policyId}`;
}

const targetProperties = {
  ...ownerRepoProperties,
};

const environmentIdentityProperties = {
  ...targetProperties,
  environmentName: stringProperty("Environment name. URL encoding is handled by the client."),
};

const branchPolicyIdentityProperties = {
  ...environmentIdentityProperties,
  policyId: integerProperty("Deployment branch policy ID."),
};

const branchPolicySchema = {
  type: ["object", "null"] as const,
  description: "Whether deployments are limited to protected branches or custom branch name patterns. Set null to allow all branches.",
  properties: {
    protected_branches: booleanProperty("Allow only branches with branch protection rules."),
    custom_branch_policies: booleanProperty("Allow only branches matching the environment's custom branch policies."),
  },
  required: ["protected_branches", "custom_branch_policies"],
  additionalProperties: false,
};

const environmentOperations = [
  {
    name: "github_environment_list",
    domain: "environment",
    action: "list",
    description: "List deployment environments configured for a repository.",
    access: "read",
    inputSchema: objectInput(
      {
        ...targetProperties,
        per_page: { type: "integer", minimum: 1, maximum: 100 },
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: GitHubEnvironmentTarget & { readonly per_page?: number; readonly page?: number },
      { github, signal },
    ): Promise<GitHubDeploymentEnvironmentList> => {
      const response = await github.rest.request<GitHubDeploymentEnvironmentList>({
        path: `${repositoryPath(input)}/environments`,
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as GitHubDeploymentEnvironmentList;
    },
  },
  {
    name: "github_environment_get",
    domain: "environment",
    action: "get",
    description: "Get a deployment environment, including its protection rules and deployment branch policy.",
    access: "read",
    inputSchema: objectInput(
      environmentIdentityProperties,
      ["owner", "repo", "environmentName"],
    ),
    execute: async (
      input: GitHubEnvironmentIdentity,
      { github, signal },
    ): Promise<GitHubDeploymentEnvironment> => {
      const response = await github.rest.request<GitHubDeploymentEnvironment>({
        path: environmentPath(input),
        signal,
      });
      return response.data as GitHubDeploymentEnvironment;
    },
  },
  {
    name: "github_environment_create_or_update",
    domain: "environment",
    action: "create-or-update",
    description: "Create or update an environment's wait timer, required reviewers, self-review policy, and deployment branch policy. Use the separate branch-policy endpoints for custom branch patterns.",
    access: "write",
    inputSchema: objectInput(
      {
        ...environmentIdentityProperties,
        wait_timer: {
          type: "integer",
          minimum: 0,
          maximum: 43200,
          description: "Minutes to delay a job after it is triggered; maximum 30 days.",
        },
        prevent_self_review: booleanProperty("Prevent the user who initiated a deployment from approving it."),
        reviewers: {
          type: ["array", "null"],
          maxItems: 6,
          description: "Up to six user or team reviewers. One approval is sufficient.",
          items: {
            type: "object",
            properties: {
              type: {
                type: "string",
                enum: ["User", "Team"],
                description: "Reviewer entity type.",
              },
              id: integerProperty("User or team ID."),
            },
            required: ["type", "id"],
            additionalProperties: false,
          },
        },
        deployment_branch_policy: branchPolicySchema,
      },
      ["owner", "repo", "environmentName"],
    ),
    execute: async (
      input: GitHubEnvironmentCreateOrUpdateInput,
      { github, signal },
    ): Promise<GitHubDeploymentEnvironment> => {
      const { owner, repo, environmentName, ...body } = input;
      const response = await github.rest.request<GitHubDeploymentEnvironment>({
        method: "PUT",
        path: environmentPath({ owner, repo, environmentName }),
        body,
        signal,
      });
      return response.data as GitHubDeploymentEnvironment;
    },
  },
  {
    name: "github_environment_delete",
    domain: "environment",
    action: "delete",
    description: "Delete a deployment environment and its environment-specific protection rules.",
    access: "destructive",
    inputSchema: objectInput(
      environmentIdentityProperties,
      ["owner", "repo", "environmentName"],
    ),
    execute: async (
      input: GitHubEnvironmentIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: environmentPath(input),
        signal,
      });
    },
  },
  {
    name: "github_environment_list_branch_policies",
    domain: "environment",
    action: "list-branch-policies",
    description: "List custom branch and tag patterns allowed to deploy to an environment. The environment must have custom_branch_policies enabled.",
    access: "read",
    inputSchema: objectInput(
      {
        ...environmentIdentityProperties,
        per_page: { type: "integer", minimum: 1, maximum: 100 },
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo", "environmentName"],
    ),
    execute: async (
      input: GitHubEnvironmentIdentity & { readonly per_page?: number; readonly page?: number },
      { github, signal },
    ): Promise<GitHubDeploymentBranchPolicyList> => {
      const response = await github.rest.request<GitHubDeploymentBranchPolicyList>({
        path: branchPoliciesPath(input),
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as GitHubDeploymentBranchPolicyList;
    },
  },
  {
    name: "github_environment_create_branch_policy",
    domain: "environment",
    action: "create-branch-policy",
    description: "Create an allowed branch or tag name pattern for an environment. The environment must have custom_branch_policies enabled.",
    access: "write",
    inputSchema: objectInput(
      {
        ...environmentIdentityProperties,
        name: stringProperty("Branch or tag pattern, for example release/*."),
        type: {
          type: "string",
          enum: ["branch", "tag"],
          description: "Whether the pattern targets a branch or tag.",
        },
      },
      ["owner", "repo", "environmentName", "name"],
    ),
    execute: async (
      input: GitHubEnvironmentBranchPolicyInput,
      { github, signal },
    ): Promise<GitHubDeploymentBranchPolicy> => {
      const { name, type, ...target } = input;
      const response = await github.rest.request<GitHubDeploymentBranchPolicy>({
        method: "POST",
        path: branchPoliciesPath(target),
        body: {
          name,
          ...(type === undefined ? {} : { type }),
        },
        signal,
      });
      return response.data as GitHubDeploymentBranchPolicy;
    },
  },
  {
    name: "github_environment_get_branch_policy",
    domain: "environment",
    action: "get-branch-policy",
    description: "Get one custom deployment branch or tag policy for an environment.",
    access: "read",
    inputSchema: objectInput(
      branchPolicyIdentityProperties,
      ["owner", "repo", "environmentName", "policyId"],
    ),
    execute: async (
      input: GitHubEnvironmentBranchPolicyIdentity,
      { github, signal },
    ): Promise<GitHubDeploymentBranchPolicy> => {
      const response = await github.rest.request<GitHubDeploymentBranchPolicy>({
        path: branchPolicyPath(input),
        signal,
      });
      return response.data as GitHubDeploymentBranchPolicy;
    },
  },
  {
    name: "github_environment_update_branch_policy",
    domain: "environment",
    action: "update-branch-policy",
    description: "Update the name pattern of a custom deployment branch or tag policy.",
    access: "write",
    inputSchema: objectInput(
      {
        ...branchPolicyIdentityProperties,
        name: stringProperty("Replacement branch or tag pattern."),
      },
      ["owner", "repo", "environmentName", "policyId", "name"],
    ),
    execute: async (
      input: GitHubEnvironmentBranchPolicyUpdateInput,
      { github, signal },
    ): Promise<GitHubDeploymentBranchPolicy> => {
      const { name, ...identity } = input;
      const response = await github.rest.request<GitHubDeploymentBranchPolicy>({
        method: "PUT",
        path: branchPolicyPath(identity),
        body: { name },
        signal,
      });
      return response.data as GitHubDeploymentBranchPolicy;
    },
  },
  {
    name: "github_environment_delete_branch_policy",
    domain: "environment",
    action: "delete-branch-policy",
    description: "Delete a custom deployment branch or tag policy from an environment.",
    access: "destructive",
    inputSchema: objectInput(
      branchPolicyIdentityProperties,
      ["owner", "repo", "environmentName", "policyId"],
    ),
    execute: async (
      input: GitHubEnvironmentBranchPolicyIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: branchPolicyPath(input),
        signal,
      });
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerEnvironmentsOperations(
  registry: GitHubOperationRegistry,
): GitHubEnvironmentsApi {
  registry.registerMany(environmentOperations);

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
    list: (input, signal) =>
      invoke("github_environment_list", input, signal),
    get: (input, signal) =>
      invoke("github_environment_get", input, signal),
    createOrUpdate: (input, signal) =>
      invoke("github_environment_create_or_update", input, signal),
    delete: (input, signal) =>
      invoke("github_environment_delete", input, signal),
    listBranchPolicies: (input, signal) =>
      invoke("github_environment_list_branch_policies", input, signal),
    createBranchPolicy: (input, signal) =>
      invoke("github_environment_create_branch_policy", input, signal),
    getBranchPolicy: (input, signal) =>
      invoke("github_environment_get_branch_policy", input, signal),
    updateBranchPolicy: (input, signal) =>
      invoke("github_environment_update_branch_policy", input, signal),
    deleteBranchPolicy: (input, signal) =>
      invoke("github_environment_delete_branch_policy", input, signal),
  };
}
