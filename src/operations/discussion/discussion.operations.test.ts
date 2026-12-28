import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GitHubAbortError,
  GitHubConfigurationError,
} from "../../client/github-errors.ts";
import { createGitHubClient } from "../../client/github-client.ts";
import { GitHubOperationInputError } from "../operation-errors.ts";
import { GitHubDiscussionGraphQLError } from "./discussion.operations.ts";

const options = {
  token: "consumer-token",
  endpoints: {
    restBaseUrl: "https://api.example.test/api/v3",
    graphqlUrl: "https://api.example.test/api/graphql",
    webBaseUrl: "https://example.test",
  },
  retry: false as const,
};

const discussion = {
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
};

const comment = {
  id: "COMMENT_NODE",
  body: "A comment",
  url: "https://example.test/comments/1",
  createdAt: "2026-01-05T00:00:00Z",
  author: { login: "octocat" },
};

function requestPayload(init: RequestInit | undefined): {
  readonly operationName: string;
  readonly query: string;
  readonly variables: Record<string, unknown>;
} {
  return JSON.parse(String(init?.body)) as {
    operationName: string;
    query: string;
    variables: Record<string, unknown>;
  };
}

function discussionPage(id: string, number: number) {
  return {
    ...discussion,
    id,
    number,
    title: "Discussion " + number,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub Discussions operations", () => {
  it("lists discussion categories through the configured GraphQL endpoint", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(String(input)).toBe("https://api.example.test/api/graphql");
      expect(init?.method).toBe("POST");
      const payload = requestPayload(init);
      expect(payload.operationName).toBe("DiscussionCategories");
      expect(payload.variables).toEqual({ owner: "octo-org", repo: "octo-repo" });
      expect(payload.query).toContain("discussionCategories(first: 100)");
      return Response.json({
        data: {
          repository: {
            discussionCategories: {
              nodes: [{
                id: "CATEGORY_NODE",
                name: "General",
                emoji: "💬",
                description: "",
                isAnswerable: true,
              }],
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

    expect(categories).toMatchObject([{ id: "CATEGORY_NODE", isAnswerable: true }]);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("lists discussions across cursor pages and preserves pagination metadata", async () => {
    const cursors: (string | null)[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      expect(payload.operationName).toBe("RepositoryDiscussions");
      expect(payload.query).toContain("categoryId: $categoryId");
      cursors.push(payload.variables.after as string | null);
      const firstPage = cursors.length === 1;
      return Response.json({
        data: {
          repository: {
            discussions: {
              nodes: [
                discussionPage(firstPage ? "DISCUSSION_1" : "DISCUSSION_2", firstPage ? 1 : 2),
              ],
              pageInfo: {
                endCursor: firstPage ? "CURSOR_1" : null,
                hasNextPage: firstPage,
              },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.discussions.list({
      owner: "octo-org",
      repo: "octo-repo",
      categoryId: "CATEGORY_NODE",
    });

    expect(cursors).toEqual([null, "CURSOR_1"]);
    expect(result.items.map(item => item.number)).toEqual([1, 2]);
    expect(result.pages).toBe(2);
    expect(result.hasMore).toBe(false);
    expect(result.truncated).toBe(false);
    expect(result.nextCursor).toBeNull();
  });

  it("gets one discussion by repository and discussion number", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      expect(payload.operationName).toBe("RepositoryDiscussion");
      expect(payload.variables).toEqual({
        owner: "octo-org",
        repo: "octo-repo",
        number: 5,
      });
      return Response.json({
        data: { repository: { discussion } },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.discussions.get({
      owner: "octo-org",
      repo: "octo-repo",
      number: 5,
    })).resolves.toMatchObject({ id: "DISCUSSION_NODE", number: 5 });
  });

  it("creates a discussion after resolving the repository node ID", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        const payload = requestPayload(init);
        expect(payload.operationName).toBe("RepositoryNodeId");
        expect(payload.variables).toEqual({ owner: "octo-org", repo: "octo-repo" });
        return Response.json({ data: { repository: { id: "REPOSITORY_NODE" } } });
      })
      .mockImplementationOnce(async (_input, init) => {
        const payload = requestPayload(init);
        expect(payload.operationName).toBe("CreateDiscussion");
        expect(payload.variables).toEqual({
          repositoryId: "REPOSITORY_NODE",
          categoryId: "CATEGORY_NODE",
          title: "New discussion",
          body: "Discussion body",
        });
        return Response.json({
          data: { createDiscussion: { discussion } },
        });
      });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.discussions.create({
      owner: "octo-org",
      repo: "octo-repo",
      categoryId: "CATEGORY_NODE",
      title: "New discussion",
      body: "Discussion body",
    });

    expect(result).toMatchObject({ id: "DISCUSSION_NODE", number: 5 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("updates discussion fields and only sends values supplied by the caller", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      expect(payload.operationName).toBe("UpdateDiscussion");
      expect(payload.variables).toEqual({
        discussionId: "DISCUSSION_NODE",
        title: "Changed title",
        categoryId: "CATEGORY_NEW",
      });
      expect(payload.query).toContain("categoryId: $categoryId");
      return Response.json({
        data: { updateDiscussion: { discussion: { ...discussion, title: "Changed title" } } },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.discussions.update({
      discussionId: "DISCUSSION_NODE",
      title: "Changed title",
      categoryId: "CATEGORY_NEW",
    });

    expect(result.title).toBe("Changed title");
  });

  it("lists discussion comments across cursor pages", async () => {
    const cursors: (string | null)[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      expect(payload.operationName).toBe("DiscussionComments");
      expect(payload.query).toContain("comments(first: 100, after: $after)");
      cursors.push(payload.variables.after as string | null);
      const firstPage = cursors.length === 1;
      return Response.json({
        data: {
          node: {
            comments: {
              nodes: [{ ...comment, id: firstPage ? "COMMENT_1" : "COMMENT_2" }],
              pageInfo: {
                endCursor: firstPage ? "COMMENT_CURSOR" : null,
                hasNextPage: firstPage,
              },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.discussions.listComments({
      discussionId: "DISCUSSION_NODE",
    });

    expect(cursors).toEqual([null, "COMMENT_CURSOR"]);
    expect(result.items.map(item => item.id)).toEqual(["COMMENT_1", "COMMENT_2"]);
    expect(result.pages).toBe(2);
    expect(result.hasMore).toBe(false);
  });

  it("creates top-level comments and replies with the documented addDiscussionComment mutation", async () => {
    const payloads: ReturnType<typeof requestPayload>[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      payloads.push(payload);
      return Response.json({
        data: { addDiscussionComment: { comment } },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.discussions.createComment({
      discussionId: "DISCUSSION_NODE",
      body: "Top-level comment",
    });
    await github.discussions.replyToComment({
      discussionId: "DISCUSSION_NODE",
      replyToId: "PARENT_COMMENT",
      body: "Reply",
    });

    expect(payloads.map(payload => payload.operationName)).toEqual([
      "AddDiscussionComment",
      "AddDiscussionComment",
    ]);
    expect(payloads[0]?.variables).toEqual({
      discussionId: "DISCUSSION_NODE",
      body: "Top-level comment",
    });
    expect(payloads[1]?.variables).toEqual({
      discussionId: "DISCUSSION_NODE",
      body: "Reply",
      replyToId: "PARENT_COMMENT",
    });
    expect(payloads[0]?.query).toContain("replyToId: $replyToId");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("marks and unmarks accepted answers and returns the affected discussion", async () => {
    const payloads: ReturnType<typeof requestPayload>[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      payloads.push(payload);
      const isMark = payload.operationName === "MarkDiscussionCommentAsAnswer";
      return Response.json({
        data: isMark
          ? { markDiscussionCommentAsAnswer: { discussion } }
          : { unmarkDiscussionCommentAsAnswer: { discussion: { ...discussion, isAnswered: false } } },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const marked = await github.discussions.markCommentAsAnswer({ commentId: "COMMENT_NODE" });
    const unmarked = await github.discussions.unmarkCommentAsAnswer({ commentId: "COMMENT_NODE" });

    expect(marked.id).toBe("DISCUSSION_NODE");
    expect(unmarked.isAnswered).toBe(false);
    expect(payloads.map(payload => payload.operationName)).toEqual([
      "MarkDiscussionCommentAsAnswer",
      "UnmarkDiscussionCommentAsAnswer",
    ]);
    expect(payloads.map(payload => payload.variables)).toEqual([
      { commentId: "COMMENT_NODE" },
      { commentId: "COMMENT_NODE" },
    ]);
  });

  it("updates and deletes discussion comments using their GraphQL node IDs", async () => {
    const payloads: ReturnType<typeof requestPayload>[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      payloads.push(payload);
      if (payload.operationName === "UpdateDiscussionComment") {
        return Response.json({
          data: { updateDiscussionComment: { comment: { ...comment, body: "Edited" } } },
        });
      }
      return Response.json({
        data: { deleteDiscussionComment: { comment: { id: "COMMENT_NODE" } } },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.discussions.updateComment({
      commentId: "COMMENT_NODE",
      body: "Edited",
    })).resolves.toMatchObject({ body: "Edited" });
    await expect(github.discussions.deleteComment({
      commentId: "COMMENT_NODE",
    })).resolves.toBe(true);

    expect(payloads[0]?.variables).toEqual({
      commentId: "COMMENT_NODE",
      body: "Edited",
    });
    expect(payloads[1]?.variables).toEqual({ commentId: "COMMENT_NODE" });
    expect(github.operations.get("github_discussion_delete_comment")?.access).toBe("destructive");
  });

  it("lists reactions on either a discussion or a discussion comment with cursor pagination", async () => {
    const cursors: (string | null)[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      expect(payload.operationName).toBe("DiscussionReactions");
      cursors.push(payload.variables.after as string | null);
      const firstPage = cursors.length === 1;
      return Response.json({
        data: {
          node: {
            reactions: {
              nodes: [{
                id: firstPage ? "REACTION_1" : "REACTION_2",
                content: "HEART",
                createdAt: "2026-01-05T00:00:00Z",
                user: { login: "octocat" },
              }],
              pageInfo: {
                endCursor: firstPage ? "REACTION_CURSOR" : null,
                hasNextPage: firstPage,
              },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.discussions.listReactions({
      subjectId: "COMMENT_NODE",
    });

    expect(cursors).toEqual([null, "REACTION_CURSOR"]);
    expect(result.items.map(item => item.id)).toEqual(["REACTION_1", "REACTION_2"]);
    expect(result.items[0]?.user?.login).toBe("octocat");
  });

  it("adds a reaction and returns the created reaction instead of only the subject", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      expect(payload.operationName).toBe("AddReaction");
      expect(payload.variables).toEqual({
        subjectId: "COMMENT_NODE",
        content: "ROCKET",
      });
      expect(payload.query).toContain("reaction { id content createdAt user { login } }");
      return Response.json({
        data: {
          addReaction: {
            reaction: {
              id: "REACTION_NODE",
              content: "ROCKET",
              createdAt: "2026-01-05T00:00:00Z",
              user: { login: "octocat" },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.discussions.addReaction({
      subjectId: "COMMENT_NODE",
      content: "ROCKET",
    })).resolves.toMatchObject({ id: "REACTION_NODE", content: "ROCKET" });
  });

  it("removes a reaction from a discussion or comment", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      expect(payload.operationName).toBe("RemoveReaction");
      expect(payload.variables).toEqual({
        subjectId: "DISCUSSION_NODE",
        content: "HEART",
      });
      return Response.json({
        data: {
          removeReaction: {
            reaction: { id: "REACTION_NODE" },
            subject: { id: "DISCUSSION_NODE" },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.discussions.removeReaction({
      subjectId: "DISCUSSION_NODE",
      content: "HEART",
    })).resolves.toBe(true);
    expect(github.operations.get("github_discussion_remove_reaction")?.access).toBe("write");
  });

  it("preserves GraphQL mutation errors and partial response data", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: {
          createDiscussion: { discussion: null },
        },
        errors: [{
          message: "Category is not valid for this repository",
          path: ["createDiscussion"],
        }],
      }),
    );
    const github = createGitHubClient({ ...options, fetch });

    const error = await github.discussions.create({
      owner: "octo-org",
      repo: "octo-repo",
      categoryId: "BAD_CATEGORY",
      title: "Invalid",
      body: "Body",
    }).catch(value => value);

    expect(error).toBeInstanceOf(GitHubDiscussionGraphQLError);
    expect(error.errors).toMatchObject([{
      message: "Category is not valid for this repository",
      path: ["createDiscussion"],
    }]);
    expect(error.data).toMatchObject({
      createDiscussion: { discussion: null },
    });
  });

  it("preserves GraphQL errors returned with partial data during cursor pagination", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: {
          repository: {
            discussions: {
              nodes: [discussion],
              pageInfo: { endCursor: null, hasNextPage: false },
            },
          },
        },
        errors: [{ message: "Some discussion fields were not available" }],
      }),
    );
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.discussions.list({
      owner: "octo-org",
      repo: "octo-repo",
    });

    expect(result.items).toHaveLength(1);
    expect(result.errors).toMatchObject([
      { message: "Some discussion fields were not available" },
    ]);
  });

  it("validates inputs before making GraphQL requests", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.discussions.get({
      owner: "octo-org",
      repo: "octo-repo",
      number: 0,
    })).rejects.toBeInstanceOf(GitHubOperationInputError);
    await expect(github.operations.invoke("github_discussion_create_comment", {
      discussionId: "DISCUSSION_NODE",
      body: 1,
    })).rejects.toBeInstanceOf(GitHubOperationInputError);
    await expect(github.discussions.addReaction({
      subjectId: "DISCUSSION_NODE",
      content: "LIKE" as "ROCKET",
    })).rejects.toBeInstanceOf(GitHubOperationInputError);
    await expect(github.discussions.update({
      discussionId: "DISCUSSION_NODE",
    })).rejects.toBeInstanceOf(GitHubConfigurationError);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("propagates AbortSignal and rejects a request cancelled before it starts", async () => {
    const seenSignals: AbortSignal[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      if (init?.signal instanceof AbortSignal) seenSignals.push(init.signal);
      return Response.json({
        data: {
          repository: {
            discussions: {
              nodes: [],
              pageInfo: { endCursor: null, hasNextPage: false },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });
    const controller = new AbortController();

    await github.discussions.list({
      owner: "octo-org",
      repo: "octo-repo",
    }, controller.signal);
    expect(seenSignals).toHaveLength(1);
    controller.abort();
    expect(seenSignals[0]?.aborted).toBe(true);

    const alreadyAborted = new AbortController();
    alreadyAborted.abort();
    await expect(github.discussions.list({
      owner: "octo-org",
      repo: "octo-repo",
    }, alreadyAborted.signal)).rejects.toBeInstanceOf(GitHubAbortError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("registers exactly 15 discussion operations with correct access classifications", () => {
    const github = createGitHubClient(options);
    const operations = github.operations
      .list()
      .filter(operation => operation.domain === "discussion");

    expect(operations.map(operation => operation.name)).toEqual([
      "github_discussion_list_categories",
      "github_discussion_list",
      "github_discussion_get",
      "github_discussion_create",
      "github_discussion_update",
      "github_discussion_list_comments",
      "github_discussion_create_comment",
      "github_discussion_reply_to_comment",
      "github_discussion_mark_comment_as_answer",
      "github_discussion_unmark_comment_as_answer",
      "github_discussion_add_reaction",
      "github_discussion_update_comment",
      "github_discussion_delete_comment",
      "github_discussion_list_reactions",
      "github_discussion_remove_reaction",
    ]);
    expect(operations.find(operation =>
      operation.name === "github_discussion_delete_comment",
    )?.access).toBe("destructive");
    expect(operations.every(operation => operation.description.length > 0)).toBe(true);
  });
});
