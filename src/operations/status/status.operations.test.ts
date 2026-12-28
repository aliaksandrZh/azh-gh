import { afterEach, describe, expect, it, vi } from "vitest";
import { GitHubAbortError, GitHubHttpError } from "../../client/github-errors.ts";
import { createGitHubClient } from "../../client/github-client.ts";
import { GitHubOperationInputError } from "../operation-errors.ts";

const options = {
  token: "consumer-token",
  endpoints: {
    restBaseUrl: "https://api.example.test/api/v3",
    graphqlUrl: "https://api.example.test/api/graphql",
    webBaseUrl: "https://example.test",
  },
  retry: false as const,
};

const commitStatus = {
  id: 101,
  state: "success",
  description: "All checks passed",
  target_url: "https://ci.example.test/runs/101",
  context: "continuous-integration",
  created_at: "2026-12-27T00:00:00Z",
  updated_at: "2026-12-27T00:01:00Z",
  creator: { login: "ci-app" },
  url: "https://api.example.test/statuses/101",
};

const combinedStatus = {
  state: "success",
  sha: "abc123",
  total_count: 2,
  statuses: [commitStatus],
  commit_url: "https://api.example.test/commits/abc123",
  url: "https://api.example.test/commits/abc123/status",
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub legacy commit status operations", () => {
  it("gets the combined status for a reference and forwards pagination", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      expect(url.pathname).toBe(
        "/api/v3/repos/octo-org/octo-repo/commits/feature%2Fbranch/status",
      );
      expect(url.searchParams.get("per_page")).toBe("50");
      expect(url.searchParams.get("page")).toBe("2");
      return Response.json(combinedStatus);
    });
    const github = createGitHubClient({ ...options, fetch });

    const status = await github.commitStatuses.getCombined({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "feature/branch",
      per_page: 50,
      page: 2,
    });

    expect(status.state).toBe("success");
    expect(status.total_count).toBe(2);
    expect(status.statuses[0]?.context).toBe("continuous-integration");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("lists individual statuses in API order with pagination", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      expect(url.pathname).toBe(
        "/api/v3/repos/octo-org/octo-repo/commits/abc123/statuses",
      );
      expect(url.search).toBe("?per_page=25&page=3");
      return Response.json([commitStatus]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const statuses = await github.commitStatuses.list({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "abc123",
      per_page: 25,
      page: 3,
    });

    expect(statuses).toHaveLength(1);
    expect(statuses[0]?.context).toBe("continuous-integration");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("creates a commit status using the legacy statuses endpoint", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe(
        "/api/v3/repos/octo-org/octo-repo/statuses/release%2Fv1.2.3",
      );
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        state: "pending",
        target_url: "https://ci.example.test/runs/202",
        description: "Release build is running",
        context: "release-build",
      });
      return Response.json({
        ...commitStatus,
        state: "pending",
        context: "release-build",
      }, { status: 201 });
    });
    const github = createGitHubClient({ ...options, fetch });

    const created = await github.commitStatuses.create({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "release/v1.2.3",
      state: "pending",
      target_url: "https://ci.example.test/runs/202",
      description: "Release build is running",
      context: "release-build",
    });

    expect(created.state).toBe("pending");
    expect(created.context).toBe("release-build");
  });

  it("allows nullable target and description fields and preserves the default context omission", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(JSON.parse(String(init?.body))).toEqual({
        state: "success",
        target_url: null,
        description: null,
      });
      return Response.json({ ...commitStatus, target_url: null, description: null });
    });
    const github = createGitHubClient({ ...options, fetch });

    const created = await github.commitStatuses.create({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "abc123",
      state: "success",
      target_url: null,
      description: null,
    });

    expect(created.target_url).toBeNull();
    expect(created.description).toBeNull();
  });

  it("keeps commit statuses distinct from check runs in the canonical registry", () => {
    const github = createGitHubClient(options);
    const statusOperations = github.operations.list()
      .filter(operation => operation.domain === "status");

    expect(statusOperations.map(operation => operation.name).sort()).toEqual([
      "github_commit_status_create",
      "github_commit_status_get_combined",
      "github_commit_status_list",
    ]);
    expect(statusOperations.filter(operation => operation.access === "read")).toHaveLength(2);
    expect(statusOperations.filter(operation => operation.access === "write")).toHaveLength(1);
    expect(github.operations.get("github_check_run_create")?.domain).toBe("check");
  });

  it("rejects invalid status states, page bounds, and overlong descriptions before requests", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.commitStatuses.create({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "abc123",
      state: "unknown" as never,
    })).rejects.toBeInstanceOf(GitHubOperationInputError);

    await expect(github.commitStatuses.list({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "abc123",
      per_page: 101,
    })).rejects.toBeInstanceOf(GitHubOperationInputError);

    await expect(github.commitStatuses.getCombined({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "abc123",
      page: 0,
    })).rejects.toBeInstanceOf(GitHubOperationInputError);

    await expect(github.commitStatuses.create({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "abc123",
      state: "failure",
      description: "x".repeat(141),
    })).rejects.toBeInstanceOf(GitHubOperationInputError);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("propagates GitHub permission failures and caller cancellation", async () => {
    const forbiddenFetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ message: "Resource not accessible by integration" }, { status: 403 }),
    );
    const forbiddenClient = createGitHubClient({ ...options, fetch: forbiddenFetch });

    await expect(forbiddenClient.commitStatuses.create({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "abc123",
      state: "success",
    })).rejects.toBeInstanceOf(GitHubHttpError);

    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });
    const controller = new AbortController();
    controller.abort();

    await expect(github.commitStatuses.list({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "abc123",
    }, controller.signal)).rejects.toBeInstanceOf(GitHubAbortError);

    expect(fetch).not.toHaveBeenCalled();
  });
});
