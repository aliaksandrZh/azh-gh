import { afterEach, describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../../client/github.client.ts";
import { GitHubRedirectError } from "../../client/github-errors.ts";

const options = {
  token: "consumer-token",
  endpoints: {
    restBaseUrl: "https://api.example.test/api/v3",
    graphqlUrl: "https://api.example.test/api/graphql",
    webBaseUrl: "https://example.test",
  },
  retry: false as const,
};

const attestation = {
  repository_id: 123,
  bundle_url: "https://attestations.blob.core.windows.net/bundles/attestation.json?sig=signed",
  initiator: "user",
};

const attestationList = {
  attestations: [attestation],
};

const sigstoreBundle = {
  mediaType: "application/vnd.dev.sigstore.bundle+json;version=0.3",
  verificationMaterial: {
    tlogEntries: [],
    certificate: { rawBytes: "Y2VydA==" },
  },
  dsseEnvelope: {
    payloadType: "application/vnd.in-toto+json",
    payload: "eyJzdWJqZWN0cyI6W119",
    signatures: [{ sig: "c2ln", keyid: "" }],
  },
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub repository attestations", () => {
  it("creates a Sigstore attestation bundle for a repository", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe(
        "/api/v3/repos/octo-org/octo-repo/attestations",
      );
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({ bundle: sigstoreBundle });
      return Response.json({ id: 501 }, { status: 201 });
    });
    const github = createGitHubClient({ ...options, fetch });

    const created = await github.attestations.repository.create({
      owner: "octo-org",
      repo: "octo-repo",
      bundle: sigstoreBundle,
    });

    expect(created.id).toBe(501);
  });

  it("lists repository attestations by SHA-256 subject digest with cursor filters", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      expect(url.pathname).toBe(
        "/api/v3/repos/octo-org/octo-repo/attestations/sha256%3Aabc123",
      );
      expect(url.search).toBe(
        "?per_page=50&before=older&after=newer&predicate_type=provenance",
      );
      return Response.json(attestationList);
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.attestations.repository.list({
      owner: "octo-org",
      repo: "octo-repo",
      subjectDigest: "sha256:abc123",
      per_page: 50,
      before: "older",
      after: "newer",
      predicate_type: "provenance",
    });

    expect(result.attestations[0]?.repository_id).toBe(123);
  });
});

describe("GitHub organization attestations", () => {
  it("lists attestations by digest and by bulk subject digests", async () => {
    const calls: Array<{ path: string; method: string; query: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method ?? "GET",
        query: url.search,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      return Response.json(attestationList);
    });
    const github = createGitHubClient({ ...options, fetch });
    const digest = {
      organization: "octo-org",
      subjectDigest: "sha256:abc123",
    };

    const listed = await github.attestations.organization.list(digest);
    const bulk = await github.attestations.organization.listBulk({
      organization: "octo-org",
      subjectDigests: ["sha256:abc123", "sha256:def456"],
      per_page: 50,
      after: "cursor-next",
      predicate_type: "sbom",
    });

    expect(listed.attestations[0]?.initiator).toBe("user");
    expect(bulk.attestations).toHaveLength(1);
    expect(calls).toEqual([
      {
        path: "/api/v3/orgs/octo-org/attestations/sha256%3Aabc123",
        method: "GET",
        query: "",
      },
      {
        path: "/api/v3/orgs/octo-org/attestations/bulk-list",
        method: "POST",
        query: "?per_page=50&after=cursor-next",
        body: {
          subject_digests: ["sha256:abc123", "sha256:def456"],
          predicate_type: "sbom",
        },
      },
    ]);
  });

  it("lists repositories that have attestations", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v3/orgs/octo-org/attestations/repositories");
      expect(url.search).toBe("?per_page=30&predicate_type=provenance");
      return Response.json([{ id: 123, name: "api", full_name: "octo-org/api" }]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const repositories = await github.attestations.organization.listRepositories({
      organization: "octo-org",
      per_page: 30,
      predicate_type: "provenance",
    });

    expect(repositories[0]?.full_name).toBe("octo-org/api");
  });

  it("submits bulk, digest, and ID deletion requests with destructive classification", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method ?? "GET",
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.attestations.organization.deleteBulk({
      organization: "octo-org",
      subjectDigests: ["sha256:abc123", "sha256:def456"],
    });
    await github.attestations.organization.deleteByDigest({
      organization: "octo-org",
      subjectDigest: "sha256:abc123",
    });
    await github.attestations.organization.deleteById({
      organization: "octo-org",
      attestationId: 501,
    });

    expect(calls).toEqual([
      {
        path: "/api/v3/orgs/octo-org/attestations/delete-request",
        method: "POST",
        body: { subject_digests: ["sha256:abc123", "sha256:def456"] },
      },
      {
        path: "/api/v3/orgs/octo-org/attestations/digest/sha256%3Aabc123",
        method: "DELETE",
      },
      {
        path: "/api/v3/orgs/octo-org/attestations/501",
        method: "DELETE",
      },
    ]);
    expect(github.operations.get("github_attestation_organization_delete_bulk")?.access)
      .toBe("destructive");
    expect(github.operations.get("github_attestation_organization_delete_by_id")?.access)
      .toBe("destructive");
  });
});

describe("GitHub user attestations", () => {
  it("lists user attestations by digest and bulk digest request", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method ?? "GET",
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      return Response.json(attestationList);
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.attestations.user.list({
      username: "octocat",
      subjectDigest: "sha256:abc123",
    });
    await github.attestations.user.listBulk({
      username: "octocat",
      subjectDigests: ["sha256:abc123"],
    });

    expect(calls).toEqual([
      {
        path: "/api/v3/users/octocat/attestations/sha256%3Aabc123",
        method: "GET",
      },
      {
        path: "/api/v3/users/octocat/attestations/bulk-list",
        method: "POST",
        body: { subject_digests: ["sha256:abc123"] },
      },
    ]);
  });

  it("submits bulk, digest, and ID deletion requests", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method ?? "GET",
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.attestations.user.deleteBulk({
      username: "octocat",
      subjectDigests: ["sha256:abc123"],
    });
    await github.attestations.user.deleteByDigest({
      username: "octocat",
      subjectDigest: "sha256:abc123",
    });
    await github.attestations.user.deleteById({
      username: "octocat",
      attestationId: 502,
    });

    expect(calls).toEqual([
      {
        path: "/api/v3/users/octocat/attestations/delete-request",
        method: "POST",
        body: { subject_digests: ["sha256:abc123"] },
      },
      {
        path: "/api/v3/users/octocat/attestations/digest/sha256%3Aabc123",
        method: "DELETE",
      },
      {
        path: "/api/v3/users/octocat/attestations/502",
        method: "DELETE",
      },
    ]);
  });
});

describe("GitHub attestation bundle downloads", () => {
  it("downloads a signed bundle without forwarding the GitHub token", async () => {
    const calls: Array<{ url: string; authorization: string | null }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        url: String(input),
        authorization: new Headers(init?.headers).get("authorization"),
      });
      return new Response("bundle bytes");
    });
    const github = createGitHubClient({ ...options, fetch });

    const response = await github.attestations.downloadBundle({
      bundleUrl: attestation.bundle_url,
    });

    await expect(response.text()).resolves.toBe("bundle bytes");
    expect(calls).toEqual([{
      url: attestation.bundle_url,
      authorization: null,
    }]);
  });

  it("rejects bundle URLs outside the configured download host allowlist", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.attestations.downloadBundle({
      bundleUrl: "https://attacker.example.test/attestation.json",
    })).rejects.toBeInstanceOf(GitHubRedirectError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("registers fourteen attestation operations with correct access classifications", () => {
    const github = createGitHubClient(options);
    const operations = github.operations.list()
      .filter(operation => operation.domain === "attestation");

    expect(operations).toHaveLength(14);
    expect(new Set(operations.map(operation => operation.name)).size).toBe(14);
    expect(operations.every(operation => /^[a-z][a-z0-9-]*$/.test(operation.action))).toBe(true);
    expect(github.operations.get("github_attestation_repository_create")?.access).toBe("write");
    expect(github.operations.get("github_attestation_organization_delete_by_digest")?.access)
      .toBe("destructive");
    expect(github.operations.get("github_attestation_download_bundle")?.access).toBe("read");
  });
});
