import type {
  GitHubGraphQLErrorDetail,
  GitHubGraphQLPageInfo,
} from "../../client/github-api-types.ts";
import type { GitHubOperationClient, GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  ownerRepoProperties,
  stringProperty,
} from "../input-schema.ts";
import { pullRequestPath, repositoryPath } from "../github-paths.ts";
import type { GitHubApiRecord } from "../issue/issue.types.ts";
import type {
  GitHubReviewComment,
  GitHubReviewDismissal,
  GitHubReviewReaction,
  GitHubReviewThread,
  GitHubReviewThreadComment,
  GitHubReviewThreadResolution,
} from "./review.types.ts";

export type ReviewPullRequestIdentity = {
  readonly owner: string;
  readonly repo: string;
  readonly pullRequestNumber: number;
};

export type ReviewCommentIdentity = {
  readonly owner: string;
  readonly repo: string;
  readonly commentId: number;
};

export type ReviewDismissInput = {
  readonly reviewNodeId: string;
  readonly message: string;
};

export type ReviewInlineCommentCreateInput = ReviewPullRequestIdentity & {
  readonly body: string;
  readonly path: string;
  readonly commit_id: string;
  readonly line: number;
  readonly side?: "LEFT" | "RIGHT";
  readonly start_line?: number;
  readonly start_side?: "LEFT" | "RIGHT";
};

export type ReviewCommentReplyInput = ReviewPullRequestIdentity & {
  readonly commentId: number;
  readonly body: string;
};

export type ReviewCommentUpdateInput = ReviewCommentIdentity & {
  readonly body: string;
};

export type ReviewThreadIdentity = {
  readonly threadId: string;
};

export type ReviewCommentReactionInput = ReviewCommentIdentity & {
  readonly content: "+1" | "-1" | "laugh" | "confused" | "heart" | "hooray" | "rocket" | "eyes";
};

export type ReviewCommentReactionDeleteInput = ReviewCommentIdentity & {
  readonly reactionId: number;
};

type ReviewThreadCommentListResult = {
  readonly node: {
    readonly comments: {
      readonly nodes: readonly GitHubReviewThreadComment[];
      readonly pageInfo: GitHubGraphQLPageInfo;
    };
  } | null;
};

type ReviewThreadListResult = {
  readonly repository: {
    readonly pullRequest: {
      readonly reviewThreads: {
        readonly nodes: readonly GitHubReviewThread[];
        readonly pageInfo: GitHubGraphQLPageInfo;
      };
    } | null;
  } | null;
};

export interface GitHubReviewsApi {
  listPullRequestComments(
    input: ReviewPullRequestIdentity,
    signal?: AbortSignal,
  ): Promise<readonly GitHubReviewComment[]>;
  createInlineComment(
    input: ReviewInlineCommentCreateInput,
    signal?: AbortSignal,
  ): Promise<GitHubReviewComment>;
  replyToComment(
    input: ReviewCommentReplyInput,
    signal?: AbortSignal,
  ): Promise<GitHubReviewComment>;
  updateComment(
    input: ReviewCommentUpdateInput,
    signal?: AbortSignal,
  ): Promise<GitHubReviewComment>;
  deleteComment(input: ReviewCommentIdentity, signal?: AbortSignal): Promise<void>;
  dismissReview(input: ReviewDismissInput, signal?: AbortSignal): Promise<GitHubReviewDismissal>;
  listThreads(
    input: ReviewPullRequestIdentity,
    signal?: AbortSignal,
  ): Promise<readonly GitHubReviewThread[]>;
  resolveThread(input: ReviewThreadIdentity, signal?: AbortSignal): Promise<GitHubReviewThreadResolution>;
  unresolveThread(input: ReviewThreadIdentity, signal?: AbortSignal): Promise<GitHubReviewThreadResolution>;
  listCommentReactions(
    input: ReviewCommentIdentity,
    signal?: AbortSignal,
  ): Promise<readonly GitHubReviewReaction[]>;
  addCommentReaction(
    input: ReviewCommentReactionInput,
    signal?: AbortSignal,
  ): Promise<GitHubReviewReaction>;
  deleteCommentReaction(
    input: ReviewCommentReactionDeleteInput,
    signal?: AbortSignal,
  ): Promise<void>;
  listThreadComments(
    input: ReviewThreadIdentity,
    signal?: AbortSignal,
  ): Promise<readonly GitHubReviewThreadComment[]>;
}

class GitHubReviewGraphQLExecutionError extends Error {
  readonly data: unknown;
  readonly errors: readonly GitHubGraphQLErrorDetail[];

  constructor(data: unknown, errors: readonly GitHubGraphQLErrorDetail[]) {
    super(errors.map(error => error.message).join("; ") || "GitHub GraphQL operation failed");
    this.name = "GitHubReviewGraphQLExecutionError";
    this.data = data;
    this.errors = errors;
  }
}

async function paginateReviewCollection<TItem>(
  github: GitHubOperationClient,
  path: string,
  signal: AbortSignal | undefined,
): Promise<readonly TItem[]> {
  const result = await github.rest.paginate<readonly TItem[], TItem>(
    { path, query: { per_page: 100 }, signal },
    {
      maxPages: 10,
      maxItems: 1_000,
      getItems: page => Array.isArray(page) ? page : [],
    },
  );
  return result.items;
}

const pullRequestIdentitySchema = objectInput(
  {
    ...ownerRepoProperties,
    pullRequestNumber: integerProperty("Pull request number.", 1),
  },
  ["owner", "repo", "pullRequestNumber"],
);

const commentIdentitySchema = objectInput(
  {
    ...ownerRepoProperties,
    commentId: integerProperty("Review comment database ID.", 1),
  },
  ["owner", "repo", "commentId"],
);

const reviewOperations = [
  {
    name: "github_review_list_comments",
    domain: "review",
    action: "list-comments",
    description: "List inline review comments on a pull request.",
    access: "read",
    inputSchema: pullRequestIdentitySchema,
    execute: async (
      input: ReviewPullRequestIdentity,
      { github, signal },
    ): Promise<readonly GitHubReviewComment[]> => {
      return paginateReviewCollection<GitHubReviewComment>(
        github,
        `${pullRequestPath(input)}/comments`,
        signal,
      );
    },
  },
  {
    name: "github_review_create_inline_comment",
    domain: "review",
    action: "create-inline-comment",
    description: "Create an inline review comment on a pull request diff.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        pullRequestNumber: integerProperty("Pull request number."),
        body: stringProperty("Markdown review comment body."),
        path: stringProperty("Repository-relative path of the changed file."),
        commit_id: stringProperty("Commit SHA to comment on."),
        line: integerProperty("Line number in the diff.", 1),
        side: { type: "string", enum: ["LEFT", "RIGHT"] },
        start_line: integerProperty("Optional first line for a multi-line comment.", 1),
        start_side: { type: "string", enum: ["LEFT", "RIGHT"] },
      },
      ["owner", "repo", "pullRequestNumber", "body", "path", "commit_id", "line"],
    ),
    execute: async (
      input: ReviewInlineCommentCreateInput,
      { github, signal },
    ): Promise<GitHubReviewComment> => {
      if ((input.start_line === undefined) !== (input.start_side === undefined)) {
        throw new Error("start_line and start_side must be provided together");
      }
      if (input.start_line !== undefined && input.start_line > input.line) {
        throw new Error("start_line must not be greater than line");
      }
      const response = await github.rest.request<GitHubReviewComment>({
        method: "POST",
        path: `${pullRequestPath(input)}/comments`,
        body: {
          body: input.body,
          path: input.path,
          commit_id: input.commit_id,
          line: input.line,
          ...(input.side === undefined ? {} : { side: input.side }),
          ...(input.start_line === undefined ? {} : { start_line: input.start_line }),
          ...(input.start_side === undefined ? {} : { start_side: input.start_side }),
        },
        signal,
      });
      return response.data as GitHubReviewComment;
    },
  },
  {
    name: "github_review_reply_to_comment",
    domain: "review",
    action: "reply-to-comment",
    description: "Reply to an existing inline review comment.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        pullRequestNumber: integerProperty("Pull request number."),
        commentId: integerProperty("Review comment database ID."),
        body: stringProperty("Markdown reply body."),
      },
      ["owner", "repo", "pullRequestNumber", "commentId", "body"],
    ),
    execute: async (
      input: ReviewCommentReplyInput,
      { github, signal },
    ): Promise<GitHubReviewComment> => {
      const response = await github.rest.request<GitHubReviewComment>({
        method: "POST",
        path: `${pullRequestPath(input)}/comments/${input.commentId}/replies`,
        body: { body: input.body },
        signal,
      });
      return response.data as GitHubReviewComment;
    },
  },
  {
    name: "github_review_update_comment",
    domain: "review",
    action: "update-comment",
    description: "Update the body of an inline review comment.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        commentId: integerProperty("Review comment database ID."),
        body: stringProperty("Replacement Markdown comment body."),
      },
      ["owner", "repo", "commentId", "body"],
    ),
    execute: async (
      input: ReviewCommentUpdateInput,
      { github, signal },
    ): Promise<GitHubReviewComment> => {
      const response = await github.rest.request<GitHubReviewComment>({
        method: "PATCH",
        path: `${repositoryPath(input)}/pulls/comments/${input.commentId}`,
        body: { body: input.body },
        signal,
      });
      return response.data as GitHubReviewComment;
    },
  },
  {
    name: "github_review_delete_comment",
    domain: "review",
    action: "delete-comment",
    description: "Delete an inline review comment.",
    access: "destructive",
    inputSchema: commentIdentitySchema,
    execute: async (
      input: ReviewCommentIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/pulls/comments/${input.commentId}`,
        signal,
      });
    },
  },
  {
    name: "github_review_dismiss",
    domain: "review",
    action: "dismiss",
    description: "Dismiss a pull request review with a required explanation.",
    access: "write",
    inputSchema: objectInput(
      {
        reviewNodeId: stringProperty("GraphQL node ID of the review."),
        message: stringProperty("Reason for dismissing the review."),
      },
      ["reviewNodeId", "message"],
    ),
    execute: async (
      input: ReviewDismissInput,
      { github, signal },
    ): Promise<GitHubReviewDismissal> => {
      const response = await github.graphql.request<{
        readonly dismissPullRequestReview?: {
          readonly pullRequestReview?: GitHubApiRecord | null;
        } | null;
      }>({
        query: "mutation DismissPullRequestReview($reviewId: ID!, $message: String!) { dismissPullRequestReview(input: { pullRequestReviewId: $reviewId, message: $message }) { pullRequestReview { id state } } }",
        operationName: "DismissPullRequestReview",
        variables: {
          reviewId: input.reviewNodeId,
          message: input.message,
        },
        signal,
      });
      if (response.errors.length > 0) {
        throw new GitHubReviewGraphQLExecutionError(response.data, response.errors);
      }
      return (response.data?.dismissPullRequestReview?.pullRequestReview ?? {}) as GitHubReviewDismissal;
    },
  },
  {
    name: "github_review_list_threads",
    domain: "review",
    action: "list-threads",
    description: "List review threads, including resolution state and inline comments, for a pull request.",
    access: "read",
    inputSchema: pullRequestIdentitySchema,
    execute: async (
      input: ReviewPullRequestIdentity,
      { github, signal },
    ): Promise<readonly GitHubReviewThread[]> => {
      const result = await github.graphql.paginate<ReviewThreadListResult, GitHubReviewThread>(
        {
          query: "query PullRequestReviewThreads($owner: String!, $repo: String!, $number: Int!, $after: String) { repository(owner: $owner, name: $repo) { pullRequest(number: $number) { reviewThreads(first: 100, after: $after) { nodes { id isResolved isOutdated path line startLine comments(first: 100) { nodes { id databaseId body path line side url } } } pageInfo { endCursor hasNextPage } } } } }",
          operationName: "PullRequestReviewThreads",
          variables: {
            owner: input.owner,
            repo: input.repo,
            number: input.pullRequestNumber,
            after: null,
          },
          signal,
        },
        {
          maxPages: 10,
          maxItems: 1_000,
          getItems: data => {
            const threads = data.repository?.pullRequest?.reviewThreads;
            if (threads === undefined || threads === null) {
              throw new Error("GitHub did not return pull request review threads");
            }
            return threads.nodes;
          },
          getPageInfo: data => {
            const threads = data.repository?.pullRequest?.reviewThreads;
            if (threads === undefined || threads === null) {
              throw new Error("GitHub did not return pull request review page information");
            }
            return threads.pageInfo;
          },
          withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
        },
      );
      return result.items;
    },
  },
  {
    name: "github_review_resolve_thread",
    domain: "review",
    action: "resolve-thread",
    description: "Resolve a pull request review thread by its GraphQL node ID.",
    access: "write",
    inputSchema: objectInput(
      { threadId: stringProperty("GraphQL node ID of the review thread.") },
      ["threadId"],
    ),
    execute: async (
      input: ReviewThreadIdentity,
      { github, signal },
    ): Promise<GitHubReviewThreadResolution> => {
      const response = await github.graphql.request<{
        readonly resolveReviewThread?: { readonly thread?: GitHubApiRecord | null } | null;
      }>({
        query: "mutation ResolveReviewThread($threadId: ID!) { resolveReviewThread(input: { threadId: $threadId }) { thread { id isResolved } } }",
        operationName: "ResolveReviewThread",
        variables: { threadId: input.threadId },
        signal,
      });
      if (response.errors.length > 0) {
        throw new GitHubReviewGraphQLExecutionError(response.data, response.errors);
      }
      return (response.data?.resolveReviewThread?.thread ?? {}) as GitHubReviewThreadResolution;
    },
  },
  {
    name: "github_review_unresolve_thread",
    domain: "review",
    action: "unresolve-thread",
    description: "Reopen a resolved pull request review thread.",
    access: "write",
    inputSchema: objectInput(
      { threadId: stringProperty("GraphQL node ID of the review thread.") },
      ["threadId"],
    ),
    execute: async (
      input: ReviewThreadIdentity,
      { github, signal },
    ): Promise<GitHubReviewThreadResolution> => {
      const response = await github.graphql.request<{
        readonly unresolveReviewThread?: { readonly thread?: GitHubApiRecord | null } | null;
      }>({
        query: "mutation UnresolveReviewThread($threadId: ID!) { unresolveReviewThread(input: { threadId: $threadId }) { thread { id isResolved } } }",
        operationName: "UnresolveReviewThread",
        variables: { threadId: input.threadId },
        signal,
      });
      if (response.errors.length > 0) {
        throw new GitHubReviewGraphQLExecutionError(response.data, response.errors);
      }
      return (response.data?.unresolveReviewThread?.thread ?? {}) as GitHubReviewThreadResolution;
    },
  },
  {
    name: "github_review_list_comment_reactions",
    domain: "review",
    action: "list-comment-reactions",
    description: "List reactions on an inline pull request review comment.",
    access: "read",
    inputSchema: commentIdentitySchema,
    execute: async (
      input: ReviewCommentIdentity,
      { github, signal },
    ): Promise<readonly GitHubReviewReaction[]> => {
      return paginateReviewCollection<GitHubReviewReaction>(
        github,
        `${repositoryPath(input)}/pulls/comments/${input.commentId}/reactions`,
        signal,
      );
    },
  },
  {
    name: "github_review_add_comment_reaction",
    domain: "review",
    action: "add-comment-reaction",
    description: "Add a reaction to an inline pull request review comment.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        commentId: integerProperty("Inline review comment database ID."),
        content: {
          type: "string",
          enum: ["+1", "-1", "laugh", "confused", "heart", "hooray", "rocket", "eyes"],
        },
      },
      ["owner", "repo", "commentId", "content"],
    ),
    execute: async (
      input: ReviewCommentReactionInput,
      { github, signal },
    ): Promise<GitHubReviewReaction> => {
      const response = await github.rest.request<GitHubReviewReaction>({
        method: "POST",
        path: `${repositoryPath(input)}/pulls/comments/${input.commentId}/reactions`,
        body: { content: input.content },
        signal,
      });
      return response.data as GitHubReviewReaction;
    },
  },
  {
    name: "github_review_delete_comment_reaction",
    domain: "review",
    action: "delete-comment-reaction",
    description: "Remove a reaction from an inline pull request review comment.",
    access: "destructive",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        commentId: integerProperty("Inline review comment database ID."),
        reactionId: integerProperty("Reaction ID.", 1),
      },
      ["owner", "repo", "commentId", "reactionId"],
    ),
    execute: async (
      input: ReviewCommentReactionDeleteInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/pulls/comments/${input.commentId}/reactions/${input.reactionId}`,
        signal,
      });
    },
  },
  {
    name: "github_review_list_thread_comments",
    domain: "review",
    action: "list-thread-comments",
    description: "List every comment in a review thread using bounded GraphQL cursor pagination.",
    access: "read",
    inputSchema: objectInput(
      { threadId: stringProperty("GraphQL node ID of the pull request review thread.") },
      ["threadId"],
    ),
    execute: async (
      input: ReviewThreadIdentity,
      { github, signal },
    ): Promise<readonly GitHubReviewThreadComment[]> => {
      const result = await github.graphql.paginate<ReviewThreadCommentListResult, GitHubReviewThreadComment>(
        {
          query: `query PullRequestReviewThreadComments($threadId: ID!, $after: String) {
            node(id: $threadId) {
              ... on PullRequestReviewThread {
                comments(first: 100, after: $after) {
                  nodes { id databaseId body path line side url }
                  pageInfo { endCursor hasNextPage }
                }
              }
            }
          }`,
          operationName: "PullRequestReviewThreadComments",
          variables: { threadId: input.threadId, after: null },
          signal,
        },
        {
          maxPages: 20,
          maxItems: 2_000,
          getItems: data => {
            if (data.node === null) {
              throw new GitHubReviewGraphQLExecutionError(null, [{
                message: "GitHub did not return the requested review thread",
              }]);
            }
            return data.node.comments.nodes;
          },
          getPageInfo: data => {
            if (data.node === null) {
              throw new GitHubReviewGraphQLExecutionError(null, [{
                message: "GitHub did not return the requested review thread",
              }]);
            }
            return data.node.comments.pageInfo;
          },
          withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
        },
      );
      return result.items;
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerReviewOperations(
  registry: GitHubOperationRegistry,
): GitHubReviewsApi {
  registry.registerMany(reviewOperations);

  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    listPullRequestComments: (input, signal) =>
      invoke("github_review_list_comments", input, signal),
    createInlineComment: (input, signal) =>
      invoke("github_review_create_inline_comment", input, signal),
    replyToComment: (input, signal) =>
      invoke("github_review_reply_to_comment", input, signal),
    updateComment: (input, signal) =>
      invoke("github_review_update_comment", input, signal),
    deleteComment: (input, signal) =>
      invoke("github_review_delete_comment", input, signal),
    dismissReview: (input, signal) =>
      invoke("github_review_dismiss", input, signal),
    listThreads: (input, signal) =>
      invoke("github_review_list_threads", input, signal),
    resolveThread: (input, signal) =>
      invoke("github_review_resolve_thread", input, signal),
    unresolveThread: (input, signal) =>
      invoke("github_review_unresolve_thread", input, signal),
    listCommentReactions: (input, signal) =>
      invoke("github_review_list_comment_reactions", input, signal),
    addCommentReaction: (input, signal) =>
      invoke("github_review_add_comment_reaction", input, signal),
    deleteCommentReaction: (input, signal) =>
      invoke("github_review_delete_comment_reaction", input, signal),
    listThreadComments: (input, signal) =>
      invoke("github_review_list_thread_comments", input, signal),
  };
}
