import { afterEach, describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../../client/github-client.ts";
import { GitHubHttpError } from "../../client/github-errors.ts";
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

  it("surfaces GraphQL errors for review mutations", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: null,
        errors: [{ message: "Review thread is already resolved" }],
      }),
    );
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.reviews.resolveThread({ threadId: "THREAD_1" }),
    ).rejects.toThrow("Review thread is already resolved");
  });

  it("lists, adds, and deletes reactions on inline review comments", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async input => {
        expect(String(input)).toBe(
          "https://api.example.test/api/v3/repos/octo-org/octo-repo/pulls/comments/501/reactions?per_page=100",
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

  it("registers all review operations with accurate access metadata", () => {
    const github = createGitHubClient(options);
    const accessByName = new Map([
      ["github_review_list_comments", "read"],
      ["github_review_create_inline_comment", "write"],
      ["github_review_reply_to_comment", "write"],
      ["github_review_update_comment", "write"],
      ["github_review_delete_comment", "destructive"],
      ["github_review_dismiss", "write"],
      ["github_review_list_threads", "read"],
      ["github_review_resolve_thread", "write"],
      ["github_review_unresolve_thread", "write"],
      ["github_review_list_comment_reactions", "read"],
      ["github_review_add_comment_reaction", "write"],
      ["github_review_delete_comment_reaction", "destructive"],
      ["github_review_list_thread_comments", "read"],
    ]);

    const operations = github.operations.list().filter(operation => operation.domain === "review");
    expect(operations).toHaveLength(13);
    for (const [name, access] of accessByName) {
      expect(github.operations.get(name)?.access).toBe(access);
      expect(github.operations.get(name)?.description.length).toBeGreaterThan(0);
    }
  });
  it("lists inline review comments across REST Link pages", async () => {
    const requestedUrls: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      requestedUrls.push(url.toString());
      if (requestedUrls.length === 1) {
        return Response.json(
          [{ id: 501, body: "First comment", path: "src/index.ts", html_url: "https://example.test/501" }],
          {
            headers: {
              link: '<https://api.example.test/api/v3/repos/octo-org/octo-repo/pulls/42/comments?per_page=100&page=2>; rel="next"',
            },
          },
        );
      }
      return Response.json([
        { id: 502, body: "Second comment", path: "src/index.ts", html_url: "https://example.test/502" },
      ]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const comments = await github.reviews.listPullRequestComments({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 42,
    });

    expect(comments.map(comment => comment.id)).toEqual([501, 502]);
    expect(requestedUrls).toHaveLength(2);
    expect(new URL(requestedUrls[0]!).searchParams.get("per_page")).toBe("100");
    expect(new URL(requestedUrls[1]!).searchParams.get("page")).toBe("2");
  });

  it("updates and deletes inline review comments through the comment endpoints", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (input, init) => {
        calls.push({
          path: new URL(String(input)).pathname,
          method: String(init?.method),
          body: JSON.parse(String(init?.body)),
        });
        return Response.json({
          id: 501,
          body: "Updated comment",
          path: "src/index.ts",
          html_url: "https://example.test/comments/501",
        });
      })
      .mockImplementationOnce(async (input, init) => {
        calls.push({
          path: new URL(String(input)).pathname,
          method: String(init?.method),
        });
        return new Response(null, { status: 204 });
      });
    const github = createGitHubClient({ ...options, fetch });

    const updated = await github.reviews.updateComment({
      owner: "octo-org",
      repo: "octo-repo",
      commentId: 501,
      body: "Updated comment",
    });
    await github.reviews.deleteComment({
      owner: "octo-org",
      repo: "octo-repo",
      commentId: 501,
    });

    expect(updated.body).toBe("Updated comment");
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/pulls/comments/501",
        method: "PATCH",
        body: { body: "Updated comment" },
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/pulls/comments/501",
        method: "DELETE",
      },
    ]);
  });

  it("validates inline multi-line comment ranges before sending a request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.reviews.createInlineComment({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 42,
      body: "Invalid range",
      path: "src/index.ts",
      commit_id: "head-sha",
      line: 12,
      start_line: 10,
    })).rejects.toThrow("start_line and start_side must be provided together");

    await expect(github.reviews.createInlineComment({
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 42,
      body: "Invalid input",
      path: "src/index.ts",
      commit_id: "head-sha",
      line: 12,
      unexpected: true,
    } as never)).rejects.toBeInstanceOf(GitHubOperationInputError);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("paginates review threads using GraphQL cursors", async () => {
    const cursors: Array<string | null> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        variables: { after: string | null };
      };
      cursors.push(payload.variables.after);
      const hasNextPage = cursors.length === 1;
      return Response.json({
        data: {
          repository: {
            pullRequest: {
              reviewThreads: {
                nodes: [{
                  id: hasNextPage ? "THREAD_1" : "THREAD_2",
                  isResolved: false,
                  isOutdated: false,
                  path: "src/index.ts",
                  line: 12,
                  startLine: null,
                  comments: { nodes: [] },
                }],
                pageInfo: {
                  endCursor: hasNextPage ? "cursor-1" : null,
                  hasNextPage,
                },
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

    expect(threads.map(thread => thread.id)).toEqual(["THREAD_1", "THREAD_2"]);
    expect(cursors).toEqual([null, "cursor-1"]);
  });

  it("passes AbortSignal through to REST and GraphQL operations", async () => {
    const controller = new AbortController();
    const seenSignals: AbortSignal[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      if (init?.signal instanceof AbortSignal) seenSignals.push(init.signal);
      if (String(_input).includes("/api/graphql")) {
        return Response.json({
          data: {
            repository: {
              pullRequest: {
                reviewThreads: {
                  nodes: [],
                  pageInfo: { endCursor: null, hasNextPage: false },
                },
              },
            },
          },
        });
      }
      return Response.json([]);
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      pullRequestNumber: 42,
    };

    await github.reviews.listPullRequestComments(identity, controller.signal);
    await github.reviews.listThreads(identity, controller.signal);

    expect(seenSignals).toHaveLength(2);

    controller.abort();

    expect(seenSignals.every(signal => signal.aborted)).toBe(true);
  });

  it("preserves GitHub permission errors for review operations", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ message: "Resource not accessible by integration" }, { status: 403 }),
    );
    const github = createGitHubClient({ ...options, fetch });
    const error = await github.reviews.deleteComment({
      owner: "octo-org",
      repo: "octo-repo",
      commentId: 501,
    }).catch(value => value);

    expect(error).toBeInstanceOf(GitHubHttpError);
    expect(error).toMatchObject({
      status: 403,
      message: "Resource not accessible by integration",
    });
  });

});
