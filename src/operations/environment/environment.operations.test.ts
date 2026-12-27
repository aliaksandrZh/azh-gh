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

const environment = {
  id: 101,
  name: "staging/eu",
  url: "https://api.example.test/repos/octo-org/octo-repo/environments/staging%2Feu",
  html_url: "https://example.test/octo-org/octo-repo/deployments/activity_log",
  created_at: "2026-12-27T00:00:00Z",
  updated_at: "2026-12-27T01:00:00Z",
  protection_rules: [
    { id: 22, type: "wait_timer", wait_timer: 30 },
    { id: 23, type: "required_reviewers", prevent_self_review: true },
  ],
  deployment_branch_policy: {
    protected_branches: false,
    custom_branch_policies: true,
  },
};

const branchPolicy = {
  id: 777,
  name: "release/*",
  type: "branch",
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub deployment environment operations", () => {
  it("lists environments with pagination", async () => {
    const calls: Array<{ path: string; method: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method ?? "GET",
        query: url.search,
      });
      return Response.json({
        total_count: 1,
        environments: [environment],
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.environments.list({
      owner: "octo-org",
      repo: "octo-repo",
      per_page: 50,
      page: 2,
    });

    expect(result.environments[0]?.name).toBe("staging/eu");
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/environments",
        method: "GET",
        query: "?per_page=50&page=2",
      },
    ]);
  });

  it("gets an environment and URL-encodes the environment name", async () => {
    const paths: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      paths.push(new URL(String(input)).pathname);
      return Response.json(environment);
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.environments.get({
      owner: "octo-org",
      repo: "octo-repo",
      environmentName: "staging/eu",
    });

    expect(result.deployment_branch_policy?.custom_branch_policies).toBe(true);
    expect(paths).toEqual([
      "/api/v3/repos/octo-org/octo-repo/environments/staging%2Feu",
    ]);
  });

  it("creates or updates an environment with protection and branch policy settings", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe(
        "/api/v3/repos/octo-org/octo-repo/environments/staging%2Feu",
      );
      expect(init?.method).toBe("PUT");
      expect(JSON.parse(String(init?.body))).toEqual({
        wait_timer: 30,
        prevent_self_review: true,
        reviewers: [
          { type: "User", id: 11 },
          { type: "Team", id: 22 },
        ],
        deployment_branch_policy: {
          protected_branches: false,
          custom_branch_policies: true,
        },
      });
      return Response.json(environment);
    });
    const github = createGitHubClient({ ...options, fetch });

    const updated = await github.environments.createOrUpdate({
      owner: "octo-org",
      repo: "octo-repo",
      environmentName: "staging/eu",
      wait_timer: 30,
      prevent_self_review: true,
      reviewers: [
        { type: "User", id: 11 },
        { type: "Team", id: 22 },
      ],
      deployment_branch_policy: {
        protected_branches: false,
        custom_branch_policies: true,
      },
    });

    expect(updated.id).toBe(101);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("deletes environments as destructive operations", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe(
        "/api/v3/repos/octo-org/octo-repo/environments/staging",
      );
      expect(init?.method).toBe("DELETE");
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.environments.delete({
      owner: "octo-org",
      repo: "octo-repo",
      environmentName: "staging",
    });

    expect(github.operations.get("github_environment_delete")?.access)
      .toBe("destructive");
  });

  it("lists and creates custom deployment branch policies", async () => {
    const calls: Array<{ path: string; method: string; query: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      calls.push({
        path: url.pathname,
        method,
        query: url.search,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      if (method === "GET") {
        return Response.json({ total_count: 1, branch_policies: [branchPolicy] });
      }
      return Response.json(branchPolicy, { status: 200 });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      environmentName: "staging/eu",
    };

    const policies = await github.environments.listBranchPolicies({
      ...identity,
      per_page: 50,
      page: 3,
    });
    const created = await github.environments.createBranchPolicy({
      ...identity,
      name: "release/*",
      type: "branch",
    });

    expect(policies.branch_policies[0]?.name).toBe("release/*");
    expect(created.id).toBe(777);
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/environments/staging%2Feu/deployment-branch-policies",
        method: "GET",
        query: "?per_page=50&page=3",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/environments/staging%2Feu/deployment-branch-policies",
        method: "POST",
        query: "",
        body: { name: "release/*", type: "branch" },
      },
    ]);
  });

  it("gets, updates, and deletes a custom deployment branch policy", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method ?? "GET",
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      if (init?.method === "DELETE") return new Response(null, { status: 204 });
      return Response.json(branchPolicy);
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      environmentName: "staging",
      policyId: 777,
    };

    const current = await github.environments.getBranchPolicy(identity);
    const updated = await github.environments.updateBranchPolicy({
      ...identity,
      name: "release/v*",
    });
    await github.environments.deleteBranchPolicy(identity);

    expect(current.id).toBe(777);
    expect(updated.name).toBe("release/*");
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/environments/staging/deployment-branch-policies/777",
        method: "GET",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/environments/staging/deployment-branch-policies/777",
        method: "PUT",
        body: { name: "release/v*" },
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/environments/staging/deployment-branch-policies/777",
        method: "DELETE",
      },
    ]);
    expect(github.operations.get("github_environment_delete_branch_policy")?.access)
      .toBe("destructive");
  });

  it("registers nine environment and branch policy operations", () => {
    const github = createGitHubClient(options);
    const operations = github.operations
      .list()
      .filter(operation => operation.domain === "environment");

    expect(operations).toHaveLength(9);
    expect(new Set(operations.map(operation => operation.name)).size).toBe(9);
  });
});
