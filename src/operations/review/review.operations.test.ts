import { afterEach, describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../../client/github.client.ts";
import { GitHubGraphQLExecutionError } from "../../client/github-errors.ts";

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

describe("GitHub review operations", () => {
  it("creates an inline review comment", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(String(input)).toBe(
        "https://api.example.test/api/v3/repos/octo-org/octo-repo/pulls/42/comments",
      );
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        body: "Please rename this variable",
        path: "src/index.ts",
        commit_id: "head-sha",
        line: 12,
        side: "RIGHT",
      });
      return Response.json({
        id: 501,
        body: "Please rename this variable",
        path: "src/index.ts",
        html_url: "https://example.test/comments/501",
        line: 12,
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const comment = await github.reviews.createInlineComment({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 42,
      body: "Please rename this variable",
      path: "src/index.ts",
      commit_id: "head-sha",
      line: 12,
      side: "RIGHT",
    });

    expect(comment.id).toBe(501);
  });

  it("replies to an existing inline review comment", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(String(input)).toBe(
        "https://api.example.test/api/v3/repos/octo-org/octo-repo/pulls/42/comments/501/replies",
      );
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({ body: "Fixed in the latest commit." });
      return Response.json({
        id: 502,
        body: "Fixed in the latest commit.",
        path: "src/index.ts",
        html_url: "https://example.test/comments/502",
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const reply = await github.reviews.replyToComment({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 42,
      commentId: 501,
      body: "Fixed in the latest commit.",
    });

    expect(reply.id).toBe(502);
  });

  it("lists review threads with resolution metadata via GraphQL", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: { owner: string; repo: string; number: number };
      };
      expect(payload.operationName).toBe("PullRequestReviewThreads");
      expect(payload.variables).toEqual({
        owner: "octo-org",
        repo: "octo-repo",
        number: 42,
        after: null,
      });
      return Response.json({
        data: {
          repository: {
            pullRequest: {
              reviewThreads: {
                nodes: [
                  {
                    id: "THREAD_1",
                    isResolved: false,
                    isOutdated: false,
                    path: "src/index.ts",
                    line: 12,
                    startLine: null,
                    comments: {
                      nodes: [
                        {
                          id: "COMMENT_1",
                          databaseId: 501,
                          body: "Please rename this variable",
                          path: "src/index.ts",
                          line: 12,
                          side: "RIGHT",
                          url: "https://example.test/comments/501",
                        },
                      ],
                    },
                  },
                ],
                pageInfo: { endCursor: null, hasNextPage: false },
              },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const threads = await github.reviews.listThreads({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 42,
    });

    expect(threads).toHaveLength(1);
    expect(threads[0]).toMatchObject({
      id: "THREAD_1",
      isResolved: false,
      path: "src/index.ts",
    });
  });

  it("resolves and unresolves a review thread", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        const payload = JSON.parse(String(init?.body)) as {
          operationName: string;
          variables: { threadId: string };
        };
        expect(payload.operationName).toBe("ResolveReviewThread");
        expect(payload.variables.threadId).toBe("THREAD_1");
        return Response.json({
          data: { resolveReviewThread: { thread: { id: "THREAD_1", isResolved: true } } },
        });
      })
      .mockImplementationOnce(async (_input, init) => {
        const payload = JSON.parse(String(init?.body)) as {
          operationName: string;
          variables: { threadId: string };
        };
        expect(payload.operationName).toBe("UnresolveReviewThread");
        expect(payload.variables.threadId).toBe("THREAD_1");
        return Response.json({
          data: { unresolveReviewThread: { thread: { id: "THREAD_1", isResolved: false } } },
        });
      });
    const github = createGitHubClient({ ...options, fetch });

    const resolved = await github.reviews.resolveThread({ threadId: "THREAD_1" });
    const unresolved = await github.reviews.unresolveThread({ threadId: "THREAD_1" });

    expect(resolved.isResolved).toBe(true);
    expect(unresolved.isResolved).toBe(false);
  });

  it("dismisses a review through GraphQL", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: { reviewId: string; message: string };
      };
      expect(payload.operationName).toBe("DismissPullRequestReview");
      expect(payload.variables).toEqual({
        reviewId: "REVIEW_NODE",
        message: "Superseded by a newer review.",
      });
      return Response.json({
        data: {
          dismissPullRequestReview: {
            pullRequestReview: { id: "REVIEW_NODE", state: "DISMISSED" },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.reviews.dismissReview({
      reviewNodeId: "REVIEW_NODE",
      message: "Superseded by a newer review.",
    });

    expect(result.state).toBe("DISMISSED");
  });

  it("converts GraphQL errors to typed errors for review mutations", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: null,
        errors: [{ message: "Review thread is already resolved" }],
      }),
    );
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.reviews.resolveThread({ threadId: "THREAD_1" }),
    ).rejects.toBeInstanceOf(GitHubGraphQLExecutionError);
  });

  it("lists, adds, and deletes reactions on inline review comments", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async input => {
        expect(String(input)).toBe(
          "https://api.example.test/api/v3/repos/octo-org/octo-repo/pulls/comments/501/reactions",
        );
        return Response.json([{ id: 700, content: "heart" }]);
      })
      .mockImplementationOnce(async (input, init) => {
        expect(String(input)).toContain("/pulls/comments/501/reactions");
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({ content: "rocket" });
        return Response.json({ id: 701, content: "rocket" }, { status: 201 });
      })
      .mockImplementationOnce(async (input, init) => {
        expect(String(input)).toContain("/pulls/comments/501/reactions/701");
        expect(init?.method).toBe("DELETE");
        return new Response(null, { status: 204 });
      });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      commentId: 501,
    };

    const reactions = await github.reviews.listCommentReactions(identity);
    const reaction = await github.reviews.addCommentReaction({
      ...identity,
      content: "rocket",
    });
    await github.reviews.deleteCommentReaction({
      ...identity,
      reactionId: 701,
    });

    expect(reactions).toEqual([{ id: 700, content: "heart" }]);
    expect(reaction).toMatchObject({ id: 701, content: "rocket" });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("paginates all comments within a review thread", async () => {
    const cursors: Array<string | null> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: { threadId: string; after: string | null };
      };
      expect(payload.operationName).toBe("PullRequestReviewThreadComments");
      expect(payload.variables.threadId).toBe("THREAD_1");
      cursors.push(payload.variables.after);

      if (payload.variables.after === null) {
        return Response.json({
          data: {
            node: {
              comments: {
                nodes: [
                  {
                    id: "COMMENT_1",
                    databaseId: 501,
                    body: "First comment",
                    path: "src/index.ts",
                    line: 12,
                    side: "RIGHT",
                    url: "https://example.test/comments/501",
                  },
                ],
                pageInfo: { endCursor: "cursor-1", hasNextPage: true },
              },
            },
          },
        });
      }

      return Response.json({
        data: {
          node: {
            comments: {
              nodes: [
                {
                  id: "COMMENT_2",
                  databaseId: 502,
                  body: "Second comment",
                  path: "src/index.ts",
                  line: 14,
                  side: "RIGHT",
                  url: "https://example.test/comments/502",
                },
              ],
              pageInfo: { endCursor: null, hasNextPage: false },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const comments = await github.reviews.listThreadComments({ threadId: "THREAD_1" });

    expect(comments.map(comment => comment.databaseId)).toEqual([501, 502]);
    expect(cursors).toEqual([null, "cursor-1"]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("registers review operations with stable access metadata", () => {
    const github = createGitHubClient(options);

    expect(github.operations.get("github_review_list_threads")?.access).toBe("read");
    expect(github.operations.get("github_review_delete_comment")?.access).toBe("destructive");
    expect(github.operations.get("github_review_resolve_thread")?.access).toBe("write");
    expect(github.operations.get("github_review_add_comment_reaction")?.access).toBe("write");
    expect(github.operations.get("github_review_delete_comment_reaction")?.access).toBe("destructive");
    expect(github.operations.get("github_review_list_thread_comments")?.access).toBe("read");
  });
});
