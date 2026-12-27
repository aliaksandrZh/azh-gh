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
  GitHubDeployment,
  GitHubDeploymentStatus,
} from "../github-domain-types.ts";

export interface GitHubDeploymentTarget {
  readonly owner: string;
  readonly repo: string;
}

export type GitHubDeploymentStatusState =
  | "error"
  | "failure"
  | "inactive"
  | "in_progress"
  | "queued"
  | "pending"
  | "success";

export interface GitHubDeploymentListOptions {
  readonly sha?: string;
  readonly ref?: string;
  readonly task?: string;
  readonly environment?: string;
  readonly per_page?: number;
  readonly page?: number;
}

export interface GitHubDeploymentCreateInput extends GitHubDeploymentTarget {
  readonly ref: string;
  readonly task?: string;
  readonly auto_merge?: boolean;
  readonly required_contexts?: readonly string[];
  readonly payload?: Readonly<Record<string, unknown>> | string;
  readonly environment?: string;
  readonly description?: string | null;
  readonly transient_environment?: boolean;
  readonly production_environment?: boolean;
}

export interface GitHubDeploymentIdentity extends GitHubDeploymentTarget {
  readonly deploymentId: number;
}

export interface GitHubDeploymentStatusCreateInput extends GitHubDeploymentIdentity {
  readonly state: GitHubDeploymentStatusState;
  readonly target_url?: string;
  readonly log_url?: string;
  readonly description?: string;
  readonly environment?: string;
  readonly environment_url?: string;
  readonly auto_inactive?: boolean;
}

export interface GitHubDeploymentsApi {
  list(
    input: GitHubDeploymentTarget & GitHubDeploymentListOptions,
    signal?: AbortSignal,
  ): Promise<readonly GitHubDeployment[]>;
  create(
    input: GitHubDeploymentCreateInput,
    signal?: AbortSignal,
  ): Promise<GitHubDeployment>;
  get(
    input: GitHubDeploymentIdentity,
    signal?: AbortSignal,
  ): Promise<GitHubDeployment>;
  delete(
    input: GitHubDeploymentIdentity,
    signal?: AbortSignal,
  ): Promise<void>;
  listStatuses(
    input: GitHubDeploymentIdentity & { readonly per_page?: number; readonly page?: number },
    signal?: AbortSignal,
  ): Promise<readonly GitHubDeploymentStatus[]>;
  createStatus(
    input: GitHubDeploymentStatusCreateInput,
    signal?: AbortSignal,
  ): Promise<GitHubDeploymentStatus>;
  getStatus(
    input: GitHubDeploymentIdentity & { readonly statusId: number },
    signal?: AbortSignal,
  ): Promise<GitHubDeploymentStatus>;
}

function repositoryPath(input: GitHubDeploymentTarget): string {
  return `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}`;
}

function deploymentPath(input: GitHubDeploymentIdentity): string {
  return `${repositoryPath(input)}/deployments/${input.deploymentId}`;
}

function statusPath(input: GitHubDeploymentIdentity): string {
  return `${deploymentPath(input)}/statuses`;
}

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}

const deploymentTargetProperties = {
  ...ownerRepoProperties,
};

const deploymentIdentityProperties = {
  ...deploymentTargetProperties,
  deploymentId: integerProperty("Deployment ID."),
};

const deploymentListProperties = {
  ...deploymentTargetProperties,
  sha: stringProperty("SHA recorded when the deployment was created."),
  ref: stringProperty("Branch, tag, or commit SHA used for the deployment."),
  task: stringProperty("Deployment task name, such as deploy or deploy:migrations."),
  environment: stringProperty("Deployment environment name."),
  per_page: { type: "integer" as const, minimum: 1, maximum: 100 },
  page: integerProperty("Page number.", 1),
};

const deploymentOperations = [
  {
    name: "github_deployment_list",
    domain: "deployment",
    action: "list",
    description: "List deployments for a repository, optionally filtered by commit SHA, ref, task, and environment.",
    access: "read",
    inputSchema: objectInput(deploymentListProperties, ["owner", "repo"]),
    execute: async (
      input: GitHubDeploymentTarget & GitHubDeploymentListOptions,
      { github, signal },
    ): Promise<readonly GitHubDeployment[]> => {
      const response = await github.rest.request<readonly GitHubDeployment[]>({
        path: `${repositoryPath(input)}/deployments`,
        query: {
          ...(input.sha === undefined ? {} : { sha: input.sha }),
          ...(input.ref === undefined ? {} : { ref: input.ref }),
          ...(input.task === undefined ? {} : { task: input.task }),
          ...(input.environment === undefined ? {} : { environment: input.environment }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_deployment_create",
    domain: "deployment",
    action: "create",
    description: "Create a deployment request for a branch, tag, or SHA. GitHub dispatches a deployment event; an external integration is responsible for performing the deployment.",
    access: "write",
    inputSchema: objectInput(
      {
        ...deploymentTargetProperties,
        ref: stringProperty("Required branch, tag, or commit SHA to deploy."),
        task: stringProperty("Deployment task name; defaults to deploy."),
        auto_merge: booleanProperty("Whether GitHub should attempt to merge the default branch into the requested ref."),
        required_contexts: stringArrayProperty("Commit status contexts that must succeed. Pass an empty array to bypass context checks."),
        payload: {
          type: ["object", "string"],
          description: "JSON payload passed through to the deployment event.",
          additionalProperties: true,
        },
        environment: stringProperty("Target environment; defaults to production."),
        description: {
          type: ["string", "null"],
          description: "Short deployment description.",
          maxLength: 255,
        },
        transient_environment: booleanProperty("Whether the environment is temporary and will eventually be deleted."),
        production_environment: booleanProperty("Whether end users directly interact with this environment."),
      },
      ["owner", "repo", "ref"],
    ),
    execute: async (
      input: GitHubDeploymentCreateInput,
      { github, signal },
    ): Promise<GitHubDeployment> => {
      const { owner, repo, ...body } = input;
      const response = await github.rest.request<GitHubDeployment>({
        method: "POST",
        path: `${repositoryPath({ owner, repo })}/deployments`,
        body,
        signal,
      });
      return response.data as GitHubDeployment;
    },
  },
  {
    name: "github_deployment_get",
    domain: "deployment",
    action: "get",
    description: "Get one deployment by its repository-scoped ID.",
    access: "read",
    inputSchema: objectInput(deploymentIdentityProperties, ["owner", "repo", "deploymentId"]),
    execute: async (
      input: GitHubDeploymentIdentity,
      { github, signal },
    ): Promise<GitHubDeployment> => {
      if (!isPositiveInteger(input.deploymentId)) {
        throw new Error("deploymentId must be a positive integer");
      }
      const response = await github.rest.request<GitHubDeployment>({
        path: deploymentPath(input),
        signal,
      });
      return response.data as GitHubDeployment;
    },
  },
  {
    name: "github_deployment_delete",
    domain: "deployment",
    action: "delete",
    description: "Delete an inactive deployment. GitHub only allows deletion of active deployments when it is the repository's only deployment.",
    access: "destructive",
    inputSchema: objectInput(deploymentIdentityProperties, ["owner", "repo", "deploymentId"]),
    execute: async (
      input: GitHubDeploymentIdentity,
      { github, signal },
    ): Promise<void> => {
      if (!isPositiveInteger(input.deploymentId)) {
        throw new Error("deploymentId must be a positive integer");
      }
      await github.rest.request({
        method: "DELETE",
        path: deploymentPath(input),
        signal,
      });
    },
  },
  {
    name: "github_deployment_list_statuses",
    domain: "deployment",
    action: "list-statuses",
    description: "List statuses previously recorded for a deployment. GitHub retains prior status history for 90 days.",
    access: "read",
    inputSchema: objectInput(
      {
        ...deploymentIdentityProperties,
        per_page: { type: "integer", minimum: 1, maximum: 100 },
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo", "deploymentId"],
    ),
    execute: async (
      input: GitHubDeploymentIdentity & { readonly per_page?: number; readonly page?: number },
      { github, signal },
    ): Promise<readonly GitHubDeploymentStatus[]> => {
      if (!isPositiveInteger(input.deploymentId)) {
        throw new Error("deploymentId must be a positive integer");
      }
      const response = await github.rest.request<readonly GitHubDeploymentStatus[]>({
        path: statusPath(input),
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
    name: "github_deployment_create_status",
    domain: "deployment",
    action: "create-status",
    description: "Create a deployment status to report progress or outcome to integrations listening for deployment_status events.",
    access: "write",
    inputSchema: objectInput(
      {
        ...deploymentIdentityProperties,
        state: {
          type: "string",
          enum: ["error", "failure", "inactive", "in_progress", "queued", "pending", "success"],
          description: "Deployment state.",
        },
        target_url: stringProperty("Legacy URL associated with the deployment status."),
        log_url: stringProperty("URL of deployment output. Preferred over target_url."),
        description: {
          type: "string",
          maxLength: 140,
          description: "Short status description, at most 140 characters.",
        },
        environment: stringProperty("Environment name; defaults to the deployment's environment."),
        environment_url: stringProperty("URL where the deployed environment can be accessed."),
        auto_inactive: booleanProperty("Whether successful status creation should mark prior non-transient, non-production deployments in the same environment inactive."),
      },
      ["owner", "repo", "deploymentId", "state"],
    ),
    execute: async (
      input: GitHubDeploymentStatusCreateInput,
      { github, signal },
    ): Promise<GitHubDeploymentStatus> => {
      if (!isPositiveInteger(input.deploymentId)) {
        throw new Error("deploymentId must be a positive integer");
      }
      const { owner, repo, deploymentId, ...body } = input;
      const response = await github.rest.request<GitHubDeploymentStatus>({
        method: "POST",
        path: `${statusPath({ owner, repo, deploymentId })}`,
        body,
        signal,
      });
      return response.data as GitHubDeploymentStatus;
    },
  },
  {
    name: "github_deployment_get_status",
    domain: "deployment",
    action: "get-status",
    description: "Get one deployment status by deployment and status IDs.",
    access: "read",
    inputSchema: objectInput(
      {
        ...deploymentIdentityProperties,
        statusId: integerProperty("Deployment status ID."),
      },
      ["owner", "repo", "deploymentId", "statusId"],
    ),
    execute: async (
      input: GitHubDeploymentIdentity & { readonly statusId: number },
      { github, signal },
    ): Promise<GitHubDeploymentStatus> => {
      if (!isPositiveInteger(input.deploymentId) || !isPositiveInteger(input.statusId)) {
        throw new Error("deploymentId and statusId must be positive integers");
      }
      const response = await github.rest.request<GitHubDeploymentStatus>({
        path: `${statusPath(input)}/${input.statusId}`,
        signal,
      });
      return response.data as GitHubDeploymentStatus;
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerDeploymentOperations(
  registry: GitHubOperationRegistry,
): GitHubDeploymentsApi {
  registry.registerMany(deploymentOperations);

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
      invoke("github_deployment_list", input, signal),
    create: (input, signal) =>
      invoke("github_deployment_create", input, signal),
    get: (input, signal) =>
      invoke("github_deployment_get", input, signal),
    delete: (input, signal) =>
      invoke("github_deployment_delete", input, signal),
    listStatuses: (input, signal) =>
      invoke("github_deployment_list_statuses", input, signal),
    createStatus: (input, signal) =>
      invoke("github_deployment_create_status", input, signal),
    getStatus: (input, signal) =>
      invoke("github_deployment_get_status", input, signal),
  };
}
