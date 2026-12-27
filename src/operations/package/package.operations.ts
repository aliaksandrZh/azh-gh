import type { GitHubOperationDefinition } from "../operation.ts";
import type { GitHubJsonSchema } from "../json-schema.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubPackage,
  GitHubPackageVersion,
} from "../github-domain-types.ts";

export type GitHubPackageType =
  | "npm"
  | "maven"
  | "rubygems"
  | "docker"
  | "nuget"
  | "container";

export type GitHubPackageVisibility = "public" | "private" | "internal";
export type GitHubPackageVersionState = "active" | "deleted";

export interface GitHubOrganizationPackageTarget {
  readonly organization: string;
}

export type GitHubAuthenticatedUserPackageTarget = Record<never, never>;

export interface GitHubUserPackageTarget {
  readonly username: string;
}

export interface GitHubPackageIdentity {
  readonly packageType: GitHubPackageType;
  readonly packageName: string;
}

export interface GitHubPackageVersionIdentity extends GitHubPackageIdentity {
  readonly versionId: number;
}

export interface GitHubPackageListOptions {
  readonly visibility?: GitHubPackageVisibility;
  readonly per_page?: number;
  readonly page?: number;
}

export interface GitHubPackageVersionListOptions {
  readonly state?: GitHubPackageVersionState;
  readonly per_page?: number;
  readonly page?: number;
}

export interface GitHubPackageRestoreOptions {
  /** Optional package token used by registries that require one to restore a package. */
  readonly token?: string;
}

export interface GitHubPackageScopeApi<TTarget> {
  list(
    input: TTarget & { readonly packageType: GitHubPackageType } & GitHubPackageListOptions,
    signal?: AbortSignal,
  ): Promise<readonly GitHubPackage[]>;
  get(
    input: TTarget & GitHubPackageIdentity,
    signal?: AbortSignal,
  ): Promise<GitHubPackage>;
  delete(
    input: TTarget & GitHubPackageIdentity,
    signal?: AbortSignal,
  ): Promise<void>;
  restore(
    input: TTarget & GitHubPackageIdentity & GitHubPackageRestoreOptions,
    signal?: AbortSignal,
  ): Promise<void>;
  listVersions(
    input: TTarget & GitHubPackageIdentity & GitHubPackageVersionListOptions,
    signal?: AbortSignal,
  ): Promise<readonly GitHubPackageVersion[]>;
  getVersion(
    input: TTarget & GitHubPackageVersionIdentity,
    signal?: AbortSignal,
  ): Promise<GitHubPackageVersion>;
  deleteVersion(
    input: TTarget & GitHubPackageVersionIdentity,
    signal?: AbortSignal,
  ): Promise<void>;
  restoreVersion(
    input: TTarget & GitHubPackageVersionIdentity,
    signal?: AbortSignal,
  ): Promise<void>;
  listDockerMigrationConflicts(
    input: TTarget,
    signal?: AbortSignal,
  ): Promise<readonly GitHubPackage[]>;
}

export interface GitHubPackagesApi {
  readonly organization: GitHubPackageScopeApi<GitHubOrganizationPackageTarget>;
  readonly authenticatedUser: GitHubPackageScopeApi<GitHubAuthenticatedUserPackageTarget>;
  readonly user: GitHubPackageScopeApi<GitHubUserPackageTarget>;
}

type PackageScope = "organization" | "authenticatedUser" | "user";
type PackageInput = Record<string, unknown>;

function scopeSlug(scope: PackageScope): string {
  return scope === "authenticatedUser" ? "authenticated_user" : scope;
}

function scopePath(scope: PackageScope, input: PackageInput): string {
  if (scope === "authenticatedUser") return "/user";

  const property = scope === "organization" ? "organization" : "username";
  const value = input[property];
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`Package operation requires ${property}`);
  }
  return scope === "organization"
    ? `/orgs/${encodeURIComponent(value)}`
    : `/users/${encodeURIComponent(value)}`;
}

function packagePath(scope: PackageScope, input: PackageInput): string {
  const packageType = input.packageType;
  const packageName = input.packageName;
  if (typeof packageType !== "string" || typeof packageName !== "string" || packageName.trim() === "") {
    throw new Error("Package operation requires packageType and packageName");
  }
  return `${scopePath(scope, input)}/packages/${encodeURIComponent(packageType)}/${encodeURIComponent(packageName)}`;
}

function packageVersionPath(
  scope: PackageScope,
  input: PackageInput,
): string {
  const versionId = input.versionId;
  if (typeof versionId !== "number" || !Number.isInteger(versionId) || versionId <= 0) {
    throw new Error("versionId must be a positive integer");
  }
  return `${packagePath(scope, input)}/versions/${versionId}`;
}

function scopeSchemaProperties(
  scope: PackageScope,
): Readonly<Record<string, GitHubJsonSchema>> {
  if (scope === "organization") {
    return { organization: stringProperty("Organization login.") };
  }
  if (scope === "user") {
    return { username: stringProperty("GitHub username.") };
  }
  return {};
}

function scopeRequired(scope: PackageScope): readonly string[] {
  if (scope === "organization") return ["organization"];
  if (scope === "user") return ["username"];
  return [];
}

const packageTypeSchema = {
  type: "string" as const,
  enum: ["npm", "maven", "rubygems", "docker", "nuget", "container"],
  description: "GitHub Packages registry type.",
};

const packageIdentityProperties = {
  packageType: packageTypeSchema,
  packageName: stringProperty("Package name. Scoped npm names such as @scope/name are supported."),
};

const packageRestoreProperties = {
  token: stringProperty("Optional package token required by some registry restore operations.", 0),
};

function createScopeOperations(
  scope: PackageScope,
): readonly GitHubOperationDefinition<never, unknown>[] {
  const prefix = `github_package_${scopeSlug(scope)}`;
  const properties = scopeSchemaProperties(scope);
  const required = scopeRequired(scope);
  const packageIdentity = {
    ...properties,
    ...packageIdentityProperties,
  };
  const packageRequired = [...required, "packageType", "packageName"];
  const versionIdentity = {
    ...packageIdentity,
    versionId: integerProperty("Package version ID."),
  };
  const versionRequired = [...packageRequired, "versionId"];

  return [
    {
      name: `${prefix}_list`,
      domain: "package",
      action: `${scopeSlug(scope)}-list`,
      description: `List GitHub Packages in the ${scope === "authenticatedUser" ? "authenticated user's" : scope === "organization" ? "organization's" : "user's"} namespace for one package type.`,
      access: "read",
      inputSchema: objectInput(
        {
          ...properties,
          packageType: packageTypeSchema,
          visibility: {
            type: "string",
            enum: ["public", "private", "internal"],
            description: "Optional package visibility filter.",
          },
          per_page: { type: "integer", minimum: 1, maximum: 100 },
          page: integerProperty("Page number.", 1),
        },
        [...required, "packageType"],
      ),
      execute: async (
        input: PackageInput,
        { github, signal },
      ): Promise<readonly GitHubPackage[]> => {
        const response = await github.rest.request<readonly GitHubPackage[]>({
          path: `${scopePath(scope, input)}/packages`,
          query: {
            package_type: input.packageType as string,
            ...(input.visibility === undefined ? {} : { visibility: input.visibility as string }),
            ...(input.per_page === undefined ? {} : { per_page: input.per_page as number }),
            ...(input.page === undefined ? {} : { page: input.page as number }),
          },
          signal,
        });
        return response.data ?? [];
      },
    },
    {
      name: `${prefix}_get`,
      domain: "package",
      action: `${scopeSlug(scope)}-get`,
      description: `Get package metadata from the ${scope} namespace.`,
      access: "read",
      inputSchema: objectInput(packageIdentity, packageRequired),
      execute: async (
        input: PackageInput,
        { github, signal },
      ): Promise<GitHubPackage> => {
        const response = await github.rest.request<GitHubPackage>({
          path: packagePath(scope, input),
          signal,
        });
        return response.data as GitHubPackage;
      },
    },
    {
      name: `${prefix}_delete`,
      domain: "package",
      action: `${scopeSlug(scope)}-delete`,
      description: `Delete a package from the ${scope} namespace. Public packages with a version exceeding GitHub's 5,000 download limit cannot be deleted through this endpoint.`,
      access: "destructive",
      inputSchema: objectInput(packageIdentity, packageRequired),
      execute: async (
        input: PackageInput,
        { github, signal },
      ): Promise<void> => {
        await github.rest.request({
          method: "DELETE",
          path: packagePath(scope, input),
          signal,
        });
      },
    },
    {
      name: `${prefix}_restore`,
      domain: "package",
      action: `${scopeSlug(scope)}-restore`,
      description: `Restore a deleted package in the ${scope} namespace. GitHub allows restoration within 30 days when the package namespace is still available.`,
      access: "write",
      inputSchema: objectInput(
        {
          ...packageIdentity,
          ...packageRestoreProperties,
        },
        packageRequired,
      ),
      execute: async (
        input: PackageInput,
        { github, signal },
      ): Promise<void> => {
        await github.rest.request({
          method: "POST",
          path: `${packagePath(scope, input)}/restore`,
          query: input.token === undefined ? undefined : { token: input.token as string },
          signal,
        });
      },
    },
    {
      name: `${prefix}_list_versions`,
      domain: "package",
      action: `${scopeSlug(scope)}-list-versions`,
      description: `List active or deleted versions of a package in the ${scope} namespace.`,
      access: "read",
      inputSchema: objectInput(
        {
          ...packageIdentity,
          state: {
            type: "string",
            enum: ["active", "deleted"],
            description: "Select active or deleted package versions.",
          },
          per_page: { type: "integer", minimum: 1, maximum: 100 },
          page: integerProperty("Page number.", 1),
        },
        packageRequired,
      ),
      execute: async (
        input: PackageInput,
        { github, signal },
      ): Promise<readonly GitHubPackageVersion[]> => {
        const response = await github.rest.request<readonly GitHubPackageVersion[]>({
          path: `${packagePath(scope, input)}/versions`,
          query: {
            ...(input.state === undefined ? {} : { state: input.state as string }),
            ...(input.per_page === undefined ? {} : { per_page: input.per_page as number }),
            ...(input.page === undefined ? {} : { page: input.page as number }),
          },
          signal,
        });
        return response.data ?? [];
      },
    },
    {
      name: `${prefix}_get_version`,
      domain: "package",
      action: `${scopeSlug(scope)}-get-version`,
      description: `Get package version metadata from the ${scope} namespace.`,
      access: "read",
      inputSchema: objectInput(versionIdentity, versionRequired),
      execute: async (
        input: PackageInput,
        { github, signal },
      ): Promise<GitHubPackageVersion> => {
        const response = await github.rest.request<GitHubPackageVersion>({
          path: packageVersionPath(scope, input),
          signal,
        });
        return response.data as GitHubPackageVersion;
      },
    },
    {
      name: `${prefix}_delete_version`,
      domain: "package",
      action: `${scopeSlug(scope)}-delete-version`,
      description: `Delete a package version in the ${scope} namespace. Public versions with more than 5,000 downloads cannot be deleted.`,
      access: "destructive",
      inputSchema: objectInput(versionIdentity, versionRequired),
      execute: async (
        input: PackageInput,
        { github, signal },
      ): Promise<void> => {
        await github.rest.request({
          method: "DELETE",
          path: packageVersionPath(scope, input),
          signal,
        });
      },
    },
    {
      name: `${prefix}_restore_version`,
      domain: "package",
      action: `${scopeSlug(scope)}-restore-version`,
      description: `Restore a deleted package version in the ${scope} namespace. GitHub allows restoration within 30 days when the version is still available.`,
      access: "write",
      inputSchema: objectInput(versionIdentity, versionRequired),
      execute: async (
        input: PackageInput,
        { github, signal },
      ): Promise<void> => {
        await github.rest.request({
          method: "POST",
          path: `${packageVersionPath(scope, input)}/restore`,
          signal,
        });
      },
    },
    {
      name: `${prefix}_list_docker_migration_conflicts`,
      domain: "package",
      action: `${scopeSlug(scope)}-list-docker-migration-conflicts`,
      description: `List packages in the ${scope} namespace that encountered conflicts during Docker registry migration.`,
      access: "read",
      inputSchema: objectInput(properties, required),
      execute: async (
        input: PackageInput,
        { github, signal },
      ): Promise<readonly GitHubPackage[]> => {
        const response = await github.rest.request<readonly GitHubPackage[]>({
          path: `${scopePath(scope, input)}/docker/conflicts`,
          signal,
        });
        return response.data ?? [];
      },
    },
  ] satisfies readonly GitHubOperationDefinition<never, unknown>[];
}

export function registerPackagesOperations(
  registry: GitHubOperationRegistry,
): GitHubPackagesApi {
  registry.registerMany([
    ...createScopeOperations("organization"),
    ...createScopeOperations("authenticatedUser"),
    ...createScopeOperations("user"),
  ]);

  const invoke = <TOutput>(
    name: string,
    input: object,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(
    name,
    input as Record<string, unknown>,
    signal,
  );

  function createScopeApi<TTarget extends object>(
    scope: PackageScope,
  ): GitHubPackageScopeApi<TTarget> {
    const prefix = `github_package_${scopeSlug(scope)}`;
    return {
      list: (input, signal) =>
        invoke(`${prefix}_list`, input, signal),
      get: (input, signal) =>
        invoke(`${prefix}_get`, input, signal),
      delete: (input, signal) =>
        invoke(`${prefix}_delete`, input, signal),
      restore: (input, signal) =>
        invoke(`${prefix}_restore`, input, signal),
      listVersions: (input, signal) =>
        invoke(`${prefix}_list_versions`, input, signal),
      getVersion: (input, signal) =>
        invoke(`${prefix}_get_version`, input, signal),
      deleteVersion: (input, signal) =>
        invoke(`${prefix}_delete_version`, input, signal),
      restoreVersion: (input, signal) =>
        invoke(`${prefix}_restore_version`, input, signal),
      listDockerMigrationConflicts: (input, signal) =>
        invoke(`${prefix}_list_docker_migration_conflicts`, input, signal),
    };
  }

  return {
    organization: createScopeApi<GitHubOrganizationPackageTarget>("organization"),
    authenticatedUser: createScopeApi<GitHubAuthenticatedUserPackageTarget>("authenticatedUser"),
    user: createScopeApi<GitHubUserPackageTarget>("user"),
  };
}
