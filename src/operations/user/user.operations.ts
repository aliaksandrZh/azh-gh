import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import { objectInput, stringProperty } from "../input-schema.ts";
import type { GitHubUser } from "../github-domain-types.ts";

type UserIdentity = { readonly username: string };

export interface GitHubUsersApi {
  getCurrent(signal?: AbortSignal): Promise<GitHubUser>;
  get(input: UserIdentity, signal?: AbortSignal): Promise<GitHubUser>;
}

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
  };
}
