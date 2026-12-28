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

function run() {
  return {
    id: 21,
    name: "unit",
    head_sha: "0123456789abcdef",
    status: "completed",
    conclusion: "success",
  };
}

function suite() {
  return {
    id: 31,
    head_sha: "0123456789abcdef",
    status: "completed",
    conclusion: "success",
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub Checks operations", () => {
  it("lists check runs for a ref and forwards filters and pagination", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      expect(url.pathname).toBe(
        "/api/v3/repos/octo-org/octo-repo/commits/feature%2Fbranch/check-runs",
      );
      expect(url.searchParams.get("check_name")).toBe("unit");
      expect(url.searchParams.get("status")).toBe("in_progress");
      expect(url.searchParams.get("filter")).toBe("all");
      expect(url.searchParams.get("app_id")).toBe("42");
      expect(url.searchParams.get("per_page")).toBe("25");
      expect(url.searchParams.get("page")).toBe("2");
      return Response.json({ total_count: 1, check_runs: [run()] });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.checks.runs.listForRef({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "feature/branch",
      check_name: "unit",
      status: "in_progress",
      filter: "all",
      app_id: 42,
      per_page: 25,
      page: 2,
    });

    expect(result.total_count).toBe(1);
    expect(result.check_runs[0]?.name).toBe("unit");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("creates a check run with the request body separated from repository coordinates", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        name: "unit",
        head_sha: "0123456789abcdef",
        status: "in_progress",
        external_id: "build-123",
      });
      return Response.json(run(), { status: 201 });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.checks.runs.create({
      owner: "octo-org",
      repo: "octo-repo",
      name: "unit",
      head_sha: "0123456789abcdef",
      status: "in_progress",
      external_id: "build-123",
    });

    expect(result.id).toBe(21);
  });

  it("gets and updates a check run by ID", async () => {
    const requested: { url: string; method: string }[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      requested.push({
        url: String(input),
        method: init?.method ?? "GET",
      });
      if (init?.method === "PATCH") {
        expect(JSON.parse(String(init.body))).toEqual({
          status: "completed",
          conclusion: "success",
          completed_at: "2026-12-28T10:00:00Z",
        });
      }
      return Response.json(run());
    });
    const github = createGitHubClient({ ...options, fetch });

    const found = await github.checks.runs.get({
      owner: "octo-org",
      repo: "octo-repo",
      checkRunId: 21,
    });
    const updated = await github.checks.runs.update({
      owner: "octo-org",
      repo: "octo-repo",
      checkRunId: 21,
      status: "completed",
      conclusion: "success",
      completed_at: "2026-12-28T10:00:00Z",
    });

    expect(found.id).toBe(21);
    expect(updated.conclusion).toBe("success");
    expect(new URL(requested[0]!.url).pathname).toBe(
      "/api/v3/repos/octo-org/octo-repo/check-runs/21",
    );
    expect(requested[0]!.method).toBe("GET");
    expect(new URL(requested[1]!.url).pathname).toBe(
      "/api/v3/repos/octo-org/octo-repo/check-runs/21",
    );
    expect(requested[1]!.method).toBe("PATCH");
  });

  it("lists annotations using the requested page and rerequests a check run", async () => {
    const requested: { url: string; method: string }[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      requested.push({
        url: String(input),
        method: init?.method ?? "GET",
      });
      if (init?.method === "POST") return new Response(null, { status: 201 });
      return Response.json([{
        path: "src/index.ts",
        start_line: 4,
        end_line: 4,
        annotation_level: "warning",
        message: "Unused value",
      }]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const annotations = await github.checks.runs.listAnnotations({
      owner: "octo-org",
      repo: "octo-repo",
      checkRunId: 21,
      per_page: 50,
      page: 3,
    });
    await github.checks.runs.rerequest({
      owner: "octo-org",
      repo: "octo-repo",
      checkRunId: 21,
    });

    expect(annotations).toHaveLength(1);
    expect(new URL(requested[0]!.url).searchParams.get("page")).toBe("3");
    expect(new URL(requested[0]!.url).searchParams.get("per_page")).toBe("50");
    expect(new URL(requested[1]!.url).pathname).toBe(
      "/api/v3/repos/octo-org/octo-repo/check-runs/21/rerequest",
    );
    expect(requested[1]!.method).toBe("POST");
  });

  it("lists check suites for a ref and creates a suite", async () => {
    const requested: { url: string; method: string; body: unknown }[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      requested.push({
        url: String(input),
        method: init?.method ?? "GET",
        body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
      });
      return Response.json(
        init?.method === "POST" ? suite() : { total_count: 1, check_suites: [suite()] },
        { status: init?.method === "POST" ? 201 : 200 },
      );
    });
    const github = createGitHubClient({ ...options, fetch });

    const list = await github.checks.suites.listForRef({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "main",
      app_id: 5,
      check_name: "unit",
      per_page: 50,
      page: 2,
    });
    const created = await github.checks.suites.create({
      owner: "octo-org",
      repo: "octo-repo",
      head_sha: "0123456789abcdef",
    });

    expect(list.check_suites).toHaveLength(1);
    expect(new URL(requested[0]!.url).pathname).toBe(
      "/api/v3/repos/octo-org/octo-repo/commits/main/check-suites",
    );
    expect(new URL(requested[0]!.url).searchParams.get("app_id")).toBe("5");
    expect(new URL(requested[0]!.url).searchParams.get("page")).toBe("2");
    expect(requested[1]).toMatchObject({
      method: "POST",
      body: { head_sha: "0123456789abcdef" },
    });
    expect(created.id).toBe(31);
  });

  it("gets a suite, lists its runs, and rerequests it", async () => {
    const requested: { url: string; method: string }[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      requested.push({
        url: String(input),
        method: init?.method ?? "GET",
      });
      if (init?.method === "POST") return new Response(null, { status: 201 });
      if (new URL(String(input)).pathname.endsWith("/check-runs")) {
        return Response.json({ total_count: 1, check_runs: [run()] });
      }
      return Response.json(suite());
    });
    const github = createGitHubClient({ ...options, fetch });

    const found = await github.checks.suites.get({
      owner: "octo-org",
      repo: "octo-repo",
      checkSuiteId: 31,
    });
    const runs = await github.checks.suites.listRuns({
      owner: "octo-org",
      repo: "octo-repo",
      checkSuiteId: 31,
      status: "completed",
      per_page: 20,
      page: 2,
    });
    await github.checks.suites.rerequest({
      owner: "octo-org",
      repo: "octo-repo",
      checkSuiteId: 31,
    });

    expect(found.id).toBe(31);
    expect(runs.check_runs).toHaveLength(1);
    expect(new URL(requested[1]!.url).pathname).toBe(
      "/api/v3/repos/octo-org/octo-repo/check-suites/31/check-runs",
    );
    expect(new URL(requested[1]!.url).searchParams.get("page")).toBe("2");
    expect(new URL(requested[2]!.url).pathname).toBe(
      "/api/v3/repos/octo-org/octo-repo/check-suites/31/rerequest",
    );
    expect(requested[2]!.method).toBe("POST");
  });

  it("updates automatic suite-trigger preferences with the documented body", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(new URL(String(_input)).pathname).toBe(
        "/api/v3/repos/octo-org/octo-repo/check-suites/preferences",
      );
      expect(init?.method).toBe("PATCH");
      expect(JSON.parse(String(init?.body))).toEqual({
        auto_trigger_checks: [
          { app_id: 42, setting: false },
          { app_id: 55, setting: true },
        ],
      });
      return Response.json({ preferences: { auto_trigger_checks: [] } });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.checks.suites.updatePreferences({
      owner: "octo-org",
      repo: "octo-repo",
      auto_trigger_checks: [
        { app_id: 42, setting: false },
        { app_id: 55, setting: true },
      ],
    });

    expect(fetch).toHaveBeenCalledOnce();
  });

  it("validates lifecycle rules, IDs, annotations, and empty updates before network access", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.checks.runs.create({
        owner: "octo-org",
        repo: "octo-repo",
        name: "unit",
        head_sha: "abc",
        status: "completed",
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    await expect(
      github.checks.runs.update({
        owner: "octo-org",
        repo: "octo-repo",
        checkRunId: 21,
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    await expect(
      github.checks.runs.update({
        owner: "octo-org",
        repo: "octo-repo",
        checkRunId: 21,
        status: "completed",
        conclusion: null,
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    await expect(
      github.checks.runs.get({
        owner: "octo-org",
        repo: "octo-repo",
        checkRunId: 0,
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    await expect(
      github.checks.runs.create({
        owner: "octo-org",
        repo: "octo-repo",
        name: "unit",
        head_sha: "abc",
        output: {
          title: "Results",
          summary: "See annotations",
          annotations: [{
            path: "src/index.ts",
            start_line: 9,
            end_line: 3,
            annotation_level: "failure",
            message: "Invalid range",
          }],
        },
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    await expect(
      github.checks.runs.create({
        owner: "octo-org",
        repo: "octo-repo",
        name: "unit",
        head_sha: "abc",
        output: {
          title: "Results",
          summary: "Too many annotations",
          annotations: Array.from({ length: 51 }, (_, index) => ({
            path: "src/index.ts",
            start_line: index + 1,
            end_line: index + 1,
            annotation_level: "notice" as const,
            message: "Note",
          })),
        },
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("propagates permission failures and cancellation", async () => {
    const forbiddenFetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ message: "Resource not accessible by integration" }, { status: 403 }),
    );
    const forbiddenClient = createGitHubClient({ ...options, fetch: forbiddenFetch });

    await expect(
      forbiddenClient.checks.runs.create({
        owner: "octo-org",
        repo: "octo-repo",
        name: "unit",
        head_sha: "abc",
      }),
    ).rejects.toBeInstanceOf(GitHubHttpError);

    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });
    const controller = new AbortController();
    controller.abort();

    await expect(
      github.checks.runs.listForRef({
        owner: "octo-org",
        repo: "octo-repo",
        ref: "main",
      }, controller.signal),
    ).rejects.toBeInstanceOf(GitHubAbortError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("registers exactly twelve checks operations with accurate access classifications", () => {
    const github = createGitHubClient(options);
    const operations = github.operations.list().filter(operation => operation.domain === "check");

    expect(operations).toHaveLength(12);
    expect(operations.map(operation => operation.name).sort()).toEqual([
      "github_check_run_create",
      "github_check_run_get",
      "github_check_run_list_annotations",
      "github_check_run_list_for_ref",
      "github_check_run_rerequest",
      "github_check_run_update",
      "github_check_suite_create",
      "github_check_suite_get",
      "github_check_suite_list_for_ref",
      "github_check_suite_list_runs",
      "github_check_suite_rerequest",
      "github_check_suite_update_preferences",
    ]);
    expect(operations.filter(operation => operation.access === "read")).toHaveLength(6);
    expect(operations.filter(operation => operation.access === "write")).toHaveLength(6);
    expect(operations.find(operation => operation.name === "github_check_run_create")?.description)
      .toContain("GitHub Apps");
    expect(operations.find(operation => operation.name === "github_check_run_create")?.description)
      .toContain("Checks: write");
  });
});
