import { afterEach, describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../../client/github.client.ts";
import { GitHubConfigurationError } from "../../client/github-errors.ts";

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
  vi.restoreAllMocks();
});

describe("GitHub repository and organization ruleset operations", () => {
  it("lists and gets repository rulesets, including inherited rulesets", async () => {
    const calls: Array<{ path: string; method: string | undefined; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: "GET",
        query: url.search,
      });
      const ruleset = {
        id: 12,
        name: "Protect main",
        target: "branch",
        source: "octo-org/octo-repo",
        enforcement: "active",
      };
      return url.pathname.endsWith("/12")
        ? Response.json(ruleset)
        : Response.json([ruleset]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const list = await github.rulesets.list({
      scope: "repository",
      owner: "octo-org",
      repo: "octo-repo",
      includes_parents: true,
      per_page: 50,
      page: 2,
    });
    const item = await github.rulesets.get({
      scope: "repository",
      owner: "octo-org",
      repo: "octo-repo",
      rulesetId: 12,
      includes_parents: false,
    });

    expect(list).toMatchObject([{ id: 12, name: "Protect main", enforcement: "active" }]);
    expect(item.id).toBe(12);
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/rulesets",
        method: "GET",
        query: "?includes_parents=true&per_page=50&page=2",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/rulesets/12",
        method: "GET",
        query: "?includes_parents=false",
      },
    ]);
  });

  it("supports organization rulesets without repository-only query parameters", async () => {
    const calls: Array<{ path: string; method: string | undefined; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: "GET",
        query: url.search,
      });
      const ruleset = {
        id: 22,
        name: "Organization policy",
        target: "branch",
        source: "octo-org",
        enforcement: "evaluate",
      };
      return url.pathname.endsWith("/22")
        ? Response.json(ruleset)
        : Response.json([ruleset]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const list = await github.rulesets.list({
      scope: "organization",
      owner: "octo-org",
      includes_parents: true,
    });
    const item = await github.rulesets.get({
      scope: "organization",
      owner: "octo-org",
      rulesetId: 22,
      includes_parents: true,
    });

    expect(list[0]?.id).toBe(22);
    expect(item.name).toBe("Organization policy");
    expect(calls).toEqual([
      {
        path: "/api/v3/orgs/octo-org/rulesets",
        method: "GET",
        query: "",
      },
      {
        path: "/api/v3/orgs/octo-org/rulesets/22",
        method: "GET",
        query: "",
      },
    ]);
  });

  it("creates and replaces repository and organization rulesets", async () => {
    const calls: Array<{ path: string; method: string | undefined; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      return Response.json({
        id: calls.length,
        name: "Protect main",
        target: "branch",
        source: url.pathname.includes("/orgs/") ? "octo-org" : "octo-org/octo-repo",
        enforcement: "active",
      }, { status: init?.method === "POST" ? 201 : 200 });
    });
    const github = createGitHubClient({ ...options, fetch });
    const ruleset = {
      name: "Protect main",
      target: "branch",
      enforcement: "active",
      conditions: {
        ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] },
      },
      rules: [{ type: "required_signatures" }],
      bypass_actors: [],
    };

    const created = await github.rulesets.create({
      scope: "repository",
      owner: "octo-org",
      repo: "octo-repo",
      ruleset,
    });
    const updated = await github.rulesets.update({
      scope: "organization",
      owner: "octo-org",
      rulesetId: 32,
      ruleset: { ...ruleset, enforcement: "evaluate" },
    });

    expect(created.id).toBe(1);
    expect(updated.enforcement).toBe("active");
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/rulesets",
        method: "POST",
        body: ruleset,
      },
      {
        path: "/api/v3/orgs/octo-org/rulesets/32",
        method: "PUT",
        body: { ...ruleset, enforcement: "evaluate" },
      },
    ]);
  });

  it("deletes repository and organization rulesets and marks deletion destructive", async () => {
    const calls: Array<{ path: string; method: string | undefined }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method,
      });
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.rulesets.delete({
      scope: "repository",
      owner: "octo-org",
      repo: "octo-repo",
      rulesetId: 12,
    });
    await github.rulesets.delete({
      scope: "organization",
      owner: "octo-org",
      rulesetId: 22,
    });

    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/rulesets/12",
        method: "DELETE",
      },
      {
        path: "/api/v3/orgs/octo-org/rulesets/22",
        method: "DELETE",
      },
    ]);
    expect(github.operations.get("github_ruleset_delete")?.access).toBe("destructive");
    expect(github.operations.get("github_ruleset_create")?.access).toBe("write");
  });

  it("rejects scope mismatches before making a request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.rulesets.list({
        scope: "organization",
        owner: "octo-org",
        repo: "octo-repo",
      }),
    ).rejects.toBeInstanceOf(GitHubConfigurationError);

    await expect(
      github.rulesets.list({
        scope: "repository",
        owner: "octo-org",
      }),
    ).rejects.toBeInstanceOf(GitHubConfigurationError);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("registers exactly five ruleset operations", () => {
    const github = createGitHubClient(options);
    const rulesets = github.operations
      .list()
      .filter(operation => operation.domain === "ruleset");

    expect(rulesets.map(operation => operation.name).sort()).toEqual([
      "github_ruleset_create",
      "github_ruleset_delete",
      "github_ruleset_get",
      "github_ruleset_list",
      "github_ruleset_update",
    ]);
  });
});
