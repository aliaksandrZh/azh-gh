import type { GitHubRestClient, GitHubQuery } from "../../client/github-api-types.ts";
import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  ownerRepoProperties,
  ownerRepoRequired,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubApiRecord,
  GitHubBranch,
  GitHubRepository,
} from "../github-domain-types.ts";

type RepositoryIdentity = {
  readonly owner: string;
  readonly repo: string;
};

type RepositoryListInput = {
  readonly owner?: string;
  readonly type?: "all" | "owner" | "public" | "private" | "member";
  readonly sort?: "created" | "updated" | "pushed" | "full_name";
  readonly direction?: "asc" | "desc";
  readonly per_page?: number;
  readonly page?: number;
};

type RepositoryCreateInput = {
  readonly organization?: string;
  readonly name: string;
  readonly body?: GitHubApiRecord;
};

type RepositoryUpdateInput = RepositoryIdentity & {
  readonly body: GitHubApiRecord;
};

type RepositoryForkInput = RepositoryIdentity & {
  readonly organization?: string;
  readonly name?: string;
  readonly default_branch_only?: boolean;
};

type BranchListInput = RepositoryIdentity & {
  readonly protected?: boolean;
  readonly per_page?: number;
  readonly page?: number;
};

type BranchIdentity = RepositoryIdentity & {
  readonly branch: string;
};

type BranchCreateInput = RepositoryIdentity & {
  readonly branch: string;
  readonly sha: string;
};

type RepositoryCompareInput = RepositoryIdentity & {
  readonly base: string;
  readonly head: string;
};

type RepositoryContentInput = RepositoryIdentity & {
  readonly path: string;
  readonly ref?: string;
};

type RepositoryFileWriteInput = RepositoryIdentity & {
  readonly path: string;
  readonly content: string;
  readonly message: string;
  readonly sha?: string;
  readonly branch?: string;
};

type RepositoryFileDeleteInput = RepositoryIdentity & {
  readonly path: string;
  readonly message: string;
  readonly sha: string;
  readonly branch?: string;
};

type RepositoryTopicsInput = RepositoryIdentity & {
  readonly names?: readonly string[];
};

export interface GitHubRepositoriesApi {
  get(input: RepositoryIdentity, signal?: AbortSignal): Promise<GitHubRepository>;
  listForAuthenticatedUser(
    input?: RepositoryListInput,
    signal?: AbortSignal,
  ): Promise<readonly GitHubRepository[]>;
  create(input: RepositoryCreateInput, signal?: AbortSignal): Promise<GitHubRepository>;
  update(input: RepositoryUpdateInput, signal?: AbortSignal): Promise<GitHubRepository>;
  delete(input: RepositoryIdentity, signal?: AbortSignal): Promise<void>;
  fork(input: RepositoryForkInput, signal?: AbortSignal): Promise<GitHubRepository>;
  listBranches(
    input: BranchListInput,
    signal?: AbortSignal,
  ): Promise<readonly GitHubBranch[]>;
  getBranch(input: BranchIdentity, signal?: AbortSignal): Promise<GitHubBranch>;
  createBranch(input: BranchCreateInput, signal?: AbortSignal): Promise<GitHubBranch>;
  compare(input: RepositoryCompareInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  getContent(input: RepositoryContentInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  createOrUpdateFile(
    input: RepositoryFileWriteInput,
    signal?: AbortSignal,
  ): Promise<GitHubApiRecord>;
  deleteFile(input: RepositoryFileDeleteInput, signal?: AbortSignal): Promise<void>;
  getTopics(input: RepositoryIdentity, signal?: AbortSignal): Promise<readonly string[]>;
  replaceTopics(input: RepositoryTopicsInput, signal?: AbortSignal): Promise<readonly string[]>;
}

const repositoryIdentitySchema = objectInput(
  ownerRepoProperties,
  ownerRepoRequired,
);

const querySchema = {
  type: "object" as const,
  properties: {
    type: {
      type: "string" as const,
      enum: ["all", "owner", "public", "private", "member"],
    },
    sort: {
      type: "string" as const,
      enum: ["created", "updated", "pushed", "full_name"],
    },
    direction: {
      type: "string" as const,
      enum: ["asc", "desc"],
    },
    per_page: integerProperty("Number of repositories per page.", 1),
    page: integerProperty("Page number.", 1),
  },
  additionalProperties: false,
};

const repositoryOperations = [
  {
    name: "github_repository_get",
    domain: "repository",
    action: "get",
    description: "Get repository metadata by owner and repository name.",
    access: "read",
    inputSchema: repositoryIdentitySchema,
    execute: async (
      input: RepositoryIdentity,
      { github, signal },
    ): Promise<GitHubRepository> => {
      const response = await github.rest.request<GitHubRepository>({
        path: repositoryPath(input),
        signal,
      });
      return response.data as GitHubRepository;
    },
  },
  {
    name: "github_repository_list_for_authenticated_user",
    domain: "repository",
    action: "list",
    description: "List repositories visible to the authenticated GitHub user.",
    access: "read",
    inputSchema: {
      type: "object",
      properties: {
        type: querySchema.properties.type,
        sort: querySchema.properties.sort,
        direction: querySchema.properties.direction,
        per_page: querySchema.properties.per_page,
        page: querySchema.properties.page,
      },
      additionalProperties: false,
    },
    execute: async (
      input: RepositoryListInput,
      { github, signal },
    ): Promise<readonly GitHubRepository[]> => {
      const query: Record<string, string | number> = {};
      for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) query[key] = value;
      }
      const response = await github.rest.request<readonly GitHubRepository[]>({
        path: "/user/repos",
        query,
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_repository_create",
    domain: "repository",
    action: "create",
    description: "Create a repository for the authenticated user or an organization.",
    access: "write",
    inputSchema: objectInput(
      {
        organization: stringProperty("Organization that will own the new repository."),
        name: stringProperty("Name for the new repository."),
        body: { type: "object", description: "Additional GitHub repository creation fields." },
      },
      ["name"],
    ),
    execute: async (
      input: RepositoryCreateInput,
      { github, signal },
    ): Promise<GitHubRepository> => {
      const path = input.organization === undefined
        ? "/user/repos"
        : `/orgs/${encodeURIComponent(input.organization)}/repos`;
      const response = await github.rest.request<GitHubRepository>({
        method: "POST",
        path,
        body: { ...input.body, name: input.name },
        signal,
      });
      return response.data as GitHubRepository;
    },
  },
  {
    name: "github_repository_update",
    domain: "repository",
    action: "update",
    description: "Update repository settings and metadata.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        body: { type: "object", description: "Repository fields to update." },
      },
      ["owner", "repo", "body"],
    ),
    execute: async (
      input: RepositoryUpdateInput,
      { github, signal },
    ): Promise<GitHubRepository> => {
      const response = await github.rest.request<GitHubRepository>({
        method: "PATCH",
        path: repositoryPath(input),
        body: input.body,
        signal,
      });
      return response.data as GitHubRepository;
    },
  },
  {
    name: "github_repository_delete",
    domain: "repository",
    action: "delete",
    description: "Permanently delete a repository.",
    access: "destructive",
    inputSchema: repositoryIdentitySchema,
    execute: async (
      input: RepositoryIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: repositoryPath(input),
        signal,
      });
    },
  },
  {
    name: "github_repository_fork",
    domain: "repository",
    action: "fork",
    description: "Create a fork of a repository.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        organization: stringProperty("Optional organization for the fork."),
        name: stringProperty("Optional name for the fork."),
        default_branch_only: { type: "boolean", description: "Fork only the default branch." },
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: RepositoryForkInput,
      { github, signal },
    ): Promise<GitHubRepository> => {
      const { owner, repo, ...body } = input;
      const response = await github.rest.request<GitHubRepository>({
        method: "POST",
        path: `${repositoryPath({ owner, repo })}/forks`,
        body,
        signal,
      });
      return response.data as GitHubRepository;
    },
  },
  {
    name: "github_repository_list_branches",
    domain: "repository",
    action: "list-branches",
    description: "List branches in a repository.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        protected: { type: "boolean", description: "Filter to protected or unprotected branches." },
        per_page: integerProperty("Number of branches per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: BranchListInput,
      { github, signal },
    ): Promise<readonly GitHubBranch[]> => {
      const response = await github.rest.request<readonly GitHubBranch[]>({
        path: `${repositoryPath(input)}/branches`,
        query: {
          ...(input.protected === undefined ? {} : { protected: input.protected }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_repository_get_branch",
    domain: "repository",
    action: "get-branch",
    description: "Get a branch and its latest commit metadata.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        branch: stringProperty("Branch name."),
      },
      ["owner", "repo", "branch"],
    ),
    execute: async (
      input: BranchIdentity,
      { github, signal },
    ): Promise<GitHubBranch> => {
      const response = await github.rest.request<GitHubBranch>({
        path: `${repositoryPath(input)}/branches/${encodeURIComponent(input.branch)}`,
        signal,
      });
      return response.data as GitHubBranch;
    },
  },
  {
    name: "github_repository_create_branch",
    domain: "repository",
    action: "create-branch",
    description: "Create a branch ref at an existing commit SHA.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        branch: stringProperty("New branch name."),
        sha: stringProperty("Commit SHA to point the branch at."),
      },
      ["owner", "repo", "branch", "sha"],
    ),
    execute: async (
      input: BranchCreateInput,
      { github, signal },
    ): Promise<GitHubBranch> => {
      const response = await github.rest.request<GitHubBranch>({
        method: "POST",
        path: `${repositoryPath(input)}/git/refs`,
        body: {
          ref: `refs/heads/${input.branch}`,
          sha: input.sha,
        },
        signal,
      });
      return response.data as GitHubBranch;
    },
  },
  {
    name: "github_repository_compare",
    domain: "repository",
    action: "compare",
    description: "Compare two commits, branches, or tags.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        base: stringProperty("Base commit, branch, or tag."),
        head: stringProperty("Head commit, branch, or tag."),
      },
      ["owner", "repo", "base", "head"],
    ),
    execute: async (
      input: RepositoryCompareInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const response = await github.rest.request<GitHubApiRecord>({
        path: `${repositoryPath(input)}/compare/${encodeURIComponent(input.base)}...${encodeURIComponent(input.head)}`,
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_repository_get_content",
    domain: "repository",
    action: "get-content",
    description: "Get a file or directory from repository contents.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        path: stringProperty("Repository-relative path."),
        ref: stringProperty("Optional branch, tag, or commit ref."),
      },
      ["owner", "repo", "path"],
    ),
    execute: async (
      input: RepositoryContentInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const response = await github.rest.request<GitHubApiRecord>({
        path: `${repositoryPath(input)}/contents/${encodeRepositoryPath(input.path)}`,
        query: input.ref === undefined ? undefined : { ref: input.ref },
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_repository_create_or_update_file",
    domain: "repository",
    action: "write-file",
    description: "Create or update a file in a repository through the contents API.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        path: stringProperty("Repository-relative file path."),
        content: stringProperty("File content encoded as Base64 or UTF-8 according to the GitHub API contract."),
        message: stringProperty("Commit message."),
        sha: stringProperty("Existing file blob SHA when updating."),
        branch: stringProperty("Optional target branch."),
      },
      ["owner", "repo", "path", "content", "message"],
    ),
    execute: async (
      input: RepositoryFileWriteInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const response = await github.rest.request<GitHubApiRecord>({
        method: "PUT",
        path: `${repositoryPath(input)}/contents/${encodeRepositoryPath(input.path)}`,
        body: {
          message: input.message,
          content: input.content,
          ...(input.sha === undefined ? {} : { sha: input.sha }),
          ...(input.branch === undefined ? {} : { branch: input.branch }),
        },
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_repository_delete_file",
    domain: "repository",
    action: "delete-file",
    description: "Delete a file from a repository.",
    access: "destructive",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        path: stringProperty("Repository-relative file path."),
        message: stringProperty("Commit message."),
        sha: stringProperty("Current file blob SHA."),
        branch: stringProperty("Optional target branch."),
      },
      ["owner", "repo", "path", "message", "sha"],
    ),
    execute: async (
      input: RepositoryFileDeleteInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/contents/${encodeRepositoryPath(input.path)}`,
        body: {
          message: input.message,
          sha: input.sha,
          ...(input.branch === undefined ? {} : { branch: input.branch }),
        },
        signal,
      });
    },
  },
  {
    name: "github_repository_get_topics",
    domain: "repository",
    action: "get-topics",
    description: "List repository topics.",
    access: "read",
    inputSchema: repositoryIdentitySchema,
    execute: async (
      input: RepositoryIdentity,
      { github, signal },
    ): Promise<readonly string[]> => {
      const response = await github.rest.request<{ names: readonly string[] }>({
        path: `${repositoryPath(input)}/topics`,
        signal,
      });
      return response.data?.names ?? [];
    },
  },
  {
    name: "github_repository_replace_topics",
    domain: "repository",
    action: "replace-topics",
    description: "Replace all repository topics with the supplied list.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        names: {
          type: "array",
          items: { type: "string", minLength: 1 },
          maxItems: 20,
        },
      },
      ["owner", "repo", "names"],
    ),
    execute: async (
      input: RepositoryTopicsInput,
      { github, signal },
    ): Promise<readonly string[]> => {
      const response = await github.rest.request<{ names: readonly string[] }>({
        method: "PUT",
        path: `${repositoryPath(input)}/topics`,
        body: { names: input.names },
        signal,
      });
      return response.data?.names ?? [];
    },
  },
] satisfies readonly GitHubOperationDefinition<Record<string, unknown>, unknown>[];

function repositoryPath(input: RepositoryIdentity): string {
  return `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}`;
}

function encodeRepositoryPath(path: string): string {
  if (
    path.startsWith("/") ||
    path.endsWith("/") ||
    path.split("/").some(segment => segment === "" || segment === "." || segment === "..")
  ) {
    throw new Error("Repository content path must be a relative path without empty or traversal segments");
  }
  return path.split("/").map(segment => encodeURIComponent(segment)).join("/");
}

export function registerRepositoryOperations(
  registry: GitHubOperationRegistry,
): GitHubRepositoriesApi {
  registry.registerMany(repositoryOperations);

  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    get: (input, signal) =>
      invoke("github_repository_get", input, signal),
    listForAuthenticatedUser: (input = {}, signal) =>
      invoke("github_repository_list_for_authenticated_user", input, signal),
    create: (input, signal) =>
      invoke("github_repository_create", input, signal),
    update: (input, signal) =>
      invoke("github_repository_update", input, signal),
    delete: (input, signal) =>
      invoke("github_repository_delete", input, signal),
    fork: (input, signal) =>
      invoke("github_repository_fork", input, signal),
    listBranches: (input, signal) =>
      invoke("github_repository_list_branches", input, signal),
    getBranch: (input, signal) =>
      invoke("github_repository_get_branch", input, signal),
    createBranch: (input, signal) =>
      invoke("github_repository_create_branch", input, signal),
    compare: (input, signal) =>
      invoke("github_repository_compare", input, signal),
    getContent: (input, signal) =>
      invoke("github_repository_get_content", input, signal),
    createOrUpdateFile: (input, signal) =>
      invoke("github_repository_create_or_update_file", input, signal),
    deleteFile: (input, signal) =>
      invoke("github_repository_delete_file", input, signal),
    getTopics: (input, signal) =>
      invoke("github_repository_get_topics", input, signal),
    replaceTopics: (input, signal) =>
      invoke("github_repository_replace_topics", input, signal),
  };
}
