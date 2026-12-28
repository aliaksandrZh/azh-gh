import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubGpgKey,
  GitHubSshKey,
} from "../github-domain-types.ts";

type SshKeyIdentity = { readonly keyId: number };
type GpgKeyIdentity = { readonly keyId: number };
type SshKeyCreateInput = { readonly title: string; readonly key: string };
type GpgKeyCreateInput = { readonly armoredPublicKey: string };

export interface GitHubSshKeysApi {
  list(signal?: AbortSignal): Promise<readonly GitHubSshKey[]>;
  add(input: SshKeyCreateInput, signal?: AbortSignal): Promise<GitHubSshKey>;
  delete(input: SshKeyIdentity, signal?: AbortSignal): Promise<void>;
}

export interface GitHubGpgKeysApi {
  list(signal?: AbortSignal): Promise<readonly GitHubGpgKey[]>;
  add(input: GpgKeyCreateInput, signal?: AbortSignal): Promise<GitHubGpgKey>;
  delete(input: GpgKeyIdentity, signal?: AbortSignal): Promise<void>;
}

const keyOperations = [
  {
    name: "github_ssh_key_list",
    domain: "ssh-key",
    action: "list",
    description: "List SSH public keys associated with the authenticated user.",
    access: "read",
    inputSchema: objectInput({}, []),
    execute: async (
      _input: Record<string, never>,
      { github, signal },
    ): Promise<readonly GitHubSshKey[]> => {
      const response = await github.rest.request<readonly GitHubSshKey[]>({
        path: "/user/keys",
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_ssh_key_add",
    domain: "ssh-key",
    action: "add",
    description: "Add an SSH public key to the authenticated user account.",
    access: "write",
    inputSchema: objectInput(
      {
        title: stringProperty("Human-readable key title."),
        key: stringProperty("SSH public key in authorized_keys format."),
      },
      ["title", "key"],
    ),
    execute: async (
      input: SshKeyCreateInput,
      { github, signal },
    ): Promise<GitHubSshKey> => {
      const response = await github.rest.request<GitHubSshKey>({
        method: "POST",
        path: "/user/keys",
        body: { title: input.title, key: input.key },
        signal,
      });
      return response.data as GitHubSshKey;
    },
  },
  {
    name: "github_ssh_key_delete",
    domain: "ssh-key",
    action: "delete",
    description: "Delete an SSH public key from the authenticated user account.",
    access: "destructive",
    inputSchema: objectInput(
      { keyId: integerProperty("SSH key database ID.") },
      ["keyId"],
    ),
    execute: async (
      input: SshKeyIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `/user/keys/${input.keyId}`,
        signal,
      });
    },
  },
  {
    name: "github_gpg_key_list",
    domain: "gpg-key",
    action: "list",
    description: "List GPG public keys associated with the authenticated user.",
    access: "read",
    inputSchema: objectInput({}, []),
    execute: async (
      _input: Record<string, never>,
      { github, signal },
    ): Promise<readonly GitHubGpgKey[]> => {
      const response = await github.rest.request<readonly GitHubGpgKey[]>({
        path: "/user/gpg_keys",
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_gpg_key_add",
    domain: "gpg-key",
    action: "add",
    description: "Add an armored GPG public key to the authenticated user account.",
    access: "write",
    inputSchema: objectInput(
      { armoredPublicKey: stringProperty("ASCII-armored GPG public key.") },
      ["armoredPublicKey"],
    ),
    execute: async (
      input: GpgKeyCreateInput,
      { github, signal },
    ): Promise<GitHubGpgKey> => {
      const response = await github.rest.request<GitHubGpgKey>({
        method: "POST",
        path: "/user/gpg_keys",
        body: { armored_public_key: input.armoredPublicKey },
        signal,
      });
      return response.data as GitHubGpgKey;
    },
  },
  {
    name: "github_gpg_key_delete",
    domain: "gpg-key",
    action: "delete",
    description: "Delete a GPG public key from the authenticated user account.",
    access: "destructive",
    inputSchema: objectInput(
      { keyId: integerProperty("GPG key database ID.") },
      ["keyId"],
    ),
    execute: async (
      input: GpgKeyIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `/user/gpg_keys/${input.keyId}`,
        signal,
      });
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerKeyOperations(
  registry: GitHubOperationRegistry,
): {
  readonly sshKeys: GitHubSshKeysApi;
  readonly gpgKeys: GitHubGpgKeysApi;
} {
  registry.registerMany(keyOperations);
  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown> = {},
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    sshKeys: {
      list: signal => invoke("github_ssh_key_list", {}, signal),
      add: (input, signal) => invoke("github_ssh_key_add", input, signal),
      delete: (input, signal) => invoke("github_ssh_key_delete", input, signal),
    },
    gpgKeys: {
      list: signal => invoke("github_gpg_key_list", {}, signal),
      add: (input, signal) => invoke("github_gpg_key_add", input, signal),
      delete: (input, signal) => invoke("github_gpg_key_delete", input, signal),
    },
  };
}
