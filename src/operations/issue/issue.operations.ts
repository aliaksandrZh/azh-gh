import {
  GitHubConfigurationError,
  GitHubGraphQLExecutionError,
} from "../../client/github-errors.ts";
import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import { integerProperty, objectInput, ownerRepoProperties, stringArrayProperty, stringProperty } from "../input-schema.ts";
import { issuePath, repositoryPath } from "../github-paths.ts";
import type {
  GitHubApiRecord,
  GitHubIssue,
  GitHubIssueComment,
} from "../github-domain-types.ts";

type IssueIdentity = {
  readonly owner: string;
  readonly repo: string;
  readonly issueNumber: number;
};

type IssueListInput = {
  readonly owner: string;
  readonly repo: string;
  readonly state?: "open" | "closed" | "all";
  readonly labels?: readonly string[];
  readonly assignee?: string;
  readonly creator?: string;
  readonly mentioned?: string;
  readonly since?: string;
  readonly sort?: "created" | "updated" | "comments";
  readonly direction?: "asc" | "desc";
  readonly per_page?: number;
  readonly page?: number;
};

type IssueCreateInput = {
  readonly owner: string;
  readonly repo: string;
  readonly title: string;
  readonly body?: string;
  readonly assignees?: readonly string[];
  readonly labels?: readonly string[];
  readonly milestone?: number;
};

type IssueUpdateInput = IssueIdentity & {
  readonly title?: string;
  readonly body?: string;
  readonly state?: "open" | "closed";
  readonly state_reason?: "completed" | "not_planned" | "duplicate" | "reopened";
  readonly assignees?: readonly string[];
  readonly labels?: readonly string[];
  readonly milestone?: number;
};

type IssueCommentIdentity = IssueIdentity & {
  readonly commentId: number;
};

type IssueCommentCreateInput = IssueIdentity & {
  readonly body: string;
};

type IssueCommentUpdateInput = IssueCommentIdentity & {
  readonly body: string;
};

type IssueLabelsInput = IssueIdentity & {
  readonly labels: readonly string[];
};

type IssueAssigneesInput = IssueIdentity & {
  readonly assignees: readonly string[];
};

type IssueLockInput = IssueIdentity & {
  readonly lockReason?: "off-topic" | "too heated" | "resolved" | "spam";
};

type IssueReactionInput = IssueIdentity & {
  readonly content: "+1" | "-1" | "laugh" | "confused" | "heart" | "hooray" | "rocket" | "eyes";
};

type IssueReactionDeleteInput = IssueIdentity & {
  readonly reactionId: number;
};

type IssueTransferInput = IssueIdentity & {
  readonly new_owner: string;
  readonly new_repository_name?: string;
};

type IssuePinInput = IssueIdentity;

type IssueMilestoneIdentity = {
  readonly owner: string;
  readonly repo: string;
  readonly milestoneNumber: number;
};

type IssueMilestoneListInput = {
  readonly owner: string;
  readonly repo: string;
  readonly state?: "open" | "closed" | "all";
  readonly sort?: "due_on" | "completeness";
  readonly direction?: "asc" | "desc";
  readonly per_page?: number;
  readonly page?: number;
};

type IssueMilestoneCreateInput = {
  readonly owner: string;
  readonly repo: string;
  readonly title: string;
  readonly state?: "open" | "closed";
  readonly description?: string;
  readonly due_on?: string;
};

type IssueMilestoneUpdateInput = IssueMilestoneIdentity & {
  readonly title?: string;
  readonly state?: "open" | "closed";
  readonly description?: string;
  readonly due_on?: string | null;
};

type IssueSubIssueListInput = IssueIdentity & {
  readonly per_page?: number;
  readonly page?: number;
};

type IssueSubIssueAddInput = IssueIdentity & {
  readonly sub_issue_id: number;
  readonly replace_parent?: boolean;
};

type IssueSubIssueRemoveInput = IssueIdentity & {
  readonly sub_issue_id: number;
};

type IssueSubIssueReprioritizeInput = IssueIdentity & {
  readonly sub_issue_id: number;
  readonly after_id?: number;
  readonly before_id?: number;
};

type IssueDependencyListInput = IssueIdentity & {
  readonly per_page?: number;
  readonly page?: number;
};

type IssueDependencyChangeInput = IssueIdentity & {
  readonly issue_id: number;
};

type IssueTypeAssignmentInput = IssueIdentity & {
  readonly issueTypeNodeId: string | null;
};

type IssueTypeRecord = GitHubApiRecord & {
  readonly id: number;
  readonly node_id: string;
  readonly name: string;
  readonly is_enabled: boolean;
};

export interface GitHubIssuesApi {
  get(input: IssueIdentity, signal?: AbortSignal): Promise<GitHubIssue>;
  list(input: IssueListInput, signal?: AbortSignal): Promise<readonly GitHubIssue[]>;
  create(input: IssueCreateInput, signal?: AbortSignal): Promise<GitHubIssue>;
  update(input: IssueUpdateInput, signal?: AbortSignal): Promise<GitHubIssue>;
  close(input: IssueIdentity, signal?: AbortSignal): Promise<GitHubIssue>;
  reopen(input: IssueIdentity, signal?: AbortSignal): Promise<GitHubIssue>;
  delete(input: IssueIdentity, signal?: AbortSignal): Promise<void>;
  listComments(input: IssueIdentity, signal?: AbortSignal): Promise<readonly GitHubIssueComment[]>;
  createComment(input: IssueCommentCreateInput, signal?: AbortSignal): Promise<GitHubIssueComment>;
  updateComment(input: IssueCommentUpdateInput, signal?: AbortSignal): Promise<GitHubIssueComment>;
  deleteComment(input: IssueCommentIdentity, signal?: AbortSignal): Promise<void>;
  addLabels(input: IssueLabelsInput, signal?: AbortSignal): Promise<readonly GitHubApiRecord[]>;
  replaceLabels(input: IssueLabelsInput, signal?: AbortSignal): Promise<readonly GitHubApiRecord[]>;
  setAssignees(input: IssueAssigneesInput, signal?: AbortSignal): Promise<GitHubIssue>;
  lock(input: IssueLockInput, signal?: AbortSignal): Promise<void>;
  unlock(input: IssueIdentity, signal?: AbortSignal): Promise<void>;
  listReactions(input: IssueIdentity, signal?: AbortSignal): Promise<readonly GitHubApiRecord[]>;
  addReaction(input: IssueReactionInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  deleteReaction(input: IssueReactionDeleteInput, signal?: AbortSignal): Promise<void>;
  transfer(input: IssueTransferInput, signal?: AbortSignal): Promise<void>;
  pin(input: IssuePinInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  unpin(input: IssuePinInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  listMilestones(input: IssueMilestoneListInput, signal?: AbortSignal): Promise<readonly GitHubApiRecord[]>;
  getMilestone(input: IssueMilestoneIdentity, signal?: AbortSignal): Promise<GitHubApiRecord>;
  createMilestone(input: IssueMilestoneCreateInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  updateMilestone(input: IssueMilestoneUpdateInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  deleteMilestone(input: IssueMilestoneIdentity, signal?: AbortSignal): Promise<void>;
  getParentIssue(input: IssueIdentity, signal?: AbortSignal): Promise<GitHubIssue>;
  listSubIssues(input: IssueSubIssueListInput, signal?: AbortSignal): Promise<readonly GitHubIssue[]>;
  addSubIssue(input: IssueSubIssueAddInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  removeSubIssue(input: IssueSubIssueRemoveInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  reprioritizeSubIssue(input: IssueSubIssueReprioritizeInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  listBlockedBy(input: IssueDependencyListInput, signal?: AbortSignal): Promise<readonly GitHubIssue[]>;
  listBlocking(input: IssueDependencyListInput, signal?: AbortSignal): Promise<readonly GitHubIssue[]>;
  addBlockedBy(input: IssueDependencyChangeInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  removeBlockedBy(input: IssueDependencyChangeInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  listIssueTypesForRepository(input: Omit<IssueIdentity, "issueNumber">, signal?: AbortSignal): Promise<readonly IssueTypeRecord[]>;
  listAvailableIssueTypes(signal?: AbortSignal): Promise<readonly IssueTypeRecord[]>;
  setIssueType(input: IssueTypeAssignmentInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
}

const issueIdentitySchema = objectInput(
  {
    ...ownerRepoProperties,
    issueNumber: integerProperty("Issue or pull request number."),
  },
  ["owner", "repo", "issueNumber"],
);

const paginationProperties = {
  per_page: integerProperty("Number of items per page.", 1),
  page: integerProperty("Page number.", 1),
};

const issueOperations = [
  {
    name: "github_issue_get",
    domain: "issue",
    action: "get",
    description: "Get an issue by repository and issue number. The response may describe a pull request because GitHub shares issue endpoints.",
    access: "read",
    inputSchema: issueIdentitySchema,
    execute: async (
      input: IssueIdentity,
      { github, signal },
    ): Promise<GitHubIssue> => {
      const response = await github.rest.request<GitHubIssue>({
        path: issuePath(input),
        signal,
      });
      return response.data as GitHubIssue;
    },
  },
  {
    name: "github_issue_list",
    domain: "issue",
    action: "list",
    description: "List repository issues with state, labels, assignee, creator, date, and pagination filters. GitHub may include pull requests in the result.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        state: { type: "string", enum: ["open", "closed", "all"] },
        labels: stringArrayProperty("Filter by one or more labels."),
        assignee: stringProperty("Filter by assignee login."),
        creator: stringProperty("Filter by creator login."),
        mentioned: stringProperty("Filter by a user mentioned in the issue."),
        since: stringProperty("Only issues updated after this ISO 8601 timestamp."),
        sort: { type: "string", enum: ["created", "updated", "comments"] },
        direction: { type: "string", enum: ["asc", "desc"] },
        ...paginationProperties,
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: IssueListInput,
      { github, signal },
    ): Promise<readonly GitHubIssue[]> => {
      const query: Record<string, string | number> = {};
      for (const [key, value] of Object.entries(input)) {
        if (value === undefined || key === "owner" || key === "repo") continue;
        query[key] = Array.isArray(value) ? value.join(",") : value as string | number;
      }
      const response = await github.rest.request<readonly GitHubIssue[]>({
        path: `${repositoryPath(input)}/issues`,
        query,
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_issue_create",
    domain: "issue",
    action: "create",
    description: "Create an issue with optional body, assignees, labels, and milestone.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        title: stringProperty("Issue title."),
        body: stringProperty("Markdown issue body.", 0),
        assignees: stringArrayProperty("GitHub usernames to assign."),
        labels: stringArrayProperty("Labels to apply."),
        milestone: integerProperty("Milestone number."),
      },
      ["owner", "repo", "title"],
    ),
    execute: async (
      input: IssueCreateInput,
      { github, signal },
    ): Promise<GitHubIssue> => {
      const response = await github.rest.request<GitHubIssue>({
        method: "POST",
        path: `${repositoryPath(input)}/issues`,
        body: {
          title: input.title,
          ...(input.body === undefined ? {} : { body: input.body }),
          ...(input.assignees === undefined ? {} : { assignees: input.assignees }),
          ...(input.labels === undefined ? {} : { labels: input.labels }),
          ...(input.milestone === undefined ? {} : { milestone: input.milestone }),
        },
        signal,
      });
      return response.data as GitHubIssue;
    },
  },
  {
    name: "github_issue_update",
    domain: "issue",
    action: "update",
    description: "Update issue title, body, state, state reason, assignees, labels, or milestone.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Issue or pull request number."),
        title: stringProperty("Replacement title."),
        body: stringProperty("Replacement Markdown body.", 0),
        state: { type: "string", enum: ["open", "closed"] },
        state_reason: {
          type: "string",
          enum: ["completed", "not_planned", "duplicate", "reopened"],
        },
        assignees: stringArrayProperty("Replacement assignee list."),
        labels: stringArrayProperty("Replacement label list."),
        milestone: integerProperty("Milestone number."),
      },
      ["owner", "repo", "issueNumber"],
    ),
    execute: async (
      input: IssueUpdateInput,
      { github, signal },
    ): Promise<GitHubIssue> => {
      const body: GitHubApiRecord = {};
      for (const key of ["title", "body", "state", "state_reason", "assignees", "labels", "milestone"] as const) {
        const value = input[key];
        if (value !== undefined) body[key] = value;
      }
      if (Object.keys(body).length === 0) {
        throw new Error("At least one issue field must be provided for update");
      }
      const response = await github.rest.request<GitHubIssue>({
        method: "PATCH",
        path: issuePath(input),
        body,
        signal,
      });
      return response.data as GitHubIssue;
    },
  },
  {
    name: "github_issue_close",
    domain: "issue",
    action: "close",
    description: "Close an issue or pull request.",
    access: "write",
    inputSchema: issueIdentitySchema,
    execute: async (
      input: IssueIdentity,
      { github, signal },
    ): Promise<GitHubIssue> => {
      const response = await github.rest.request<GitHubIssue>({
        method: "PATCH",
        path: issuePath(input),
        body: { state: "closed" },
        signal,
      });
      return response.data as GitHubIssue;
    },
  },
  {
    name: "github_issue_reopen",
    domain: "issue",
    action: "reopen",
    description: "Reopen a closed issue or pull request.",
    access: "write",
    inputSchema: issueIdentitySchema,
    execute: async (
      input: IssueIdentity,
      { github, signal },
    ): Promise<GitHubIssue> => {
      const response = await github.rest.request<GitHubIssue>({
        method: "PATCH",
        path: issuePath(input),
        body: { state: "open" },
        signal,
      });
      return response.data as GitHubIssue;
    },
  },
  {
    name: "github_issue_delete",
    domain: "issue",
    action: "delete",
    description: "Permanently delete an issue using GitHub GraphQL.",
    access: "destructive",
    inputSchema: issueIdentitySchema,
    execute: async (
      input: IssueIdentity,
      { github, signal },
    ): Promise<void> => {
      const issue = await github.rest.request<GitHubIssue & { readonly node_id?: string }>({
        path: issuePath(input),
        signal,
      });
      const nodeId = issue.data?.node_id;
      if (typeof nodeId !== "string" || nodeId === "") {
        throw new Error("GitHub did not return the issue node ID required for deletion");
      }
      const result = await github.graphql.request<{
        readonly deleteIssue?: { readonly clientMutationId?: string | null } | null;
      }>({
        query: "mutation DeleteIssue($issueId: ID!) { deleteIssue(input: { issueId: $issueId }) { clientMutationId } }",
        operationName: "DeleteIssue",
        variables: { issueId: nodeId },
        signal,
      });
      if (result.errors.length > 0 || result.data?.deleteIssue === undefined || result.data.deleteIssue === null) {
        throw new GitHubGraphQLExecutionError(result.data, result.errors.length > 0
          ? result.errors
          : [{ message: "GitHub did not confirm issue deletion" }]);
      }
    },
  },
  {
    name: "github_issue_list_comments",
    domain: "issue",
    action: "list-comments",
    description: "List conversation comments on an issue or pull request.",
    access: "read",
    inputSchema: issueIdentitySchema,
    execute: async (
      input: IssueIdentity,
      { github, signal },
    ): Promise<readonly GitHubIssueComment[]> => {
      const response = await github.rest.request<readonly GitHubIssueComment[]>({
        path: `${issuePath(input)}/comments`,
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_issue_create_comment",
    domain: "issue",
    action: "create-comment",
    description: "Create a conversation comment on an issue or pull request.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Issue or pull request number."),
        body: stringProperty("Markdown comment body."),
      },
      ["owner", "repo", "issueNumber", "body"],
    ),
    execute: async (
      input: IssueCommentCreateInput,
      { github, signal },
    ): Promise<GitHubIssueComment> => {
      const response = await github.rest.request<GitHubIssueComment>({
        method: "POST",
        path: `${issuePath(input)}/comments`,
        body: { body: input.body },
        signal,
      });
      return response.data as GitHubIssueComment;
    },
  },
  {
    name: "github_issue_update_comment",
    domain: "issue",
    action: "update-comment",
    description: "Edit an existing issue or pull request conversation comment.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Issue or pull request number."),
        commentId: integerProperty("Comment database ID."),
        body: stringProperty("Replacement Markdown comment body."),
      },
      ["owner", "repo", "issueNumber", "commentId", "body"],
    ),
    execute: async (
      input: IssueCommentUpdateInput,
      { github, signal },
    ): Promise<GitHubIssueComment> => {
      const response = await github.rest.request<GitHubIssueComment>({
        method: "PATCH",
        path: `${repositoryPath(input)}/issues/comments/${input.commentId}`,
        body: { body: input.body },
        signal,
      });
      return response.data as GitHubIssueComment;
    },
  },
  {
    name: "github_issue_delete_comment",
    domain: "issue",
    action: "delete-comment",
    description: "Delete an issue or pull request conversation comment.",
    access: "destructive",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Issue or pull request number."),
        commentId: integerProperty("Comment database ID."),
      },
      ["owner", "repo", "issueNumber", "commentId"],
    ),
    execute: async (
      input: IssueCommentIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/issues/comments/${input.commentId}`,
        signal,
      });
    },
  },
  {
    name: "github_issue_add_labels",
    domain: "issue",
    action: "add-labels",
    description: "Add labels to an issue without replacing existing labels.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Issue or pull request number."),
        labels: stringArrayProperty("Labels to add."),
      },
      ["owner", "repo", "issueNumber", "labels"],
    ),
    execute: async (
      input: IssueLabelsInput,
      { github, signal },
    ): Promise<readonly GitHubApiRecord[]> => {
      const response = await github.rest.request<readonly GitHubApiRecord[]>({
        method: "POST",
        path: `${issuePath(input)}/labels`,
        body: { labels: input.labels },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_issue_replace_labels",
    domain: "issue",
    action: "replace-labels",
    description: "Replace all labels on an issue.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Issue or pull request number."),
        labels: stringArrayProperty("Complete replacement label list."),
      },
      ["owner", "repo", "issueNumber", "labels"],
    ),
    execute: async (
      input: IssueLabelsInput,
      { github, signal },
    ): Promise<readonly GitHubApiRecord[]> => {
      const response = await github.rest.request<readonly GitHubApiRecord[]>({
        method: "PUT",
        path: `${issuePath(input)}/labels`,
        body: { labels: input.labels },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_issue_set_assignees",
    domain: "issue",
    action: "set-assignees",
    description: "Replace the assignee list for an issue or pull request.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Issue or pull request number."),
        assignees: stringArrayProperty("Complete replacement assignee list."),
      },
      ["owner", "repo", "issueNumber", "assignees"],
    ),
    execute: async (
      input: IssueAssigneesInput,
      { github, signal },
    ): Promise<GitHubIssue> => {
      const response = await github.rest.request<GitHubIssue>({
        method: "PUT",
        path: `${issuePath(input)}/assignees`,
        body: { assignees: input.assignees },
        signal,
      });
      return response.data as GitHubIssue;
    },
  },
  {
    name: "github_issue_lock",
    domain: "issue",
    action: "lock",
    description: "Lock an issue conversation, optionally recording a reason.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Issue or pull request number."),
        lockReason: {
          type: "string",
          enum: ["off-topic", "too heated", "resolved", "spam"],
        },
      },
      ["owner", "repo", "issueNumber"],
    ),
    execute: async (
      input: IssueLockInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "PUT",
        path: `${issuePath(input)}/lock`,
        body: input.lockReason === undefined ? {} : { lock_reason: input.lockReason },
        signal,
      });
    },
  },
  {
    name: "github_issue_unlock",
    domain: "issue",
    action: "unlock",
    description: "Unlock an issue conversation.",
    access: "write",
    inputSchema: issueIdentitySchema,
    execute: async (
      input: IssueIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${issuePath(input)}/lock`,
        signal,
      });
    },
  },
  {
    name: "github_issue_list_reactions",
    domain: "issue",
    action: "list-reactions",
    description: "List reactions on an issue or pull request.",
    access: "read",
    inputSchema: issueIdentitySchema,
    execute: async (
      input: IssueIdentity,
      { github, signal },
    ): Promise<readonly GitHubApiRecord[]> => {
      const response = await github.rest.request<readonly GitHubApiRecord[]>({
        path: `${issuePath(input)}/reactions`,
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_issue_add_reaction",
    domain: "issue",
    action: "add-reaction",
    description: "Add a reaction to an issue or pull request.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Issue or pull request number."),
        content: {
          type: "string",
          enum: ["+1", "-1", "laugh", "confused", "heart", "hooray", "rocket", "eyes"],
        },
      },
      ["owner", "repo", "issueNumber", "content"],
    ),
    execute: async (
      input: IssueReactionInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const response = await github.rest.request<GitHubApiRecord>({
        method: "POST",
        path: `${issuePath(input)}/reactions`,
        body: { content: input.content },
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_issue_delete_reaction",
    domain: "issue",
    action: "delete-reaction",
    description: "Remove a reaction from an issue or issue comment.",
    access: "destructive",
    inputSchema: objectInput(
      {
        owner: stringProperty("Repository owner."),
        repo: stringProperty("Repository name."),
        issueNumber: integerProperty("Issue number."),
        reactionId: integerProperty("Reaction ID."),
      },
      ["owner", "repo", "issueNumber", "reactionId"],
    ),
    execute: async (
      input: IssueReactionDeleteInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${issuePath(input)}/reactions/${input.reactionId}`,
        signal,
      });
    },
  },
  {
    name: "github_issue_transfer",
    domain: "issue",
    action: "transfer",
    description: "Transfer an issue to a repository owned by another user or organization.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Issue number."),
        new_owner: stringProperty("New repository owner."),
        new_repository_name: stringProperty("Optional destination repository name."),
      },
      ["owner", "repo", "issueNumber", "new_owner"],
    ),
    execute: async (
      input: IssueTransferInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "POST",
        path: `${issuePath(input)}/transfer`,
        body: {
          new_owner: input.new_owner,
          ...(input.new_repository_name === undefined
            ? {}
            : { new_repository_name: input.new_repository_name }),
        },
        signal,
      });
    },
  },
  {
    name: "github_issue_pin",
    domain: "issue",
    action: "pin",
    description: "Pin an issue in a repository.",
    access: "write",
    inputSchema: issueIdentitySchema,
    execute: async (
      input: IssuePinInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const issue = await github.rest.request<{ node_id?: string }>({
        path: issuePath(input),
        signal,
      });
      if (typeof issue.data?.node_id !== "string" || issue.data.node_id === "") {
        throw new GitHubGraphQLExecutionError(issue.data ?? null, [{
          message: "GitHub did not return a node ID for the issue",
        }]);
      }
      const result = await github.graphql.request<GitHubApiRecord>({
        query: "mutation PinIssue($issueId: ID!) { pinIssue(input: { issueId: $issueId }) { issue { id isPinned } } }",
        variables: { issueId: issue.data.node_id },
        signal,
      });
      if (result.errors.length > 0) {
        throw new GitHubGraphQLExecutionError(result.data, result.errors);
      }
      return result.data as GitHubApiRecord;
    },
  },
  {
    name: "github_issue_unpin",
    domain: "issue",
    action: "unpin",
    description: "Unpin an issue in a repository.",
    access: "write",
    inputSchema: issueIdentitySchema,
    execute: async (
      input: IssuePinInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const issue = await github.rest.request<{ node_id?: string }>({
        path: issuePath(input),
        signal,
      });
      if (typeof issue.data?.node_id !== "string" || issue.data.node_id === "") {
        throw new GitHubGraphQLExecutionError(issue.data ?? null, [{
          message: "GitHub did not return a node ID for the issue",
        }]);
      }
      const result = await github.graphql.request<GitHubApiRecord>({
        query: "mutation UnpinIssue($issueId: ID!) { unpinIssue(input: { issueId: $issueId }) { issue { id isPinned } } }",
        variables: { issueId: issue.data.node_id },
        signal,
      });
      if (result.errors.length > 0) {
        throw new GitHubGraphQLExecutionError(result.data, result.errors);
      }
      return result.data as GitHubApiRecord;
    },
  },
  {
    name: "github_issue_list_milestones",
    domain: "issue",
    action: "list-milestones",
    description: "List milestones in a repository.",
    access: "read",
    inputSchema: objectInput(
      {
        owner: stringProperty("Repository owner."),
        repo: stringProperty("Repository name."),
        state: { type: "string", enum: ["open", "closed", "all"] },
        sort: { type: "string", enum: ["due_on", "completeness"] },
        direction: { type: "string", enum: ["asc", "desc"] },
        per_page: integerProperty("Number of milestones per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: IssueMilestoneListInput,
      { github, signal },
    ): Promise<readonly GitHubApiRecord[]> => {
      const response = await github.rest.request<readonly GitHubApiRecord[]>({
        path: `${repositoryPath(input)}/milestones`,
        query: {
          ...(input.state === undefined ? {} : { state: input.state }),
          ...(input.sort === undefined ? {} : { sort: input.sort }),
          ...(input.direction === undefined ? {} : { direction: input.direction }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_issue_get_milestone",
    domain: "issue",
    action: "get-milestone",
    description: "Get a repository milestone.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        milestoneNumber: integerProperty("Milestone number."),
      },
      ["owner", "repo", "milestoneNumber"],
    ),
    execute: async (
      input: IssueMilestoneIdentity,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const response = await github.rest.request<GitHubApiRecord>({
        path: `${repositoryPath(input)}/milestones/${input.milestoneNumber}`,
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_issue_create_milestone",
    domain: "issue",
    action: "create-milestone",
    description: "Create a repository milestone.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        title: stringProperty("Milestone title."),
        state: { type: "string", enum: ["open", "closed"] },
        description: stringProperty("Milestone description.", 0),
        due_on: stringProperty("Due date in ISO 8601 format."),
      },
      ["owner", "repo", "title"],
    ),
    execute: async (
      input: IssueMilestoneCreateInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const response = await github.rest.request<GitHubApiRecord>({
        method: "POST",
        path: `${repositoryPath(input)}/milestones`,
        body: {
          title: input.title,
          ...(input.state === undefined ? {} : { state: input.state }),
          ...(input.description === undefined ? {} : { description: input.description }),
          ...(input.due_on === undefined ? {} : { due_on: input.due_on }),
        },
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_issue_update_milestone",
    domain: "issue",
    action: "update-milestone",
    description: "Update a repository milestone.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        milestoneNumber: integerProperty("Milestone number."),
        title: stringProperty("New milestone title."),
        state: { type: "string", enum: ["open", "closed"] },
        description: stringProperty("Milestone description.", 0),
        due_on: { type: "string", nullable: true, description: "Due date or null to clear it." },
      },
      ["owner", "repo", "milestoneNumber"],
    ),
    execute: async (
      input: IssueMilestoneUpdateInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const { owner, repo, milestoneNumber, ...body } = input;
      const response = await github.rest.request<GitHubApiRecord>({
        method: "PATCH",
        path: `${repositoryPath({ owner, repo })}/milestones/${milestoneNumber}`,
        body,
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_issue_delete_milestone",
    domain: "issue",
    action: "delete-milestone",
    description: "Delete a repository milestone.",
    access: "destructive",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        milestoneNumber: integerProperty("Milestone number."),
      },
      ["owner", "repo", "milestoneNumber"],
    ),
    execute: async (
      input: IssueMilestoneIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${repositoryPath(input)}/milestones/${input.milestoneNumber}`,
        signal,
      });
    },
  },
  {
    name: "github_issue_get_parent",
    domain: "issue",
    action: "get-parent",
    description: "Get the parent issue for a sub-issue.",
    access: "read",
    inputSchema: issueIdentitySchema,
    execute: async (
      input: IssueIdentity,
      { github, signal },
    ): Promise<GitHubIssue> => {
      const response = await github.rest.request<GitHubIssue>({
        path: `${issuePath(input)}/parent`,
        signal,
      });
      return response.data as GitHubIssue;
    },
  },
  {
    name: "github_issue_list_sub_issues",
    domain: "issue",
    action: "list-sub-issues",
    description: "List child issues attached to a parent issue.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Parent issue number."),
        ...paginationProperties,
      },
      ["owner", "repo", "issueNumber"],
    ),
    execute: async (
      input: IssueSubIssueListInput,
      { github, signal },
    ): Promise<readonly GitHubIssue[]> => {
      const response = await github.rest.request<readonly GitHubIssue[]>({
        path: `${issuePath(input)}/sub_issues`,
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_issue_add_sub_issue",
    domain: "issue",
    action: "add-sub-issue",
    description: "Attach a child issue to a parent issue. The child issue ID is its numeric GitHub database ID.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Parent issue number."),
        sub_issue_id: integerProperty("Numeric database ID of the child issue."),
        replace_parent: { type: "boolean", description: "Replace the child issue's current parent." },
      },
      ["owner", "repo", "issueNumber", "sub_issue_id"],
    ),
    execute: async (
      input: IssueSubIssueAddInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const response = await github.rest.request<GitHubApiRecord>({
        method: "POST",
        path: `${issuePath(input)}/sub_issues`,
        body: {
          sub_issue_id: input.sub_issue_id,
          ...(input.replace_parent === undefined ? {} : { replace_parent: input.replace_parent }),
        },
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_issue_remove_sub_issue",
    domain: "issue",
    action: "remove-sub-issue",
    description: "Remove a child issue from a parent issue without deleting the child.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Parent issue number."),
        sub_issue_id: integerProperty("Numeric database ID of the child issue."),
      },
      ["owner", "repo", "issueNumber", "sub_issue_id"],
    ),
    execute: async (
      input: IssueSubIssueRemoveInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const response = await github.rest.request<GitHubApiRecord>({
        method: "DELETE",
        path: `${issuePath(input)}/sub_issue`,
        body: { sub_issue_id: input.sub_issue_id },
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_issue_reprioritize_sub_issue",
    domain: "issue",
    action: "reprioritize-sub-issue",
    description: "Move a child issue before or after another child issue in its parent's ordered sub-issue list.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Parent issue number."),
        sub_issue_id: integerProperty("Numeric database ID of the child issue to move."),
        after_id: integerProperty("Move after this child issue ID."),
        before_id: integerProperty("Move before this child issue ID."),
      },
      ["owner", "repo", "issueNumber", "sub_issue_id"],
    ),
    execute: async (
      input: IssueSubIssueReprioritizeInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      if ((input.after_id === undefined) === (input.before_id === undefined)) {
        throw new GitHubConfigurationError(
          "Exactly one of after_id or before_id must be provided",
        );
      }
      const response = await github.rest.request<GitHubApiRecord>({
        method: "PATCH",
        path: `${issuePath(input)}/sub_issues/priority`,
        body: {
          sub_issue_id: input.sub_issue_id,
          ...(input.after_id === undefined ? { before_id: input.before_id } : { after_id: input.after_id }),
        },
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_issue_list_blocked_by",
    domain: "issue",
    action: "list-blocked-by",
    description: "List the issues that block this issue from being completed.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Issue number."),
        ...paginationProperties,
      },
      ["owner", "repo", "issueNumber"],
    ),
    execute: async (
      input: IssueDependencyListInput,
      { github, signal },
    ): Promise<readonly GitHubIssue[]> => {
      const response = await github.rest.request<readonly GitHubIssue[]>({
        path: `${issuePath(input)}/dependencies/blocked_by`,
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_issue_list_blocking",
    domain: "issue",
    action: "list-blocking",
    description: "List the issues that are blocked by this issue.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Issue number."),
        ...paginationProperties,
      },
      ["owner", "repo", "issueNumber"],
    ),
    execute: async (
      input: IssueDependencyListInput,
      { github, signal },
    ): Promise<readonly GitHubIssue[]> => {
      const response = await github.rest.request<readonly GitHubIssue[]>({
        path: `${issuePath(input)}/dependencies/blocking`,
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_issue_add_blocked_by",
    domain: "issue",
    action: "add-blocked-by",
    description: "Declare that another issue blocks this issue.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Issue number to mark as blocked."),
        issue_id: integerProperty("Numeric database ID of the blocking issue."),
      },
      ["owner", "repo", "issueNumber", "issue_id"],
    ),
    execute: async (
      input: IssueDependencyChangeInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const response = await github.rest.request<GitHubApiRecord>({
        method: "POST",
        path: `${issuePath(input)}/dependencies/blocked_by`,
        body: { issue_id: input.issue_id },
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_issue_remove_blocked_by",
    domain: "issue",
    action: "remove-blocked-by",
    description: "Remove a blocking issue relationship.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Issue number to unblock."),
        issue_id: integerProperty("Numeric database ID of the blocking issue."),
      },
      ["owner", "repo", "issueNumber", "issue_id"],
    ),
    execute: async (
      input: IssueDependencyChangeInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const response = await github.rest.request<GitHubApiRecord>({
        method: "DELETE",
        path: `${issuePath(input)}/dependencies/blocked_by/${input.issue_id}`,
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_issue_list_issue_types_for_repository",
    domain: "issue",
    action: "list-issue-types",
    description: "List issue types available to a repository from its owner.",
    access: "read",
    inputSchema: objectInput(ownerRepoProperties, ["owner", "repo"]),
    execute: async (
      input: { owner: string; repo: string },
      { github, signal },
    ): Promise<readonly IssueTypeRecord[]> => {
      const response = await github.rest.request<readonly IssueTypeRecord[]>({
        path: `${repositoryPath(input)}/issue-types`,
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_issue_list_available_issue_types",
    domain: "issue",
    action: "list-available-issue-types",
    description: "List issue types available to the authenticated user.",
    access: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: async (
      _input: Record<string, unknown>,
      { github, signal },
    ): Promise<readonly IssueTypeRecord[]> => {
      const response = await github.rest.request<readonly IssueTypeRecord[]>({
        path: "/user/issue-types",
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_issue_set_issue_type",
    domain: "issue",
    action: "set-issue-type",
    description: "Set or clear an issue's type using the GraphQL node ID of the issue type.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        issueNumber: integerProperty("Issue number."),
        issueTypeNodeId: {
          type: "string",
          nullable: true,
          description: "GraphQL node ID of the issue type, or null to clear the type.",
        },
      },
      ["owner", "repo", "issueNumber", "issueTypeNodeId"],
    ),
    execute: async (
      input: IssueTypeAssignmentInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const current = await github.rest.request<{ node_id?: string }>({
        path: issuePath(input),
        signal,
      });
      const nodeId = current.data?.node_id;
      if (typeof nodeId !== "string" || nodeId === "") {
        throw new GitHubGraphQLExecutionError(current.data ?? null, [{
          message: "GitHub did not return the issue node ID required to set its issue type",
        }]);
      }
      const result = await github.graphql.request<{
        updateIssueIssueType?: { issue?: GitHubApiRecord | null } | null;
      }>({
        query: `mutation UpdateIssueIssueType($issueId: ID!, $issueTypeId: ID) {
          updateIssueIssueType(input: { issueId: $issueId, issueTypeId: $issueTypeId }) {
            issue { id issueType { id name } }
          }
        }`,
        operationName: "UpdateIssueIssueType",
        variables: {
          issueId: nodeId,
          issueTypeId: input.issueTypeNodeId,
        },
        signal,
      });
      if (
        result.errors.length > 0 ||
        result.data?.updateIssueIssueType?.issue == null
      ) {
        throw new GitHubGraphQLExecutionError(
          result.data,
          result.errors.length > 0
            ? result.errors
            : [{ message: "GitHub did not return the updated issue type" }],
        );
      }
      return result.data.updateIssueIssueType.issue;
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerIssueOperations(
  registry: GitHubOperationRegistry,
): GitHubIssuesApi {
  registry.registerMany(issueOperations);

  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    get: (input, signal) =>
      invoke("github_issue_get", input, signal),
    list: (input, signal) =>
      invoke("github_issue_list", input, signal),
    create: (input, signal) =>
      invoke("github_issue_create", input, signal),
    update: (input, signal) =>
      invoke("github_issue_update", input, signal),
    close: (input, signal) =>
      invoke("github_issue_close", input, signal),
    reopen: (input, signal) =>
      invoke("github_issue_reopen", input, signal),
    delete: (input, signal) =>
      invoke("github_issue_delete", input, signal),
    listComments: (input, signal) =>
      invoke("github_issue_list_comments", input, signal),
    createComment: (input, signal) =>
      invoke("github_issue_create_comment", input, signal),
    updateComment: (input, signal) =>
      invoke("github_issue_update_comment", input, signal),
    deleteComment: (input, signal) =>
      invoke("github_issue_delete_comment", input, signal),
    addLabels: (input, signal) =>
      invoke("github_issue_add_labels", input, signal),
    replaceLabels: (input, signal) =>
      invoke("github_issue_replace_labels", input, signal),
    setAssignees: (input, signal) =>
      invoke("github_issue_set_assignees", input, signal),
    lock: (input, signal) =>
      invoke("github_issue_lock", input, signal),
    unlock: (input, signal) =>
      invoke("github_issue_unlock", input, signal),
    listReactions: (input, signal) =>
      invoke("github_issue_list_reactions", input, signal),
    addReaction: (input, signal) =>
      invoke("github_issue_add_reaction", input, signal),
    deleteReaction: (input, signal) =>
      invoke("github_issue_delete_reaction", input, signal),
    transfer: (input, signal) =>
      invoke("github_issue_transfer", input, signal),
    pin: (input, signal) =>
      invoke("github_issue_pin", input, signal),
    unpin: (input, signal) =>
      invoke("github_issue_unpin", input, signal),
    listMilestones: (input, signal) =>
      invoke("github_issue_list_milestones", input, signal),
    getMilestone: (input, signal) =>
      invoke("github_issue_get_milestone", input, signal),
    createMilestone: (input, signal) =>
      invoke("github_issue_create_milestone", input, signal),
    updateMilestone: (input, signal) =>
      invoke("github_issue_update_milestone", input, signal),
    deleteMilestone: (input, signal) =>
      invoke("github_issue_delete_milestone", input, signal),
    getParentIssue: (input, signal) =>
      invoke("github_issue_get_parent", input, signal),
    listSubIssues: (input, signal) =>
      invoke("github_issue_list_sub_issues", input, signal),
    addSubIssue: (input, signal) =>
      invoke("github_issue_add_sub_issue", input, signal),
    removeSubIssue: (input, signal) =>
      invoke("github_issue_remove_sub_issue", input, signal),
    reprioritizeSubIssue: (input, signal) =>
      invoke("github_issue_reprioritize_sub_issue", input, signal),
    listBlockedBy: (input, signal) =>
      invoke("github_issue_list_blocked_by", input, signal),
    listBlocking: (input, signal) =>
      invoke("github_issue_list_blocking", input, signal),
    addBlockedBy: (input, signal) =>
      invoke("github_issue_add_blocked_by", input, signal),
    removeBlockedBy: (input, signal) =>
      invoke("github_issue_remove_blocked_by", input, signal),
    listIssueTypesForRepository: (input, signal) =>
      invoke("github_issue_list_issue_types_for_repository", input, signal),
    listAvailableIssueTypes: signal =>
      invoke("github_issue_list_available_issue_types", {}, signal),
    setIssueType: (input, signal) =>
      invoke("github_issue_set_issue_type", input, signal),
  };
}
