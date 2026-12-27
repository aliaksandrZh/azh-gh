import { afterEach, describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../../client/github.client.ts";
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

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("GitHub Actions operations", () => {
  it("lists workflows for a repository", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v3/repos/octo-org/octo-repo/actions/workflows");
      return Response.json({
        total_count: 1,
        workflows: [
          {
            id: 101,
            name: "CI",
            path: ".github/workflows/ci.yml",
            state: "active",
            html_url: "https://example.test/workflows/101",
          },
        ],
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.actions.listWorkflows({
      owner: "octo-org",
      repo: "octo-repo",
    });

    expect(result.total_count).toBe(1);
    expect(result.workflows[0]?.name).toBe("CI");
  });

  it("dispatches a workflow with a ref and inputs", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(String(input)).toBe(
        "https://api.example.test/api/v3/repos/octo-org/octo-repo/actions/workflows/ci.yml/dispatches",
      );
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        ref: "main",
        inputs: { environment: "test", run_e2e: true },
      });
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.actions.dispatchWorkflow({
        owner: "octo-org",
        repo: "octo-repo",
        workflowId: "ci.yml",
        ref: "main",
        inputs: { environment: "test", run_e2e: true },
      }),
    ).resolves.toBeUndefined();
  });

  it("enables and disables workflows", async () => {
    const methods: string[] = [];
    const paths: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      methods.push(init?.method ?? "GET");
      paths.push(new URL(String(input)).pathname);
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      workflowId: "101",
    };

    await github.actions.enableWorkflow(identity);
    await github.actions.disableWorkflow(identity);

    expect(methods).toEqual(["PUT", "PUT"]);
    expect(paths[0]?.endsWith("/actions/workflows/101/enable")).toBe(true);
    expect(paths[1]?.endsWith("/actions/workflows/101/disable")).toBe(true);
  });

  it("lists workflow runs with filters", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v3/repos/octo-org/octo-repo/actions/workflows/ci.yml/runs");
      expect(url.searchParams.get("branch")).toBe("main");
      expect(url.searchParams.get("status")).toBe("completed");
      expect(url.searchParams.get("per_page")).toBe("20");
      return Response.json({
        total_count: 1,
        workflow_runs: [
          {
            id: 200,
            run_number: 4,
            status: "completed",
            conclusion: "success",
            html_url: "https://example.test/runs/200",
            workflow_id: 101,
          },
        ],
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.actions.listRuns({
      owner: "octo-org",
      repo: "octo-repo",
      workflowId: "ci.yml",
      branch: "main",
      status: "completed",
      per_page: 20,
    });

    expect(result.workflow_runs[0]?.conclusion).toBe("success");
  });

  it("cancels, reruns, and re-runs failed jobs using separate endpoints", async () => {
    const methods: string[] = [];
    const paths: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      methods.push(init?.method ?? "GET");
      paths.push(new URL(String(input)).pathname);
      return new Response(null, { status: 202 });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      runId: 200,
    };

    await github.actions.cancelRun(identity);
    await github.actions.rerun(identity);
    await github.actions.rerunFailedJobs(identity);

    expect(methods).toEqual(["POST", "POST", "POST"]);
    expect(paths.map(path => path.split("/").at(-1))).toEqual([
      "cancel",
      "rerun",
      "rerun-failed-jobs",
    ]);
  });

  it("lists jobs and artifacts", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async input => {
        expect(new URL(String(input)).pathname).toBe(
          "/api/v3/repos/octo-org/octo-repo/actions/runs/200/jobs",
        );
        return Response.json({
          total_count: 1,
          jobs: [
            {
              id: 301,
              name: "test",
              status: "completed",
              conclusion: "success",
              html_url: "https://example.test/jobs/301",
            },
          ],
        });
      })
      .mockImplementationOnce(async input => {
        expect(new URL(String(input)).pathname).toBe(
          "/api/v3/repos/octo-org/octo-repo/actions/runs/200/artifacts",
        );
        return Response.json({
          total_count: 1,
          artifacts: [
            {
              id: 401,
              name: "test-results",
              expired: false,
              size_in_bytes: 4096,
              archive_download_url: "https://api.example.test/artifacts/401",
            },
          ],
        });
      });
    const github = createGitHubClient({ ...options, fetch });

    const jobs = await github.actions.listJobs({
      owner: "octo-org",
      repo: "octo-repo",
      runId: 200,
    });
    const artifacts = await github.actions.listArtifacts({
      owner: "octo-org",
      repo: "octo-repo",
      runId: 200,
    });

    expect(jobs.jobs[0]?.name).toBe("test");
    expect(artifacts.artifacts[0]?.name).toBe("test-results");
  });

  it("watches a workflow run until it completes", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        Response.json({
          id: 501,
          run_number: 1,
          status: "in_progress",
          conclusion: null,
          html_url: "https://example.test/runs/501",
          workflow_id: 101,
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          id: 501,
          run_number: 1,
          status: "completed",
          conclusion: "success",
          html_url: "https://example.test/runs/501",
          workflow_id: 101,
        }),
      );
    const github = createGitHubClient({ ...options, fetch });

    const promise = github.actions.watchRun(
      {
        owner: "octo-org",
        repo: "octo-repo",
        runId: 501,
        intervalMs: 250,
        timeoutMs: 1_000,
      },
    );
    await vi.advanceTimersByTimeAsync(250);
    const run = await promise;

    expect(run.status).toBe("completed");
    expect(run.conclusion).toBe("success");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("downloads workflow artifacts and run logs through credential-safe redirects", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        expect(new Headers(init?.headers).get("authorization")).toBe("Bearer consumer-token");
        return new Response(null, {
          status: 302,
          headers: {
            location: "https://objects.githubusercontent.com/github-production/artifact.zip?signature=secret",
          },
        });
      })
      .mockImplementationOnce(async (_input, init) => {
        expect(new Headers(init?.headers).get("authorization")).toBeNull();
        return new Response("artifact-bytes");
      })
      .mockImplementationOnce(async (_input, init) => {
        expect(new Headers(init?.headers).get("authorization")).toBe("Bearer consumer-token");
        return new Response(null, {
          status: 302,
          headers: {
            location: "https://objects.githubusercontent.com/github-production/logs.zip?signature=secret",
          },
        });
      })
      .mockImplementationOnce(async (_input, init) => {
        expect(new Headers(init?.headers).get("authorization")).toBeNull();
        return new Response("log-bytes");
      });
    const github = createGitHubClient({ ...options, fetch });

    const artifact = await github.actions.downloadArtifact({
      owner: "octo-org",
      repo: "octo-repo",
      artifactId: 401,
    });
    const logs = await github.actions.downloadRunLogs({
      owner: "octo-org",
      repo: "octo-repo",
      runId: 200,
    });

    await expect(artifact.text()).resolves.toBe("artifact-bytes");
    await expect(logs.text()).resolves.toBe("log-bytes");
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("validates workflow and run identifiers before requesting GitHub", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.actions.getRun({ owner: "octo-org", repo: "octo-repo", runId: 0 }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);
    await expect(
      github.actions.getWorkflow({ owner: "octo-org", repo: "octo-repo", workflowId: "" }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("registers Actions operations with stable names and access classifications", () => {
    const github = createGitHubClient(options);
    const operations = github.operations.list().filter(operation => operation.domain === "actions");

    expect(operations).toHaveLength(16);
    expect(github.operations.get("github_actions_cancel_run")?.access).toBe("write");
    expect(github.operations.get("github_actions_get_run")?.access).toBe("read");
  });
});
