import { Buffer } from "node:buffer";
import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  ownerRepoProperties,
  stringProperty,
} from "../input-schema.ts";
import { repositoryPath } from "../github-paths.ts";
import type {
  GitHubRelease,
  GitHubReleaseAsset,
} from "../github-domain-types.ts";

type RepositoryCoordinates = {
  readonly owner: string;
  readonly repo: string;
};

type ReleaseIdentity = RepositoryCoordinates & {
  readonly releaseId: number;
};

type ReleaseTagInput = RepositoryCoordinates & {
  readonly tag: string;
};

type ReleaseListInput = RepositoryCoordinates & {
  readonly per_page?: number;
  readonly page?: number;
};

type ReleaseCreateInput = RepositoryCoordinates & {
  readonly tag_name: string;
  readonly target_commitish?: string;
  readonly name?: string;
  readonly body?: string;
  readonly draft?: boolean;
  readonly prerelease?: boolean;
  readonly generate_release_notes?: boolean;
};

type ReleaseUpdateInput = ReleaseIdentity & {
  readonly tag_name?: string;
  readonly target_commitish?: string;
  readonly name?: string;
  readonly body?: string;
  readonly draft?: boolean;
  readonly prerelease?: boolean;
  readonly make_latest?: "true" | "false" | "legacy";
};

type ReleaseAssetIdentity = ReleaseIdentity & {
  readonly assetId: number;
};

type ReleaseAssetListInput = ReleaseIdentity & {
  readonly per_page?: number;
  readonly page?: number;
};

export interface GitHubReleaseAssetUploadInput extends ReleaseIdentity {
  readonly name: string;
  readonly content_type: string;
  readonly content_base64: string;
  readonly label?: string;
}

type ReleaseList = {
  readonly total_count?: number;
  readonly releases?: readonly GitHubRelease[];
};

export interface GitHubReleasesApi {
  list(input: ReleaseListInput, signal?: AbortSignal): Promise<readonly GitHubRelease[]>;
  get(input: ReleaseIdentity, signal?: AbortSignal): Promise<GitHubRelease>;
  getByTag(input: ReleaseTagInput, signal?: AbortSignal): Promise<GitHubRelease>;
  getLatest(input: RepositoryCoordinates, signal?: AbortSignal): Promise<GitHubRelease>;
  create(input: ReleaseCreateInput, signal?: AbortSignal): Promise<GitHubRelease>;
  update(input: ReleaseUpdateInput, signal?: AbortSignal): Promise<GitHubRelease>;
  delete(input: ReleaseIdentity, signal?: AbortSignal): Promise<void>;
  listAssets(input: ReleaseAssetListInput, signal?: AbortSignal): Promise<readonly GitHubReleaseAsset[]>;
  deleteAsset(input: ReleaseAssetIdentity, signal?: AbortSignal): Promise<void>;
  uploadAsset(input: GitHubReleaseAssetUploadInput, signal?: AbortSignal): Promise<GitHubReleaseAsset>;
  downloadAsset(input: ReleaseAssetIdentity, signal?: AbortSignal): Promise<Response>;
}

function decodeReleaseAssetBase64(value: string): Buffer {
  const validBase64 =
    value.length > 0 &&
    value.length % 4 === 0 &&
    /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value);
  if (!validBase64) {
    throw new Error("content_base64 must contain non-empty canonical Base64 data");
  }

  const bytes = Buffer.from(value, "base64");
  if (bytes.length === 0 || bytes.toString("base64") !== value) {
    throw new Error("content_base64 must contain non-empty canonical Base64 data");
  }
  return bytes;
}

const releaseIdentitySchema = objectInput(
  {
    ...ownerRepoProperties,
    releaseId: integerProperty("Release ID."),
  },
  ["owner", "repo", "releaseId"],
);

const releasesOperations = [
  {
    name: "github_release_list",
    domain: "release",
    action: "list",
    description: "List releases in a repository.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        per_page: integerProperty("Number of releases per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: ReleaseListInput,
      { github, signal },
    ): Promise<readonly GitHubRelease[]> => {
      const response = await github.rest.request<readonly GitHubRelease[]>({
        path: `${repositoryPath(input)}/releases`,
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
    name: "github_release_get",
    domain: "release",
    action: "get",
    description: "Get a release by database ID.",
    access: "read",
    inputSchema: releaseIdentitySchema,
    execute: async (
      input: ReleaseIdentity,
      { github, signal },
    ): Promise<GitHubRelease> => {
      const response = await github.rest.request<GitHubRelease>({
        path: `${repositoryPath(input)}/releases/${input.releaseId}`,
        signal,
      });
      return response.data as GitHubRelease;
    },
  },
  {
    name: "github_release_get_by_tag",
    domain: "release",
    action: "get-by-tag",
    description: "Get a release by its tag name.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        tag: stringProperty("Release tag name."),
      },
      ["owner", "repo", "tag"],
    ),
    execute: async (
      input: ReleaseTagInput,
      { github, signal },
    ): Promise<GitHubRelease> => {
      const response = await github.rest.request<GitHubRelease>({
        path: `${repositoryPath(input)}/releases/tags/${encodeURIComponent(input.tag)}`,
        signal,
      });
      return response.data as GitHubRelease;
    },
  },
  {
    name: "github_release_get_latest",
    domain: "release",
    action: "get-latest",
    description: "Get the latest non-draft, non-prerelease release.",
    access: "read",
    inputSchema: objectInput(ownerRepoProperties, ["owner", "repo"]),
    execute: async (
      input: RepositoryCoordinates,
      { github, signal },
    ): Promise<GitHubRelease> => {
      const response = await github.rest.request<GitHubRelease>({
        path: `${repositoryPath(input)}/releases/latest`,
        signal,
      });
      return response.data as GitHubRelease;
    },
  },
  {
    name: "github_release_create",
    domain: "release",
    action: "create",
    description: "Create a release for a tag.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        tag_name: stringProperty("Git tag that identifies the release."),
        target_commitish: stringProperty("Branch or commit SHA to create the tag from."),
        name: stringProperty("Release title.", 0),
        body: stringProperty("Markdown release description.", 0),
        draft: { type: "boolean" },
        prerelease: { type: "boolean" },
        generate_release_notes: { type: "boolean" },
      },
      ["owner", "repo", "tag_name"],
    ),
    execute: async (
      input: ReleaseCreateInput,
      { github, signal },
    ): Promise<GitHubRelease> => {
      const body: Record<string, unknown> = { tag_name: input.tag_name };
      for (const key of [
        "target_commitish",
        "name",
        "body",
        "draft",
        "prerelease",
        "generate_release_notes",
      ] as const) {
        const value = input[key];
        if (value !== undefined) body[key] = value;
      }
      const response = await github.rest.request<GitHubRelease>({
        method: "POST",
        path: `${repositoryPath(input)}/releases`,
        body,
        signal,
      });
      return response.data as GitHubRelease;
    },
  },
  {
    name: "github_release_update",
    domain: "release",
    action: "update",
    description: "Update release metadata and publication flags.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        releaseId: integerProperty("Release ID."),
        tag_name: stringProperty("Replacement tag name."),
        target_commitish: stringProperty("Branch or commit SHA."),
        name: stringProperty("Release title.", 0),
        body: stringProperty("Markdown release description.", 0),
        draft: { type: "boolean" },
        prerelease: { type: "boolean" },
        make_latest: { type: "string", enum: ["true", "false", "legacy"] },
      },
      ["owner", "repo", "releaseId"],
    ),
    execute: async (
      input: ReleaseUpdateInput,
      { github, signal },
    ): Promise<GitHubRelease> => {
      const body: Record<string, unknown> = {};
      for (const key of [
        "tag_name",
        "target_commitish",
        "name",
        "body",
        "draft",
        "prerelease",
        "make_latest",
      ] as const) {
        const value = input[key];
        if (value !== undefined) body[key] = value;
      }
      if (Object.keys(body).length === 0) {
        throw new Error("At least one release field must be provided for update");
      }
      const response = await github.rest.request<GitHubRelease>({
        method: "PATCH",
        path: `${repositoryPath(input)}/releases/${input.releaseId}`,
        body,
        signal,
      });
      return response.data as GitHubRelease;
    },
  },
  {
    name: "github_release_delete",
    domain: "release",
    action: "delete",
    description: "Delete a release. This does not delete the associated Git tag.",
    access: "destructive",
    inputSchema: releaseIdentitySchema,
    execute: async (
      input: ReleaseIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/releases/${input.releaseId}`,
        signal,
      });
    },
  },
  {
    name: "github_release_list_assets",
    domain: "release",
    action: "list-assets",
    description: "List binary assets attached to a release.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        releaseId: integerProperty("Release ID."),
        per_page: integerProperty("Number of assets per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo", "releaseId"],
    ),
    execute: async (
      input: ReleaseAssetListInput,
      { github, signal },
    ): Promise<readonly GitHubReleaseAsset[]> => {
      const response = await github.rest.request<readonly GitHubReleaseAsset[]>({
        path: `${repositoryPath(input)}/releases/${input.releaseId}/assets`,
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
    name: "github_release_upload_asset",
    domain: "release",
    action: "upload-asset",
    description: "Upload a binary asset to a release. The binary payload is provided as Base64; the client decodes it and sends the bytes to the configured GitHub uploads endpoint without trusting upload_url from API responses.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        releaseId: integerProperty("Release ID."),
        name: stringProperty("Filename to assign to the uploaded asset."),
        content_type: stringProperty("MIME type of the asset contents."),
        content_base64: {
          type: "string",
          minLength: 4,
          maxLength: 2_863_311_530,
          description: "Non-empty Base64-encoded binary file contents. Maximum size is GitHub's 2 GiB release asset limit.",
        },
        label: stringProperty("Optional display label for the asset.", 0),
      },
      ["owner", "repo", "releaseId", "name", "content_type", "content_base64"],
    ),
    execute: async (
      input: GitHubReleaseAssetUploadInput,
      { github, signal },
    ): Promise<GitHubReleaseAsset> => {
      const bytes = decodeReleaseAssetBase64(input.content_base64);
      const body = new Blob([
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        ) as ArrayBuffer,
      ], { type: input.content_type });
      const response = await github.rest.upload<GitHubReleaseAsset>({
        path: `${repositoryPath(input)}/releases/${input.releaseId}/assets`,
        query: {
          name: input.name,
          ...(input.label === undefined ? {} : { label: input.label }),
        },
        contentType: input.content_type,
        body,
        signal,
      });
      return response.data as GitHubReleaseAsset;
    },
  },
  {
    name: "github_release_delete_asset",
    domain: "release",
    action: "delete-asset",
    description: "Delete an asset from a release.",
    access: "destructive",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        releaseId: integerProperty("Release ID."),
        assetId: integerProperty("Release asset ID."),
      },
      ["owner", "repo", "releaseId", "assetId"],
    ),
    execute: async (
      input: ReleaseAssetIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/releases/assets/${input.assetId}`,
        signal,
      });
    },
  },
  {
    name: "github_release_download_asset",
    domain: "release",
    action: "download-asset",
    description: "Download a release asset using validated redirects; external storage hosts never receive GitHub credentials.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        releaseId: integerProperty("Release ID."),
        assetId: integerProperty("Release asset ID."),
      },
      ["owner", "repo", "releaseId", "assetId"],
    ),
    execute: async (
      input: ReleaseAssetIdentity,
      { github, signal },
    ): Promise<Response> => {
      return github.rest.download({
        path: `${repositoryPath(input)}/releases/assets/${input.assetId}`,
        headers: { Accept: "application/octet-stream" },
        signal,
      });
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerReleaseOperations(
  registry: GitHubOperationRegistry,
): GitHubReleasesApi {
  registry.registerMany(releasesOperations);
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
      invoke("github_release_list", input, signal),
    get: (input, signal) =>
      invoke("github_release_get", input, signal),
    getByTag: (input, signal) =>
      invoke("github_release_get_by_tag", input, signal),
    getLatest: (input, signal) =>
      invoke("github_release_get_latest", input, signal),
    create: (input, signal) =>
      invoke("github_release_create", input, signal),
    update: (input, signal) =>
      invoke("github_release_update", input, signal),
    delete: (input, signal) =>
      invoke("github_release_delete", input, signal),
    listAssets: (input, signal) =>
      invoke("github_release_list_assets", input, signal),
    deleteAsset: (input, signal) =>
      invoke("github_release_delete_asset", input, signal),
    uploadAsset: (input, signal) =>
      invoke("github_release_upload_asset", input, signal),
    downloadAsset: (input, signal) =>
      invoke("github_release_download_asset", input, signal),
  };
}
