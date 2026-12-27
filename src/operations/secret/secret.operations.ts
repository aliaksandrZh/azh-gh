import { GitHubConfigurationError } from "../../client/github-errors.ts";
import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubActionsSecret,
  GitHubActionsSecretList,
  GitHubActionsSecretPublicKey,
  GitHubActionsSecretRepositoryList,
} from "../github-domain-types.ts";

export type GitHubSecretTarget =
  | {
      readonly scope: "repository";
      readonly owner: string;
      readonly repo: string;
    }
  | {
      readonly scope: "organization";
      readonly organization: string;
    }
  | {
      readonly scope: "environment";
      readonly repositoryId: number;
      readonly environment: string;
    };

export type GitHubSecretSetInput =
  | (Extract<GitHubSecretTarget, { scope: "repository" }> & {
      readonly secretName: string;
      readonly value: string;
    })
  | (Extract<GitHubSecretTarget, { scope: "environment" }> & {
      readonly secretName: string;
      readonly value: string;
    })
  | (Extract<GitHubSecretTarget, { scope: "organization" }> & {
      readonly secretName: string;
      readonly value: string;
      readonly visibility: "all" | "private" | "selected";
      readonly selected_repository_ids?: readonly number[];
    });

type SecretIdentity = GitHubSecretTarget & {
  readonly secretName: string;
};

type SecretListInput = GitHubSecretTarget & {
  readonly per_page?: number;
  readonly page?: number;
};

type SecretTargetInput = {
  readonly scope: "repository" | "organization" | "environment";
  readonly owner?: string;
  readonly repo?: string;
  readonly organization?: string;
  readonly repositoryId?: number;
  readonly environment?: string;
};

type OrganizationSecretIdentity = {
  readonly scope: "organization";
  readonly organization: string;
  readonly secretName: string;
};

type OrganizationSecretListRepositoriesInput = OrganizationSecretIdentity & {
  readonly per_page?: number;
  readonly page?: number;
};

type OrganizationSecretSetRepositoriesInput = OrganizationSecretIdentity & {
  readonly repositoryIds: readonly number[];
};

type OrganizationSecretRepositoryInput = OrganizationSecretIdentity & {
  readonly repositoryId: number;
};

type SecretSetOperationInput = SecretTargetInput & {
  readonly secretName: string;
  readonly value: string;
  readonly visibility?: "all" | "private" | "selected";
  readonly selected_repository_ids?: readonly number[];
};

export interface GitHubSecretsApi {
  list(input: SecretListInput, signal?: AbortSignal): Promise<GitHubActionsSecretList>;
  get(input: SecretIdentity, signal?: AbortSignal): Promise<GitHubActionsSecret>;
  getPublicKey(input: GitHubSecretTarget, signal?: AbortSignal): Promise<GitHubActionsSecretPublicKey>;
  set(input: GitHubSecretSetInput, signal?: AbortSignal): Promise<void>;
  delete(input: SecretIdentity, signal?: AbortSignal): Promise<void>;
  listSelectedRepositories(
    input: OrganizationSecretListRepositoriesInput,
    signal?: AbortSignal,
  ): Promise<GitHubActionsSecretRepositoryList>;
  setSelectedRepositories(
    input: OrganizationSecretSetRepositoriesInput,
    signal?: AbortSignal,
  ): Promise<void>;
  addSelectedRepository(
    input: OrganizationSecretRepositoryInput,
    signal?: AbortSignal,
  ): Promise<void>;
  removeSelectedRepository(
    input: OrganizationSecretRepositoryInput,
    signal?: AbortSignal,
  ): Promise<void>;
}

function secretCollectionPath(input: SecretTargetInput): string {
  switch (input.scope) {
    case "repository": {
      if (
        typeof input.owner !== "string" ||
        input.owner === "" ||
        typeof input.repo !== "string" ||
        input.repo === "" ||
        input.organization !== undefined ||
        input.repositoryId !== undefined ||
        input.environment !== undefined
      ) {
        throw new GitHubConfigurationError(
          "Repository secret scope requires owner and repo and does not accept other scope fields",
        );
      }
      return `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/actions/secrets`;
    }
    case "organization": {
      if (
        typeof input.organization !== "string" ||
        input.organization === "" ||
        input.owner !== undefined ||
        input.repo !== undefined ||
        input.repositoryId !== undefined ||
        input.environment !== undefined
      ) {
        throw new GitHubConfigurationError(
          "Organization secret scope requires organization and does not accept repository or environment fields",
        );
      }
      return `/orgs/${encodeURIComponent(input.organization)}/actions/secrets`;
    }
    case "environment": {
      if (
        !Number.isInteger(input.repositoryId) ||
        (input.repositoryId ?? 0) <= 0 ||
        typeof input.environment !== "string" ||
        input.environment === "" ||
        input.owner !== undefined ||
        input.repo !== undefined ||
        input.organization !== undefined
      ) {
        throw new GitHubConfigurationError(
          "Environment secret scope requires a positive repositoryId and environment name",
        );
      }
      return `/repositories/${input.repositoryId}/environments/${encodeURIComponent(input.environment)}/secrets`;
    }
  }
}

function organizationSecretRepositoriesPath(input: OrganizationSecretIdentity): string {
  if (
    typeof input.organization !== "string" ||
    input.organization === "" ||
    typeof input.secretName !== "string" ||
    input.secretName === ""
  ) {
    throw new GitHubConfigurationError(
      "Organization secret repository access requires organization and secretName",
    );
  }
  return `/orgs/${encodeURIComponent(input.organization)}/actions/secrets/${encodeURIComponent(input.secretName)}/repositories`;
}

function validateOrganizationVisibility(input: SecretSetOperationInput): void {
  if (input.scope === "organization") {
    if (input.visibility === undefined) {
      throw new GitHubConfigurationError(
        "Organization secrets require an explicit visibility policy",
      );
    }
    if (
      input.visibility === "selected" &&
      (input.selected_repository_ids === undefined || input.selected_repository_ids.length === 0)
    ) {
      throw new GitHubConfigurationError(
        "Selected organization secrets require at least one selected_repository_id",
      );
    }
    if (input.visibility !== "selected" && input.selected_repository_ids !== undefined) {
      throw new GitHubConfigurationError(
        "selected_repository_ids can only be used with selected visibility",
      );
    }
    return;
  }

  if (input.visibility !== undefined || input.selected_repository_ids !== undefined) {
    throw new GitHubConfigurationError(
      "visibility and selected_repository_ids are only valid for organization secrets",
    );
  }
}

function isBase64(value: string): boolean {
  return value.length > 0 &&
    /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value);
}

const secretTargetProperties = {
  scope: {
    type: "string" as const,
    enum: ["repository", "organization", "environment"],
    description: "Actions secret scope.",
  },
  owner: stringProperty("Repository owner for repository scope."),
  repo: stringProperty("Repository name for repository scope."),
  organization: stringProperty("Organization login for organization scope."),
  repositoryId: integerProperty("Numeric repository ID for environment scope."),
  environment: stringProperty("Environment name for environment scope."),
};

const secretTargetRequired = ["scope"] as const;

const secretIdentityProperties = {
  ...secretTargetProperties,
  secretName: stringProperty("Actions secret name."),
};

const secretOperations = [
  {
    name: "github_secret_list",
    domain: "secret",
    action: "list",
    description: "List Actions secret metadata without revealing encrypted values.",
    access: "read",
    inputSchema: objectInput(
      {
        ...secretTargetProperties,
        per_page: integerProperty("Number of secrets per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      secretTargetRequired,
    ),
    execute: async (
      input: SecretListInput & SecretTargetInput,
      { github, signal },
    ): Promise<GitHubActionsSecretList> => {
      const response = await github.rest.request<GitHubActionsSecretList>({
        path: secretCollectionPath(input),
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as GitHubActionsSecretList;
    },
  },
  {
    name: "github_secret_get",
    domain: "secret",
    action: "get",
    description: "Get Actions secret metadata only; GitHub never returns the secret value.",
    access: "read",
    inputSchema: objectInput(secretIdentityProperties, [...secretTargetRequired, "secretName"]),
    execute: async (
      input: SecretIdentity & SecretTargetInput,
      { github, signal },
    ): Promise<GitHubActionsSecret> => {
      const response = await github.rest.request<GitHubActionsSecret>({
        path: `${secretCollectionPath(input)}/${encodeURIComponent(input.secretName)}`,
        signal,
      });
      return response.data as GitHubActionsSecret;
    },
  },
  {
    name: "github_secret_get_public_key",
    domain: "secret",
    action: "get-public-key",
    description: "Get the GitHub public key required to encrypt an Actions secret with a LibSodium sealed box.",
    access: "read",
    inputSchema: objectInput(secretTargetProperties, secretTargetRequired),
    execute: async (
      input: GitHubSecretTarget & SecretTargetInput,
      { github, signal },
    ): Promise<GitHubActionsSecretPublicKey> => {
      const response = await github.rest.request<GitHubActionsSecretPublicKey>({
        path: `${secretCollectionPath(input)}/public-key`,
        signal,
      });
      return response.data as GitHubActionsSecretPublicKey;
    },
  },
  {
    name: "github_secret_set",
    domain: "secret",
    action: "set",
    description: "Encrypt an Actions secret with the caller-supplied LibSodium sealed-box provider and send only ciphertext to GitHub.",
    access: "write",
    inputSchema: objectInput(
      {
        ...secretIdentityProperties,
        value: stringProperty("Secret plaintext. Passed only to the injected encryption provider and never returned."),
        visibility: { type: "string", enum: ["all", "private", "selected"] },
        selected_repository_ids: {
          type: "array",
          description: "Required for organization secrets with selected visibility.",
          items: { type: "integer", minimum: 1 },
        },
      },
      [...secretTargetRequired, "secretName", "value"],
    ),
    execute: async (
      input: SecretSetOperationInput,
      { github, signal },
    ): Promise<void> => {
      const encryptionProvider = github.secretEncryptionProvider;
      if (encryptionProvider === undefined) {
        throw new GitHubConfigurationError(
          "setSecret requires a GitHubSecretEncryptionProvider that implements LibSodium sealed boxes",
        );
      }

      validateOrganizationVisibility(input);
      const collectionPath = secretCollectionPath(input);
      const publicKeyResponse = await github.rest.request<GitHubActionsSecretPublicKey>({
        path: `${collectionPath}/public-key`,
        signal,
      });
      const publicKey = publicKeyResponse.data;
      if (
        typeof publicKey?.key !== "string" ||
        publicKey.key === "" ||
        typeof publicKey.key_id !== "string" ||
        publicKey.key_id === ""
      ) {
        throw new GitHubConfigurationError("GitHub returned an invalid Actions secret public key");
      }

      const encryptedValue = await encryptionProvider.seal(publicKey.key, input.value, signal);
      if (typeof encryptedValue !== "string" || !isBase64(encryptedValue)) {
        throw new GitHubConfigurationError(
          "GitHubSecretEncryptionProvider.seal must return non-empty standard Base64 sealed-box ciphertext",
        );
      }

      const body = {
        encrypted_value: encryptedValue,
        key_id: publicKey.key_id,
        ...(input.scope === "organization"
          ? {
              visibility: input.visibility,
              ...(input.selected_repository_ids === undefined
                ? {}
                : { selected_repository_ids: input.selected_repository_ids }),
            }
          : {}),
      };

      await github.rest.request({
        method: "PUT",
        path: `${collectionPath}/${encodeURIComponent(input.secretName)}`,
        body,
        signal,
      });
    },
  },
  {
    name: "github_secret_list_selected_repositories",
    domain: "secret",
    action: "list-selected-repositories",
    description: "List repositories allowed to use an organization Actions secret with selected visibility.",
    access: "read",
    inputSchema: objectInput(
      {
        scope: { type: "string", enum: ["organization"] },
        organization: stringProperty("Organization login."),
        secretName: stringProperty("Organization secret name."),
        per_page: integerProperty("Number of repositories per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["scope", "organization", "secretName"],
    ),
    execute: async (
      input: OrganizationSecretListRepositoriesInput,
      { github, signal },
    ): Promise<GitHubActionsSecretRepositoryList> => {
      const response = await github.rest.request<GitHubActionsSecretRepositoryList>({
        path: `${organizationSecretRepositoriesPath(input)}`,
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as GitHubActionsSecretRepositoryList;
    },
  },
  {
    name: "github_secret_set_selected_repositories",
    domain: "secret",
    action: "set-selected-repositories",
    description: "Replace the repository allowlist for an organization Actions secret with selected visibility.",
    access: "write",
    inputSchema: objectInput(
      {
        scope: { type: "string", enum: ["organization"] },
        organization: stringProperty("Organization login."),
        secretName: stringProperty("Organization secret name."),
        repositoryIds: {
          type: "array",
          items: { type: "integer", minimum: 1 },
          description: "Complete list of repository IDs allowed to use the secret.",
        },
      },
      ["scope", "organization", "secretName", "repositoryIds"],
    ),
    execute: async (
      input: OrganizationSecretSetRepositoriesInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "PUT",
        path: `${organizationSecretRepositoriesPath(input)}`,
        body: { selected_repository_ids: input.repositoryIds },
        signal,
      });
    },
  },
  {
    name: "github_secret_add_selected_repository",
    domain: "secret",
    action: "add-selected-repository",
    description: "Allow one repository to use an organization Actions secret configured with selected visibility.",
    access: "write",
    inputSchema: objectInput(
      {
        scope: { type: "string", enum: ["organization"] },
        organization: stringProperty("Organization login."),
        secretName: stringProperty("Organization secret name."),
        repositoryId: integerProperty("Repository ID."),
      },
      ["scope", "organization", "secretName", "repositoryId"],
    ),
    execute: async (
      input: OrganizationSecretRepositoryInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "PUT",
        path: `${organizationSecretRepositoriesPath(input)}/${input.repositoryId}`,
        signal,
      });
    },
  },
  {
    name: "github_secret_remove_selected_repository",
    domain: "secret",
    action: "remove-selected-repository",
    description: "Remove one repository's access to an organization Actions secret.",
    access: "destructive",
    inputSchema: objectInput(
      {
        scope: { type: "string", enum: ["organization"] },
        organization: stringProperty("Organization login."),
        secretName: stringProperty("Organization secret name."),
        repositoryId: integerProperty("Repository ID."),
      },
      ["scope", "organization", "secretName", "repositoryId"],
    ),
    execute: async (
      input: OrganizationSecretRepositoryInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${organizationSecretRepositoriesPath(input)}/${input.repositoryId}`,
        signal,
      });
    },
  },
  {
    name: "github_secret_delete",
    domain: "secret",
    action: "delete",
    description: "Delete an Actions secret.",
    access: "destructive",
    inputSchema: objectInput(secretIdentityProperties, [...secretTargetRequired, "secretName"]),
    execute: async (
      input: SecretIdentity & SecretTargetInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${secretCollectionPath(input)}/${encodeURIComponent(input.secretName)}`,
        signal,
      });
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerSecretOperations(
  registry: GitHubOperationRegistry,
): GitHubSecretsApi {
  registry.registerMany(secretOperations);

  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    list: (input, signal) =>
      invoke("github_secret_list", input, signal),
    get: (input, signal) =>
      invoke("github_secret_get", input, signal),
    getPublicKey: (input, signal) =>
      invoke("github_secret_get_public_key", input, signal),
    set: (input, signal) =>
      invoke("github_secret_set", input, signal),
    delete: (input, signal) =>
      invoke("github_secret_delete", input, signal),
    listSelectedRepositories: (input, signal) =>
      invoke("github_secret_list_selected_repositories", input, signal),
    setSelectedRepositories: (input, signal) =>
      invoke("github_secret_set_selected_repositories", input, signal),
    addSelectedRepository: (input, signal) =>
      invoke("github_secret_add_selected_repository", input, signal),
    removeSelectedRepository: (input, signal) =>
      invoke("github_secret_remove_selected_repository", input, signal),
  };
}
