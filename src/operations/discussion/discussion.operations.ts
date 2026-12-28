import { GitHubGraphQLExecutionError } from "../../client/github-errors.ts";
import type { GitHubGraphQLPageInfo } from "../../client/github-api-types.ts";
import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  ownerRepoProperties,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubDiscussion,
  GitHubDiscussionCategory,
  GitHubDiscussionComment,
} from "../github-domain-types.ts";

type RepositoryInput = {
  readonly owner: string;
  readonly repo: string;
};

type DiscussionIdentity = RepositoryInput & {
  readonly number: number;
};

type DiscussionNodeIdentity = {
  readonly discussionId: string;
};

type DiscussionListInput = RepositoryInput & {
  readonly categoryId?: string;
};

type DiscussionCreateInput = RepositoryInput & {
  readonly categoryId: string;
  readonly title: string;
  readonly body: string;
};

type DiscussionUpdateInput = DiscussionNodeIdentity & {
  readonly title?: string;
  readonly body?: string;
};

type DiscussionCommentCreateInput = DiscussionNodeIdentity & {
  readonly body: string;
};

type DiscussionCommentReplyInput = DiscussionNodeIdentity & {
  readonly replyToId: string;
  readonly body: string;
};

type DiscussionReaction = {
  readonly id: string;
  readonly content: string;
  readonly createdAt: string;
  readonly user?: { readonly login: string } | null;
};

type DiscussionReactionListResponse = {
  readonly node: {
    readonly reactions: {
      readonly nodes: readonly DiscussionReaction[];
      readonly pageInfo: GitHubGraphQLPageInfo;
    };
  } | null;
};

type DiscussionCommentListResponse = {
  readonly node: {
    readonly comments: {
      readonly nodes: readonly GitHubDiscussionComment[];
      readonly pageInfo: GitHubGraphQLPageInfo;
    };
  } | null;
};

type DiscussionListResponse = {
  readonly repository: {
    readonly discussions: {
      readonly nodes: readonly GitHubDiscussion[];
      readonly pageInfo: GitHubGraphQLPageInfo;
    };
  } | null;
};

type DiscussionMutationResponse<TName extends string> = Record<
  TName,
  { readonly discussion?: GitHubDiscussion | null; readonly comment?: GitHubDiscussionComment | null } | null
>;

export interface GitHubDiscussionsApi {
  listCategories(input: RepositoryInput, signal?: AbortSignal): Promise<readonly GitHubDiscussionCategory[]>;
  list(input: DiscussionListInput, signal?: AbortSignal): Promise<readonly GitHubDiscussion[]>;
  get(input: DiscussionIdentity, signal?: AbortSignal): Promise<GitHubDiscussion>;
  create(input: DiscussionCreateInput, signal?: AbortSignal): Promise<GitHubDiscussion>;
  update(input: DiscussionUpdateInput, signal?: AbortSignal): Promise<GitHubDiscussion>;
  listComments(input: DiscussionNodeIdentity, signal?: AbortSignal): Promise<readonly GitHubDiscussionComment[]>;
  createComment(input: DiscussionCommentCreateInput, signal?: AbortSignal): Promise<GitHubDiscussionComment>;
  updateComment(input: { readonly commentId: string; readonly body: string }, signal?: AbortSignal): Promise<GitHubDiscussionComment>;
  deleteComment(input: { readonly commentId: string }, signal?: AbortSignal): Promise<boolean>;
  replyToComment(input: DiscussionCommentReplyInput, signal?: AbortSignal): Promise<GitHubDiscussionComment>;
  listReactions(input: { readonly subjectId: string }, signal?: AbortSignal): Promise<readonly DiscussionReaction[]>;
  removeReaction(input: { readonly subjectId: string; readonly content: string }, signal?: AbortSignal): Promise<boolean>;
  markCommentAsAnswer(input: { readonly commentId: string }, signal?: AbortSignal): Promise<boolean>;
  unmarkCommentAsAnswer(input: { readonly commentId: string }, signal?: AbortSignal): Promise<boolean>;
  addReaction(input: { readonly discussionId: string; readonly content: string }, signal?: AbortSignal): Promise<unknown>;
}

const repositorySchema = objectInput(ownerRepoProperties, ["owner", "repo"]);

const discussionOperations = [
  {
    name: "github_discussion_list_categories",
    domain: "discussion",
    action: "list-categories",
    description: "List discussion categories for a repository.",
    access: "read",
    inputSchema: repositorySchema,
    execute: async (
      input: RepositoryInput,
      { github, signal },
    ): Promise<readonly GitHubDiscussionCategory[]> => {
      const response = await github.graphql.request<{
        readonly repository?: {
          readonly discussionCategories?: {
            readonly nodes: readonly GitHubDiscussionCategory[];
          } | null;
        } | null;
      }>({
        query: "query DiscussionCategories($owner: String!, $repo: String!) { repository(owner: $owner, name: $repo) { discussionCategories(first: 100) { nodes { id name emoji description isAnswerable } } } }",
        operationName: "DiscussionCategories",
        variables: { owner: input.owner, repo: input.repo },
        signal,
      });
      if (response.errors.length > 0) {
        throw new GitHubGraphQLExecutionError(response.data, response.errors);
      }
      return response.data?.repository?.discussionCategories?.nodes ?? [];
    },
  },
  {
    name: "github_discussion_list",
    domain: "discussion",
    action: "list",
    description: "List repository discussions, optionally filtered by category, with cursor pagination.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        categoryId: stringProperty("Optional discussion category node ID."),
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: DiscussionListInput,
      { github, signal },
    ): Promise<readonly GitHubDiscussion[]> => {
      const result = await github.graphql.paginate<DiscussionListResponse, GitHubDiscussion>(
        {
          query: "query RepositoryDiscussions($owner: String!, $repo: String!, $categoryId: ID, $after: String) { repository(owner: $owner, name: $repo) { discussions(first: 100, after: $after, categoryId: $categoryId) { nodes { id number title body url createdAt updatedAt isAnswered category { id name emoji description isAnswerable } } pageInfo { endCursor hasNextPage } } } }",
          operationName: "RepositoryDiscussions",
          variables: {
            owner: input.owner,
            repo: input.repo,
            categoryId: input.categoryId ?? null,
            after: null,
          },
          signal,
        },
        {
          maxPages: 10,
          maxItems: 1_000,
          getItems: data => {
            const discussions = data.repository?.discussions;
            if (discussions === undefined || discussions === null) {
              throw new Error("GitHub did not return repository discussions");
            }
            return discussions.nodes;
          },
          getPageInfo: data => {
            const discussions = data.repository?.discussions;
            if (discussions === undefined || discussions === null) {
              throw new Error("GitHub did not return discussion page information");
            }
            return discussions.pageInfo;
          },
          withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
        },
      );
      return result.items;
    },
  },
  {
    name: "github_discussion_get",
    domain: "discussion",
    action: "get",
    description: "Get a discussion by repository and discussion number.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        number: integerProperty("Discussion number."),
      },
      ["owner", "repo", "number"],
    ),
    execute: async (
      input: DiscussionIdentity,
      { github, signal },
    ): Promise<GitHubDiscussion> => {
      const response = await github.graphql.request<{
        readonly repository?: { readonly discussion?: GitHubDiscussion | null } | null;
      }>({
        query: "query RepositoryDiscussion($owner: String!, $repo: String!, $number: Int!) { repository(owner: $owner, name: $repo) { discussion(number: $number) { id number title body url createdAt updatedAt isAnswered category { id name emoji description isAnswerable } } } }",
        operationName: "RepositoryDiscussion",
        variables: {
          owner: input.owner,
          repo: input.repo,
          number: input.number,
        },
        signal,
      });
      if (response.errors.length > 0 || response.data?.repository?.discussion == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0
            ? response.errors
            : [{ message: "Discussion was not found" }],
        );
      }
      return response.data.repository.discussion;
    },
  },
  {
    name: "github_discussion_create",
    domain: "discussion",
    action: "create",
    description: "Create a discussion using a category ID.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        categoryId: stringProperty("Discussion category node ID."),
        title: stringProperty("Discussion title."),
        body: stringProperty("Markdown discussion body.", 0),
      },
      ["owner", "repo", "categoryId", "title", "body"],
    ),
    execute: async (
      input: DiscussionCreateInput,
      { github, signal },
    ): Promise<GitHubDiscussion> => {
      const repository = await github.graphql.request<{
        readonly repository?: { readonly id?: string } | null;
      }>({
        query: "query RepositoryNodeId($owner: String!, $repo: String!) { repository(owner: $owner, name: $repo) { id } }",
        operationName: "RepositoryNodeId",
        variables: { owner: input.owner, repo: input.repo },
        signal,
      });
      if (repository.errors.length > 0 || !repository.data?.repository?.id) {
        throw new GitHubGraphQLExecutionError(
          repository.data,
          repository.errors.length > 0
            ? repository.errors
            : [{ message: "Could not resolve repository node ID" }],
        );
      }

      const response = await github.graphql.request<{
        readonly createDiscussion?: { readonly discussion?: GitHubDiscussion | null } | null;
      }>({
        query: "mutation CreateDiscussion($repositoryId: ID!, $categoryId: ID!, $title: String!, $body: String!) { createDiscussion(input: { repositoryId: $repositoryId, categoryId: $categoryId, title: $title, body: $body }) { discussion { id number title body url createdAt updatedAt isAnswered category { id name emoji description isAnswerable } } } }",
        operationName: "CreateDiscussion",
        variables: {
          repositoryId: repository.data.repository.id,
          categoryId: input.categoryId,
          title: input.title,
          body: input.body,
        },
        signal,
      });
      if (response.errors.length > 0 || response.data?.createDiscussion?.discussion == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0
            ? response.errors
            : [{ message: "GitHub did not return the created discussion" }],
        );
      }
      return response.data.createDiscussion.discussion;
    },
  },
  {
    name: "github_discussion_update",
    domain: "discussion",
    action: "update",
    description: "Update the title or body of a discussion by its node ID.",
    access: "write",
    inputSchema: objectInput(
      {
        discussionId: stringProperty("Discussion GraphQL node ID."),
        title: stringProperty("Replacement discussion title."),
        body: stringProperty("Replacement Markdown discussion body.", 0),
      },
      ["discussionId"],
    ),
    execute: async (
      input: DiscussionUpdateInput,
      { github, signal },
    ): Promise<GitHubDiscussion> => {
      if (input.title === undefined && input.body === undefined) {
        throw new Error("At least one discussion field must be provided for update");
      }
      const response = await github.graphql.request<{
        readonly updateDiscussion?: { readonly discussion?: GitHubDiscussion | null } | null;
      }>({
        query: "mutation UpdateDiscussion($discussionId: ID!, $title: String, $body: String) { updateDiscussion(input: { discussionId: $discussionId, title: $title, body: $body }) { discussion { id number title body url createdAt updatedAt isAnswered category { id name emoji description isAnswerable } } } }",
        operationName: "UpdateDiscussion",
        variables: {
          discussionId: input.discussionId,
          ...(input.title === undefined ? {} : { title: input.title }),
          ...(input.body === undefined ? {} : { body: input.body }),
        },
        signal,
      });
      if (response.errors.length > 0 || response.data?.updateDiscussion?.discussion == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0
            ? response.errors
            : [{ message: "GitHub did not return the updated discussion" }],
        );
      }
      return response.data.updateDiscussion.discussion;
    },
  },
  {
    name: "github_discussion_list_comments",
    domain: "discussion",
    action: "list-comments",
    description: "List comments on a discussion with cursor pagination.",
    access: "read",
    inputSchema: objectInput(
      { discussionId: stringProperty("Discussion GraphQL node ID.") },
      ["discussionId"],
    ),
    execute: async (
      input: DiscussionNodeIdentity,
      { github, signal },
    ): Promise<readonly GitHubDiscussionComment[]> => {
      const result = await github.graphql.paginate<DiscussionCommentListResponse, GitHubDiscussionComment>(
        {
          query: "query DiscussionComments($discussionId: ID!, $after: String) { node(id: $discussionId) { ... on Discussion { comments(first: 100, after: $after) { nodes { id body url createdAt author { login } } pageInfo { endCursor hasNextPage } } } } }",
          operationName: "DiscussionComments",
          variables: { discussionId: input.discussionId, after: null },
          signal,
        },
        {
          maxPages: 10,
          maxItems: 1_000,
          getItems: data => {
            if (data.node === null) throw new Error("Discussion was not found");
            return data.node.comments.nodes;
          },
          getPageInfo: data => {
            if (data.node === null) throw new Error("Discussion was not found");
            return data.node.comments.pageInfo;
          },
          withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
        },
      );
      return result.items;
    },
  },
  {
    name: "github_discussion_create_comment",
    domain: "discussion",
    action: "create-comment",
    description: "Create a comment on a discussion.",
    access: "write",
    inputSchema: objectInput(
      {
        discussionId: stringProperty("Discussion GraphQL node ID."),
        body: stringProperty("Markdown comment body."),
      },
      ["discussionId", "body"],
    ),
    execute: async (
      input: DiscussionCommentCreateInput,
      { github, signal },
    ): Promise<GitHubDiscussionComment> => {
      const response = await github.graphql.request<{
        readonly addDiscussionComment?: { readonly comment?: GitHubDiscussionComment | null } | null;
      }>({
        query: "mutation AddDiscussionComment($discussionId: ID!, $body: String!) { addDiscussionComment(input: { discussionId: $discussionId, body: $body }) { comment { id body url createdAt author { login } } } }",
        operationName: "AddDiscussionComment",
        variables: { discussionId: input.discussionId, body: input.body },
        signal,
      });
      if (response.errors.length > 0 || response.data?.addDiscussionComment?.comment == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0
            ? response.errors
            : [{ message: "GitHub did not return the created discussion comment" }],
        );
      }
      return response.data.addDiscussionComment.comment;
    },
  },
  {
    name: "github_discussion_reply_to_comment",
    domain: "discussion",
    action: "reply-to-comment",
    description: "Reply to an existing discussion comment.",
    access: "write",
    inputSchema: objectInput(
      {
        discussionId: stringProperty("Discussion GraphQL node ID."),
        replyToId: stringProperty("Discussion comment node ID to reply to."),
        body: stringProperty("Markdown reply body."),
      },
      ["discussionId", "replyToId", "body"],
    ),
    execute: async (
      input: DiscussionCommentReplyInput,
      { github, signal },
    ): Promise<GitHubDiscussionComment> => {
      const response = await github.graphql.request<{
        readonly addDiscussionCommentReply?: { readonly comment?: GitHubDiscussionComment | null } | null;
      }>({
        query: "mutation AddDiscussionCommentReply($discussionId: ID!, $replyToId: ID!, $body: String!) { addDiscussionCommentReply(input: { discussionId: $discussionId, replyToId: $replyToId, body: $body }) { comment { id body url createdAt author { login } } } }",
        operationName: "AddDiscussionCommentReply",
        variables: {
          discussionId: input.discussionId,
          replyToId: input.replyToId,
          body: input.body,
        },
        signal,
      });
      if (response.errors.length > 0 || response.data?.addDiscussionCommentReply?.comment == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0
            ? response.errors
            : [{ message: "GitHub did not return the discussion reply" }],
        );
      }
      return response.data.addDiscussionCommentReply.comment;
    },
  },
  {
    name: "github_discussion_mark_comment_as_answer",
    domain: "discussion",
    action: "mark-comment-as-answer",
    description: "Mark a discussion comment as the accepted answer.",
    access: "write",
    inputSchema: objectInput(
      { commentId: stringProperty("Discussion comment GraphQL node ID.") },
      ["commentId"],
    ),
    execute: async (
      input: { readonly commentId: string },
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly markDiscussionCommentAsAnswer?: { readonly discussion?: { readonly id: string } | null } | null;
      }>({
        query: "mutation MarkDiscussionCommentAsAnswer($commentId: ID!) { markDiscussionCommentAsAnswer(input: { id: $commentId }) { discussion { id } } }",
        operationName: "MarkDiscussionCommentAsAnswer",
        variables: { commentId: input.commentId },
        signal,
      });
      if (response.errors.length > 0 || response.data?.markDiscussionCommentAsAnswer?.discussion == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0
            ? response.errors
            : [{ message: "GitHub did not confirm the accepted answer" }],
        );
      }
      return true;
    },
  },
  {
    name: "github_discussion_unmark_comment_as_answer",
    domain: "discussion",
    action: "unmark-comment-as-answer",
    description: "Remove the accepted-answer mark from a discussion comment.",
    access: "write",
    inputSchema: objectInput(
      { commentId: stringProperty("Discussion comment GraphQL node ID.") },
      ["commentId"],
    ),
    execute: async (
      input: { readonly commentId: string },
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly unmarkDiscussionCommentAsAnswer?: { readonly discussion?: { readonly id: string } | null } | null;
      }>({
        query: "mutation UnmarkDiscussionCommentAsAnswer($commentId: ID!) { unmarkDiscussionCommentAsAnswer(input: { id: $commentId }) { discussion { id } } }",
        operationName: "UnmarkDiscussionCommentAsAnswer",
        variables: { commentId: input.commentId },
        signal,
      });
      if (response.errors.length > 0 || response.data?.unmarkDiscussionCommentAsAnswer?.discussion == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0
            ? response.errors
            : [{ message: "GitHub did not confirm the accepted-answer removal" }],
        );
      }
      return true;
    },
  },
  {
    name: "github_discussion_add_reaction",
    domain: "discussion",
    action: "add-reaction",
    description: "Add a reaction to a discussion.",
    access: "write",
    inputSchema: objectInput(
      {
        discussionId: stringProperty("Discussion GraphQL node ID."),
        content: stringProperty("GraphQL reaction content, such as THUMBS_UP, HEART, or ROCKET."),
      },
      ["discussionId", "content"],
    ),
    execute: async (
      input: { readonly discussionId: string; readonly content: string },
      { github, signal },
    ): Promise<unknown> => {
      const response = await github.graphql.request<{
        readonly addReaction?: { readonly subject?: { readonly id: string } | null } | null;
      }>({
        query: "mutation AddReaction($subjectId: ID!, $content: ReactionContent!) { addReaction(input: { subjectId: $subjectId, content: $content }) { subject { id } } }",
        operationName: "AddReaction",
        variables: { subjectId: input.discussionId, content: input.content },
        signal,
      });
      if (response.errors.length > 0 || response.data?.addReaction?.subject == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0
            ? response.errors
            : [{ message: "GitHub did not confirm the discussion reaction" }],
        );
      }
      return response.data.addReaction.subject;
    },
  },
  {
    name: "github_discussion_update_comment",
    domain: "discussion",
    action: "update-comment",
    description: "Update the Markdown body of a discussion comment.",
    access: "write",
    inputSchema: objectInput(
      {
        commentId: stringProperty("Discussion comment GraphQL node ID."),
        body: stringProperty("Replacement Markdown comment body.", 0),
      },
      ["commentId", "body"],
    ),
    execute: async (
      input: { readonly commentId: string; readonly body: string },
      { github, signal },
    ): Promise<GitHubDiscussionComment> => {
      const response = await github.graphql.request<{
        readonly updateDiscussionComment?: { readonly comment?: GitHubDiscussionComment | null } | null;
      }>({
        query: "mutation UpdateDiscussionComment($commentId: ID!, $body: String!) { updateDiscussionComment(input: { commentId: $commentId, body: $body }) { comment { id body url createdAt author { login } } } }",
        operationName: "UpdateDiscussionComment",
        variables: { commentId: input.commentId, body: input.body },
        signal,
      });
      if (response.errors.length > 0 || response.data?.updateDiscussionComment?.comment == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0
            ? response.errors
            : [{ message: "GitHub did not return the updated discussion comment" }],
        );
      }
      return response.data.updateDiscussionComment.comment;
    },
  },
  {
    name: "github_discussion_delete_comment",
    domain: "discussion",
    action: "delete-comment",
    description: "Delete a discussion comment. If it has replies, GitHub may replace its body with a deletion marker.",
    access: "destructive",
    inputSchema: objectInput(
      { commentId: stringProperty("Discussion comment GraphQL node ID.") },
      ["commentId"],
    ),
    execute: async (
      input: { readonly commentId: string },
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly deleteDiscussionComment?: { readonly comment?: { readonly id: string } | null } | null;
      }>({
        query: "mutation DeleteDiscussionComment($commentId: ID!) { deleteDiscussionComment(input: { id: $commentId }) { comment { id } } }",
        operationName: "DeleteDiscussionComment",
        variables: { commentId: input.commentId },
        signal,
      });
      if (response.errors.length > 0 || response.data?.deleteDiscussionComment?.comment == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0
            ? response.errors
            : [{ message: "GitHub did not confirm the discussion comment deletion" }],
        );
      }
      return true;
    },
  },
  {
    name: "github_discussion_list_reactions",
    domain: "discussion",
    action: "list-reactions",
    description: "List reactions on a discussion or discussion comment with cursor pagination.",
    access: "read",
    inputSchema: objectInput(
      { subjectId: stringProperty("GraphQL node ID of a discussion or discussion comment.") },
      ["subjectId"],
    ),
    execute: async (
      input: { readonly subjectId: string },
      { github, signal },
    ): Promise<readonly DiscussionReaction[]> => {
      const result = await github.graphql.paginate<DiscussionReactionListResponse, DiscussionReaction>(
        {
          query: "query DiscussionReactions($subjectId: ID!, $after: String) { node(id: $subjectId) { ... on Reactable { reactions(first: 100, after: $after) { nodes { id content createdAt user { login } } pageInfo { endCursor hasNextPage } } } } }",
          operationName: "DiscussionReactions",
          variables: { subjectId: input.subjectId, after: null },
          signal,
        },
        {
          maxPages: 10,
          maxItems: 1_000,
          getItems: data => {
            if (data.node === null) throw new Error("Discussion or comment was not found");
            return data.node.reactions.nodes;
          },
          getPageInfo: data => {
            if (data.node === null) throw new Error("Discussion or comment was not found");
            return data.node.reactions.pageInfo;
          },
          withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
        },
      );
      return result.items;
    },
  },
  {
    name: "github_discussion_remove_reaction",
    domain: "discussion",
    action: "remove-reaction",
    description: "Remove the authenticated user's reaction from a discussion or discussion comment.",
    access: "write",
    inputSchema: objectInput(
      {
        subjectId: stringProperty("GraphQL node ID of a discussion or discussion comment."),
        content: stringProperty("GraphQL reaction content, such as THUMBS_UP, HEART, or ROCKET."),
      },
      ["subjectId", "content"],
    ),
    execute: async (
      input: { readonly subjectId: string; readonly content: string },
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly removeReaction?: { readonly subject?: { readonly id: string } | null } | null;
      }>({
        query: "mutation RemoveReaction($subjectId: ID!, $content: ReactionContent!) { removeReaction(input: { subjectId: $subjectId, content: $content }) { subject { id } } }",
        operationName: "RemoveReaction",
        variables: { subjectId: input.subjectId, content: input.content },
        signal,
      });
      if (response.errors.length > 0 || response.data?.removeReaction?.subject == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0
            ? response.errors
            : [{ message: "GitHub did not confirm the discussion reaction removal" }],
        );
      }
      return true;
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerDiscussionOperations(
  registry: GitHubOperationRegistry,
): GitHubDiscussionsApi {
  registry.registerMany(discussionOperations);
  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    listCategories: (input, signal) =>
      invoke("github_discussion_list_categories", input, signal),
    list: (input, signal) =>
      invoke("github_discussion_list", input, signal),
    get: (input, signal) =>
      invoke("github_discussion_get", input, signal),
    create: (input, signal) =>
      invoke("github_discussion_create", input, signal),
    update: (input, signal) =>
      invoke("github_discussion_update", input, signal),
    listComments: (input, signal) =>
      invoke("github_discussion_list_comments", input, signal),
    createComment: (input, signal) =>
      invoke("github_discussion_create_comment", input, signal),
    updateComment: (input, signal) =>
      invoke("github_discussion_update_comment", input, signal),
    deleteComment: async (input, signal) =>
      Boolean(await invoke<unknown>("github_discussion_delete_comment", input, signal)),
    replyToComment: (input, signal) =>
      invoke("github_discussion_reply_to_comment", input, signal),
    listReactions: (input, signal) =>
      invoke("github_discussion_list_reactions", input, signal),
    removeReaction: (input, signal) =>
      invoke("github_discussion_remove_reaction", input, signal),
    markCommentAsAnswer: (input, signal) =>
      invoke("github_discussion_mark_comment_as_answer", input, signal),
    unmarkCommentAsAnswer: async (input, signal) => {
      const response = await registry.invoke<unknown>("github_discussion_unmark_comment_as_answer", input, signal);
      return Boolean(response);
    },
    addReaction: (input, signal) =>
      invoke("github_discussion_add_reaction", input, signal),
  };
}
