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
  vi.restoreAllMocks();
});

describe("GitHub search operations", () => {
  it("searches repositories and preserves result metadata", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v3/search/repositories");
      expect(url.searchParams.get("q")).toBe("node language:typescript");
      expect(url.searchParams.get("per_page")).toBe("20");
      return Response.json({
        total_count: 1,
        incomplete_results: false,
        items: [{ id: 1, full_name: "octo/node" }],
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.search.repositories({
      query: "node language:typescript",
      per_page: 20,
    });

    expect(result.total_count).toBe(1);
    expect(result.items[0]?.full_name).toBe("octo/node");
  });

  it("searches pull requests using the issues search endpoint and adds is:pr", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v3/search/issues");
      expect(url.searchParams.get("q")).toBe("repo:octo-org/octo-repo bug is:pr");
      return Response.json({
        total_count: 0,
        incomplete_results: false,
        items: [],
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.search.pullRequests({
      query: "repo:octo-org/octo-repo bug",
    });

    expect(result.items).toEqual([]);
  });

  it("does not duplicate the is:pr qualifier", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      expect(url.searchParams.get("q")).toBe("is:pr repo:octo-org/octo-repo");
      return Response.json({
        total_count: 0,
        incomplete_results: false,
        items: [],
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.search.pullRequests({
      query: "is:pr repo:octo-org/octo-repo",
    });
  });

  it("supports code, issue, commit, and user search operation registrations", () => {
    const github = createGitHubClient(options);
    const names = github.operations
      .list()
      .filter(operation => operation.domain === "search")
      .map(operation => operation.name);

    expect(names).toEqual([
      "github_search_repositories",
      "github_search_code",
      "github_search_issues",
      "github_search_pull_requests",
      "github_search_commits",
      "github_search_users",
    ]);
  });

  it("validates the query before making an upstream request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.search.repositories({ query: "" })).rejects.toBeInstanceOf(
      GitHubOperationInputError,
    );

    expect(fetch).not.toHaveBeenCalled();
  });
});
