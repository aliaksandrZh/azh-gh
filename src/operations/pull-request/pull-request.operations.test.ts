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

  it("creates a revert pull request through the GraphQL revert mutation", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async () =>
        Response.json({
          node_id: "PR_NODE_12",
          number: 12,
          title: "Merged feature",
          state: "closed",
          draft: false,
          head: { ref: "feature" },
          base: { ref: "main" },
          html_url: "https://example.test/pulls/12",
        }),
      )
      .mockImplementationOnce(async (_input, init) => {
        const payload = JSON.parse(String(init?.body)) as {
          operationName: string;
          variables: { pullRequestId: string; title: string; body: string; draft: boolean };
        };
        expect(payload.operationName).toBe("RevertPullRequest");
        expect(payload.variables).toEqual({
          pullRequestId: "PR_NODE_12",
          title: "Revert feature",
          body: "Revert description",
          draft: true,
        });
        return Response.json({
          data: {
            revertPullRequest: {
              revertPullRequest: {
                number: 13,
                title: "Revert feature",
                state: "open",
                draft: true,
                head: { ref: "revert-12" },
                base: { ref: "main" },
                html_url: "https://example.test/pulls/13",
              },
            },
          },
        });
      });
    const github = createGitHubClient({ ...options, fetch });

    const revert = await github.pullRequests.revert({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 12,
      title: "Revert feature",
      body: "Revert description",
      draft: true,
    });

    expect(revert.number).toBe(13);
    expect(revert.draft).toBe(true);
    expect(github.operations.get("github_pull_request_revert")?.access).toBe("write");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("enables and disables auto-merge through GraphQL", async () => {
    const calls: Array<{ operationName: string; variables: Record<string, unknown> }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/pulls/14")) {
        return Response.json({
          node_id: "PR_NODE_14",
          number: 14,
          title: "Auto merge",
          state: "open",
          draft: false,
          head: { sha: "expected-head" },
          base: { ref: "main" },
          html_url: "https://example.test/pulls/14",
        });
      }

      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: Record<string, unknown>;
      };
      calls.push(payload);
      if (payload.operationName === "EnablePullRequestAutoMerge") {
        return Response.json({
          data: {
            enablePullRequestAutoMerge: {
              pullRequest: {
                id: "PR_NODE_14",
                autoMergeRequest: { mergeMethod: "SQUASH", enabledAt: "2026-12-27T00:00:00Z" },
              },
            },
          },
        });
      }
      return Response.json({
        data: {
          disablePullRequestAutoMerge: {
            pullRequest: { id: "PR_NODE_14", autoMergeRequest: null },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 14,
    };

    const enabled = await github.pullRequests.enableAutoMerge({
      ...identity,
      mergeMethod: "SQUASH",
      expectedHeadSha: "expected-head",
      commitHeadline: "Squash feature",
      includeStack: false,
    });
    const disabled = await github.pullRequests.disableAutoMerge(identity);

    expect(enabled).toMatchObject({
      enablePullRequestAutoMerge: {
        pullRequest: { autoMergeRequest: { mergeMethod: "SQUASH" } },
      },
    });
    expect(disabled).toMatchObject({
      disablePullRequestAutoMerge: {
        pullRequest: { autoMergeRequest: null },
      },
    });
    expect(
      calls.map(({ operationName, variables }) => ({ operationName, variables })),
    ).toEqual([
      {
        operationName: "EnablePullRequestAutoMerge",
        variables: {
          pullRequestId: "PR_NODE_14",
          mergeMethod: "SQUASH",
          expectedHeadOid: "expected-head",
          commitHeadline: "Squash feature",
          includeStack: false,
        },
      },
      {
        operationName: "DisablePullRequestAutoMerge",
        variables: { pullRequestId: "PR_NODE_14" },
      },
    ]);
  });

  it("lists check runs for the pull request head ref", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async input => {
        expect(String(input)).toBe(
          "https://api.example.test/api/v3/repos/octo-org/octo-repo/pulls/15",
        );
        return Response.json({ head: { sha: "head-sha-15" } });
      })
      .mockImplementationOnce(async input => {
        const url = new URL(String(input));
        expect(url.pathname).toBe(
          "/api/v3/repos/octo-org/octo-repo/commits/head-sha-15/check-runs",
        );
        expect(url.searchParams.get("check_name")).toBe("CI");
        expect(url.searchParams.get("status")).toBe("completed");
        expect(url.searchParams.get("filter")).toBe("all");
        return Response.json({
          total_count: 1,
          check_runs: [{ id: 21, name: "CI", status: "completed", conclusion: "success" }],
        });
      });
    const github = createGitHubClient({ ...options, fetch });

    const checks = await github.pullRequests.listCheckRuns({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 15,
      check_name: "CI",
      status: "completed",
      filter: "all",
    });

    expect(checks).toMatchObject({
      total_count: 1,
      check_runs: [{ name: "CI", conclusion: "success" }],
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("gets the combined commit status for the pull request head", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({ head: { sha: "head-sha-16" } }))
      .mockImplementationOnce(async input => {
        expect(new URL(String(input)).pathname).toBe(
          "/api/v3/repos/octo-org/octo-repo/commits/head-sha-16/status",
        );
        return Response.json({
          state: "success",
          total_count: 2,
          statuses: [{ context: "build", state: "success" }],
        });
      });
    const github = createGitHubClient({ ...options, fetch });

    const status = await github.pullRequests.getCommitStatus({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 16,
    });

    expect(status).toMatchObject({
      state: "success",
      total_count: 2,
    });
  });

  it("returns merge state, review decision, merge commit, and auto-merge metadata", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: Record<string, unknown>;
      };
      expect(payload.operationName).toBe("PullRequestMergeMetadata");
      expect(payload.variables).toEqual({
        owner: "octo-org",
        repo: "octo-repo",
        number: 17,
      });
      return Response.json({
        data: {
          repository: {
            pullRequest: {
              id: "PR_NODE_17",
              number: 17,
              isDraft: false,
              merged: false,
              mergedAt: null,
              mergedBy: null,
              mergeable: "MERGEABLE",
              mergeStateStatus: "CLEAN",
              reviewDecision: "APPROVED",
              mergeCommit: null,
              autoMergeRequest: {
                mergeMethod: "SQUASH",
                enabledAt: "2026-12-27T00:00:00Z",
              },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const metadata = await github.pullRequests.getMergeMetadata({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 17,
    });

    expect(metadata).toMatchObject({
      mergeable: "MERGEABLE",
      mergeStateStatus: "CLEAN",
      reviewDecision: "APPROVED",
      autoMergeRequest: { mergeMethod: "SQUASH" },
    });
  });

  it("paginates the GraphQL check and status context rollup", async () => {
    const cursors: Array<string | null> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: {
          owner: string;
          repo: string;
          number: number;
          after: string | null;
        };
      };
      expect(payload.operationName).toBe("PullRequestStatusCheckRollup");
      expect(payload.variables).toMatchObject({
        owner: "octo-org",
        repo: "octo-repo",
        number: 18,
      });
      cursors.push(payload.variables.after);
      const isFirstPage = payload.variables.after === null;
      return Response.json({
        data: {
          repository: {
            pullRequest: {
              statusCheckRollup: {
                state: "SUCCESS",
                contexts: {
                  nodes: isFirstPage
                    ? [
                        {
                          __typename: "CheckRun",
                          id: "CHECK_1",
                          name: "CI",
                          status: "COMPLETED",
                          conclusion: "SUCCESS",
                        },
                      ]
                    : [
                        {
                          __typename: "StatusContext",
                          id: "STATUS_1",
                          context: "deploy",
                          state: "SUCCESS",
                          targetUrl: "https://ci.example.test/deploy",
                        },
                      ],
                  pageInfo: isFirstPage
                    ? { endCursor: "rollup-cursor-1", hasNextPage: true }
                    : { endCursor: null, hasNextPage: false },
                },
              },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const contexts = await github.pullRequests.listStatusCheckRollupContexts({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 18,
    });

    expect(contexts).toEqual([
      {
        __typename: "CheckRun",
        id: "CHECK_1",
        name: "CI",
        status: "COMPLETED",
        conclusion: "SUCCESS",
      },
      {
        __typename: "StatusContext",
        id: "STATUS_1",
        context: "deploy",
        state: "SUCCESS",
        targetUrl: "https://ci.example.test/deploy",
      },
    ]);
    expect(cursors).toEqual([null, "rollup-cursor-1"]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("returns an empty list when the pull request has no status check rollup", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: {
          repository: {
            pullRequest: { statusCheckRollup: null },
          },
        },
      }),
    );
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.pullRequests.listStatusCheckRollupContexts({
        owner: "octo-org",
        repo: "octo-repo",
        pullRequestNumber: 19,
      }),
    ).resolves.toEqual([]);
  });

  it("lists check suites for the pull request head ref", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({ head: { sha: "head-sha-20" } }))
      .mockImplementationOnce(async input => {
        const url = new URL(String(input));
        expect(url.pathname).toBe(
          "/api/v3/repos/octo-org/octo-repo/commits/head-sha-20/check-suites",
        );
        expect(url.searchParams.get("app_id")).toBe("123");
        expect(url.searchParams.get("per_page")).toBe("50");
        return Response.json({
          total_count: 1,
          check_suites: [{ id: 401, app: { id: 123 }, status: "completed" }],
        });
      });
    const github = createGitHubClient({ ...options, fetch });

    const checkSuites = await github.pullRequests.listCheckSuites({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 20,
      app_id: 123,
      per_page: 50,
    });

    expect(checkSuites).toMatchObject({
      total_count: 1,
      check_suites: [{ id: 401, status: "completed" }],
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
