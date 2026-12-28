import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import { objectInput, stringProperty } from "../input-schema.ts";
import type { GitHubUser, GitHubUserEmail } from "../github-domain-types.ts";

type UserIdentity = { readonly username: string };

export interface GitHubUsersApi {
  getCurrent(signal?: AbortSignal): Promise<GitHubUser>;
  get(input: UserIdentity, signal?: AbortSignal): Promise<GitHubUser>;
  listEmails(signal?: AbortSignal): Promise<readonly GitHubUserEmail[]>;
  listPublicEmails(signal?: AbortSignal): Promise<readonly GitHubUserEmail[]>;
  addEmails(input: { readonly emails: readonly string[] }, signal?: AbortSignal): Promise<readonly GitHubUserEmail[]>;
  deleteEmails(input: { readonly emails: readonly string[] }, signal?: AbortSignal): Promise<void>;
  setEmailVisibility(input: { readonly visibility: "public" | "private" }, signal?: AbortSignal): Promise<readonly GitHubUserEmail[]>;
}

const emailArraySchema = {
  type: "array" as const,
  minItems: 1,
  items: { type: "string" as const, minLength: 3 },
};

const userOperations = [
  {
    name: "github_user_get_current",
    domain: "user",
    action: "get-current",
    description: "Get the authenticated user associated with this client credential.",
    access: "read",
    inputSchema: objectInput({}, []),
    execute: async (
      _input: Record<string, never>,
      { github, signal },
    ): Promise<GitHubUser> => {
      const response = await github.rest.request<GitHubUser>({
        path: "/user",
        signal,
      });
      return response.data as GitHubUser;
    },
  },
  {
    name: "github_user_get",
    domain: "user",
    action: "get",
    description: "Get a public GitHub user or organization profile by login.",
    access: "read",
    inputSchema: objectInput(
      { username: stringProperty("GitHub login.") },
      ["username"],
    ),
    execute: async (
      input: UserIdentity,
      { github, signal },
    ): Promise<GitHubUser> => {
      const response = await github.rest.request<GitHubUser>({
        path: `/users/${encodeURIComponent(input.username)}`,
        signal,
      });
      return response.data as GitHubUser;
    },
  },
  {
    name: "github_user_list_emails",
    domain: "user",
    action: "list-emails",
    description: "List all email addresses associated with the authenticated user, including private addresses when permitted.",
    access: "read",
    inputSchema: objectInput({}, []),
    execute: async (
      _input: Record<string, never>,
      { github, signal },
    ): Promise<readonly GitHubUserEmail[]> => {
      const result = await github.rest.paginate<readonly GitHubUserEmail[], GitHubUserEmail>(
        {
          path: "/user/emails",
          query: { per_page: 100 },
          signal,
        },
        { maxPages: 10, maxItems: 1_000 },
      );
      return result.items;
    },
  },
  {
    name: "github_user_list_public_emails",
    domain: "user",
    action: "list-public-emails",
    description: "List publicly visible email addresses for the authenticated user.",
    access: "read",
    inputSchema: objectInput({}, []),
    execute: async (
      _input: Record<string, never>,
      { github, signal },
    ): Promise<readonly GitHubUserEmail[]> => {
      const result = await github.rest.paginate<readonly GitHubUserEmail[], GitHubUserEmail>(
        {
          path: "/user/public_emails",
          query: { per_page: 100 },
          signal,
        },
        { maxPages: 10, maxItems: 1_000 },
      );
      return result.items;
    },
  },
  {
    name: "github_user_add_emails",
    domain: "user",
    action: "add-emails",
    description: "Add one or more email addresses to the authenticated user's account.",
    access: "write",
    inputSchema: objectInput({ emails: emailArraySchema }, ["emails"]),
    execute: async (
      input: { readonly emails: readonly string[] },
      { github, signal },
    ): Promise<readonly GitHubUserEmail[]> => {
      const response = await github.rest.request<readonly GitHubUserEmail[]>({
        method: "POST",
        path: "/user/emails",
        body: { emails: input.emails },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_user_delete_emails",
    domain: "user",
    action: "delete-emails",
    description: "Delete one or more email addresses from the authenticated user's account.",
    access: "destructive",
    inputSchema: objectInput({ emails: emailArraySchema }, ["emails"]),
    execute: async (
      input: { readonly emails: readonly string[] },
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: "/user/emails",
        body: { emails: input.emails },
        signal,
      });
    },
  },
  {
    name: "github_user_set_email_visibility",
    domain: "user",
    action: "set-email-visibility",
    description: "Set the public/private visibility of the authenticated user's primary email address.",
    access: "write",
    inputSchema: objectInput(
      {
        visibility: {
          type: "string",
          enum: ["public", "private"] as const,
        },
      },
      ["visibility"],
    ),
    execute: async (
      input: { readonly visibility: "public" | "private" },
      { github, signal },
    ): Promise<readonly GitHubUserEmail[]> => {
      const response = await github.rest.request<readonly GitHubUserEmail[]>({
        method: "PATCH",
        path: "/user/email/visibility",
        body: { visibility: input.visibility },
        signal,
      });
      return response.data ?? [];
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerUserOperations(
  registry: GitHubOperationRegistry,
): GitHubUsersApi {
  registry.registerMany(userOperations);
  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown> = {},
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    getCurrent: signal => invoke("github_user_get_current", {}, signal),
    get: (input, signal) => invoke("github_user_get", input, signal),
    listEmails: signal => invoke("github_user_list_emails", {}, signal),
    listPublicEmails: signal => invoke("github_user_list_public_emails", {}, signal),
    addEmails: (input, signal) => invoke("github_user_add_emails", input, signal),
    deleteEmails: (input, signal) => invoke("github_user_delete_emails", input, signal),
    setEmailVisibility: (input, signal) => invoke("github_user_set_email_visibility", input, signal),
  };
}
