import { afterEach, describe, expect, it, vi } from "vitest";
import { GitHubAbortError } from "../../client/github-errors.ts";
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
      expect(url.searchParams.get("created")).toBe(">=2026-01-01");
      expect(url.searchParams.get("check_suite_id")).toBe("456");
      expect(url.searchParams.get("head_sha")).toBe("abc123");
      expect(url.searchParams.get("exclude_pull_requests")).toBe("true");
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
      created: ">=2026-01-01",
      check_suite_id: 456,
      head_sha: "abc123",
      exclude_pull_requests: true,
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
      })
      .mockImplementationOnce(async (_input, init) => {
        expect(new Headers(init?.headers).get("authorization")).toBe("Bearer consumer-token");
        return new Response(null, {
          status: 302,
          headers: {
            location: "https://objects.githubusercontent.com/github-production/job-logs.zip?signature=secret",
          },
        });
      })
      .mockImplementationOnce(async (_input, init) => {
        expect(new Headers(init?.headers).get("authorization")).toBeNull();
        return new Response("job-log-bytes");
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
    const jobLogs = await github.actions.downloadJobLogs({
      owner: "octo-org",
      repo: "octo-repo",
      jobId: 301,
    });

    await expect(artifact.text()).resolves.toBe("artifact-bytes");
    await expect(logs.text()).resolves.toBe("log-bytes");
    await expect(jobLogs.text()).resolves.toBe("job-log-bytes");
    expect(fetch).toHaveBeenCalledTimes(6);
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


  it("gets one workflow run attempt and lists its jobs", async () => {
    const calls: Array<{ path: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      calls.push({ path: url.pathname, query: url.search });
      if (url.pathname.endsWith("/jobs")) {
        return Response.json({
          total_count: 1,
          jobs: [{
            id: 401,
            name: "test",
            status: "completed",
            conclusion: "success",
            html_url: "https://example.test/jobs/401",
          }],
        });
      }
      return Response.json({
        id: 200,
        run_number: 4,
        run_attempt: 2,
        status: "completed",
        conclusion: "success",
        html_url: "https://example.test/runs/200",
        workflow_id: 101,
      });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      runId: 200,
      attemptNumber: 2,
    };

    const run = await github.actions.getRunAttempt({
      ...identity,
      exclude_pull_requests: true,
    });
    const jobs = await github.actions.listJobsForRunAttempt({
      ...identity,
      per_page: 50,
      page: 2,
    });

    expect(run.run_attempt).toBe(2);
    expect(jobs.jobs[0]?.id).toBe(401);
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/runs/200/attempts/2",
        query: "?exclude_pull_requests=true",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/runs/200/attempts/2/jobs",
        query: "?per_page=50&page=2",
      },
    ]);
  });

  it("downloads one workflow run attempt log archive without forwarding credentials", async () => {
    const calls: Array<{ url: string; authorization: string | null }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = String(input);
      const authorization = new Headers(init?.headers).get("authorization");
      calls.push({ url, authorization });
      if (calls.length === 1) {
        expect(new URL(url).pathname).toBe(
          "/api/v3/repos/octo-org/octo-repo/actions/runs/200/attempts/2/logs",
        );
        return new Response(null, {
          status: 302,
          headers: {
            location: "https://objects.githubusercontent.com/github-production/attempt-2.zip?signature=secret",
          },
        });
      }
      return new Response("attempt-log-bytes");
    });
    const github = createGitHubClient({ ...options, fetch });

    const logs = await github.actions.downloadRunAttemptLogs({
      owner: "octo-org",
      repo: "octo-repo",
      runId: 200,
      attemptNumber: 2,
    });

    await expect(logs.text()).resolves.toBe("attempt-log-bytes");
    expect(calls).toHaveLength(2);
    expect(calls[0]?.authorization).toBe("Bearer consumer-token");
    expect(calls[1]?.authorization).toBeNull();
  });

  it("supports rerun options, rerunning one job, force cancellation, deletion, and fork approval", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method ?? "GET",
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      return new Response(null, {
        status: init?.method === "DELETE" ? 204 : 202,
      });
    });
    const github = createGitHubClient({ ...options, fetch });
    const run = {
      owner: "octo-org",
      repo: "octo-repo",
      runId: 200,
    };

    await github.actions.rerun({
      ...run,
      enable_debug_logging: true,
    });
    await github.actions.rerunFailedJobs({
      ...run,
      enable_debug_logging: false,
    });
    await github.actions.rerunJob({
      owner: run.owner,
      repo: run.repo,
      jobId: 401,
      enable_debug_logging: true,
      enable_debugger: true,
    });
    await github.actions.forceCancelRun(run);
    await github.actions.deleteRun(run);
    await github.actions.deleteRunLogs(run);
    await github.actions.approveRun(run);

    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/runs/200/rerun",
        method: "POST",
        body: { enable_debug_logging: true },
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/runs/200/rerun-failed-jobs",
        method: "POST",
        body: { enable_debug_logging: false },
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/jobs/401/rerun",
        method: "POST",
        body: {
          enable_debug_logging: true,
          enable_debugger: true,
        },
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/runs/200/force-cancel",
        method: "POST",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/runs/200",
        method: "DELETE",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/runs/200/logs",
        method: "DELETE",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/runs/200/approve",
        method: "POST",
      },
    ]);
  });

  it("lists run approvals and pending deployments and reviews pending deployments", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const path = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      calls.push({
        path,
        method,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      if (method === "POST") return new Response(null, { status: 200 });
      if (path.endsWith("/approvals")) {
        return Response.json([{ state: "approved", comment: "Looks good." }]);
      }
      return Response.json([{
        environment: { id: 601, name: "staging" },
        wait_timer: 0,
        current_user_can_approve: true,
      }]);
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      runId: 200,
    };

    const approvals = await github.actions.getRunApprovals(identity);
    const pending = await github.actions.getPendingDeployments(identity);
    await github.actions.reviewPendingDeployments({
      ...identity,
      environment_ids: [601, 602],
      state: "approved",
      comment: "Release checks passed.",
    });

    expect(approvals[0]?.state).toBe("approved");
    expect(pending[0]?.environment).toEqual({ id: 601, name: "staging" });
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/runs/200/approvals",
        method: "GET",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/runs/200/pending_deployments",
        method: "GET",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/runs/200/pending_deployments",
        method: "POST",
        body: {
          environment_ids: [601, 602],
          state: "approved",
          comment: "Release checks passed.",
        },
      },
    ]);
  });


  it("requires a review comment and rejects impossible watch timeouts before making requests", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });
    await expect(
      github.actions.reviewPendingDeployments({
        owner: "octo-org",
        repo: "octo-repo",
        runId: 200,
        environment_ids: [601],
        state: "approved",
      } as never),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);
    await expect(
      github.actions.watchRun({
        owner: "octo-org",
        repo: "octo-repo",
        runId: 200,
        intervalMs: 1_000,
        timeoutMs: 500,
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("preserves permission failures returned by the shared REST client", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json(
        { message: "Resource not accessible by integration" },
        { status: 403 },
      )
    );
    const github = createGitHubClient({ ...options, fetch });
    await expect(
      github.actions.dispatchWorkflow({
        owner: "octo-org",
        repo: "octo-repo",
        workflowId: "ci.yml",
        ref: "main",
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("cancels watch polling while it waits between requests", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        id: 501,
        run_number: 1,
        status: "in_progress",
        conclusion: null,
        html_url: "https://example.test/runs/501",
        workflow_id: 101,
      })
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
      controller.signal,
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch).toHaveBeenCalledTimes(1);
    controller.abort();
    await expect(promise).rejects.toBeInstanceOf(GitHubAbortError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("registers Actions operations with stable names and access classifications", () => {
    const github = createGitHubClient(options);
    const operations = github.operations.list().filter(operation => operation.domain === "actions");

    expect(operations).toHaveLength(28);
    expect(new Set(operations.map(operation => operation.name)).size).toBe(28);
    expect(github.operations.get("github_actions_cancel_run")?.access).toBe("write");
    expect(github.operations.get("github_actions_get_run")?.access).toBe("read");
    expect(github.operations.get("github_actions_force_cancel_run")?.access).toBe("destructive");
    expect(github.operations.get("github_actions_delete_run")?.access).toBe("destructive");
    expect(github.operations.get("github_actions_delete_run_logs")?.access).toBe("destructive");
    expect(github.operations.get("github_actions_rerun_job")?.access).toBe("write");
  });
});
