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

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub search operations", () => {
  it("uses the six typed search endpoints and preserves their parameters and result metadata", async () => {
    const urls: URL[] = [];
    const methods: (string | undefined)[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      urls.push(new URL(String(input)));
      methods.push(init?.method);
      return Response.json({
        total_count: 1_000,
        incomplete_results: true,
        items: [{ id: urls.length, name: "result" }],
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const repositories = await github.search.repositories({
      query: "node language:typescript",
      sort: "stars",
      order: "desc",
      per_page: 100,
      page: 2,
    });
    const code = await github.search.code({
      query: "createClient in:file repo:octo/client",
      sort: "indexed",
      order: "asc",
      per_page: 50,
      page: 3,
    });
    const issues = await github.search.issues({
      query: "repo:octo-org/octo-repo state:open",
      sort: "reactions-+1",
      order: "desc",
      per_page: 25,
      page: 4,
      advanced_search: true,
      search_type: "hybrid",
    });
    const pullRequests = await github.search.pullRequests({
      query: "repo:octo-org/octo-repo bug",
      sort: "updated",
      order: "asc",
      per_page: 75,
      page: 5,
    });
    const commits = await github.search.commits({
      query: "repo:octo-org/octo-repo signed:true",
      sort: "author-date",
      order: "desc",
      per_page: 80,
      page: 6,
    });
    const users = await github.search.users({
      query: "tom followers:>100",
      sort: "followers",
      order: "desc",
      per_page: 90,
      page: 7,
    });

    expect(methods).toEqual(["GET", "GET", "GET", "GET", "GET", "GET"]);
    expect(urls.map(url => url.pathname)).toEqual([
      "/api/v3/search/repositories",
      "/api/v3/search/code",
      "/api/v3/search/issues",
      "/api/v3/search/issues",
      "/api/v3/search/commits",
      "/api/v3/search/users",
    ]);
    expect(urls.map(url => url.searchParams.get("q"))).toEqual([
      "node language:typescript",
      "createClient in:file repo:octo/client",
      "repo:octo-org/octo-repo state:open is:issue",
      "repo:octo-org/octo-repo bug is:pr",
      "repo:octo-org/octo-repo signed:true",
      "tom followers:>100",
    ]);
    expect(urls.map(url => url.searchParams.get("sort"))).toEqual([
      "stars",
      "indexed",
      "reactions-+1",
      "updated",
      "author-date",
      "followers",
    ]);
    expect(urls.map(url => url.searchParams.get("order"))).toEqual([
      "desc",
      "asc",
      "desc",
      "asc",
      "desc",
      "desc",
    ]);
    expect(urls.map(url => url.searchParams.get("per_page"))).toEqual([
      "100",
      "50",
      "25",
      "75",
      "80",
      "90",
    ]);
    expect(urls.map(url => url.searchParams.get("page"))).toEqual([
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
    ]);
    expect(urls[2]?.searchParams.get("advanced_search")).toBe("true");
    expect(urls[2]?.searchParams.get("search_type")).toBe("hybrid");

    for (const result of [repositories, code, issues, pullRequests, commits, users]) {
      expect(result.total_count).toBe(1_000);
      expect(result.incomplete_results).toBe(true);
      expect(result.items).toHaveLength(1);
    }
    expect(issues.search_type).toBeUndefined();
  });

  it("keeps explicit issue and pull-request qualifiers without rewriting the query", async () => {
    const queries: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      queries.push(new URL(String(input)).searchParams.get("q") ?? "");
      return Response.json({
        total_count: 0,
        incomplete_results: false,
        items: [],
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.search.issues({ query: "is:pr repo:octo-org/octo-repo" });
    await github.search.pullRequests({ query: "is:pr repo:octo-org/octo-repo" });
    await github.search.issues({ query: "is:issue repo:octo-org/octo-repo" });

    expect(queries).toEqual([
      "is:pr repo:octo-org/octo-repo",
      "is:pr repo:octo-org/octo-repo",
      "is:issue repo:octo-org/octo-repo",
    ]);
  });

  it("rejects invalid page sizes, page numbers, and endpoint-specific sort values before fetching", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.search.repositories({ query: "node", per_page: 101 }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);
    await expect(
      github.search.code({ query: "createClient", page: 0 }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);
    await expect(
      github.operations.invoke("github_search_users", {
        query: "tom",
        sort: "stars",
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);
    await expect(
      github.operations.invoke("github_search_issues", {
        query: "bug",
        search_type: "lexical",
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("preserves GitHub permission errors", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json(
        { message: "Resource not accessible by integration" },
        { status: 403 },
      ),
    );
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.search.code({ query: "secret" })).rejects.toBeInstanceOf(
      GitHubHttpError,
    );
  });

  it("propagates AbortSignal and rejects a request cancelled before it starts", async () => {
    const seenSignals: AbortSignal[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      if (init?.signal instanceof AbortSignal) seenSignals.push(init.signal);
      return Response.json({
        total_count: 0,
        incomplete_results: false,
        items: [],
      });
    });
    const github = createGitHubClient({ ...options, fetch });
    const controller = new AbortController();

    await github.search.repositories({ query: "node" }, controller.signal);
    expect(seenSignals).toHaveLength(1);
    expect(seenSignals[0]?.aborted).toBe(false);

    controller.abort();
    expect(seenSignals[0]?.aborted).toBe(true);

    const alreadyAborted = new AbortController();
    alreadyAborted.abort();
    await expect(
      github.search.repositories({ query: "node" }, alreadyAborted.signal),
    ).rejects.toBeInstanceOf(GitHubAbortError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("registers exactly six read-only search operations", () => {
    const github = createGitHubClient(options);
    const operations = github.operations
      .list()
      .filter(operation => operation.domain === "search");

    expect(operations.map(operation => operation.name)).toEqual([
      "github_search_repositories",
      "github_search_code",
      "github_search_issues",
      "github_search_pull_requests",
      "github_search_commits",
      "github_search_users",
    ]);
    expect(operations.every(operation => operation.access === "read")).toBe(true);
    expect(operations.every(operation => operation.description.length > 0)).toBe(true);
  });
});
