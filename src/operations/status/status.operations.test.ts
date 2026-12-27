import { afterEach, describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../../client/github.client.ts";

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

describe("GitHub commit status operations", () => {
  it("gets the combined commit status for a reference", async () => {
    const calls: Array<{ path: string; method: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method ?? "GET",
      });
      return Response.json(combinedStatus);
    });
    const github = createGitHubClient({ ...options, fetch });

    const status = await github.commitStatuses.getCombined({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "feature/branch",
    });

    expect(status.state).toBe("success");
    expect(status.total_count).toBe(2);
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/commits/feature%2Fbranch/status",
        method: "GET",
      },
    ]);
  });

  it("lists individual commit statuses with pagination", async () => {
    const calls: Array<{ path: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      calls.push({ path: url.pathname, query: url.search });
      return Response.json([commitStatus]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const statuses = await github.commitStatuses.list({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "abc123",
      per_page: 50,
      page: 2,
    });

    expect(statuses[0]?.context).toBe("continuous-integration");
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/commits/abc123/statuses",
        query: "?per_page=50&page=2",
      },
    ]);
  });

  it("creates a commit status with the requested context", async () => {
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

  it("registers three commit status operations with read and write classifications", () => {
    const github = createGitHubClient(options);
    const operations = github.operations.list()
      .filter(operation => operation.domain === "status");

    expect(operations).toHaveLength(3);
    expect(new Set(operations.map(operation => operation.name)).size).toBe(3);
    expect(github.operations.get("github_commit_status_get_combined")?.access).toBe("read");
    expect(github.operations.get("github_commit_status_list")?.access).toBe("read");
    expect(github.operations.get("github_commit_status_create")?.access).toBe("write");
  });
});
