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

const checkRun = {
  id: 501,
  name: "lint",
  head_sha: "abc123",
  status: "completed",
  conclusion: "success",
  html_url: "https://example.test/checks/501",
  details_url: "https://example.test/checks/501/details",
  external_id: "build-501",
  started_at: "2026-12-27T00:00:00Z",
  completed_at: "2026-12-27T00:01:00Z",
  output: {
    title: "Lint passed",
    summary: "No lint errors.",
  },
};

const checkSuite = {
  id: 701,
  head_sha: "abc123",
  status: "completed",
  conclusion: "success",
  latest_check_runs_count: 2,
  check_runs_url: "https://api.example.test/check-suites/701/check-runs",
  created_at: "2026-12-27T00:00:00Z",
  updated_at: "2026-12-27T00:01:00Z",
};

const annotation = {
  path: "src/index.ts",
  start_line: 10,
  end_line: 10,
  annotation_level: "warning" as const,
  message: "Unused import",
  title: "Lint warning",
  raw_details: "Remove the import.",
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub check run operations", () => {
  it("lists check runs for a ref with documented filters and pagination", async () => {
    const calls: Array<{ path: string; method: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method ?? "GET",
        query: url.search,
      });
      return Response.json({ total_count: 1, check_runs: [checkRun] });
    });
    const github = createGitHubClient({ ...options, fetch });

    const listed = await github.checks.runs.listForRef({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "feature/checks",
      check_name: "lint",
      status: "completed",
      filter: "latest",
      app_id: 123,
      per_page: 50,
      page: 2,
    });

    expect(listed.check_runs[0]?.id).toBe(501);
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/commits/feature%2Fchecks/check-runs",
        method: "GET",
        query: "?check_name=lint&status=completed&filter=latest&app_id=123&per_page=50&page=2",
      },
    ]);
  });

  it("creates a check run with output annotations, images, and actions", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe(
        "/api/v3/repos/octo-org/octo-repo/check-runs",
      );
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        name: "lint",
        head_sha: "abc123",
        details_url: "https://example.test/checks/501",
        external_id: "build-501",
        status: "completed",
        conclusion: "success",
        started_at: "2026-12-27T00:00:00Z",
        completed_at: "2026-12-27T00:01:00Z",
        output: {
          title: "Lint passed",
          summary: "No lint errors.",
          text: "Full lint report.",
          annotations: [annotation],
          images: [{
            alt: "Lint report",
            image_url: "https://example.test/lint.png",
            caption: "Lint results",
          }],
        },
        actions: [{
          label: "Open report",
          description: "Open the full build report",
          identifier: "open-report",
        }],
      });
      return Response.json(checkRun, { status: 201 });
    });
    const github = createGitHubClient({ ...options, fetch });

    const created = await github.checks.runs.create({
      owner: "octo-org",
      repo: "octo-repo",
      name: "lint",
      head_sha: "abc123",
      details_url: "https://example.test/checks/501",
      external_id: "build-501",
      status: "completed",
      conclusion: "success",
      started_at: "2026-12-27T00:00:00Z",
      completed_at: "2026-12-27T00:01:00Z",
      output: {
        title: "Lint passed",
        summary: "No lint errors.",
        text: "Full lint report.",
        annotations: [annotation],
        images: [{
          alt: "Lint report",
          image_url: "https://example.test/lint.png",
          caption: "Lint results",
        }],
      },
      actions: [{
        label: "Open report",
        description: "Open the full build report",
        identifier: "open-report",
      }],
    });

    expect(created.id).toBe(501);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("gets and updates a check run", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method ?? "GET",
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      return Response.json(checkRun);
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      checkRunId: 501,
    };

    const fetched = await github.checks.runs.get(identity);
    const updated = await github.checks.runs.update({
      ...identity,
      status: "completed",
      conclusion: "failure",
      completed_at: "2026-12-27T00:02:00Z",
      output: {
        title: "Lint failed",
        summary: "One lint error remains.",
      },
    });

    expect(fetched.id).toBe(501);
    expect(updated.name).toBe("lint");
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/check-runs/501",
        method: "GET",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/check-runs/501",
        method: "PATCH",
        body: {
          status: "completed",
          conclusion: "failure",
          completed_at: "2026-12-27T00:02:00Z",
          output: {
            title: "Lint failed",
            summary: "One lint error remains.",
          },
        },
      },
    ]);
  });

  it("lists check annotations and requests a check run rerun", async () => {
    const calls: Array<{ path: string; method: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method ?? "GET",
        query: url.search,
      });
      if (init?.method === "POST") return new Response(null, { status: 201 });
      return Response.json([annotation]);
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      checkRunId: 501,
    };

    const annotations = await github.checks.runs.listAnnotations({
      ...identity,
      per_page: 50,
      page: 2,
    });
    await github.checks.runs.rerequest(identity);

    expect(annotations[0]?.path).toBe("src/index.ts");
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/check-runs/501/annotations",
        method: "GET",
        query: "?per_page=50&page=2",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/check-runs/501/rerequest",
        method: "POST",
        query: "",
      },
    ]);
  });
});

describe("GitHub check suite operations", () => {
  it("lists check suites for a ref and creates a check suite", async () => {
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
      if (method === "GET") return Response.json({ total_count: 1, check_suites: [checkSuite] });
      return Response.json(checkSuite, { status: 201 });
    });
    const github = createGitHubClient({ ...options, fetch });

    const listed = await github.checks.suites.listForRef({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "main",
      app_id: 123,
      check_name: "lint",
      per_page: 50,
      page: 3,
    });
    const created = await github.checks.suites.create({
      owner: "octo-org",
      repo: "octo-repo",
      head_sha: "abc123",
    });

    expect(listed.check_suites[0]?.id).toBe(701);
    expect(created.head_sha).toBe("abc123");
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/commits/main/check-suites",
        method: "GET",
        query: "?app_id=123&check_name=lint&per_page=50&page=3",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/check-suites",
        method: "POST",
        query: "",
        body: { head_sha: "abc123" },
      },
    ]);
  });

  it("gets a check suite and lists its check runs", async () => {
    const calls: Array<{ path: string; method: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method ?? "GET",
        query: url.search,
      });
      if (url.pathname.endsWith("/check-runs")) {
        return Response.json({ total_count: 1, check_runs: [checkRun] });
      }
      return Response.json(checkSuite);
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      checkSuiteId: 701,
    };

    const suite = await github.checks.suites.get(identity);
    const runs = await github.checks.suites.listRuns({
      ...identity,
      check_name: "lint",
      status: "completed",
      filter: "latest",
      per_page: 20,
      page: 2,
    });

    expect(suite.head_sha).toBe("abc123");
    expect(runs.check_runs[0]?.name).toBe("lint");
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/check-suites/701",
        method: "GET",
        query: "",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/check-suites/701/check-runs",
        method: "GET",
        query: "?check_name=lint&status=completed&filter=latest&per_page=20&page=2",
      },
    ]);
  });

  it("rerequests a suite and updates automatic check suite preferences", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method ?? "GET",
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      return new Response(null, { status: init?.method === "PATCH" ? 200 : 201 });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.checks.suites.rerequest({
      owner: "octo-org",
      repo: "octo-repo",
      checkSuiteId: 701,
    });
    await github.checks.suites.updatePreferences({
      owner: "octo-org",
      repo: "octo-repo",
      auto_trigger_checks: [
        { app_id: 123, setting: false },
        { app_id: 456, setting: true },
      ],
    });

    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/check-suites/701/rerequest",
        method: "POST",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/check-suites/preferences",
        method: "PATCH",
        body: {
          auto_trigger_checks: [
            { app_id: 123, setting: false },
            { app_id: 456, setting: true },
          ],
        },
      },
    ]);
  });

  it("registers exactly twelve check operations with documented access levels", () => {
    const github = createGitHubClient(options);
    const operations = github.operations.list()
      .filter(operation => operation.domain === "check");

    expect(operations).toHaveLength(12);
    expect(new Set(operations.map(operation => operation.name)).size).toBe(12);
    expect(github.operations.get("github_check_run_create")?.access).toBe("write");
    expect(github.operations.get("github_check_run_list_for_ref")?.access).toBe("read");
    expect(github.operations.get("github_check_suite_update_preferences")?.access).toBe("write");
  });
});
