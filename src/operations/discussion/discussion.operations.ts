import type {
  GitHubGraphQLErrorDetail,
  GitHubGraphQLPageInfo,
  GitHubPaginationResult,
} from "../../client/github-api-types.ts";
import { GitHubConfigurationError } from "../../client/github-errors.ts";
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
  GitHubDiscussionAnswerInput,
  GitHubDiscussionCategory,
  GitHubDiscussionComment,
  GitHubDiscussionCommentCreateInput,
  GitHubDiscussionCommentIdentity,
  GitHubDiscussionCommentReplyInput,
  GitHubDiscussionCommentUpdateInput,
  GitHubDiscussionCreateInput,
  GitHubDiscussionIdentity,
  GitHubDiscussionListInput,
  GitHubDiscussionNodeIdentity,
  GitHubDiscussionPaginationResult,
  GitHubDiscussionReaction,
  GitHubDiscussionReactionContent,
  GitHubDiscussionReactionInput,
  GitHubDiscussionReactionListInput,
  GitHubDiscussionRepositoryInput,
  GitHubDiscussionUpdateInput,
} from "./discussion.types.ts";

export class GitHubDiscussionGraphQLError extends Error {
  readonly data: unknown;
  readonly errors: readonly GitHubGraphQLErrorDetail[];

  constructor(data: unknown, errors: readonly GitHubGraphQLErrorDetail[]) {
    super(
      errors.map(error => error.message).join("; ") ||
        "GitHub Discussions GraphQL operation failed",
    );
    this.name = "GitHubDiscussionGraphQLError";
    this.data = data;
    this.errors = Object.freeze([...errors]);
  }
}

export interface GitHubDiscussionsApi {
  listCategories(
    input: GitHubDiscussionRepositoryInput,
    signal?: AbortSignal,
  ): Promise<readonly GitHubDiscussionCategory[]>;
  list(
    input: GitHubDiscussionListInput,
    signal?: AbortSignal,
  ): Promise<GitHubDiscussionPaginationResult<GitHubDiscussion>>;
  get(
    input: GitHubDiscussionIdentity,
    signal?: AbortSignal,
  ): Promise<GitHubDiscussion>;
  create(
    input: GitHubDiscussionCreateInput,
    signal?: AbortSignal,
  ): Promise<GitHubDiscussion>;
  update(
    input: GitHubDiscussionUpdateInput,
    signal?: AbortSignal,
  ): Promise<GitHubDiscussion>;
  listComments(
    input: GitHubDiscussionNodeIdentity,
    signal?: AbortSignal,
  ): Promise<GitHubDiscussionPaginationResult<GitHubDiscussionComment>>;
  createComment(
    input: GitHubDiscussionCommentCreateInput,
    signal?: AbortSignal,
  ): Promise<GitHubDiscussionComment>;
  replyToComment(
    input: GitHubDiscussionCommentReplyInput,
    signal?: AbortSignal,
  ): Promise<GitHubDiscussionComment>;
  updateComment(
    input: GitHubDiscussionCommentUpdateInput,
    signal?: AbortSignal,
  ): Promise<GitHubDiscussionComment>;
  deleteComment(
    input: GitHubDiscussionCommentIdentity,
    signal?: AbortSignal,
  ): Promise<boolean>;
  markCommentAsAnswer(
    input: GitHubDiscussionAnswerInput,
    signal?: AbortSignal,
  ): Promise<GitHubDiscussion>;
  unmarkCommentAsAnswer(
    input: GitHubDiscussionAnswerInput,
    signal?: AbortSignal,
  ): Promise<GitHubDiscussion>;
  listReactions(
    input: GitHubDiscussionReactionListInput,
    signal?: AbortSignal,
  ): Promise<GitHubDiscussionPaginationResult<GitHubDiscussionReaction>>;
  addReaction(
    input: GitHubDiscussionReactionInput,
    signal?: AbortSignal,
  ): Promise<GitHubDiscussionReaction>;
  removeReaction(
    input: GitHubDiscussionReactionInput,
    signal?: AbortSignal,
  ): Promise<boolean>;
}

interface DiscussionConnection<TItem> {
  readonly nodes: readonly TItem[];
  readonly pageInfo: GitHubGraphQLPageInfo;
}

interface DiscussionListResponse {
  readonly repository?: {
    readonly discussions?: DiscussionConnection<GitHubDiscussion> | null;
  } | null;
}

interface DiscussionCommentListResponse {
  readonly node?: {
    readonly comments?: DiscussionConnection<GitHubDiscussionComment> | null;
  } | null;
}

interface DiscussionReactionListResponse {
  readonly node?: {
    readonly reactions?: DiscussionConnection<GitHubDiscussionReaction> | null;
  } | null;
}

const DISCUSSION_FIELDS =
  "id number title body url createdAt updatedAt isAnswered category { id name emoji description isAnswerable }";
const DISCUSSION_COMMENT_FIELDS =
  "id body url createdAt author { login }";
const DISCUSSION_REACTION_FIELDS =
  "id content createdAt user { login }";
const DISCUSSION_REACTION_CONTENT = [
  "THUMBS_UP",
  "THUMBS_DOWN",
  "LAUGH",
  "HOORAY",
  "CONFUSED",
  "HEART",
  "ROCKET",
  "EYES",
] satisfies readonly GitHubDiscussionReactionContent[];

const repositorySchema = objectInput(
  ownerRepoProperties,
  ["owner", "repo"],
);
const discussionIdentitySchema = objectInput(
  {
    ...ownerRepoProperties,
    number: integerProperty("Discussion number.", 1),
  },
  ["owner", "repo", "number"],
);
const discussionNodeSchema = objectInput(
  { discussionId: stringProperty("Discussion GraphQL node ID.") },
  ["discussionId"],
);
const discussionCommentSchema = objectInput(
  { commentId: stringProperty("Discussion comment GraphQL node ID.") },
  ["commentId"],
);
const discussionReactionSchema = objectInput(
  {
    subjectId: stringProperty(
      "GraphQL node ID of a discussion or discussion comment.",
    ),
    content: {
      type: "string",
      description: "GraphQL reaction content.",
      enum: DISCUSSION_REACTION_CONTENT,
    },
  },
  ["subjectId", "content"],
);

function assertGraphQLResponse<TData>(
  data: TData | null,
  errors: readonly GitHubGraphQLErrorDetail[],
  fallbackMessage: string,
): TData {
  if (errors.length > 0) {
    throw new GitHubDiscussionGraphQLError(data, errors);
  }
  if (data === null) {
    throw new GitHubDiscussionGraphQLError(null, [
      { message: fallbackMessage },
    ]);
  }
  return data;
}

function requireGraphQLValue<TValue>(
  value: TValue | null | undefined,
  data: unknown,
  message: string,
): TValue {
  if (value === null || value === undefined) {
    throw new GitHubDiscussionGraphQLError(data, [{ message }]);
  }
  return value;
}

function discussionPagination<TResponse, TItem>(
  paginate: (
    input: {
      readonly query: string;
      readonly operationName: string;
      readonly variables: Readonly<Record<string, unknown>>;
      readonly signal?: AbortSignal;
    },
    options: {
      readonly maxPages: number;
      readonly maxItems: number;
      readonly getItems: (data: TResponse) => readonly TItem[];
      readonly getPageInfo: (data: TResponse) => GitHubGraphQLPageInfo;
      readonly withCursor: (
        variables: Readonly<Record<string, unknown>>,
        cursor: string,
      ) => Readonly<Record<string, unknown>>;
    },
  ) => Promise<GitHubPaginationResult<TItem>>,
  input: {
    readonly query: string;
    readonly operationName: string;
    readonly variables: Readonly<Record<string, unknown>>;
    readonly signal?: AbortSignal;
  },
  getConnection: (data: TResponse) => DiscussionConnection<TItem> | null | undefined,
): Promise<GitHubPaginationResult<TItem>> {
  let connectionMissing = false;
  const emptyPageInfo: GitHubGraphQLPageInfo = {
    endCursor: null,
    hasNextPage: false,
  };
  return paginate<TResponse, TItem>(
    input,
    {
      maxPages: 10,
      maxItems: 1_000,
      getItems: data => {
        const connection = getConnection(data);
        if (connection === null || connection === undefined) {
          connectionMissing = true;
          return [];
        }
        return connection.nodes;
      },
      getPageInfo: data => {
        const connection = getConnection(data);
        if (connection === null || connection === undefined) {
          connectionMissing = true;
          return emptyPageInfo;
        }
        return connection.pageInfo;
      },
      withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
    },
  ).then(result => {
    if (
      connectionMissing &&
      (result.errors === undefined || result.errors.length === 0)
    ) {
      throw new GitHubDiscussionGraphQLError(null, [
        { message: "GitHub did not return the requested Discussions connection" },
      ]);
    }
    return result;
  });
}

async function createDiscussionComment(
  input: GitHubDiscussionCommentCreateInput & { readonly replyToId?: string },
  github: {
    readonly graphql: {
      request<TData>(request: {
        readonly query: string;
        readonly operationName: string;
        readonly variables: Readonly<Record<string, unknown>>;
        readonly signal?: AbortSignal;
      }): Promise<{
        readonly data: TData | null;
        readonly errors: readonly GitHubGraphQLErrorDetail[];
      }>;
    };
  },
  signal?: AbortSignal,
): Promise<GitHubDiscussionComment> {
  const response = await github.graphql.request<{
    readonly addDiscussionComment?: {
      readonly comment?: GitHubDiscussionComment | null;
    } | null;
  }>({
    query:
      "mutation AddDiscussionComment($discussionId: ID!, $body: String!, $replyToId: ID) { addDiscussionComment(input: { discussionId: $discussionId, body: $body, replyToId: $replyToId }) { comment { " +
      DISCUSSION_COMMENT_FIELDS +
      " } } }",
    operationName: "AddDiscussionComment",
    variables: {
      discussionId: input.discussionId,
      body: input.body,
      ...(input.replyToId === undefined ? {} : { replyToId: input.replyToId }),
    },
    signal,
  });
  const data = assertGraphQLResponse(
    response.data,
    response.errors,
    "GitHub did not return the created discussion comment",
  );
  return requireGraphQLValue(
    data.addDiscussionComment?.comment,
    data,
    "GitHub did not return the created discussion comment",
  );
}

const discussionOperations = [
  {
    name: "github_discussion_list_categories",
    domain: "discussion",
    action: "list-categories",
    description: "List the discussion categories configured for a repository.",
    access: "read",
    inputSchema: repositorySchema,
    execute: async (
      input: GitHubDiscussionRepositoryInput,
      { github, signal },
    ): Promise<readonly GitHubDiscussionCategory[]> => {
      const response = await github.graphql.request<{
        readonly repository?: {
          readonly discussionCategories?: {
            readonly nodes: readonly GitHubDiscussionCategory[];
          } | null;
        } | null;
      }>({
        query:
          "query DiscussionCategories($owner: String!, $repo: String!) { repository(owner: $owner, name: $repo) { discussionCategories(first: 100) { nodes { id name emoji description isAnswerable } } } }",
        operationName: "DiscussionCategories",
        variables: { owner: input.owner, repo: input.repo },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not return discussion categories",
      );
      const repository = requireGraphQLValue(
        data.repository,
        data,
        "Repository was not found or is not accessible",
      );
      return repository.discussionCategories?.nodes ?? [];
    },
  },
  {
    name: "github_discussion_list",
    domain: "discussion",
    action: "list",
    description:
      "List repository discussions, optionally filtered by category, using bounded cursor pagination.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        categoryId: stringProperty("Optional discussion category node ID."),
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: GitHubDiscussionListInput,
      { github, signal },
    ): Promise<GitHubDiscussionPaginationResult<GitHubDiscussion>> =>
      discussionPagination(
        github.graphql.paginate,
        {
          query:
            "query RepositoryDiscussions($owner: String!, $repo: String!, $categoryId: ID, $after: String) { repository(owner: $owner, name: $repo) { discussions(first: 100, after: $after, categoryId: $categoryId) { nodes { " +
            DISCUSSION_FIELDS +
            " } pageInfo { endCursor hasNextPage } } } }",
          operationName: "RepositoryDiscussions",
          variables: {
            owner: input.owner,
            repo: input.repo,
            categoryId: input.categoryId ?? null,
            after: null,
          },
          signal,
        },
        (data: DiscussionListResponse) => data.repository?.discussions,
      ),
  },
  {
    name: "github_discussion_get",
    domain: "discussion",
    action: "get",
    description: "Get a discussion by repository owner, name, and number.",
    access: "read",
    inputSchema: discussionIdentitySchema,
    execute: async (
      input: GitHubDiscussionIdentity,
      { github, signal },
    ): Promise<GitHubDiscussion> => {
      const response = await github.graphql.request<{
        readonly repository?: {
          readonly discussion?: GitHubDiscussion | null;
        } | null;
      }>({
        query:
          "query RepositoryDiscussion($owner: String!, $repo: String!, $number: Int!) { repository(owner: $owner, name: $repo) { discussion(number: $number) { " +
          DISCUSSION_FIELDS +
          " } } }",
        operationName: "RepositoryDiscussion",
        variables: {
          owner: input.owner,
          repo: input.repo,
          number: input.number,
        },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not return the requested discussion",
      );
      return requireGraphQLValue(
        data.repository?.discussion,
        data,
        "Discussion was not found",
      );
    },
  },
  {
    name: "github_discussion_create",
    domain: "discussion",
    action: "create",
    description: "Create a discussion in a repository using a category node ID.",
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
      input: GitHubDiscussionCreateInput,
      { github, signal },
    ): Promise<GitHubDiscussion> => {
      const repositoryResponse = await github.graphql.request<{
        readonly repository?: { readonly id?: string | null } | null;
      }>({
        query:
          "query RepositoryNodeId($owner: String!, $repo: String!) { repository(owner: $owner, name: $repo) { id } }",
        operationName: "RepositoryNodeId",
        variables: { owner: input.owner, repo: input.repo },
        signal,
      });
      const repositoryData = assertGraphQLResponse(
        repositoryResponse.data,
        repositoryResponse.errors,
        "Could not resolve the repository node ID",
      );
      const repositoryId = requireGraphQLValue(
        repositoryData.repository?.id,
        repositoryData,
        "Could not resolve the repository node ID",
      );

      const response = await github.graphql.request<{
        readonly createDiscussion?: {
          readonly discussion?: GitHubDiscussion | null;
        } | null;
      }>({
        query:
          "mutation CreateDiscussion($repositoryId: ID!, $categoryId: ID!, $title: String!, $body: String!) { createDiscussion(input: { repositoryId: $repositoryId, categoryId: $categoryId, title: $title, body: $body }) { discussion { " +
          DISCUSSION_FIELDS +
          " } } }",
        operationName: "CreateDiscussion",
        variables: {
          repositoryId,
          categoryId: input.categoryId,
          title: input.title,
          body: input.body,
        },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not return the created discussion",
      );
      return requireGraphQLValue(
        data.createDiscussion?.discussion,
        data,
        "GitHub did not return the created discussion",
      );
    },
  },
  {
    name: "github_discussion_update",
    domain: "discussion",
    action: "update",
    description:
      "Update a discussion title, body, or category using its GraphQL node ID.",
    access: "write",
    inputSchema: objectInput(
      {
        discussionId: stringProperty("Discussion GraphQL node ID."),
        title: stringProperty("Replacement discussion title."),
        body: stringProperty("Replacement Markdown discussion body.", 0),
        categoryId: stringProperty("Replacement discussion category node ID."),
      },
      ["discussionId"],
    ),
    execute: async (
      input: GitHubDiscussionUpdateInput,
      { github, signal },
    ): Promise<GitHubDiscussion> => {
      if (
        input.title === undefined &&
        input.body === undefined &&
        input.categoryId === undefined
      ) {
        throw new GitHubConfigurationError(
          "At least one discussion field must be provided for update",
        );
      }
      const response = await github.graphql.request<{
        readonly updateDiscussion?: {
          readonly discussion?: GitHubDiscussion | null;
        } | null;
      }>({
        query:
          "mutation UpdateDiscussion($discussionId: ID!, $title: String, $body: String, $categoryId: ID) { updateDiscussion(input: { discussionId: $discussionId, title: $title, body: $body, categoryId: $categoryId }) { discussion { " +
          DISCUSSION_FIELDS +
          " } } }",
        operationName: "UpdateDiscussion",
        variables: {
          discussionId: input.discussionId,
          ...(input.title === undefined ? {} : { title: input.title }),
          ...(input.body === undefined ? {} : { body: input.body }),
          ...(input.categoryId === undefined
            ? {}
            : { categoryId: input.categoryId }),
        },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not return the updated discussion",
      );
      return requireGraphQLValue(
        data.updateDiscussion?.discussion,
        data,
        "GitHub did not return the updated discussion",
      );
    },
  },
  {
    name: "github_discussion_list_comments",
    domain: "discussion",
    action: "list-comments",
    description:
      "List top-level comments on a discussion using bounded cursor pagination.",
    access: "read",
    inputSchema: discussionNodeSchema,
    execute: async (
      input: GitHubDiscussionNodeIdentity,
      { github, signal },
    ): Promise<GitHubDiscussionPaginationResult<GitHubDiscussionComment>> =>
      discussionPagination(
        github.graphql.paginate,
        {
          query:
            "query DiscussionComments($discussionId: ID!, $after: String) { node(id: $discussionId) { ... on Discussion { comments(first: 100, after: $after) { nodes { " +
            DISCUSSION_COMMENT_FIELDS +
            " } pageInfo { endCursor hasNextPage } } } } }",
          operationName: "DiscussionComments",
          variables: { discussionId: input.discussionId, after: null },
          signal,
        },
        (data: DiscussionCommentListResponse) => data.node?.comments,
      ),
  },
  {
    name: "github_discussion_create_comment",
    domain: "discussion",
    action: "create-comment",
    description: "Create a top-level Markdown comment on a discussion.",
    access: "write",
    inputSchema: objectInput(
      {
        discussionId: stringProperty("Discussion GraphQL node ID."),
        body: stringProperty("Markdown comment body.", 0),
      },
      ["discussionId", "body"],
    ),
    execute: (
      input: GitHubDiscussionCommentCreateInput,
      { github, signal },
    ): Promise<GitHubDiscussionComment> =>
      createDiscussionComment(input, github, signal),
  },
  {
    name: "github_discussion_reply_to_comment",
    domain: "discussion",
    action: "reply-to-comment",
    description: "Reply to an existing discussion comment using its node ID.",
    access: "write",
    inputSchema: objectInput(
      {
        discussionId: stringProperty("Discussion GraphQL node ID."),
        replyToId: stringProperty("Discussion comment node ID to reply to."),
        body: stringProperty("Markdown reply body.", 0),
      },
      ["discussionId", "replyToId", "body"],
    ),
    execute: (
      input: GitHubDiscussionCommentReplyInput,
      { github, signal },
    ): Promise<GitHubDiscussionComment> =>
      createDiscussionComment(input, github, signal),
  },
  {
    name: "github_discussion_mark_comment_as_answer",
    domain: "discussion",
    action: "mark-comment-as-answer",
    description:
      "Mark a comment as the accepted answer in an answerable discussion category.",
    access: "write",
    inputSchema: discussionCommentSchema,
    execute: async (
      input: GitHubDiscussionAnswerInput,
      { github, signal },
    ): Promise<GitHubDiscussion> => {
      const response = await github.graphql.request<{
        readonly markDiscussionCommentAsAnswer?: {
          readonly discussion?: GitHubDiscussion | null;
        } | null;
      }>({
        query:
          "mutation MarkDiscussionCommentAsAnswer($commentId: ID!) { markDiscussionCommentAsAnswer(input: { id: $commentId }) { discussion { " +
          DISCUSSION_FIELDS +
          " } } }",
        operationName: "MarkDiscussionCommentAsAnswer",
        variables: { commentId: input.commentId },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not confirm the accepted answer",
      );
      return requireGraphQLValue(
        data.markDiscussionCommentAsAnswer?.discussion,
        data,
        "GitHub did not confirm the accepted answer",
      );
    },
  },
  {
    name: "github_discussion_unmark_comment_as_answer",
    domain: "discussion",
    action: "unmark-comment-as-answer",
    description:
      "Remove the accepted-answer mark from a comment in an answerable discussion category.",
    access: "write",
    inputSchema: discussionCommentSchema,
    execute: async (
      input: GitHubDiscussionAnswerInput,
      { github, signal },
    ): Promise<GitHubDiscussion> => {
      const response = await github.graphql.request<{
        readonly unmarkDiscussionCommentAsAnswer?: {
          readonly discussion?: GitHubDiscussion | null;
        } | null;
      }>({
        query:
          "mutation UnmarkDiscussionCommentAsAnswer($commentId: ID!) { unmarkDiscussionCommentAsAnswer(input: { id: $commentId }) { discussion { " +
          DISCUSSION_FIELDS +
          " } } }",
        operationName: "UnmarkDiscussionCommentAsAnswer",
        variables: { commentId: input.commentId },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not confirm the accepted-answer removal",
      );
      return requireGraphQLValue(
        data.unmarkDiscussionCommentAsAnswer?.discussion,
        data,
        "GitHub did not confirm the accepted-answer removal",
      );
    },
  },
  {
    name: "github_discussion_add_reaction",
    domain: "discussion",
    action: "add-reaction",
    description:
      "Add a reaction to a discussion or discussion comment and return the created reaction.",
    access: "write",
    inputSchema: discussionReactionSchema,
    execute: async (
      input: GitHubDiscussionReactionInput,
      { github, signal },
    ): Promise<GitHubDiscussionReaction> => {
      const response = await github.graphql.request<{
        readonly addReaction?: {
          readonly reaction?: GitHubDiscussionReaction | null;
        } | null;
      }>({
        query:
          "mutation AddReaction($subjectId: ID!, $content: ReactionContent!) { addReaction(input: { subjectId: $subjectId, content: $content }) { reaction { " +
          DISCUSSION_REACTION_FIELDS +
          " } } }",
        operationName: "AddReaction",
        variables: {
          subjectId: input.subjectId,
          content: input.content,
        },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not return the created reaction",
      );
      return requireGraphQLValue(
        data.addReaction?.reaction,
        data,
        "GitHub did not return the created reaction",
      );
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
      input: GitHubDiscussionCommentUpdateInput,
      { github, signal },
    ): Promise<GitHubDiscussionComment> => {
      const response = await github.graphql.request<{
        readonly updateDiscussionComment?: {
          readonly comment?: GitHubDiscussionComment | null;
        } | null;
      }>({
        query:
          "mutation UpdateDiscussionComment($commentId: ID!, $body: String!) { updateDiscussionComment(input: { commentId: $commentId, body: $body }) { comment { " +
          DISCUSSION_COMMENT_FIELDS +
          " } } }",
        operationName: "UpdateDiscussionComment",
        variables: { commentId: input.commentId, body: input.body },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not return the updated discussion comment",
      );
      return requireGraphQLValue(
        data.updateDiscussionComment?.comment,
        data,
        "GitHub did not return the updated discussion comment",
      );
    },
  },
  {
    name: "github_discussion_delete_comment",
    domain: "discussion",
    action: "delete-comment",
    description:
      "Delete a discussion comment. GitHub may retain a deletion marker when it has replies.",
    access: "destructive",
    inputSchema: discussionCommentSchema,
    execute: async (
      input: GitHubDiscussionCommentIdentity,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly deleteDiscussionComment?: {
          readonly comment?: { readonly id: string } | null;
        } | null;
      }>({
        query:
          "mutation DeleteDiscussionComment($commentId: ID!) { deleteDiscussionComment(input: { id: $commentId }) { comment { id } } }",
        operationName: "DeleteDiscussionComment",
        variables: { commentId: input.commentId },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not confirm the discussion comment deletion",
      );
      requireGraphQLValue(
        data.deleteDiscussionComment?.comment,
        data,
        "GitHub did not confirm the discussion comment deletion",
      );
      return true;
    },
  },
  {
    name: "github_discussion_list_reactions",
    domain: "discussion",
    action: "list-reactions",
    description:
      "List reactions on a discussion or discussion comment using bounded cursor pagination.",
    access: "read",
    inputSchema: objectInput(
      {
        subjectId: stringProperty(
          "GraphQL node ID of a discussion or discussion comment.",
        ),
      },
      ["subjectId"],
    ),
    execute: async (
      input: GitHubDiscussionReactionListInput,
      { github, signal },
    ): Promise<GitHubDiscussionPaginationResult<GitHubDiscussionReaction>> =>
      discussionPagination(
        github.graphql.paginate,
        {
          query:
            "query DiscussionReactions($subjectId: ID!, $after: String) { node(id: $subjectId) { ... on Reactable { reactions(first: 100, after: $after) { nodes { " +
            DISCUSSION_REACTION_FIELDS +
            " } pageInfo { endCursor hasNextPage } } } } }",
          operationName: "DiscussionReactions",
          variables: { subjectId: input.subjectId, after: null },
          signal,
        },
        (data: DiscussionReactionListResponse) => data.node?.reactions,
      ),
  },
  {
    name: "github_discussion_remove_reaction",
    domain: "discussion",
    action: "remove-reaction",
    description:
      "Remove the authenticated user's reaction from a discussion or discussion comment.",
    access: "write",
    inputSchema: discussionReactionSchema,
    execute: async (
      input: GitHubDiscussionReactionInput,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly removeReaction?: {
          readonly reaction?: { readonly id: string } | null;
          readonly subject?: { readonly id: string } | null;
        } | null;
      }>({
        query:
          "mutation RemoveReaction($subjectId: ID!, $content: ReactionContent!) { removeReaction(input: { subjectId: $subjectId, content: $content }) { reaction { id } subject { id } } }",
        operationName: "RemoveReaction",
        variables: {
          subjectId: input.subjectId,
          content: input.content,
        },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not confirm the discussion reaction removal",
      );
      const removal = data.removeReaction;
      if (removal?.subject === null || removal?.subject === undefined) {
        throw new GitHubDiscussionGraphQLError(data, [
          { message: "GitHub did not confirm the discussion reaction removal" },
        ]);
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
    input: object,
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
    replyToComment: (input, signal) =>
      invoke("github_discussion_reply_to_comment", input, signal),
    updateComment: (input, signal) =>
      invoke("github_discussion_update_comment", input, signal),
    deleteComment: (input, signal) =>
      invoke("github_discussion_delete_comment", input, signal),
    markCommentAsAnswer: (input, signal) =>
      invoke("github_discussion_mark_comment_as_answer", input, signal),
    unmarkCommentAsAnswer: (input, signal) =>
      invoke("github_discussion_unmark_comment_as_answer", input, signal),
    listReactions: (input, signal) =>
      invoke("github_discussion_list_reactions", input, signal),
    addReaction: (input, signal) =>
      invoke("github_discussion_add_reaction", input, signal),
    removeReaction: (input, signal) =>
      invoke("github_discussion_remove_reaction", input, signal),
  };
}
