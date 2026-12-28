import type { GitHubApiRecord } from "../issue/issue.types.ts";
import type { GitHubPaginationResult } from "../../client/github-api-types.ts";

export interface GitHubDiscussionCategory extends GitHubApiRecord {
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
  readonly description: string;
  readonly isAnswerable: boolean;
}

export interface GitHubDiscussion extends GitHubApiRecord {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly body: string;
  readonly url: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly isAnswered: boolean;
  readonly category: GitHubDiscussionCategory;
}

export interface GitHubDiscussionComment extends GitHubApiRecord {
  readonly id: string;
  readonly body: string;
  readonly url: string;
  readonly createdAt: string;
  readonly author?: { readonly login: string } | null;
}

export type GitHubDiscussionReactionContent =
  | "THUMBS_UP"
  | "THUMBS_DOWN"
  | "LAUGH"
  | "HOORAY"
  | "CONFUSED"
  | "HEART"
  | "ROCKET"
  | "EYES";

export interface GitHubDiscussionReaction extends GitHubApiRecord {
  readonly id: string;
  readonly content: GitHubDiscussionReactionContent;
  readonly createdAt: string;
  readonly user?: { readonly login: string } | null;
}

export type GitHubDiscussionPaginationResult<TItem> =
  GitHubPaginationResult<TItem>;

export interface GitHubDiscussionRepositoryInput {
  readonly owner: string;
  readonly repo: string;
}

export interface GitHubDiscussionIdentity extends GitHubDiscussionRepositoryInput {
  readonly number: number;
}

export interface GitHubDiscussionListInput extends GitHubDiscussionRepositoryInput {
  readonly categoryId?: string;
}

export interface GitHubDiscussionCreateInput extends GitHubDiscussionRepositoryInput {
  readonly categoryId: string;
  readonly title: string;
  readonly body: string;
}

export interface GitHubDiscussionUpdateInput {
  readonly discussionId: string;
  readonly title?: string;
  readonly body?: string;
  readonly categoryId?: string;
}

export interface GitHubDiscussionNodeIdentity {
  readonly discussionId: string;
}

export interface GitHubDiscussionCommentCreateInput extends GitHubDiscussionNodeIdentity {
  readonly body: string;
}

export interface GitHubDiscussionCommentReplyInput extends GitHubDiscussionCommentCreateInput {
  readonly replyToId: string;
}

export interface GitHubDiscussionCommentIdentity {
  readonly commentId: string;
}

export interface GitHubDiscussionCommentUpdateInput extends GitHubDiscussionCommentIdentity {
  readonly body: string;
}

export interface GitHubDiscussionAnswerInput extends GitHubDiscussionCommentIdentity {}

export interface GitHubDiscussionReactionListInput {
  readonly subjectId: string;
}

export interface GitHubDiscussionReactionInput extends GitHubDiscussionReactionListInput {
  readonly content: GitHubDiscussionReactionContent;
}
