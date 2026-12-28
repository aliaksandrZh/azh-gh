import { GitHubHttpError } from "../../client/github-errors.ts";
import type { GitHubApiRecord } from "../issue/issue.types.ts";
import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import { encodeRepositoryPath, repositoryPath } from "../github-paths.ts";
import {
  integerProperty,
  objectInput,
  ownerRepoProperties,
  ownerRepoRequired,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubBranch,
  GitHubGitRef,
  GitHubRepository,
  GitHubRepositoryAutolink,
  GitHubRepositoryCollaborator,
  GitHubRepositoryCommit,
  GitHubRepositoryComparison,
  GitHubRepositoryContent,
  GitHubRepositoryContributor,
  GitHubRepositoryDeployKey,
  GitHubRepositorySearchResult,
  GitHubRepositoryTag,
} from "./repository.types.ts";

export type RepositoryIdentity = {
  readonly owner: string;
  readonly repo: string;
};

export type RepositoryListInput = {
  readonly type?: "all" | "owner" | "public" | "private" | "member";
  readonly sort?: "created" | "updated" | "pushed" | "full_name";
  readonly direction?: "asc" | "desc";
  readonly per_page?: number;
  readonly page?: number;
};

export type RepositoryCreateInput = {
  readonly organization?: string;
  readonly name: string;
  readonly body?: GitHubApiRecord;
};

export type RepositoryUpdateInput = RepositoryIdentity & {
  readonly body: GitHubApiRecord;
};

export type RepositoryForkInput = RepositoryIdentity & {
  readonly organization?: string;
  readonly name?: string;
  readonly default_branch_only?: boolean;
};

export type BranchListInput = RepositoryIdentity & {
  readonly protected?: boolean;
  readonly per_page?: number;
  readonly page?: number;
};

export type BranchIdentity = RepositoryIdentity & {
  readonly branch: string;
};

export type BranchCreateInput = RepositoryIdentity & {
  readonly branch: string;
  readonly sha: string;
};

export type RepositoryCompareInput = RepositoryIdentity & {
  readonly base: string;
  readonly head: string;
};

export type RepositoryContentInput = RepositoryIdentity & {
  readonly path: string;
  readonly ref?: string;
};

export type RepositoryFileWriteInput = RepositoryIdentity & {
  readonly path: string;
  readonly content: string;
  readonly contentEncoding?: "utf8" | "base64";
  readonly message: string;
  readonly sha?: string;
  readonly branch?: string;
};

export type RepositoryFileDeleteInput = RepositoryIdentity & {
  readonly path: string;
  readonly message: string;
  readonly sha: string;
  readonly branch?: string;
};

export type RepositoryTopicsInput = RepositoryIdentity & {
  readonly names?: readonly string[];
};

export type RepositorySearchInput = {
  readonly query: string;
  readonly sort?: "stars" | "forks" | "help-wanted-issues" | "updated";
  readonly order?: "asc" | "desc";
  readonly per_page?: number;
  readonly page?: number;
};

export type RepositoryRenameInput = RepositoryIdentity & {
  readonly name: string;
};

export type RepositoryArchiveInput = RepositoryIdentity;

export type RepositorySyncForkInput = RepositoryIdentity & {
  readonly branch: string;
};

export type RepositoryTagListInput = RepositoryIdentity & {
  readonly per_page?: number;
  readonly page?: number;
};

export type RepositoryCommitListInput = RepositoryIdentity & {
  readonly sha?: string;
  readonly path?: string;
  readonly author?: string;
  readonly since?: string;
  readonly until?: string;
  readonly per_page?: number;
  readonly page?: number;
};

export type RepositoryCommitInput = RepositoryIdentity & {
  readonly ref: string;
};

export type RepositoryRefInput = RepositoryIdentity & {
  readonly ref: string;
};

export type RepositoryCreateRefInput = RepositoryIdentity & {
  readonly ref: string;
  readonly sha: string;
};

export type RepositoryUpdateRefInput = RepositoryIdentity & {
  readonly ref: string;
  readonly sha: string;
  readonly force?: boolean;
};

export type CollaboratorListInput = RepositoryIdentity & {
  readonly affiliation?: "outside" | "direct" | "all";
  readonly per_page?: number;
  readonly page?: number;
};

export type CollaboratorInput = RepositoryIdentity & {
  readonly username: string;
  readonly permission?: "pull" | "triage" | "push" | "maintain" | "admin";
};

export type DeployKeyCreateInput = RepositoryIdentity & {
  readonly title: string;
  readonly key: string;
  readonly read_only?: boolean;
};

export type DeployKeyDeleteInput = RepositoryIdentity & {
  readonly keyId: number;
};

export type AutolinkCreateInput = RepositoryIdentity & {
  readonly key_prefix: string;
  readonly url_template: string;
  readonly is_alphanumeric?: boolean;
};

export type AutolinkDeleteInput = RepositoryIdentity & {
  readonly autolinkId: number;
};

export type BranchProtectionInput = BranchIdentity & {
  readonly protection: GitHubApiRecord;
};

export type RepositoryContributorListInput = RepositoryIdentity & {
  readonly anon?: string;
  readonly per_page?: number;
  readonly page?: number;
};

export type RepositorySecurityInput = RepositoryIdentity;

export export interface GitHubRepositoriesApi {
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
  createBranch(input: BranchCreateInput, signal?: AbortSignal): Promise<GitHubGitRef>;
  compare(input: RepositoryCompareInput, signal?: AbortSignal): Promise<GitHubRepositoryComparison>;
  getContent(input: RepositoryContentInput, signal?: AbortSignal): Promise<GitHubRepositoryContent>;
  createOrUpdateFile(
    input: RepositoryFileWriteInput,
    signal?: AbortSignal,
  ): Promise<GitHubApiRecord>;
  deleteFile(input: RepositoryFileDeleteInput, signal?: AbortSignal): Promise<void>;
  getTopics(input: RepositoryIdentity, signal?: AbortSignal): Promise<readonly string[]>;
  replaceTopics(input: RepositoryTopicsInput, signal?: AbortSignal): Promise<readonly string[]>;
  search(input: RepositorySearchInput, signal?: AbortSignal): Promise<GitHubRepositorySearchResult>;
  rename(input: RepositoryRenameInput, signal?: AbortSignal): Promise<GitHubRepository>;
  archive(input: RepositoryArchiveInput, signal?: AbortSignal): Promise<GitHubRepository>;
  unarchive(input: RepositoryArchiveInput, signal?: AbortSignal): Promise<GitHubRepository>;
  syncFork(input: RepositorySyncForkInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  listTags(input: RepositoryTagListInput, signal?: AbortSignal): Promise<readonly GitHubRepositoryTag[]>;
  listCommits(input: RepositoryCommitListInput, signal?: AbortSignal): Promise<readonly GitHubRepositoryCommit[]>;
  getCommit(input: RepositoryCommitInput, signal?: AbortSignal): Promise<GitHubRepositoryCommit>;
  createRef(input: RepositoryCreateRefInput, signal?: AbortSignal): Promise<GitHubGitRef>;
  updateRef(input: RepositoryUpdateRefInput, signal?: AbortSignal): Promise<GitHubGitRef>;
  deleteRef(input: RepositoryRefInput, signal?: AbortSignal): Promise<void>;
  listCollaborators(input: CollaboratorListInput, signal?: AbortSignal): Promise<readonly GitHubRepositoryCollaborator[]>;
  addCollaborator(input: CollaboratorInput, signal?: AbortSignal): Promise<GitHubRepositoryCollaborator | undefined>;
  removeCollaborator(input: RepositoryIdentity & { readonly username: string }, signal?: AbortSignal): Promise<void>;
  listDeployKeys(input: RepositoryIdentity, signal?: AbortSignal): Promise<readonly GitHubRepositoryDeployKey[]>;
  addDeployKey(input: DeployKeyCreateInput, signal?: AbortSignal): Promise<GitHubRepositoryDeployKey>;
  deleteDeployKey(input: DeployKeyDeleteInput, signal?: AbortSignal): Promise<void>;
  listAutolinks(input: RepositoryIdentity, signal?: AbortSignal): Promise<readonly GitHubRepositoryAutolink[]>;
  createAutolink(input: AutolinkCreateInput, signal?: AbortSignal): Promise<GitHubRepositoryAutolink>;
  deleteAutolink(input: AutolinkDeleteInput, signal?: AbortSignal): Promise<void>;
  getLanguages(input: RepositoryIdentity, signal?: AbortSignal): Promise<Readonly<Record<string, number>>>;
  listContributors(input: RepositoryContributorListInput, signal?: AbortSignal): Promise<readonly GitHubRepositoryContributor[]>;
  getBranchProtection(input: BranchIdentity, signal?: AbortSignal): Promise<GitHubApiRecord>;
  updateBranchProtection(input: BranchProtectionInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  deleteBranchProtection(input: BranchIdentity, signal?: AbortSignal): Promise<void>;
  areVulnerabilityAlertsEnabled(input: RepositorySecurityInput, signal?: AbortSignal): Promise<boolean>;
  enableVulnerabilityAlerts(input: RepositorySecurityInput, signal?: AbortSignal): Promise<void>;
  disableVulnerabilityAlerts(input: RepositorySecurityInput, signal?: AbortSignal): Promise<void>;
  areAutomatedSecurityFixesEnabled(input: RepositorySecurityInput, signal?: AbortSignal): Promise<boolean>;
  enableAutomatedSecurityFixes(input: RepositorySecurityInput, signal?: AbortSignal): Promise<void>;
  disableAutomatedSecurityFixes(input: RepositorySecurityInput, signal?: AbortSignal): Promise<void>;
}

const repositoryIdentitySchema = objectInput(
  ownerRepoProperties,
  ownerRepoRequired,
);

function pageSizeProperty(description: string) {
  return {
    type: "integer" as const,
    minimum: 1,
    maximum: 100,
    description,
  };
}

const paginationProperties = {
  per_page: pageSizeProperty("Number of items per page."),
  page: integerProperty("Page number.", 1),
};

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

async function paginateRepositoryCollection<TItem>(
  github: import("../operation.ts").GitHubOperationClient,
  path: string,
  query: Readonly<Record<string, string | number | boolean>> | undefined,
  signal: AbortSignal | undefined,
): Promise<readonly TItem[]> {
  const result = await github.rest.paginate<readonly TItem[], TItem>(
    { path, ...(query === undefined ? {} : { query }), signal },
    {
      maxPages: 10,
      maxItems: 1_000,
      getItems: page => Array.isArray(page) ? page : [],
    },
  );
  return result.items;
}

function encodeGitRefPath(ref: string): string {
  const relativeRef = ref.startsWith("refs/") ? ref.slice("refs/".length) : ref;
  const segments = relativeRef.split("/");
  if (
    relativeRef.length === 0 ||
    segments.length < 2 ||
    segments.some(segment => segment === "" || segment === "." || segment === "..")
  ) {
    throw new Error("Git ref must be a path such as heads/main, without empty or traversal segments");
  }
  return segments.map(encodeURIComponent).join("/");
}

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
      return paginateRepositoryCollection<GitHubRepository>(github, "/user/repos", query, signal);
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
      return paginateRepositoryCollection<GitHubBranch>(
        github,
        `${repositoryPath(input)}/branches`,
        {
          ...(input.protected === undefined ? {} : { protected: input.protected }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      );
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
    ): Promise<GitHubGitRef> => {
      const response = await github.rest.request<GitHubGitRef>({
        method: "POST",
        path: `${repositoryPath(input)}/git/refs`,
        body: {
          ref: `refs/heads/${input.branch}`,
          sha: input.sha,
        },
        signal,
      });
      return response.data as GitHubGitRef;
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
    ): Promise<GitHubRepositoryComparison> => {
      const response = await github.rest.request<GitHubRepositoryComparison>({
        path: `${repositoryPath(input)}/compare/${encodeURIComponent(input.base)}...${encodeURIComponent(input.head)}`,
        signal,
      });
      return response.data as GitHubRepositoryComparison;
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
    ): Promise<GitHubRepositoryContent> => {
      const response = await github.rest.request<GitHubRepositoryContent>({
        path: `${repositoryPath(input)}/contents/${encodeRepositoryPath(input.path)}`,
        query: input.ref === undefined ? undefined : { ref: input.ref },
        signal,
      });
      return response.data as GitHubRepositoryContent;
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
        content: stringProperty("UTF-8 file content by default, or an already Base64-encoded string."),
        contentEncoding: {
          type: "string",
          enum: ["utf8", "base64"],
          description: "Encoding of content. Defaults to utf8; GitHub's contents API receives Base64.",
        },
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
          content: input.contentEncoding === "base64"
            ? input.content
            : Buffer.from(input.content, "utf8").toString("base64"),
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
  {
    name: "github_repository_search",
    domain: "repository",
    action: "search",
    description: "Search repositories visible to the authenticated user.",
    access: "read",
    inputSchema: objectInput(
      {
        query: stringProperty("GitHub repository search query."),
        sort: { type: "string", enum: ["stars", "forks", "help-wanted-issues", "updated"] },
        order: { type: "string", enum: ["asc", "desc"] },
        per_page: integerProperty("Number of repositories per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["query"],
    ),
    execute: async (input: RepositorySearchInput, { github, signal }): Promise<GitHubRepositorySearchResult> => {
      const response = await github.rest.request<GitHubRepositorySearchResult>({
        path: "/search/repositories",
        query: {
          q: input.query,
          ...(input.sort === undefined ? {} : { sort: input.sort }),
          ...(input.order === undefined ? {} : { order: input.order }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as GitHubRepositorySearchResult;
    },
  },
  {
    name: "github_repository_rename",
    domain: "repository",
    action: "rename",
    description: "Rename a repository.",
    access: "write",
    inputSchema: objectInput(
      { ...ownerRepoProperties, name: stringProperty("New repository name.") },
      ["owner", "repo", "name"],
    ),
    execute: async (input: RepositoryRenameInput, { github, signal }): Promise<GitHubRepository> => {
      const response = await github.rest.request<GitHubRepository>({
        method: "PATCH",
        path: repositoryPath(input),
        body: { name: input.name },
        signal,
      });
      return response.data as GitHubRepository;
    },
  },
  {
    name: "github_repository_archive",
    domain: "repository",
    action: "archive",
    description: "Archive a repository, making it read-only.",
    access: "write",
    inputSchema: repositoryIdentitySchema,
    execute: async (input: RepositoryIdentity, { github, signal }): Promise<GitHubRepository> => {
      const response = await github.rest.request<GitHubRepository>({
        method: "PATCH",
        path: repositoryPath(input),
        body: { archived: true },
        signal,
      });
      return response.data as GitHubRepository;
    },
  },
  {
    name: "github_repository_unarchive",
    domain: "repository",
    action: "unarchive",
    description: "Unarchive a repository.",
    access: "write",
    inputSchema: repositoryIdentitySchema,
    execute: async (input: RepositoryIdentity, { github, signal }): Promise<GitHubRepository> => {
      const response = await github.rest.request<GitHubRepository>({
        method: "PATCH",
        path: repositoryPath(input),
        body: { archived: false },
        signal,
      });
      return response.data as GitHubRepository;
    },
  },
  {
    name: "github_repository_sync_fork",
    domain: "repository",
    action: "sync-fork",
    description: "Sync a fork with its upstream repository.",
    access: "write",
    inputSchema: objectInput(
      { ...ownerRepoProperties, branch: stringProperty("Fork branch to sync with upstream.") },
      ["owner", "repo", "branch"],
    ),
    execute: async (input: RepositorySyncForkInput, { github, signal }): Promise<GitHubApiRecord> => {
      const response = await github.rest.request<GitHubApiRecord>({
        method: "POST",
        path: `${repositoryPath(input)}/merge-upstream`,
        body: { branch: input.branch },
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_repository_list_tags",
    domain: "repository",
    action: "list-tags",
    description: "List repository tags.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        per_page: integerProperty("Number of tags per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo"],
    ),
    execute: async (input: RepositoryTagListInput, { github, signal }): Promise<readonly GitHubApiRecord[]> => {
      return paginateRepositoryCollection<GitHubRepositoryTag>(
        github,
        `${repositoryPath(input)}/tags`,
        {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      );
    },
  },
  {
    name: "github_repository_list_commits",
    domain: "repository",
    action: "list-commits",
    description: "List commits in a repository with optional path, branch, author, and date filters.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        sha: stringProperty("Optional branch, tag, or commit SHA."),
        path: stringProperty("Optional file path filter."),
        author: stringProperty("Optional author login or email."),
        since: stringProperty("Optional ISO 8601 start date."),
        until: stringProperty("Optional ISO 8601 end date."),
        per_page: integerProperty("Number of commits per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo"],
    ),
    execute: async (input: RepositoryCommitListInput, { github, signal }): Promise<readonly GitHubApiRecord[]> => {
      const { owner: _owner, repo: _repo, ...query } = input;
      return paginateRepositoryCollection<GitHubRepositoryCommit>(
        github,
        `${repositoryPath(input)}/commits`,
        query,
        signal,
      );
    },
  },
  {
    name: "github_repository_get_commit",
    domain: "repository",
    action: "get-commit",
    description: "Get a commit by SHA or ref.",
    access: "read",
    inputSchema: objectInput(
      { ...ownerRepoProperties, ref: stringProperty("Commit SHA, branch, or tag.") },
      ["owner", "repo", "ref"],
    ),
    execute: async (input: RepositoryCommitInput, { github, signal }): Promise<GitHubRepositoryCommit> => {
      const response = await github.rest.request<GitHubRepositoryCommit>({
        path: `${repositoryPath(input)}/commits/${encodeURIComponent(input.ref)}`,
        signal,
      });
      return response.data as GitHubRepositoryCommit;
    },
  },
  {
    name: "github_repository_create_ref",
    domain: "repository",
    action: "create-ref",
    description: "Create a Git ref.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        ref: stringProperty("Full ref name, such as refs/heads/feature."),
        sha: stringProperty("Commit SHA for the new ref."),
      },
      ["owner", "repo", "ref", "sha"],
    ),
    execute: async (input: RepositoryCreateRefInput, { github, signal }): Promise<GitHubGitRef> => {
      const response = await github.rest.request<GitHubGitRef>({
        method: "POST",
        path: `${repositoryPath(input)}/git/refs`,
        body: { ref: input.ref, sha: input.sha },
        signal,
      });
      return response.data as GitHubGitRef;
    },
  },
  {
    name: "github_repository_update_ref",
    domain: "repository",
    action: "update-ref",
    description: "Move an existing Git ref to a different commit.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        ref: stringProperty("Reference path, with or without the refs/ prefix (for example heads/main)."),
        sha: stringProperty("New commit SHA."),
        force: { type: "boolean", description: "Force update when the commit is not a fast-forward." },
      },
      ["owner", "repo", "ref", "sha"],
    ),
    execute: async (input: RepositoryUpdateRefInput, { github, signal }): Promise<GitHubGitRef> => {
      const response = await github.rest.request<GitHubGitRef>({
        method: "PATCH",
        path: `${repositoryPath(input)}/git/refs/${encodeGitRefPath(input.ref)}`,
        body: { sha: input.sha, ...(input.force === undefined ? {} : { force: input.force }) },
        signal,
      });
      return response.data as GitHubGitRef;
    },
  },
  {
    name: "github_repository_delete_ref",
    domain: "repository",
    action: "delete-ref",
    description: "Delete a Git ref.",
    access: "destructive",
    inputSchema: objectInput(
      { ...ownerRepoProperties, ref: stringProperty("Reference path, with or without the refs/ prefix (for example heads/main).") },
      ["owner", "repo", "ref"],
    ),
    execute: async (input: RepositoryRefInput, { github, signal }): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/git/refs/${encodeGitRefPath(input.ref)}`,
        signal,
      });
    },
  },
  {
    name: "github_repository_list_collaborators",
    domain: "repository",
    action: "list-collaborators",
    description: "List collaborators and their repository permissions.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        affiliation: { type: "string", enum: ["outside", "direct", "all"] },
        per_page: integerProperty("Number of collaborators per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo"],
    ),
    execute: async (input: CollaboratorListInput, { github, signal }): Promise<readonly GitHubApiRecord[]> => {
      return paginateRepositoryCollection<GitHubRepositoryCollaborator>(
        github,
        `${repositoryPath(input)}/collaborators`,
        {
          ...(input.affiliation === undefined ? {} : { affiliation: input.affiliation }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      );
    },
  },
  {
    name: "github_repository_add_collaborator",
    domain: "repository",
    action: "add-collaborator",
    description: "Invite or add a user as a repository collaborator.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        username: stringProperty("GitHub username."),
        permission: { type: "string", enum: ["pull", "triage", "push", "maintain", "admin"] },
      },
      ["owner", "repo", "username"],
    ),
    execute: async (input: CollaboratorInput, { github, signal }): Promise<GitHubRepositoryCollaborator | undefined> => {
      const response = await github.rest.request<GitHubRepositoryCollaborator>({
        method: "PUT",
        path: `${repositoryPath(input)}/collaborators/${encodeURIComponent(input.username)}`,
        body: input.permission === undefined ? {} : { permission: input.permission },
        signal,
      });
      return response.data as GitHubRepositoryCollaborator | undefined;
    },
  },
  {
    name: "github_repository_remove_collaborator",
    domain: "repository",
    action: "remove-collaborator",
    description: "Remove a collaborator from a repository.",
    access: "destructive",
    inputSchema: objectInput(
      { ...ownerRepoProperties, username: stringProperty("GitHub username.") },
      ["owner", "repo", "username"],
    ),
    execute: async (input: CollaboratorInput, { github, signal }): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/collaborators/${encodeURIComponent(input.username)}`,
        signal,
      });
    },
  },
  {
    name: "github_repository_list_deploy_keys",
    domain: "repository",
    action: "list-deploy-keys",
    description: "List SSH deploy keys installed on a repository.",
    access: "read",
    inputSchema: repositoryIdentitySchema,
    execute: async (input: RepositoryIdentity, { github, signal }): Promise<readonly GitHubApiRecord[]> => {
      return paginateRepositoryCollection<GitHubRepositoryDeployKey>(
        github,
        `${repositoryPath(input)}/keys`,
        undefined,
        signal,
      );
    },
  },
  {
    name: "github_repository_add_deploy_key",
    domain: "repository",
    action: "add-deploy-key",
    description: "Add an SSH deploy key to a repository.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        title: stringProperty("Deploy key title."),
        key: stringProperty("Public SSH key."),
        read_only: { type: "boolean", description: "Whether the key is read-only." },
      },
      ["owner", "repo", "title", "key"],
    ),
    execute: async (input: DeployKeyCreateInput, { github, signal }): Promise<GitHubRepositoryDeployKey> => {
      const response = await github.rest.request<GitHubRepositoryDeployKey>({
        method: "POST",
        path: `${repositoryPath(input)}/keys`,
        body: {
          title: input.title,
          key: input.key,
          ...(input.read_only === undefined ? {} : { read_only: input.read_only }),
        },
        signal,
      });
      return response.data as GitHubRepositoryDeployKey;
    },
  },
  {
    name: "github_repository_delete_deploy_key",
    domain: "repository",
    action: "delete-deploy-key",
    description: "Delete an SSH deploy key from a repository.",
    access: "destructive",
    inputSchema: objectInput(
      { ...ownerRepoProperties, keyId: integerProperty("Deploy key ID.") },
      ["owner", "repo", "keyId"],
    ),
    execute: async (input: DeployKeyDeleteInput, { github, signal }): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/keys/${input.keyId}`,
        signal,
      });
    },
  },
  {
    name: "github_repository_list_autolinks",
    domain: "repository",
    action: "list-autolinks",
    description: "List repository autolinks.",
    access: "read",
    inputSchema: repositoryIdentitySchema,
    execute: async (input: RepositoryIdentity, { github, signal }): Promise<readonly GitHubApiRecord[]> => {
      return paginateRepositoryCollection<GitHubRepositoryAutolink>(
        github,
        `${repositoryPath(input)}/autolinks`,
        undefined,
        signal,
      );
    },
  },
  {
    name: "github_repository_create_autolink",
    domain: "repository",
    action: "create-autolink",
    description: "Create an autolink reference for external issue or ticket IDs.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        key_prefix: stringProperty("Text prefix that identifies an external reference."),
        url_template: stringProperty("URL template containing the reference placeholder."),
        is_alphanumeric: { type: "boolean", description: "Whether the reference suffix is alphanumeric." },
      },
      ["owner", "repo", "key_prefix", "url_template"],
    ),
    execute: async (input: AutolinkCreateInput, { github, signal }): Promise<GitHubRepositoryAutolink> => {
      const response = await github.rest.request<GitHubRepositoryAutolink>({
        method: "POST",
        path: `${repositoryPath(input)}/autolinks`,
        body: {
          key_prefix: input.key_prefix,
          url_template: input.url_template,
          ...(input.is_alphanumeric === undefined ? {} : { is_alphanumeric: input.is_alphanumeric }),
        },
        signal,
      });
      return response.data as GitHubRepositoryAutolink;
    },
  },
  {
    name: "github_repository_delete_autolink",
    domain: "repository",
    action: "delete-autolink",
    description: "Delete a repository autolink reference.",
    access: "destructive",
    inputSchema: objectInput(
      { ...ownerRepoProperties, autolinkId: integerProperty("Autolink ID.") },
      ["owner", "repo", "autolinkId"],
    ),
    execute: async (input: AutolinkDeleteInput, { github, signal }): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/autolinks/${input.autolinkId}`,
        signal,
      });
    },
  },
  {
    name: "github_repository_get_languages",
    domain: "repository",
    action: "get-languages",
    description: "Get the bytes of code written in each language in a repository.",
    access: "read",
    inputSchema: repositoryIdentitySchema,
    execute: async (
      input: RepositoryIdentity,
      { github, signal },
    ): Promise<Readonly<Record<string, number>>> => {
      const response = await github.rest.request<Readonly<Record<string, number>>>({
        path: `${repositoryPath(input)}/languages`,
        signal,
      });
      return response.data ?? {};
    },
  },
  {
    name: "github_repository_list_contributors",
    domain: "repository",
    action: "list-contributors",
    description: "List repository contributors, optionally including anonymous contributors.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        anon: stringProperty("Set to 1 to include anonymous contributors."),
        ...paginationProperties,
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: RepositoryContributorListInput,
      { github, signal },
    ): Promise<readonly GitHubApiRecord[]> => {
      return paginateRepositoryCollection<GitHubRepositoryContributor>(
        github,
        `${repositoryPath(input)}/contributors`,
        {
          ...(input.anon === undefined ? {} : { anon: input.anon }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      );
    },
  },
  {
    name: "github_repository_get_branch_protection",
    domain: "repository",
    action: "get-branch-protection",
    description: "Get branch protection settings for a branch.",
    access: "read",
    inputSchema: objectInput(
      { ...ownerRepoProperties, branch: stringProperty("Protected branch name.") },
      ["owner", "repo", "branch"],
    ),
    execute: async (
      input: BranchIdentity,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const response = await github.rest.request<GitHubApiRecord>({
        path: `${repositoryPath(input)}/branches/${encodeRepositoryPath(input.branch)}/protection`,
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_repository_update_branch_protection",
    domain: "repository",
    action: "update-branch-protection",
    description: "Replace branch protection settings with the provided GitHub branch-protection payload.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        branch: stringProperty("Protected branch name."),
        protection: {
          type: "object",
          description: "GitHub branch protection request body, including status checks, reviews, restrictions and enforcement flags.",
          additionalProperties: true,
        },
      },
      ["owner", "repo", "branch", "protection"],
    ),
    execute: async (
      input: BranchProtectionInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const response = await github.rest.request<GitHubApiRecord>({
        method: "PUT",
        path: `${repositoryPath(input)}/branches/${encodeRepositoryPath(input.branch)}/protection`,
        body: input.protection,
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_repository_delete_branch_protection",
    domain: "repository",
    action: "delete-branch-protection",
    description: "Remove all branch protection settings from a branch.",
    access: "destructive",
    inputSchema: objectInput(
      { ...ownerRepoProperties, branch: stringProperty("Protected branch name.") },
      ["owner", "repo", "branch"],
    ),
    execute: async (
      input: BranchIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/branches/${encodeRepositoryPath(input.branch)}/protection`,
        signal,
      });
    },
  },
  {
    name: "github_repository_are_vulnerability_alerts_enabled",
    domain: "repository",
    action: "are-vulnerability-alerts-enabled",
    description: "Check whether repository vulnerability alerts are enabled.",
    access: "read",
    inputSchema: repositoryIdentitySchema,
    execute: async (
      input: RepositorySecurityInput,
      { github, signal },
    ): Promise<boolean> => {
      try {
        await github.rest.request({
          path: `${repositoryPath(input)}/vulnerability-alerts`,
          signal,
        });
        return true;
      } catch (error) {
        if (error instanceof GitHubHttpError && error.status === 404) return false;
        throw error;
      }
    },
  },
  {
    name: "github_repository_enable_vulnerability_alerts",
    domain: "repository",
    action: "enable-vulnerability-alerts",
    description: "Enable vulnerability alerts and the dependency graph for a repository.",
    access: "write",
    inputSchema: repositoryIdentitySchema,
    execute: async (
      input: RepositorySecurityInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "PUT",
        path: `${repositoryPath(input)}/vulnerability-alerts`,
        signal,
      });
    },
  },
  {
    name: "github_repository_disable_vulnerability_alerts",
    domain: "repository",
    action: "disable-vulnerability-alerts",
    description: "Disable vulnerability alerts and the dependency graph for a repository.",
    access: "destructive",
    inputSchema: repositoryIdentitySchema,
    execute: async (
      input: RepositorySecurityInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/vulnerability-alerts`,
        signal,
      });
    },
  },
  {
    name: "github_repository_are_automated_security_fixes_enabled",
    domain: "repository",
    action: "are-automated-security-fixes-enabled",
    description: "Check whether Dependabot security updates are enabled for a repository.",
    access: "read",
    inputSchema: repositoryIdentitySchema,
    execute: async (
      input: RepositorySecurityInput,
      { github, signal },
    ): Promise<boolean> => {
      try {
        const response = await github.rest.request<{ enabled?: boolean }>({
          path: `${repositoryPath(input)}/automated-security-fixes`,
          signal,
        });
        return response.data?.enabled ?? true;
      } catch (error) {
        if (error instanceof GitHubHttpError && error.status === 404) return false;
        throw error;
      }
    },
  },
  {
    name: "github_repository_enable_automated_security_fixes",
    domain: "repository",
    action: "enable-automated-security-fixes",
    description: "Enable Dependabot security updates for a repository.",
    access: "write",
    inputSchema: repositoryIdentitySchema,
    execute: async (
      input: RepositorySecurityInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "PUT",
        path: `${repositoryPath(input)}/automated-security-fixes`,
        signal,
      });
    },
  },
  {
    name: "github_repository_disable_automated_security_fixes",
    domain: "repository",
    action: "disable-automated-security-fixes",
    description: "Disable Dependabot security updates for a repository.",
    access: "destructive",
    inputSchema: repositoryIdentitySchema,
    execute: async (
      input: RepositorySecurityInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/automated-security-fixes`,
        signal,
      });
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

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
    search: (input, signal) =>
      invoke("github_repository_search", input, signal),
    rename: (input, signal) =>
      invoke("github_repository_rename", input, signal),
    archive: (input, signal) =>
      invoke("github_repository_archive", input, signal),
    unarchive: (input, signal) =>
      invoke("github_repository_unarchive", input, signal),
    syncFork: (input, signal) =>
      invoke("github_repository_sync_fork", input, signal),
    listTags: (input, signal) =>
      invoke("github_repository_list_tags", input, signal),
    listCommits: (input, signal) =>
      invoke("github_repository_list_commits", input, signal),
    getCommit: (input, signal) =>
      invoke("github_repository_get_commit", input, signal),
    createRef: (input, signal) =>
      invoke("github_repository_create_ref", input, signal),
    updateRef: (input, signal) =>
      invoke("github_repository_update_ref", input, signal),
    deleteRef: (input, signal) =>
      invoke("github_repository_delete_ref", input, signal),
    listCollaborators: (input, signal) =>
      invoke("github_repository_list_collaborators", input, signal),
    addCollaborator: (input, signal) =>
      invoke("github_repository_add_collaborator", input, signal),
    removeCollaborator: (input, signal) =>
      invoke("github_repository_remove_collaborator", input, signal),
    listDeployKeys: (input, signal) =>
      invoke("github_repository_list_deploy_keys", input, signal),
    addDeployKey: (input, signal) =>
      invoke("github_repository_add_deploy_key", input, signal),
    deleteDeployKey: (input, signal) =>
      invoke("github_repository_delete_deploy_key", input, signal),
    listAutolinks: (input, signal) =>
      invoke("github_repository_list_autolinks", input, signal),
    createAutolink: (input, signal) =>
      invoke("github_repository_create_autolink", input, signal),
    deleteAutolink: (input, signal) =>
      invoke("github_repository_delete_autolink", input, signal),
    getLanguages: (input, signal) =>
      invoke("github_repository_get_languages", input, signal),
    listContributors: (input, signal) =>
      invoke("github_repository_list_contributors", input, signal),
    getBranchProtection: (input, signal) =>
      invoke("github_repository_get_branch_protection", input, signal),
    updateBranchProtection: (input, signal) =>
      invoke("github_repository_update_branch_protection", input, signal),
    deleteBranchProtection: (input, signal) =>
      invoke("github_repository_delete_branch_protection", input, signal),
    areVulnerabilityAlertsEnabled: (input, signal) =>
      invoke("github_repository_are_vulnerability_alerts_enabled", input, signal),
    enableVulnerabilityAlerts: (input, signal) =>
      invoke("github_repository_enable_vulnerability_alerts", input, signal),
    disableVulnerabilityAlerts: (input, signal) =>
      invoke("github_repository_disable_vulnerability_alerts", input, signal),
    areAutomatedSecurityFixesEnabled: (input, signal) =>
      invoke("github_repository_are_automated_security_fixes_enabled", input, signal),
    enableAutomatedSecurityFixes: (input, signal) =>
      invoke("github_repository_enable_automated_security_fixes", input, signal),
    disableAutomatedSecurityFixes: (input, signal) =>
      invoke("github_repository_disable_automated_security_fixes", input, signal),
  };
}
