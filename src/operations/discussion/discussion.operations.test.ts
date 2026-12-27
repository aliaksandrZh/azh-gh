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

describe("GitHub Discussions operations", () => {
  it("lists discussion categories", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: { owner: string; repo: string };
      };
      expect(payload.operationName).toBe("DiscussionCategories");
      expect(payload.variables).toEqual({ owner: "octo-org", repo: "octo-repo" });
      return Response.json({
        data: {
          repository: {
            discussionCategories: {
              nodes: [
                {
                  id: "CATEGORY_1",
                  name: "Announcements",
                  emoji: "📣",
                  description: "Announcements",
                  isAnswerable: false,
                },
              ],
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const categories = await github.discussions.listCategories({
      owner: "octo-org",
      repo: "octo-repo",
    });

    expect(categories[0]?.id).toBe("CATEGORY_1");
  });

  it("lists discussions using cursor pagination", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        const payload = JSON.parse(String(init?.body)) as {
          operationName: string;
          variables: { after: string | null };
        };
        expect(payload.operationName).toBe("RepositoryDiscussions");
        expect(payload.variables.after).toBeNull();
        return Response.json({
          data: {
            repository: {
              discussions: {
                nodes: [
                  {
                    id: "DISCUSSION_1",
                    number: 1,
                    title: "First",
                    body: "First body",
                    url: "https://example.test/discussions/1",
                    createdAt: "2026-01-01T00:00:00Z",
                    updatedAt: "2026-01-01T00:00:00Z",
                    isAnswered: false,
                    category: {
                      id: "CATEGORY_1",
                      name: "General",
                      emoji: "💬",
                      description: "",
                      isAnswerable: true,
                    },
                  },
                ],
                pageInfo: { endCursor: "CURSOR_1", hasNextPage: true },
              },
            },
          },
        });
      })
      .mockImplementationOnce(async (_input, init) => {
        const payload = JSON.parse(String(init?.body)) as {
          variables: { after: string | null };
        };
        expect(payload.variables.after).toBe("CURSOR_1");
        return Response.json({
          data: {
            repository: {
              discussions: {
                nodes: [
                  {
                    id: "DISCUSSION_2",
                    number: 2,
                    title: "Second",
                    body: "Second body",
                    url: "https://example.test/discussions/2",
                    createdAt: "2026-01-02T00:00:00Z",
                    updatedAt: "2026-01-02T00:00:00Z",
                    isAnswered: true,
                    category: {
                      id: "CATEGORY_1",
                      name: "General",
                      emoji: "💬",
                      description: "",
                      isAnswerable: true,
                    },
                  },
                ],
                pageInfo: { endCursor: null, hasNextPage: false },
              },
            },
          },
        });
      });
    const github = createGitHubClient({ ...options, fetch });

    const discussions = await github.discussions.list({
      owner: "octo-org",
      repo: "octo-repo",
      categoryId: "CATEGORY_1",
    });

    expect(discussions.map(discussion => discussion.number)).toEqual([1, 2]);
  });

  it("creates a discussion after resolving the repository node ID", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        const payload = JSON.parse(String(init?.body)) as { operationName: string };
        expect(payload.operationName).toBe("RepositoryNodeId");
        return Response.json({ data: { repository: { id: "REPOSITORY_NODE" } } });
      })
      .mockImplementationOnce(async (_input, init) => {
        const payload = JSON.parse(String(init?.body)) as {
          operationName: string;
          variables: {
            repositoryId: string;
            categoryId: string;
            title: string;
            body: string;
          };
        };
        expect(payload.operationName).toBe("CreateDiscussion");
        expect(payload.variables).toEqual({
          repositoryId: "REPOSITORY_NODE",
          categoryId: "CATEGORY_NODE",
          title: "New discussion",
          body: "Discussion body",
        });
        return Response.json({
          data: {
            createDiscussion: {
              discussion: {
                id: "DISCUSSION_NODE",
                number: 5,
                title: "New discussion",
                body: "Discussion body",
                url: "https://example.test/discussions/5",
                createdAt: "2026-01-05T00:00:00Z",
                updatedAt: "2026-01-05T00:00:00Z",
                isAnswered: false,
                category: {
                  id: "CATEGORY_NODE",
                  name: "General",
                  emoji: "💬",
                  description: "",
                  isAnswerable: true,
                },
              },
            },
          },
        });
      });
    const github = createGitHubClient({ ...options, fetch });

    const discussion = await github.discussions.create({
      owner: "octo-org",
      repo: "octo-repo",
      categoryId: "CATEGORY_NODE",
      title: "New discussion",
      body: "Discussion body",
    });

    expect(discussion.number).toBe(5);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("creates a comment on a discussion", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: { discussionId: string; body: string };
      };
      expect(payload.operationName).toBe("AddDiscussionComment");
      expect(payload.variables).toEqual({
        discussionId: "DISCUSSION_NODE",
        body: "A comment",
      });
      return Response.json({
        data: {
          addDiscussionComment: {
            comment: {
              id: "COMMENT_NODE",
              body: "A comment",
              url: "https://example.test/comments/1",
              createdAt: "2026-01-05T00:00:00Z",
              author: { login: "octocat" },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const comment = await github.discussions.createComment({
      discussionId: "DISCUSSION_NODE",
      body: "A comment",
    });

    expect(comment.id).toBe("COMMENT_NODE");
  });

  it("preserves GraphQL errors for discussions mutations", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: null,
        errors: [{ message: "Category is not valid for this repository" }],
      }),
    );
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.discussions.create({
        owner: "octo-org",
        repo: "octo-repo",
        categoryId: "BAD_CATEGORY",
        title: "Invalid",
        body: "Body",
      }),
    ).rejects.toBeInstanceOf(GitHubGraphQLExecutionError);
  });

  it("updates a discussion comment through the documented GraphQL mutation", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: { commentId: string; body: string };
      };
      expect(payload.operationName).toBe("UpdateDiscussionComment");
      expect(payload.variables).toEqual({
        commentId: "COMMENT_NODE",
        body: "Updated body",
      });
      return Response.json({
        data: {
          updateDiscussionComment: {
            comment: {
              id: "COMMENT_NODE",
              body: "Updated body",
              url: "https://example.test/comments/1",
              createdAt: "2026-01-05T00:00:00Z",
              author: { login: "octocat" },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const comment = await github.discussions.updateComment({
      commentId: "COMMENT_NODE",
      body: "Updated body",
    });

    expect(comment.body).toBe("Updated body");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("deletes a discussion comment and classifies the operation as destructive", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: { commentId: string };
      };
      expect(payload.operationName).toBe("DeleteDiscussionComment");
      expect(payload.variables).toEqual({ commentId: "COMMENT_NODE" });
      return Response.json({
        data: {
          deleteDiscussionComment: {
            comment: { id: "COMMENT_NODE" },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.discussions.deleteComment({
      commentId: "COMMENT_NODE",
    })).resolves.toBe(true);
    expect(github.operations.get("github_discussion_delete_comment")?.access).toBe("destructive");
  });

  it("lists reactions on a discussion or comment", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: { subjectId: string; after: string | null };
      };
      expect(payload.operationName).toBe("DiscussionReactions");
      expect(payload.variables).toEqual({ subjectId: "DISCUSSION_NODE", after: null });
      return Response.json({
        data: {
          node: {
            reactions: {
              nodes: [
                {
                  id: "REACTION_NODE",
                  content: "HEART",
                  createdAt: "2026-01-05T00:00:00Z",
                  user: { login: "octocat" },
                },
              ],
              pageInfo: { endCursor: null, hasNextPage: false },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const reactions = await github.discussions.listReactions({
      subjectId: "DISCUSSION_NODE",
    });

    expect(reactions).toMatchObject([
      { id: "REACTION_NODE", content: "HEART", user: { login: "octocat" } },
    ]);
  });

  it("removes a reaction from a discussion or comment", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: { subjectId: string; content: string };
      };
      expect(payload.operationName).toBe("RemoveReaction");
      expect(payload.variables).toEqual({
        subjectId: "DISCUSSION_NODE",
        content: "HEART",
      });
      return Response.json({
        data: { removeReaction: { subject: { id: "DISCUSSION_NODE" } } },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.discussions.removeReaction({
      subjectId: "DISCUSSION_NODE",
      content: "HEART",
    })).resolves.toBe(true);
    expect(github.operations.get("github_discussion_remove_reaction")?.access).toBe("write");
  });

  it("registers discussion tools with stable names", () => {
    const github = createGitHubClient(options);
    const operations = github.operations
      .list()
      .filter(operation => operation.domain === "discussion");

    expect(operations.length).toBeGreaterThanOrEqual(10);
    expect(github.operations.get("github_discussion_add_reaction")?.access).toBe("write");
  });
});
