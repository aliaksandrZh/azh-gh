import { GitHubHttpError } from "../../client/github-errors.ts";
import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubApiRecord,
  GitHubGist,
  GitHubGistComment,
} from "../github-domain-types.ts";

type GistIdentity = { readonly gistId: string };

type GistCreateInput = {
  readonly description?: string;
  readonly public?: boolean;
  readonly files: Readonly<Record<string, { readonly content: string }>>;
};

type GistUpdateInput = GistIdentity & {
  readonly description?: string;
  readonly files?: Readonly<Record<string, { readonly content?: string | null }>>;
};

type GistListInput = {
  readonly since?: string;
  readonly per_page?: number;
  readonly page?: number;
};

type GistCommentListInput = GistIdentity & {
  readonly per_page?: number;
  readonly page?: number;
};

type GistCommentIdentity = GistIdentity & {
  readonly commentId: number;
};

type GistCommentCreateInput = GistIdentity & {
  readonly body: string;
};

type GistCommentUpdateInput = GistCommentIdentity & {
  readonly body: string;
};

type GistUserListInput = {
  readonly username: string;
  readonly since?: string;
  readonly per_page?: number;
  readonly page?: number;
};

type GistForkListInput = GistIdentity & {
  readonly per_page?: number;
  readonly page?: number;
};

type GistCommitListInput = GistForkListInput;

type GistRevisionInput = GistIdentity & {
  readonly sha: string;
};

export interface GitHubGistsApi {
  list(input?: GistListInput, signal?: AbortSignal): Promise<readonly GitHubGist[]>;
  get(input: GistIdentity, signal?: AbortSignal): Promise<GitHubGist>;
  create(input: GistCreateInput, signal?: AbortSignal): Promise<GitHubGist>;
  update(input: GistUpdateInput, signal?: AbortSignal): Promise<GitHubGist>;
  delete(input: GistIdentity, signal?: AbortSignal): Promise<void>;
  listComments(input: GistCommentListInput, signal?: AbortSignal): Promise<readonly GitHubGistComment[]>;
  getComment(input: GistCommentIdentity, signal?: AbortSignal): Promise<GitHubGistComment>;
  createComment(input: GistCommentCreateInput, signal?: AbortSignal): Promise<GitHubGistComment>;
  updateComment(input: GistCommentUpdateInput, signal?: AbortSignal): Promise<GitHubGistComment>;
  deleteComment(input: GistCommentIdentity, signal?: AbortSignal): Promise<void>;
  listPublic(input?: GistListInput, signal?: AbortSignal): Promise<readonly GitHubGist[]>;
  listStarred(input?: GistListInput, signal?: AbortSignal): Promise<readonly GitHubGist[]>;
  listForUser(input: GistUserListInput, signal?: AbortSignal): Promise<readonly GitHubGist[]>;
  listForks(input: GistForkListInput, signal?: AbortSignal): Promise<readonly GitHubGist[]>;
  fork(input: GistIdentity, signal?: AbortSignal): Promise<GitHubGist>;
  listCommits(input: GistCommitListInput, signal?: AbortSignal): Promise<readonly GitHubApiRecord[]>;
  getRevision(input: GistRevisionInput, signal?: AbortSignal): Promise<GitHubGist>;
  isStarred(input: GistIdentity, signal?: AbortSignal): Promise<boolean>;
  star(input: GistIdentity, signal?: AbortSignal): Promise<void>;
  unstar(input: GistIdentity, signal?: AbortSignal): Promise<void>;
}

const gistIdentitySchema = objectInput(
  { gistId: stringProperty("Gist ID.") },
  ["gistId"],
);

const gistOperations = [
  {
    name: "github_gist_list",
    domain: "gist",
    action: "list",
    description: "List gists visible to the authenticated user.",
    access: "read",
    inputSchema: objectInput(
      {
        since: stringProperty("Only return gists updated after this ISO 8601 timestamp."),
        per_page: integerProperty("Number of gists per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      [],
    ),
    execute: async (
      input: GistListInput,
      { github, signal },
    ): Promise<readonly GitHubGist[]> => {
      const response = await github.rest.request<readonly GitHubGist[]>({
        path: "/gists",
        query: {
          ...(input.since === undefined ? {} : { since: input.since }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_gist_get",
    domain: "gist",
    action: "get",
    description: "Get a gist and its file metadata/content.",
    access: "read",
    inputSchema: gistIdentitySchema,
    execute: async (
      input: GistIdentity,
      { github, signal },
    ): Promise<GitHubGist> => {
      const response = await github.rest.request<GitHubGist>({
        path: `/gists/${encodeURIComponent(input.gistId)}`,
        signal,
      });
      return response.data as GitHubGist;
    },
  },
  {
    name: "github_gist_create",
    domain: "gist",
    action: "create",
    description: "Create a gist with one or more files.",
    access: "write",
    inputSchema: objectInput(
      {
        description: stringProperty("Gist description.", 0),
        public: { type: "boolean", description: "Whether the gist is public." },
        files: {
          type: "object",
          description: "Map of filename to content object.",
        },
      },
      ["files"],
    ),
    execute: async (
      input: GistCreateInput,
      { github, signal },
    ): Promise<GitHubGist> => {
      if (Object.keys(input.files).length === 0) {
        throw new Error("A gist must contain at least one file");
      }
      const response = await github.rest.request<GitHubGist>({
        method: "POST",
        path: "/gists",
        body: {
          files: input.files,
          ...(input.description === undefined ? {} : { description: input.description }),
          ...(input.public === undefined ? {} : { public: input.public }),
        },
        signal,
      });
      return response.data as GitHubGist;
    },
  },
  {
    name: "github_gist_update",
    domain: "gist",
    action: "update",
    description: "Update a gist description or add, update, and delete files.",
    access: "write",
    inputSchema: objectInput(
      {
        gistId: stringProperty("Gist ID."),
        description: stringProperty("Replacement gist description.", 0),
        files: {
          type: "object",
          description: "Filename map. Set content to null to delete a file.",
        },
      },
      ["gistId"],
    ),
    execute: async (
      input: GistUpdateInput,
      { github, signal },
    ): Promise<GitHubGist> => {
      if (input.description === undefined && input.files === undefined) {
        throw new Error("At least one gist field must be provided for update");
      }
      const response = await github.rest.request<GitHubGist>({
        method: "PATCH",
        path: `/gists/${encodeURIComponent(input.gistId)}`,
        body: {
          ...(input.description === undefined ? {} : { description: input.description }),
          ...(input.files === undefined ? {} : { files: input.files }),
        },
        signal,
      });
      return response.data as GitHubGist;
    },
  },
  {
    name: "github_gist_delete",
    domain: "gist",
    action: "delete",
    description: "Permanently delete a gist.",
    access: "destructive",
    inputSchema: gistIdentitySchema,
    execute: async (
      input: GistIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `/gists/${encodeURIComponent(input.gistId)}`,
        signal,
      });
    },
  },
  {
    name: "github_gist_list_comments",
    domain: "gist",
    action: "list-comments",
    description: "List comments on a gist with pagination.",
    access: "read",
    inputSchema: objectInput(
      {
        gistId: stringProperty("Gist ID."),
        per_page: integerProperty("Number of comments per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["gistId"],
    ),
    execute: async (
      input: GistCommentListInput,
      { github, signal },
    ): Promise<readonly GitHubGistComment[]> => {
      const response = await github.rest.request<readonly GitHubGistComment[]>({
        path: `/gists/${encodeURIComponent(input.gistId)}/comments`,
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
    name: "github_gist_get_comment",
    domain: "gist",
    action: "get-comment",
    description: "Get a comment on a gist.",
    access: "read",
    inputSchema: objectInput(
      {
        gistId: stringProperty("Gist ID."),
        commentId: integerProperty("Gist comment ID."),
      },
      ["gistId", "commentId"],
    ),
    execute: async (
      input: GistCommentIdentity,
      { github, signal },
    ): Promise<GitHubGistComment> => {
      const response = await github.rest.request<GitHubGistComment>({
        path: `/gists/${encodeURIComponent(input.gistId)}/comments/${input.commentId}`,
        signal,
      });
      return response.data as GitHubGistComment;
    },
  },
  {
    name: "github_gist_create_comment",
    domain: "gist",
    action: "create-comment",
    description: "Create a comment on a gist.",
    access: "write",
    inputSchema: objectInput(
      {
        gistId: stringProperty("Gist ID."),
        body: stringProperty("Comment text."),
      },
      ["gistId", "body"],
    ),
    execute: async (
      input: GistCommentCreateInput,
      { github, signal },
    ): Promise<GitHubGistComment> => {
      const response = await github.rest.request<GitHubGistComment>({
        method: "POST",
        path: `/gists/${encodeURIComponent(input.gistId)}/comments`,
        body: { body: input.body },
        signal,
      });
      return response.data as GitHubGistComment;
    },
  },
  {
    name: "github_gist_update_comment",
    domain: "gist",
    action: "update-comment",
    description: "Update a comment on a gist.",
    access: "write",
    inputSchema: objectInput(
      {
        gistId: stringProperty("Gist ID."),
        commentId: integerProperty("Gist comment ID."),
        body: stringProperty("Replacement comment text."),
      },
      ["gistId", "commentId", "body"],
    ),
    execute: async (
      input: GistCommentUpdateInput,
      { github, signal },
    ): Promise<GitHubGistComment> => {
      const response = await github.rest.request<GitHubGistComment>({
        method: "PATCH",
        path: `/gists/${encodeURIComponent(input.gistId)}/comments/${input.commentId}`,
        body: { body: input.body },
        signal,
      });
      return response.data as GitHubGistComment;
    },
  },
  {
    name: "github_gist_delete_comment",
    domain: "gist",
    action: "delete-comment",
    description: "Delete a comment from a gist.",
    access: "destructive",
    inputSchema: objectInput(
      {
        gistId: stringProperty("Gist ID."),
        commentId: integerProperty("Gist comment ID."),
      },
      ["gistId", "commentId"],
    ),
    execute: async (
      input: GistCommentIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `/gists/${encodeURIComponent(input.gistId)}/comments/${input.commentId}`,
        signal,
      });
    },
  },
  {
    name: "github_gist_list_public",
    domain: "gist",
    action: "list-public",
    description: "List public gists by most recently updated.",
    access: "read",
    inputSchema: objectInput(
      {
        since: stringProperty("Only return gists updated after this ISO 8601 timestamp."),
        per_page: integerProperty("Number of gists per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      [],
    ),
    execute: async (
      input: GistListInput,
      { github, signal },
    ): Promise<readonly GitHubGist[]> => {
      const response = await github.rest.request<readonly GitHubGist[]>({
        path: "/gists/public",
        query: {
          ...(input.since === undefined ? {} : { since: input.since }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_gist_list_starred",
    domain: "gist",
    action: "list-starred",
    description: "List gists starred by the authenticated user.",
    access: "read",
    inputSchema: objectInput(
      {
        since: stringProperty("Only return gists updated after this ISO 8601 timestamp."),
        per_page: integerProperty("Number of gists per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      [],
    ),
    execute: async (
      input: GistListInput,
      { github, signal },
    ): Promise<readonly GitHubGist[]> => {
      const response = await github.rest.request<readonly GitHubGist[]>({
        path: "/gists/starred",
        query: {
          ...(input.since === undefined ? {} : { since: input.since }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_gist_list_for_user",
    domain: "gist",
    action: "list-for-user",
    description: "List public gists created by a user.",
    access: "read",
    inputSchema: objectInput(
      {
        username: stringProperty("GitHub username."),
        since: stringProperty("Only return gists updated after this ISO 8601 timestamp."),
        per_page: integerProperty("Number of gists per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["username"],
    ),
    execute: async (
      input: GistUserListInput,
      { github, signal },
    ): Promise<readonly GitHubGist[]> => {
      const response = await github.rest.request<readonly GitHubGist[]>({
        path: `/users/${encodeURIComponent(input.username)}/gists`,
        query: {
          ...(input.since === undefined ? {} : { since: input.since }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_gist_list_forks",
    domain: "gist",
    action: "list-forks",
    description: "List forks of a gist.",
    access: "read",
    inputSchema: objectInput(
      {
        gistId: stringProperty("Gist ID."),
        per_page: integerProperty("Number of forks per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["gistId"],
    ),
    execute: async (
      input: GistForkListInput,
      { github, signal },
    ): Promise<readonly GitHubGist[]> => {
      const response = await github.rest.request<readonly GitHubGist[]>({
        path: `/gists/${encodeURIComponent(input.gistId)}/forks`,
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
    name: "github_gist_fork",
    domain: "gist",
    action: "fork",
    description: "Fork a gist for the authenticated user.",
    access: "write",
    inputSchema: gistIdentitySchema,
    execute: async (
      input: GistIdentity,
      { github, signal },
    ): Promise<GitHubGist> => {
      const response = await github.rest.request<GitHubGist>({
        method: "POST",
        path: `/gists/${encodeURIComponent(input.gistId)}/forks`,
        signal,
      });
      return response.data as GitHubGist;
    },
  },
  {
    name: "github_gist_list_commits",
    domain: "gist",
    action: "list-commits",
    description: "List commits in a gist's revision history.",
    access: "read",
    inputSchema: objectInput(
      {
        gistId: stringProperty("Gist ID."),
        per_page: integerProperty("Number of commits per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["gistId"],
    ),
    execute: async (
      input: GistCommitListInput,
      { github, signal },
    ): Promise<readonly GitHubApiRecord[]> => {
      const response = await github.rest.request<readonly GitHubApiRecord[]>({
        path: `/gists/${encodeURIComponent(input.gistId)}/commits`,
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
    name: "github_gist_get_revision",
    domain: "gist",
    action: "get-revision",
    description: "Get a gist at a specific commit revision.",
    access: "read",
    inputSchema: objectInput(
      {
        gistId: stringProperty("Gist ID."),
        sha: stringProperty("Gist revision commit SHA."),
      },
      ["gistId", "sha"],
    ),
    execute: async (
      input: GistRevisionInput,
      { github, signal },
    ): Promise<GitHubGist> => {
      const response = await github.rest.request<GitHubGist>({
        path: `/gists/${encodeURIComponent(input.gistId)}/${encodeURIComponent(input.sha)}`,
        signal,
      });
      return response.data as GitHubGist;
    },
  },
  {
    name: "github_gist_is_starred",
    domain: "gist",
    action: "is-starred",
    description: "Check whether the authenticated user has starred a gist.",
    access: "read",
    inputSchema: gistIdentitySchema,
    execute: async (
      input: GistIdentity,
      { github, signal },
    ): Promise<boolean> => {
      try {
        await github.rest.request({
          path: `/gists/${encodeURIComponent(input.gistId)}/star`,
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
    name: "github_gist_star",
    domain: "gist",
    action: "star",
    description: "Star a gist for the authenticated user.",
    access: "write",
    inputSchema: gistIdentitySchema,
    execute: async (
      input: GistIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "PUT",
        path: `/gists/${encodeURIComponent(input.gistId)}/star`,
        signal,
      });
    },
  },
  {
    name: "github_gist_unstar",
    domain: "gist",
    action: "unstar",
    description: "Remove the authenticated user's star from a gist.",
    access: "write",
    inputSchema: gistIdentitySchema,
    execute: async (
      input: GistIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `/gists/${encodeURIComponent(input.gistId)}/star`,
        signal,
      });
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerGistOperations(
  registry: GitHubOperationRegistry,
): GitHubGistsApi {
  registry.registerMany(gistOperations);
  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown> = {},
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    list: (input = {}, signal) =>
      invoke("github_gist_list", input, signal),
    get: (input, signal) =>
      invoke("github_gist_get", input, signal),
    create: (input, signal) =>
      invoke("github_gist_create", input, signal),
    update: (input, signal) =>
      invoke("github_gist_update", input, signal),
    delete: (input, signal) =>
      invoke("github_gist_delete", input, signal),
    listComments: (input, signal) =>
      invoke("github_gist_list_comments", input, signal),
    getComment: (input, signal) =>
      invoke("github_gist_get_comment", input, signal),
    createComment: (input, signal) =>
      invoke("github_gist_create_comment", input, signal),
    updateComment: (input, signal) =>
      invoke("github_gist_update_comment", input, signal),
    deleteComment: (input, signal) =>
      invoke("github_gist_delete_comment", input, signal),
    listPublic: (input = {}, signal) =>
      invoke("github_gist_list_public", input, signal),
    listStarred: (input = {}, signal) =>
      invoke("github_gist_list_starred", input, signal),
    listForUser: (input, signal) =>
      invoke("github_gist_list_for_user", input, signal),
    listForks: (input, signal) =>
      invoke("github_gist_list_forks", input, signal),
    fork: (input, signal) =>
      invoke("github_gist_fork", input, signal),
    listCommits: (input, signal) =>
      invoke("github_gist_list_commits", input, signal),
    getRevision: (input, signal) =>
      invoke("github_gist_get_revision", input, signal),
    isStarred: (input, signal) =>
      invoke("github_gist_is_starred", input, signal),
    star: (input, signal) =>
      invoke("github_gist_star", input, signal),
    unstar: (input, signal) =>
      invoke("github_gist_unstar", input, signal),
  };
}
