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

describe("GitHub pull request operations", () => {
  it("gets a pull request through the typed namespace", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      expect(String(input)).toBe(
        "https://api.example.test/api/v3/repos/octo-org/octo-repo/pulls/42",
      );
      return Response.json({
        id: 42,
        number: 42,
        title: "Test PR",
        state: "open",
        draft: false,
        head: { ref: "feature" },
        base: { ref: "main" },
        html_url: "https://example.test/pulls/42",
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const pullRequest = await github.pullRequests.get({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 42,
    });

    expect(pullRequest.title).toBe("Test PR");
    expect(github.operations.get("github_pull_request_get")?.access).toBe("read");
  });

  it("creates a draft pull request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        title: "Add feature",
        head: "feature",
        base: "main",
        body: "Description",
        draft: true,
      });
      return Response.json({
        id: 50,
        number: 50,
        title: "Add feature",
        state: "open",
        draft: true,
        head: { ref: "feature" },
        base: { ref: "main" },
        html_url: "https://example.test/pulls/50",
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const pullRequest = await github.pullRequests.create({
      owner: "octo-org",
      repo: "octo-repo",
      title: "Add feature",
      head: "feature",
      base: "main",
      body: "Description",
      draft: true,
    });

    expect(pullRequest.draft).toBe(true);
  });

  it("merges a pull request with explicit method and expected head SHA", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("PUT");
      expect(JSON.parse(String(init?.body))).toEqual({
        merge_method: "squash",
        commit_title: "Squash feature",
        sha: "expected-head",
      });
      return Response.json({
        sha: "merge-sha",
        merged: true,
        message: "Pull Request successfully merged",
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.pullRequests.merge({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 7,
      merge_method: "squash",
      commit_title: "Squash feature",
      sha: "expected-head",
    });

    expect(result.merged).toBe(true);
    expect(github.operations.get("github_pull_request_merge")?.access).toBe("destructive");
  });

  it("returns unified diff text without forcing JSON decoding", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(new Headers(init?.headers).get("accept")).toBe(
        "application/vnd.github.v3.diff",
      );
      return new Response("diff --git a/file b/file", {
        headers: { "content-type": "text/plain" },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const diff = await github.pullRequests.getDiff({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 8,
    });

    expect(diff).toContain("diff --git");
  });

  it("creates a pull request review", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        event: "APPROVE",
        body: "Looks good",
      });
      return Response.json({
        id: 81,
        state: "APPROVED",
        body: "Looks good",
        html_url: "https://example.test/reviews/81",
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const review = await github.pullRequests.createReview({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 8,
      event: "APPROVE",
      body: "Looks good",
    });

    expect(review.state).toBe("APPROVED");
  });

  it("requests and removes user/team reviewers", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({
          reviewers: ["octocat"],
          team_reviewers: ["platform"],
        });
        return Response.json({
          id: 9,
          number: 9,
          title: "PR",
          state: "open",
          draft: false,
          head: { ref: "feature" },
          base: { ref: "main" },
          html_url: "https://example.test/pulls/9",
        });
      })
      .mockImplementationOnce(async (_input, init) => {
        expect(init?.method).toBe("DELETE");
        expect(JSON.parse(String(init?.body))).toEqual({
          reviewers: ["octocat"],
        });
        return new Response(null, { status: 204 });
      });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 9,
    };

    await github.pullRequests.requestReviewers({
      ...identity,
      reviewers: ["octocat"],
      team_reviewers: ["platform"],
    });
    await github.pullRequests.removeReviewers({
      ...identity,
      reviewers: ["octocat"],
    });
  });

  it("converts a pull request to draft through GraphQL", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async () =>
        Response.json({
          id: 10,
          node_id: "PR_NODE_10",
          number: 10,
          title: "PR",
          state: "open",
          draft: false,
          head: { ref: "feature" },
          base: { ref: "main" },
          html_url: "https://example.test/pulls/10",
        }),
      )
      .mockImplementationOnce(async (_input, init) => {
        const payload = JSON.parse(String(init?.body)) as {
          operationName: string;
          variables: { pullRequestId: string };
        };
        expect(payload.operationName).toBe("ConvertPullRequestToDraft");
        expect(payload.variables.pullRequestId).toBe("PR_NODE_10");
        return Response.json({
          data: {
            convertPullRequestToDraft: {
              pullRequest: { isDraft: true },
            },
          },
        });
      });
    const github = createGitHubClient({ ...options, fetch });

    const pullRequest = await github.pullRequests.convertToDraft({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 10,
    });

    expect(pullRequest.draft).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("updates the pull request branch with an expected head SHA", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        expected_head_sha: "head-sha",
      });
      return Response.json({ message: "Updating..." });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.pullRequests.updateBranch({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 11,
      expected_head_sha: "head-sha",
    });
  });

  it("validates pull request inputs before calling GitHub", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.pullRequests.get({
        owner: "octo-org",
        repo: "octo-repo",
        pullRequestNumber: 0,
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    expect(fetch).not.toHaveBeenCalled();
  });
});
