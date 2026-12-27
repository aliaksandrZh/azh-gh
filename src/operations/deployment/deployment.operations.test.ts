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

const deployment = {
  id: 42,
  sha: "abc123",
  ref: "refs/heads/main",
  task: "deploy",
  payload: { version: "1.2.3" },
  environment: "production",
  description: "Deploy release",
  created_at: "2026-12-27T00:00:00Z",
  updated_at: "2026-12-27T00:00:00Z",
  statuses_url: "https://api.example.test/deployments/42/statuses",
  repository_url: "https://api.example.test/repos/octo-org/octo-repo",
  transient_environment: false,
  production_environment: true,
};

const status = {
  id: 101,
  state: "success",
  description: "Deployment finished successfully",
  environment: "production",
  target_url: "https://example.test/deployment/42",
  log_url: "https://example.test/deployment/42/logs",
  environment_url: "https://production.example.test",
  created_at: "2026-12-27T00:15:00Z",
  updated_at: "2026-12-27T00:15:00Z",
  deployment_url: "https://api.example.test/deployments/42",
  repository_url: "https://api.example.test/repos/octo-org/octo-repo",
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub deployment operations", () => {
  it("lists deployments with the documented filters and pagination", async () => {
    const calls: Array<{ path: string; method: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method ?? "GET",
        query: url.search,
      });
      return Response.json([deployment]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const deployments = await github.deployments.list({
      owner: "octo-org",
      repo: "octo-repo",
      sha: "abc123",
      ref: "main",
      task: "deploy",
      environment: "production",
      per_page: 50,
      page: 2,
    });

    expect(deployments[0]?.id).toBe(42);
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/deployments",
        method: "GET",
        query: "?sha=abc123&ref=main&task=deploy&environment=production&per_page=50&page=2",
      },
    ]);
  });

  it("creates a deployment with ref, contexts, payload, and environment policy", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe(
        "/api/v3/repos/octo-org/octo-repo/deployments",
      );
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        ref: "release/v1.2.3",
        task: "deploy:migrations",
        auto_merge: false,
        required_contexts: [],
        payload: { version: "1.2.3", initiatedBy: "release-bot" },
        environment: "staging",
        description: "Deploy candidate",
        transient_environment: true,
        production_environment: false,
      });
      return Response.json(deployment, { status: 201 });
    });
    const github = createGitHubClient({ ...options, fetch });

    const created = await github.deployments.create({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "release/v1.2.3",
      task: "deploy:migrations",
      auto_merge: false,
      required_contexts: [],
      payload: { version: "1.2.3", initiatedBy: "release-bot" },
      environment: "staging",
      description: "Deploy candidate",
      transient_environment: true,
      production_environment: false,
    });

    expect(created.id).toBe(42);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("gets and deletes a deployment and classifies deletion as destructive", async () => {
    const calls: Array<{ path: string; method: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method ?? "GET",
      });
      if (init?.method === "DELETE") return new Response(null, { status: 204 });
      return Response.json(deployment);
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      deploymentId: 42,
    };

    const fetched = await github.deployments.get(identity);
    await github.deployments.delete(identity);

    expect(fetched.id).toBe(42);
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/deployments/42",
        method: "GET",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/deployments/42",
        method: "DELETE",
      },
    ]);
    expect(github.operations.get("github_deployment_delete")?.access).toBe("destructive");
  });

  it("lists prior statuses and creates a deployment status", async () => {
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
      if (method === "GET") return Response.json([status]);
      return Response.json(status, { status: 201 });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      deploymentId: 42,
    };

    const statuses = await github.deployments.listStatuses({
      ...identity,
      per_page: 50,
      page: 2,
    });
    const created = await github.deployments.createStatus({
      ...identity,
      state: "success",
      log_url: "https://example.test/deployment/42/logs",
      description: "Deployment finished successfully",
      environment: "production",
      environment_url: "https://production.example.test",
      auto_inactive: false,
    });

    expect(statuses[0]?.state).toBe("success");
    expect(created.id).toBe(101);
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/deployments/42/statuses",
        method: "GET",
        query: "?per_page=50&page=2",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/deployments/42/statuses",
        method: "POST",
        query: "",
        body: {
          state: "success",
          log_url: "https://example.test/deployment/42/logs",
          description: "Deployment finished successfully",
          environment: "production",
          environment_url: "https://production.example.test",
          auto_inactive: false,
        },
      },
    ]);
  });

  it("gets a deployment status and validates both IDs", async () => {
    const paths: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      paths.push(new URL(String(input)).pathname);
      return Response.json(status);
    });
    const github = createGitHubClient({ ...options, fetch });

    const fetched = await github.deployments.getStatus({
      owner: "octo-org",
      repo: "octo-repo",
      deploymentId: 42,
      statusId: 101,
    });

    expect(fetched.state).toBe("success");
    expect(paths).toEqual([
      "/api/v3/repos/octo-org/octo-repo/deployments/42/statuses/101",
    ]);
  });

  it("registers seven deployment operations with distinct access classifications", () => {
    const github = createGitHubClient(options);
    const deployments = github.operations
      .list()
      .filter(operation => operation.domain === "deployment");

    expect(deployments).toHaveLength(7);
    expect(new Set(deployments.map(operation => operation.name)).size).toBe(7);
    expect(github.operations.get("github_deployment_create")?.access).toBe("write");
    expect(github.operations.get("github_deployment_create_status")?.access).toBe("write");
    expect(github.operations.get("github_deployment_delete")?.access).toBe("destructive");
  });
});
