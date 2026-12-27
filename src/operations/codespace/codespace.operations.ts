import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubCodespace,
  GitHubCodespaceDefaultAttributes,
  GitHubCodespaceDevcontainerList,
  GitHubCodespaceExport,
  GitHubCodespaceList,
  GitHubCodespaceMachineList,
  GitHubCodespacePermissionCheck,
  GitHubRepository,
} from "../github-domain-types.ts";

export interface GitHubCodespaceCreateOptions {
  readonly ref?: string;
  readonly location?: string;
  readonly geo?: "EuropeWest" | "SoutheastAsia" | "UsEast" | "UsWest";
  readonly clientIp?: string;
  readonly machine?: string;
  readonly devcontainerPath?: string;
  readonly multiRepoPermissionsOptOut?: boolean;
  readonly workingDirectory?: string;
  readonly idleTimeoutMinutes?: number;
  readonly displayName?: string;
  readonly retentionPeriodMinutes?: number;
}

export interface GitHubCodespacesApi {
  list(
    input?: {
      readonly per_page?: number;
      readonly page?: number;
      readonly repository_id?: number;
    },
    signal?: AbortSignal,
  ): Promise<GitHubCodespaceList>;
  listForRepository(
    input: {
      readonly owner: string;
      readonly repo: string;
      readonly per_page?: number;
      readonly page?: number;
    },
    signal?: AbortSignal,
  ): Promise<GitHubCodespaceList>;
  create(
    input: GitHubCodespaceCreateOptions & { readonly repositoryId: number },
    signal?: AbortSignal,
  ): Promise<GitHubCodespace>;
  createForRepository(
    input: GitHubCodespaceCreateOptions & {
      readonly owner: string;
      readonly repo: string;
    },
    signal?: AbortSignal,
  ): Promise<GitHubCodespace>;
  createFromPullRequest(
    input: GitHubCodespaceCreateOptions & {
      readonly owner: string;
      readonly repo: string;
      readonly pullNumber: number;
    },
    signal?: AbortSignal,
  ): Promise<GitHubCodespace>;
  get(input: { readonly codespaceName: string }, signal?: AbortSignal): Promise<GitHubCodespace>;
  update(
    input: {
      readonly codespaceName: string;
      readonly machine?: string;
      readonly displayName?: string;
      readonly recentFolders?: readonly string[];
    },
    signal?: AbortSignal,
  ): Promise<GitHubCodespace>;
  delete(input: { readonly codespaceName: string }, signal?: AbortSignal): Promise<void>;
  start(input: { readonly codespaceName: string }, signal?: AbortSignal): Promise<GitHubCodespace>;
  stop(input: { readonly codespaceName: string }, signal?: AbortSignal): Promise<GitHubCodespace>;
  listRepositoryMachines(
    input: {
      readonly owner: string;
      readonly repo: string;
      readonly location?: string;
      readonly clientIp?: string;
      readonly ref?: string;
    },
    signal?: AbortSignal,
  ): Promise<GitHubCodespaceMachineList>;
  listMachines(
    input: { readonly codespaceName: string },
    signal?: AbortSignal,
  ): Promise<GitHubCodespaceMachineList>;
  listDevcontainerConfigs(
    input: {
      readonly owner: string;
      readonly repo: string;
      readonly per_page?: number;
      readonly page?: number;
    },
    signal?: AbortSignal,
  ): Promise<GitHubCodespaceDevcontainerList>;
  getDefaultAttributes(
    input: { readonly owner: string; readonly repo: string; readonly ref?: string },
    signal?: AbortSignal,
  ): Promise<GitHubCodespaceDefaultAttributes>;
  checkDevcontainerPermissions(
    input: {
      readonly owner: string;
      readonly repo: string;
      readonly ref: string;
      readonly devcontainerPath: string;
    },
    signal?: AbortSignal,
  ): Promise<GitHubCodespacePermissionCheck>;
  export(
    input: { readonly codespaceName: string },
    signal?: AbortSignal,
  ): Promise<GitHubCodespaceExport>;
  getExport(
    input: { readonly codespaceName: string; readonly exportId: string },
    signal?: AbortSignal,
  ): Promise<GitHubCodespaceExport>;
  publish(
    input: {
      readonly codespaceName: string;
      readonly name?: string;
      readonly private?: boolean;
    },
    signal?: AbortSignal,
  ): Promise<GitHubRepository>;
}

function codespacePath(name: string): string {
  return `/user/codespaces/${encodeURIComponent(name)}`;
}

function createOptionsBody(input: GitHubCodespaceCreateOptions): Record<string, unknown> {
  return {
    ...(input.ref === undefined ? {} : { ref: input.ref }),
    ...(input.location === undefined ? {} : { location: input.location }),
    ...(input.geo === undefined ? {} : { geo: input.geo }),
    ...(input.clientIp === undefined ? {} : { client_ip: input.clientIp }),
    ...(input.machine === undefined ? {} : { machine: input.machine }),
    ...(input.devcontainerPath === undefined ? {} : { devcontainer_path: input.devcontainerPath }),
    ...(input.multiRepoPermissionsOptOut === undefined
      ? {}
      : { multi_repo_permissions_opt_out: input.multiRepoPermissionsOptOut }),
    ...(input.workingDirectory === undefined ? {} : { working_directory: input.workingDirectory }),
    ...(input.idleTimeoutMinutes === undefined
      ? {}
      : { idle_timeout_minutes: input.idleTimeoutMinutes }),
    ...(input.displayName === undefined ? {} : { display_name: input.displayName }),
    ...(input.retentionPeriodMinutes === undefined
      ? {}
      : { retention_period_minutes: input.retentionPeriodMinutes }),
  };
}

const createOptionProperties = {
  ref: stringProperty("Git ref (usually a branch name)."),
  location: stringProperty("Requested codespace location. Prefer geo when available."),
  geo: {
    type: "string" as const,
    enum: ["EuropeWest", "SoutheastAsia", "UsEast", "UsWest"],
    description: "Geographic area for the codespace.",
  },
  clientIp: stringProperty("Client IP used for location auto-detection when proxying."),
  machine: stringProperty("Machine type to use for the codespace."),
  devcontainerPath: stringProperty("Path to the devcontainer.json configuration."),
  multiRepoPermissionsOptOut: {
    type: "boolean" as const,
    description: "Whether to opt out of requested multi-repository permissions in devcontainer.json.",
  },
  workingDirectory: stringProperty("Working directory inside the codespace."),
  idleTimeoutMinutes: integerProperty("Minutes before the codespace stops from inactivity."),
  displayName: stringProperty("Display name for the codespace."),
  retentionPeriodMinutes: {
    type: "integer" as const,
    minimum: 0,
    maximum: 43200,
    description: "Minutes after becoming idle before the codespace is deleted (maximum 30 days).",
  },
};

const codespaceNameProperties = {
  codespaceName: stringProperty("Codespace name."),
};

const repositoryProperties = {
  owner: stringProperty("Repository owner."),
  repo: stringProperty("Repository name."),
};

const codespaceOperations = [
  {
    name: "github_codespace_list",
    domain: "codespace",
    action: "list",
    description: "List codespaces owned by the authenticated user.",
    access: "read",
    inputSchema: objectInput(
      {
        per_page: { type: "integer", minimum: 1, maximum: 100 },
        page: integerProperty("Page number.", 1),
        repository_id: integerProperty("Filter by repository ID.", 1),
      },
      [],
    ),
    execute: async (
      input: { readonly per_page?: number; readonly page?: number; readonly repository_id?: number },
      { github, signal },
    ): Promise<GitHubCodespaceList> => {
      const response = await github.rest.request<GitHubCodespaceList>({
        path: "/user/codespaces",
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
          ...(input.repository_id === undefined ? {} : { repository_id: input.repository_id }),
        },
        signal,
      });
      return response.data as GitHubCodespaceList;
    },
  },
  {
    name: "github_codespace_list_repository",
    domain: "codespace",
    action: "list-repository",
    description: "List codespaces owned by the authenticated user for one repository.",
    access: "read",
    inputSchema: objectInput(
      {
        ...repositoryProperties,
        per_page: { type: "integer", minimum: 1, maximum: 100 },
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: { readonly owner: string; readonly repo: string; readonly per_page?: number; readonly page?: number },
      { github, signal },
    ): Promise<GitHubCodespaceList> => {
      const response = await github.rest.request<GitHubCodespaceList>({
        path: `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/codespaces`,
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as GitHubCodespaceList;
    },
  },
  {
    name: "github_codespace_create",
    domain: "codespace",
    action: "create",
    description: "Create a codespace for the authenticated user from a repository ID.",
    access: "write",
    inputSchema: objectInput(
      {
        repositoryId: integerProperty("Repository ID.", 1),
        ...createOptionProperties,
      },
      ["repositoryId"],
    ),
    execute: async (
      input: GitHubCodespaceCreateOptions & { readonly repositoryId: number },
      { github, signal },
    ): Promise<GitHubCodespace> => {
      const response = await github.rest.request<GitHubCodespace>({
        method: "POST",
        path: "/user/codespaces",
        body: { repository_id: input.repositoryId, ...createOptionsBody(input) },
        signal,
      });
      return response.data as GitHubCodespace;
    },
  },
  {
    name: "github_codespace_create_repository",
    domain: "codespace",
    action: "create-repository",
    description: "Create a codespace for the authenticated user in a repository.",
    access: "write",
    inputSchema: objectInput(
      {
        ...repositoryProperties,
        ...createOptionProperties,
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: GitHubCodespaceCreateOptions & { readonly owner: string; readonly repo: string },
      { github, signal },
    ): Promise<GitHubCodespace> => {
      const response = await github.rest.request<GitHubCodespace>({
        method: "POST",
        path: `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/codespaces`,
        body: createOptionsBody(input),
        signal,
      });
      return response.data as GitHubCodespace;
    },
  },
  {
    name: "github_codespace_create_from_pull_request",
    domain: "codespace",
    action: "create-from-pull-request",
    description: "Create a codespace for the authenticated user from a pull request.",
    access: "write",
    inputSchema: objectInput(
      {
        ...repositoryProperties,
        pullNumber: integerProperty("Pull request number.", 1),
        ...createOptionProperties,
      },
      ["owner", "repo", "pullNumber"],
    ),
    execute: async (
      input: GitHubCodespaceCreateOptions & {
        readonly owner: string;
        readonly repo: string;
        readonly pullNumber: number;
      },
      { github, signal },
    ): Promise<GitHubCodespace> => {
      const response = await github.rest.request<GitHubCodespace>({
        method: "POST",
        path: `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/pulls/${input.pullNumber}/codespaces`,
        body: createOptionsBody(input),
        signal,
      });
      return response.data as GitHubCodespace;
    },
  },
  {
    name: "github_codespace_get",
    domain: "codespace",
    action: "get",
    description: "Get a codespace owned by the authenticated user.",
    access: "read",
    inputSchema: objectInput(codespaceNameProperties, ["codespaceName"]),
    execute: async (
      input: { readonly codespaceName: string },
      { github, signal },
    ): Promise<GitHubCodespace> => {
      const response = await github.rest.request<GitHubCodespace>({
        path: codespacePath(input.codespaceName),
        signal,
      });
      return response.data as GitHubCodespace;
    },
  },
  {
    name: "github_codespace_update",
    domain: "codespace",
    action: "update",
    description: "Update a codespace machine type, display name, or recent folders.",
    access: "write",
    inputSchema: objectInput(
      {
        ...codespaceNameProperties,
        machine: stringProperty("Machine type to apply the next time the codespace starts."),
        displayName: stringProperty("Codespace display name."),
        recentFolders: {
          type: "array",
          items: { type: "string" },
          description: "Recently opened folders inside the codespace.",
        },
      },
      ["codespaceName"],
    ),
    execute: async (
      input: {
        readonly codespaceName: string;
        readonly machine?: string;
        readonly displayName?: string;
        readonly recentFolders?: readonly string[];
      },
      { github, signal },
    ): Promise<GitHubCodespace> => {
      const response = await github.rest.request<GitHubCodespace>({
        method: "PATCH",
        path: codespacePath(input.codespaceName),
        body: {
          ...(input.machine === undefined ? {} : { machine: input.machine }),
          ...(input.displayName === undefined ? {} : { display_name: input.displayName }),
          ...(input.recentFolders === undefined ? {} : { recent_folders: input.recentFolders }),
        },
        signal,
      });
      return response.data as GitHubCodespace;
    },
  },
  {
    name: "github_codespace_delete",
    domain: "codespace",
    action: "delete",
    description: "Delete a codespace owned by the authenticated user.",
    access: "destructive",
    inputSchema: objectInput(codespaceNameProperties, ["codespaceName"]),
    execute: async (
      input: { readonly codespaceName: string },
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: codespacePath(input.codespaceName),
        signal,
      });
    },
  },
  {
    name: "github_codespace_start",
    domain: "codespace",
    action: "start",
    description: "Start a stopped codespace owned by the authenticated user.",
    access: "write",
    inputSchema: objectInput(codespaceNameProperties, ["codespaceName"]),
    execute: async (
      input: { readonly codespaceName: string },
      { github, signal },
    ): Promise<GitHubCodespace> => {
      const response = await github.rest.request<GitHubCodespace>({
        method: "POST",
        path: `${codespacePath(input.codespaceName)}/start`,
        signal,
      });
      return response.data as GitHubCodespace;
    },
  },
  {
    name: "github_codespace_stop",
    domain: "codespace",
    action: "stop",
    description: "Stop a running codespace owned by the authenticated user.",
    access: "write",
    inputSchema: objectInput(codespaceNameProperties, ["codespaceName"]),
    execute: async (
      input: { readonly codespaceName: string },
      { github, signal },
    ): Promise<GitHubCodespace> => {
      const response = await github.rest.request<GitHubCodespace>({
        method: "POST",
        path: `${codespacePath(input.codespaceName)}/stop`,
        signal,
      });
      return response.data as GitHubCodespace;
    },
  },
  {
    name: "github_codespace_list_repository_machines",
    domain: "codespace",
    action: "list-repository-machines",
    description: "List the machine types available for creating a codespace in a repository.",
    access: "read",
    inputSchema: objectInput(
      {
        ...repositoryProperties,
        location: stringProperty("Location for machine availability."),
        clientIp: stringProperty("Client IP used for location auto-detection."),
        ref: stringProperty("Git ref checked for prebuild availability and devcontainer restrictions."),
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: {
        readonly owner: string;
        readonly repo: string;
        readonly location?: string;
        readonly clientIp?: string;
        readonly ref?: string;
      },
      { github, signal },
    ): Promise<GitHubCodespaceMachineList> => {
      const response = await github.rest.request<GitHubCodespaceMachineList>({
        path: `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/codespaces/machines`,
        query: {
          ...(input.location === undefined ? {} : { location: input.location }),
          ...(input.clientIp === undefined ? {} : { client_ip: input.clientIp }),
          ...(input.ref === undefined ? {} : { ref: input.ref }),
        },
        signal,
      });
      return response.data as GitHubCodespaceMachineList;
    },
  },
  {
    name: "github_codespace_list_machines",
    domain: "codespace",
    action: "list-machines",
    description: "List machine types a codespace can transition to use.",
    access: "read",
    inputSchema: objectInput(codespaceNameProperties, ["codespaceName"]),
    execute: async (
      input: { readonly codespaceName: string },
      { github, signal },
    ): Promise<GitHubCodespaceMachineList> => {
      const response = await github.rest.request<GitHubCodespaceMachineList>({
        path: `${codespacePath(input.codespaceName)}/machines`,
        signal,
      });
      return response.data as GitHubCodespaceMachineList;
    },
  },
  {
    name: "github_codespace_list_devcontainer_configs",
    domain: "codespace",
    action: "list-devcontainer-configs",
    description: "List devcontainer configurations available in a repository.",
    access: "read",
    inputSchema: objectInput(
      {
        ...repositoryProperties,
        per_page: { type: "integer", minimum: 1, maximum: 100 },
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: {
        readonly owner: string;
        readonly repo: string;
        readonly per_page?: number;
        readonly page?: number;
      },
      { github, signal },
    ): Promise<GitHubCodespaceDevcontainerList> => {
      const response = await github.rest.request<GitHubCodespaceDevcontainerList>({
        path: `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/codespaces/devcontainers`,
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as GitHubCodespaceDevcontainerList;
    },
  },
  {
    name: "github_codespace_get_default_attributes",
    domain: "codespace",
    action: "get-default-attributes",
    description: "Get the default codespace creation attributes for a repository.",
    access: "read",
    inputSchema: objectInput(
      {
        ...repositoryProperties,
        ref: stringProperty("Git ref used to determine the default devcontainer path."),
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: { readonly owner: string; readonly repo: string; readonly ref?: string },
      { github, signal },
    ): Promise<GitHubCodespaceDefaultAttributes> => {
      const response = await github.rest.request<GitHubCodespaceDefaultAttributes>({
        path: `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/codespaces/new`,
        query: input.ref === undefined ? {} : { ref: input.ref },
        signal,
      });
      return response.data as GitHubCodespaceDefaultAttributes;
    },
  },
  {
    name: "github_codespace_check_devcontainer_permissions",
    domain: "codespace",
    action: "check-devcontainer-permissions",
    description: "Check whether the authenticated user has accepted permissions requested by a devcontainer.",
    access: "read",
    inputSchema: objectInput(
      {
        ...repositoryProperties,
        ref: stringProperty("Git ref pointing to the devcontainer configuration."),
        devcontainerPath: stringProperty("Path to the devcontainer.json configuration."),
      },
      ["owner", "repo", "ref", "devcontainerPath"],
    ),
    execute: async (
      input: {
        readonly owner: string;
        readonly repo: string;
        readonly ref: string;
        readonly devcontainerPath: string;
      },
      { github, signal },
    ): Promise<GitHubCodespacePermissionCheck> => {
      const response = await github.rest.request<GitHubCodespacePermissionCheck>({
        path: `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/codespaces/permissions_check`,
        query: {
          ref: input.ref,
          devcontainer_path: input.devcontainerPath,
        },
        signal,
      });
      return response.data as GitHubCodespacePermissionCheck;
    },
  },
  {
    name: "github_codespace_export",
    domain: "codespace",
    action: "export",
    description: "Trigger export of a codespace and return the export status resource.",
    access: "write",
    inputSchema: objectInput(codespaceNameProperties, ["codespaceName"]),
    execute: async (
      input: { readonly codespaceName: string },
      { github, signal },
    ): Promise<GitHubCodespaceExport> => {
      const response = await github.rest.request<GitHubCodespaceExport>({
        method: "POST",
        path: `${codespacePath(input.codespaceName)}/exports`,
        signal,
      });
      return response.data as GitHubCodespaceExport;
    },
  },
  {
    name: "github_codespace_get_export",
    domain: "codespace",
    action: "get-export",
    description: "Get the status of a codespace export; GitHub currently supports the export ID latest.",
    access: "read",
    inputSchema: objectInput(
      {
        ...codespaceNameProperties,
        exportId: stringProperty("Export operation ID, or latest."),
      },
      ["codespaceName", "exportId"],
    ),
    execute: async (
      input: { readonly codespaceName: string; readonly exportId: string },
      { github, signal },
    ): Promise<GitHubCodespaceExport> => {
      const response = await github.rest.request<GitHubCodespaceExport>({
        path: `${codespacePath(input.codespaceName)}/exports/${encodeURIComponent(input.exportId)}`,
        signal,
      });
      return response.data as GitHubCodespaceExport;
    },
  },
  {
    name: "github_codespace_publish",
    domain: "codespace",
    action: "publish",
    description: "Publish an unpublished codespace by creating and assigning a new repository.",
    access: "write",
    inputSchema: objectInput(
      {
        ...codespaceNameProperties,
        name: stringProperty("Name for the new repository."),
        private: { type: "boolean", description: "Whether the new repository should be private." },
      },
      ["codespaceName"],
    ),
    execute: async (
      input: { readonly codespaceName: string; readonly name?: string; readonly private?: boolean },
      { github, signal },
    ): Promise<GitHubRepository> => {
      const response = await github.rest.request<GitHubRepository>({
        method: "POST",
        path: `${codespacePath(input.codespaceName)}/publish`,
        body: {
          ...(input.name === undefined ? {} : { name: input.name }),
          ...(input.private === undefined ? {} : { private: input.private }),
        },
        signal,
      });
      return response.data as GitHubRepository;
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerCodespacesOperations(
  registry: GitHubOperationRegistry,
): GitHubCodespacesApi {
  registry.registerMany(codespaceOperations);

  const invoke = <TOutput>(
    name: string,
    input: object = {},
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(
    name,
    input as Record<string, unknown>,
    signal,
  );

  return {
    list: (input, signal) =>
      invoke("github_codespace_list", input ?? {}, signal),
    listForRepository: (input, signal) =>
      invoke("github_codespace_list_repository", input, signal),
    create: (input, signal) =>
      invoke("github_codespace_create", input, signal),
    createForRepository: (input, signal) =>
      invoke("github_codespace_create_repository", input, signal),
    createFromPullRequest: (input, signal) =>
      invoke("github_codespace_create_from_pull_request", input, signal),
    get: (input, signal) =>
      invoke("github_codespace_get", input, signal),
    update: (input, signal) =>
      invoke("github_codespace_update", input, signal),
    delete: (input, signal) =>
      invoke("github_codespace_delete", input, signal),
    start: (input, signal) =>
      invoke("github_codespace_start", input, signal),
    stop: (input, signal) =>
      invoke("github_codespace_stop", input, signal),
    listRepositoryMachines: (input, signal) =>
      invoke("github_codespace_list_repository_machines", input, signal),
    listMachines: (input, signal) =>
      invoke("github_codespace_list_machines", input, signal),
    listDevcontainerConfigs: (input, signal) =>
      invoke("github_codespace_list_devcontainer_configs", input, signal),
    getDefaultAttributes: (input, signal) =>
      invoke("github_codespace_get_default_attributes", input, signal),
    checkDevcontainerPermissions: (input, signal) =>
      invoke("github_codespace_check_devcontainer_permissions", input, signal),
    export: (input, signal) =>
      invoke("github_codespace_export", input, signal),
    getExport: (input, signal) =>
      invoke("github_codespace_get_export", input, signal),
    publish: (input, signal) =>
      invoke("github_codespace_publish", input, signal),
  };
}
