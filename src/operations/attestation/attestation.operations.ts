import type { GitHubOperationDefinition } from "../operation.ts";
import type { GitHubJsonSchema } from "../json-schema.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  ownerRepoProperties,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubAttestationCreated,
  GitHubAttestationList,
  GitHubAttestationRepository,
  GitHubSigstoreBundle,
} from "../github-domain-types.ts";

export interface GitHubRepositoryAttestationTarget {
  readonly owner: string;
  readonly repo: string;
}

export interface GitHubOrganizationAttestationTarget {
  readonly organization: string;
}

export interface GitHubUserAttestationTarget {
  readonly username: string;
}

export interface GitHubAttestationListOptions {
  readonly per_page?: number;
  readonly before?: string;
  readonly after?: string;
  readonly predicate_type?: string;
}

export interface GitHubAttestationSubjectDigestInput extends GitHubAttestationListOptions {
  readonly subjectDigest: string;
}

export interface GitHubAttestationBulkInput extends GitHubAttestationListOptions {
  readonly subjectDigests: readonly string[];
}

export interface GitHubAttestationDeleteByIdInput {
  readonly attestationId: number;
}

export interface GitHubRepositoryAttestationCreateInput extends GitHubRepositoryAttestationTarget {
  readonly bundle: GitHubSigstoreBundle;
}

export interface GitHubRepositoryAttestationsApi {
  create(
    input: GitHubRepositoryAttestationCreateInput,
    signal?: AbortSignal,
  ): Promise<GitHubAttestationCreated>;
  list(
    input: GitHubRepositoryAttestationTarget & GitHubAttestationSubjectDigestInput,
    signal?: AbortSignal,
  ): Promise<GitHubAttestationList>;
}

export interface GitHubAttestationScopeApi<TTarget> {
  list(
    input: TTarget & GitHubAttestationSubjectDigestInput,
    signal?: AbortSignal,
  ): Promise<GitHubAttestationList>;
  listBulk(
    input: TTarget & GitHubAttestationBulkInput,
    signal?: AbortSignal,
  ): Promise<GitHubAttestationList>;
  deleteBulk(
    input: TTarget & { readonly subjectDigests: readonly string[] },
    signal?: AbortSignal,
  ): Promise<void>;
  deleteByDigest(
    input: TTarget & { readonly subjectDigest: string },
    signal?: AbortSignal,
  ): Promise<void>;
  deleteById(
    input: TTarget & GitHubAttestationDeleteByIdInput,
    signal?: AbortSignal,
  ): Promise<void>;
}

export interface GitHubOrganizationAttestationsApi
  extends GitHubAttestationScopeApi<GitHubOrganizationAttestationTarget> {
  listRepositories(
    input: GitHubOrganizationAttestationTarget & GitHubAttestationListOptions,
    signal?: AbortSignal,
  ): Promise<readonly GitHubAttestationRepository[]>;
}

export interface GitHubAttestationsApi {
  readonly repository: GitHubRepositoryAttestationsApi;
  readonly organization: GitHubOrganizationAttestationsApi;
  readonly user: GitHubAttestationScopeApi<GitHubUserAttestationTarget>;
  downloadBundle(
    input: { readonly bundleUrl: string },
    signal?: AbortSignal,
  ): Promise<Response>;
}

type AttestationOwnerScope = "organization" | "user";
type AttestationInput = Record<string, unknown>;

function ownerPath(scope: AttestationOwnerScope, input: AttestationInput): string {
  const key = scope === "organization" ? "organization" : "username";
  const owner = input[key];
  if (typeof owner !== "string" || owner.trim() === "") {
    throw new Error(`Attestation operation requires ${key}`);
  }
  return scope === "organization"
    ? `/orgs/${encodeURIComponent(owner)}`
    : `/users/${encodeURIComponent(owner)}`;
}

function repositoryPath(input: AttestationInput): string {
  const owner = input.owner;
  const repo = input.repo;
  if (typeof owner !== "string" || owner.trim() === "" || typeof repo !== "string" || repo.trim() === "") {
    throw new Error("Attestation operation requires owner and repo");
  }
  return `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}

function subjectDigestPath(
  scope: AttestationOwnerScope,
  input: AttestationInput,
): string {
  const digest = input.subjectDigest;
  if (typeof digest !== "string" || digest.trim() === "") {
    throw new Error("Attestation operation requires subjectDigest");
  }
  return `${ownerPath(scope, input)}/attestations/${encodeURIComponent(digest)}`;
}

function attestationListQuery(input: AttestationInput): Record<string, string | number> {
  return {
    ...(input.per_page === undefined ? {} : { per_page: input.per_page as number }),
    ...(input.before === undefined ? {} : { before: input.before as string }),
    ...(input.after === undefined ? {} : { after: input.after as string }),
    ...(input.predicate_type === undefined ? {} : { predicate_type: input.predicate_type as string }),
  };
}

const attestationPaginationProperties = {
  per_page: { type: "integer" as const, minimum: 1, maximum: 100 },
  before: stringProperty("Cursor from the Link response header to fetch earlier entries."),
  after: stringProperty("Cursor from the Link response header to fetch later entries."),
  predicate_type: stringProperty("Filter by provenance, sbom, release, or a custom predicate type."),
};

const subjectDigestProperties = {
  subjectDigest: stringProperty("Artifact subject digest in the form sha256:HEX_DIGEST."),
};

const subjectDigestsSchema = {
  type: "array" as const,
  minItems: 1,
  maxItems: 100,
  description: "Non-empty list of artifact subject digests, e.g. sha256:HEX_DIGEST.",
  items: { type: "string" as const, minLength: 1 },
};

const attestationBundleSchema = {
  type: "object" as const,
  description: "Sigstore Bundle to associate with the repository. The bundle signature and signer identity are not verified by this operation.",
  properties: {
    mediaType: stringProperty("Sigstore bundle media type."),
    verificationMaterial: {
      type: "object" as const,
      description: "Sigstore bundle verification material.",
      additionalProperties: true,
    },
    dsseEnvelope: {
      type: "object" as const,
      description: "DSSE envelope containing the attestation payload and signatures.",
      additionalProperties: true,
    },
  },
  required: ["mediaType", "verificationMaterial", "dsseEnvelope"],
  additionalProperties: true,
};

function createOwnerScopeOperations(
  scope: AttestationOwnerScope,
): readonly GitHubOperationDefinition<never, unknown>[] {
  const prefix = `github_attestation_${scope}`;
  const targetProperties: Readonly<Record<string, GitHubJsonSchema>> =
    scope === "organization"
      ? { organization: stringProperty("Organization login.") }
      : { username: stringProperty("GitHub username.") };
  const targetRequired = [scope === "organization" ? "organization" : "username"];
  const listProperties = {
    ...targetProperties,
    ...subjectDigestProperties,
    ...attestationPaginationProperties,
  };
  const listRequired = [...targetRequired, "subjectDigest"];
  const bulkProperties = {
    ...targetProperties,
    subject_digests: subjectDigestsSchema,
    ...attestationPaginationProperties,
  };
  const bulkRequired = [...targetRequired, "subject_digests"];

  const operations: GitHubOperationDefinition<never, unknown>[] = [
    {
      name: `${prefix}_list`,
      domain: "attestation",
      action: `${scope}-list`,
      description: `List artifact attestations for one subject digest associated with repositories owned by this ${scope}.`,
      access: "read",
      inputSchema: objectInput(listProperties, listRequired),
      execute: async (
        input: AttestationInput,
        { github, signal },
      ): Promise<GitHubAttestationList> => {
        const response = await github.rest.request<GitHubAttestationList>({
          path: subjectDigestPath(scope, input),
          query: attestationListQuery(input),
          signal,
        });
        return response.data as GitHubAttestationList;
      },
    },
    {
      name: `${prefix}_list_bulk`,
      domain: "attestation",
      action: `${scope}-list-bulk`,
      description: `List artifact attestations for multiple subject digests in repositories owned by this ${scope}.`,
      access: "read",
      inputSchema: objectInput(bulkProperties, bulkRequired),
      execute: async (
        input: AttestationInput,
        { github, signal },
      ): Promise<GitHubAttestationList> => {
        const { subject_digests, predicate_type, ...target } = input;
        const response = await github.rest.request<GitHubAttestationList>({
          method: "POST",
          path: `${ownerPath(scope, target)}/attestations/bulk-list`,
          query: {
            ...(target.per_page === undefined ? {} : { per_page: target.per_page as number }),
            ...(target.before === undefined ? {} : { before: target.before as string }),
            ...(target.after === undefined ? {} : { after: target.after as string }),
          },
          body: {
            subject_digests,
            ...(predicate_type === undefined ? {} : { predicate_type }),
          },
          signal,
        });
        return response.data as GitHubAttestationList;
      },
    },
    {
      name: `${prefix}_delete_bulk`,
      domain: "attestation",
      action: `${scope}-delete-bulk`,
      description: `Submit a bulk deletion request for attestations associated with the provided subject digests in this ${scope}'s repositories.`,
      access: "destructive",
      inputSchema: objectInput(
        {
          ...targetProperties,
          subject_digests: subjectDigestsSchema,
        },
        bulkRequired,
      ),
      execute: async (
        input: AttestationInput,
        { github, signal },
      ): Promise<void> => {
        const { subject_digests, ...target } = input;
        await github.rest.request({
          method: "POST",
          path: `${ownerPath(scope, target)}/attestations/delete-request`,
          body: { subject_digests },
          signal,
        });
      },
    },
    {
      name: `${prefix}_delete_by_digest`,
      domain: "attestation",
      action: `${scope}-delete-by-digest`,
      description: `Delete all artifact attestations for a subject digest in repositories owned by this ${scope}.`,
      access: "destructive",
      inputSchema: objectInput(
        {
          ...targetProperties,
          ...subjectDigestProperties,
        },
        listRequired,
      ),
      execute: async (
        input: AttestationInput,
        { github, signal },
      ): Promise<void> => {
        await github.rest.request({
          method: "DELETE",
          path: `${ownerPath(scope, input)}/attestations/digest/${encodeURIComponent(String(input.subjectDigest))}`,
          signal,
        });
      },
    },
    {
      name: `${prefix}_delete_by_id`,
      domain: "attestation",
      action: `${scope}-delete-by-id`,
      description: `Delete one artifact attestation by its unique ID in repositories owned by this ${scope}.`,
      access: "destructive",
      inputSchema: objectInput(
        {
          ...targetProperties,
          attestationId: integerProperty("Artifact attestation ID."),
        },
        [...targetRequired, "attestationId"],
      ),
      execute: async (
        input: AttestationInput,
        { github, signal },
      ): Promise<void> => {
        await github.rest.request({
          method: "DELETE",
          path: `${ownerPath(scope, input)}/attestations/${input.attestationId}`,
          signal,
        });
      },
    },
  ];

  if (scope === "organization") {
    operations.push({
      name: "github_attestation_organization_list_repositories",
      domain: "attestation",
      action: "organization-list-repositories",
      description: "List repositories owned by the organization that have created at least one artifact attestation.",
      access: "read",
      inputSchema: objectInput(
        {
          ...targetProperties,
          ...attestationPaginationProperties,
        },
        targetRequired,
      ),
      execute: async (
        input: AttestationInput,
        { github, signal },
      ): Promise<readonly GitHubAttestationRepository[]> => {
        const response = await github.rest.request<readonly GitHubAttestationRepository[]>({
          path: `${ownerPath(scope, input)}/attestations/repositories`,
          query: attestationListQuery(input),
          signal,
        });
        return response.data ?? [];
      },
    });
  }

  return operations;
}

const repositoryAttestationOperations = [
  {
    name: "github_attestation_repository_create",
    domain: "attestation",
    action: "repository-create",
    description: "Store a Sigstore attestation bundle and associate it with a repository. The operation stores the supplied bundle but does not cryptographically verify its signature or signer identity.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        bundle: attestationBundleSchema,
      },
      ["owner", "repo", "bundle"],
    ),
    execute: async (
      input: AttestationInput,
      { github, signal },
    ): Promise<GitHubAttestationCreated> => {
      const { bundle, ...repository } = input;
      const response = await github.rest.request<GitHubAttestationCreated>({
        method: "POST",
        path: `${repositoryPath(repository)}/attestations`,
        body: { bundle },
        signal,
      });
      return response.data as GitHubAttestationCreated;
    },
  },
  {
    name: "github_attestation_repository_list",
    domain: "attestation",
    action: "repository-list",
    description: "List artifact attestations for a subject digest associated with a repository.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        ...subjectDigestProperties,
        ...attestationPaginationProperties,
      },
      ["owner", "repo", "subjectDigest"],
    ),
    execute: async (
      input: AttestationInput,
      { github, signal },
    ): Promise<GitHubAttestationList> => {
      const response = await github.rest.request<GitHubAttestationList>({
        path: `${repositoryPath(input)}/attestations/${encodeURIComponent(String(input.subjectDigest))}`,
        query: attestationListQuery(input),
        signal,
      });
      return response.data as GitHubAttestationList;
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

const downloadBundleOperation = {
  name: "github_attestation_download_bundle",
  domain: "attestation",
  action: "download-bundle",
  description: "Download an attestation bundle from its signed bundle_url. The URL must use an allowed HTTPS download host; GitHub credentials are never sent to the bundle host or redirects.",
  access: "read",
  inputSchema: objectInput(
    {
      bundleUrl: stringProperty("Signed bundle_url returned by an attestation list operation."),
    },
    ["bundleUrl"],
  ),
  execute: async (
    input: { readonly bundleUrl: string },
    { github, signal },
  ): Promise<Response> => {
    return github.rest.downloadUrl({
      url: input.bundleUrl,
      signal,
    });
  },
} satisfies GitHubOperationDefinition<never, unknown>;

export function registerAttestationsOperations(
  registry: GitHubOperationRegistry,
): GitHubAttestationsApi {
  registry.registerMany([
    ...repositoryAttestationOperations,
    ...createOwnerScopeOperations("organization"),
    ...createOwnerScopeOperations("user"),
    downloadBundleOperation,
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

  function createOwnerScopeApi<TTarget extends object>(
    scope: AttestationOwnerScope,
  ): GitHubAttestationScopeApi<TTarget> {
    const prefix = `github_attestation_${scope}`;
    return {
      list: (input, signal) =>
        invoke(`${prefix}_list`, input, signal),
      listBulk: (input, signal) => {
        const { subjectDigests, ...target } = input;
        return invoke(`${prefix}_list_bulk`, {
          ...target,
          subject_digests: subjectDigests,
        }, signal);
      },
      deleteBulk: (input, signal) => {
        const { subjectDigests, ...target } = input;
        return invoke(`${prefix}_delete_bulk`, {
          ...target,
          subject_digests: subjectDigests,
        }, signal);
      },
      deleteByDigest: (input, signal) =>
        invoke(`${prefix}_delete_by_digest`, input, signal),
      deleteById: (input, signal) =>
        invoke(`${prefix}_delete_by_id`, input, signal),
    };
  }

  const organizationApi = createOwnerScopeApi<GitHubOrganizationAttestationTarget>("organization");

  return {
    repository: {
      create: (input, signal) =>
        invoke("github_attestation_repository_create", input, signal),
      list: (input, signal) =>
        invoke("github_attestation_repository_list", input, signal),
    },
    organization: {
      ...organizationApi,
      listRepositories: (input, signal) =>
        invoke("github_attestation_organization_list_repositories", input, signal),
    },
    user: createOwnerScopeApi<GitHubUserAttestationTarget>("user"),
    downloadBundle: (input, signal) =>
      invoke("github_attestation_download_bundle", input, signal),
  };
}
