import type { GitHubOperationDefinition } from "../operation.ts";
import type {
  GitHubGraphQLErrorDetail,
  GitHubGraphQLPageInfo,
} from "../../client/github-api-types.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectArrayProperty,
  objectInput,
  ownerRepoProperties,
  stringArrayProperty,
  stringProperty,
} from "../input-schema.ts";
import { pullRequestPath, repositoryPath } from "../github-paths.ts";
import type {
  GitHubApiRecord,
  GitHubPullRequest,
  GitHubPullRequestFile,
  GitHubPullRequestReview,
} from "./pull-request.types.ts";

class GitHubPullRequestGraphQLExecutionError extends Error {
  readonly data: unknown;
  readonly errors: readonly GitHubGraphQLErrorDetail[];

  constructor(data: unknown, errors: readonly GitHubGraphQLErrorDetail[]) {
    super(errors.map(error => error.message).join("; ") || "GitHub GraphQL operation failed");
    this.name = "GitHubPullRequestGraphQLExecutionError";
    this.data = data;
    this.errors = errors;
  }
}

export type PullRequestIdentity = {
  readonly owner: string;
  readonly repo: string;
  readonly pullRequestNumber: number;
};

export type PullRequestListInput = {
  readonly owner: string;
  readonly repo: string;
  readonly state?: "open" | "closed" | "all";
  readonly head?: string;
  readonly base?: string;
  readonly sort?: "created" | "updated" | "popularity" | "long-running";
  readonly direction?: "asc" | "desc";
  readonly per_page?: number;
  readonly page?: number;
};

export type PullRequestCreateInput = {
  readonly owner: string;
  readonly repo: string;
  readonly title: string;
  readonly head: string;
  readonly base: string;
  readonly body?: string;
  readonly draft?: boolean;
  readonly maintainer_can_modify?: boolean;
};

export type PullRequestUpdateInput = PullRequestIdentity & {
  readonly title?: string;
  readonly body?: string;
  readonly state?: "open" | "closed";
  readonly base?: string;
  readonly maintainer_can_modify?: boolean;
};

export type PullRequestMergeInput = PullRequestIdentity & {
  readonly merge_method?: "merge" | "squash" | "rebase";
  readonly commit_title?: string;
  readonly commit_message?: string;
  readonly sha?: string;
};

export interface GitHubPullRequestReviewCommentDraft {
  readonly path: string;
  readonly line: number;
  readonly body: string;
  readonly side?: "LEFT" | "RIGHT";
  readonly start_line?: number;
  readonly start_side?: "LEFT" | "RIGHT";
}

export type PullRequestReviewInput = PullRequestIdentity & {
  readonly body?: string;
  readonly event: "APPROVE" | "REQUEST_CHANGES" | "COMMENT";
  readonly commit_id?: string;
  // Inline findings attached to the submitted review itself: posting them as
  // standalone comments instead wraps each one in its own empty COMMENTED review.
  readonly comments?: readonly GitHubPullRequestReviewCommentDraft[];
};

export type PullRequestReviewersInput = PullRequestIdentity & {
  readonly reviewers?: readonly string[];
  readonly team_reviewers?: readonly string[];
};

export type PullRequestUpdateBranchInput = PullRequestIdentity & {
  readonly expected_head_sha?: string;
};

export type PullRequestAutoMergeInput = PullRequestIdentity & {
  readonly mergeMethod?: "MERGE" | "SQUASH" | "REBASE";
  readonly expectedHeadSha?: string;
  readonly commitHeadline?: string;
  readonly commitBody?: string;
  readonly includeStack?: boolean;
  readonly authorEmail?: string;
};

export type PullRequestAutoMergeToggleInput = PullRequestIdentity & {
  readonly includeStack?: boolean;
};

export type PullRequestRevertInput = PullRequestIdentity & {
  readonly title?: string;
  readonly body?: string;
  readonly draft?: boolean;
};

export type PullRequestCheckRunsInput = PullRequestIdentity & {
  readonly check_name?: string;
  readonly status?: "queued" | "in_progress" | "completed";
  readonly filter?: "latest" | "all";
  readonly per_page?: number;
  readonly page?: number;
};

export type PullRequestChecksInput = PullRequestIdentity;

export type PullRequestCheckSuitesInput = PullRequestIdentity & {
  readonly app_id?: number;
  readonly check_name?: string;
  readonly per_page?: number;
  readonly page?: number;
};

export type PullRequestStatusRollupPage = {
  readonly repository: {
    readonly pullRequest: {
      readonly statusCheckRollup: {
        readonly state: string;
        readonly contexts: {
          readonly nodes: readonly GitHubApiRecord[];
          readonly pageInfo: GitHubGraphQLPageInfo;
        };
      } | null;
    } | null;
  } | null;
};

export interface GitHubPullRequestsApi {
  get(input: PullRequestIdentity, signal?: AbortSignal): Promise<GitHubPullRequest>;
  list(input: PullRequestListInput, signal?: AbortSignal): Promise<readonly GitHubPullRequest[]>;
  create(input: PullRequestCreateInput, signal?: AbortSignal): Promise<GitHubPullRequest>;
  update(input: PullRequestUpdateInput, signal?: AbortSignal): Promise<GitHubPullRequest>;
  close(input: PullRequestIdentity, signal?: AbortSignal): Promise<GitHubPullRequest>;
  reopen(input: PullRequestIdentity, signal?: AbortSignal): Promise<GitHubPullRequest>;
  merge(input: PullRequestMergeInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  listFiles(input: PullRequestIdentity, signal?: AbortSignal): Promise<readonly GitHubPullRequestFile[]>;
  listCommits(input: PullRequestIdentity, signal?: AbortSignal): Promise<readonly GitHubApiRecord[]>;
  getDiff(input: PullRequestIdentity, signal?: AbortSignal): Promise<string>;
  getPatch(input: PullRequestIdentity, signal?: AbortSignal): Promise<string>;
  listReviews(input: PullRequestIdentity, signal?: AbortSignal): Promise<readonly GitHubPullRequestReview[]>;
  createReview(input: PullRequestReviewInput, signal?: AbortSignal): Promise<GitHubPullRequestReview>;
  requestReviewers(input: PullRequestReviewersInput, signal?: AbortSignal): Promise<GitHubPullRequest>;
  removeReviewers(input: PullRequestReviewersInput, signal?: AbortSignal): Promise<void>;
  markReadyForReview(input: PullRequestIdentity, signal?: AbortSignal): Promise<GitHubPullRequest>;
  convertToDraft(input: PullRequestIdentity, signal?: AbortSignal): Promise<GitHubPullRequest>;
  updateBranch(input: PullRequestUpdateBranchInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  revert(input: PullRequestRevertInput, signal?: AbortSignal): Promise<GitHubPullRequest>;
  enableAutoMerge(input: PullRequestAutoMergeInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  disableAutoMerge(input: PullRequestAutoMergeToggleInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  listCheckRuns(input: PullRequestCheckRunsInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  getCommitStatus(input: PullRequestChecksInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  getMergeMetadata(input: PullRequestIdentity, signal?: AbortSignal): Promise<GitHubApiRecord>;
  listStatusCheckRollupContexts(
    input: PullRequestIdentity,
    signal?: AbortSignal,
  ): Promise<readonly GitHubApiRecord[]>;
  listCheckSuites(
    input: PullRequestCheckSuitesInput,
    signal?: AbortSignal,
  ): Promise<GitHubApiRecord>;
}

const pullRequestIdentitySchema = objectInput(
  {
    ...ownerRepoProperties,
    pullRequestNumber: integerProperty("Pull request number."),
  },
  ["owner", "repo", "pullRequestNumber"],
);

const paginationProperties = {
  per_page: { type: "integer" as const, minimum: 1, maximum: 100, description: "Number of items per page (1–100)." },
  page: integerProperty("Page number.", 1),
};

async function paginatePullRequestCollection<TItem>(
  github: import("../operation.ts").GitHubOperationClient,
  path: string,
  query: Readonly<Record<string, string | number>> | undefined,
  signal: AbortSignal | undefined,
): Promise<readonly TItem[]> {
  const result = await github.rest.paginate<readonly TItem[], TItem>(
    { path, ...(query === undefined ? {} : { query }), signal },
    {
      maxPages: 10,
      maxItems: 1_000,
      getItems: page => Array.isArray(page) ? page : [],
    },
  );
  return result.items;
}

const pullRequestOperations = [
  {
    name: "github_pull_request_get",
    domain: "pull-request",
    action: "get",
    description: "Get pull request metadata.",
    access: "read",
    inputSchema: pullRequestIdentitySchema,
    execute: async (
      input: PullRequestIdentity,
      { github, signal },
    ): Promise<GitHubPullRequest> => {
      const response = await github.rest.request<GitHubPullRequest>({
        path: pullRequestPath(input),
        signal,
      });
      return response.data as GitHubPullRequest;
    },
  },
  {
    name: "github_pull_request_list",
    domain: "pull-request",
    action: "list",
    description: "List pull requests in a repository with state, head, base, sort, and pagination filters.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        state: { type: "string", enum: ["open", "closed", "all"] },
        head: stringProperty("Filter by head user or organization and branch."),
        base: stringProperty("Filter by base branch."),
        sort: { type: "string", enum: ["created", "updated", "popularity", "long-running"] },
        direction: { type: "string", enum: ["asc", "desc"] },
        ...paginationProperties,
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: PullRequestListInput,
      { github, signal },
    ): Promise<readonly GitHubPullRequest[]> => {
      const query: Record<string, string | number> = {};
      for (const [key, value] of Object.entries(input)) {
        if (value === undefined || key === "owner" || key === "repo") continue;
        query[key] = value;
      }
      return paginatePullRequestCollection<GitHubPullRequest>(
        github,
        `${repositoryPath(input)}/pulls`,
        query,
        signal,
      );
    },
  },
  {
    name: "github_pull_request_create",
    domain: "pull-request",
    action: "create",
    description: "Create a pull request from a head branch into a base branch.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        title: stringProperty("Pull request title."),
        head: stringProperty("Head branch, optionally qualified as owner:branch."),
        base: stringProperty("Base branch."),
        body: stringProperty("Markdown pull request description.", 0),
        draft: { type: "boolean", description: "Create as a draft pull request." },
        maintainer_can_modify: {
          type: "boolean",
          description: "Allow maintainers to modify the head branch.",
        },
      },
      ["owner", "repo", "title", "head", "base"],
    ),
    execute: async (
      input: PullRequestCreateInput,
      { github, signal },
    ): Promise<GitHubPullRequest> => {
      const response = await github.rest.request<GitHubPullRequest>({
        method: "POST",
        path: `${repositoryPath(input)}/pulls`,
        body: {
          title: input.title,
          head: input.head,
          base: input.base,
          ...(input.body === undefined ? {} : { body: input.body }),
          ...(input.draft === undefined ? {} : { draft: input.draft }),
          ...(input.maintainer_can_modify === undefined
            ? {}
            : { maintainer_can_modify: input.maintainer_can_modify }),
        },
        signal,
      });
      return response.data as GitHubPullRequest;
    },
  },
  {
    name: "github_pull_request_update",
    domain: "pull-request",
    action: "update",
    description: "Update pull request title, body, state, base branch, or maintainer permissions.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        pullRequestNumber: integerProperty("Pull request number."),
        title: stringProperty("Replacement pull request title."),
        body: stringProperty("Replacement Markdown description.", 0),
        state: { type: "string", enum: ["open", "closed"] },
        base: stringProperty("New base branch."),
        maintainer_can_modify: { type: "boolean" },
      },
      ["owner", "repo", "pullRequestNumber"],
    ),
    execute: async (
      input: PullRequestUpdateInput,
      { github, signal },
    ): Promise<GitHubPullRequest> => {
      const body: GitHubApiRecord = {};
      for (const key of ["title", "body", "state", "base", "maintainer_can_modify"] as const) {
        const value = input[key];
        if (value !== undefined) body[key] = value;
      }
      if (Object.keys(body).length === 0) {
        throw new Error("At least one pull request field must be provided for update");
      }
      const response = await github.rest.request<GitHubPullRequest>({
        method: "PATCH",
        path: pullRequestPath(input),
        body,
        signal,
      });
      return response.data as GitHubPullRequest;
    },
  },
  {
    name: "github_pull_request_close",
    domain: "pull-request",
    action: "close",
    description: "Close a pull request without merging it.",
    access: "write",
    inputSchema: pullRequestIdentitySchema,
    execute: async (
      input: PullRequestIdentity,
      { github, signal },
    ): Promise<GitHubPullRequest> => {
      const response = await github.rest.request<GitHubPullRequest>({
        method: "PATCH",
        path: pullRequestPath(input),
        body: { state: "closed" },
        signal,
      });
      return response.data as GitHubPullRequest;
    },
  },
  {
    name: "github_pull_request_reopen",
    domain: "pull-request",
    action: "reopen",
    description: "Reopen a closed pull request.",
    access: "write",
    inputSchema: pullRequestIdentitySchema,
    execute: async (
      input: PullRequestIdentity,
      { github, signal },
    ): Promise<GitHubPullRequest> => {
      const response = await github.rest.request<GitHubPullRequest>({
        method: "PATCH",
        path: pullRequestPath(input),
        body: { state: "open" },
        signal,
      });
      return response.data as GitHubPullRequest;
    },
  },
  {
    name: "github_pull_request_merge",
    domain: "pull-request",
    action: "merge",
    description: "Merge a pull request with merge, squash, or rebase strategy.",
    access: "destructive",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        pullRequestNumber: integerProperty("Pull request number."),
        merge_method: { type: "string", enum: ["merge", "squash", "rebase"] },
        commit_title: stringProperty("Optional merge commit title."),
        commit_message: stringProperty("Optional merge commit message.", 0),
        sha: stringProperty("Expected head SHA to prevent merging stale changes."),
      },
      ["owner", "repo", "pullRequestNumber"],
    ),
    execute: async (
      input: PullRequestMergeInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const response = await github.rest.request<GitHubApiRecord>({
        method: "PUT",
        path: `${pullRequestPath(input)}/merge`,
        body: {
          ...(input.merge_method === undefined ? {} : { merge_method: input.merge_method }),
          ...(input.commit_title === undefined ? {} : { commit_title: input.commit_title }),
          ...(input.commit_message === undefined ? {} : { commit_message: input.commit_message }),
          ...(input.sha === undefined ? {} : { sha: input.sha }),
        },
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_pull_request_list_files",
    domain: "pull-request",
    action: "list-files",
    description: "List files changed by a pull request, including patch text when available.",
    access: "read",
    inputSchema: pullRequestIdentitySchema,
    execute: async (
      input: PullRequestIdentity,
      { github, signal },
    ): Promise<readonly GitHubPullRequestFile[]> => {
      return paginatePullRequestCollection<GitHubPullRequestFile>(
        github,
        `${pullRequestPath(input)}/files`,
        undefined,
        signal,
      );
    },
  },
  {
    name: "github_pull_request_list_commits",
    domain: "pull-request",
    action: "list-commits",
    description: "List commits included in a pull request.",
    access: "read",
    inputSchema: pullRequestIdentitySchema,
    execute: async (
      input: PullRequestIdentity,
      { github, signal },
    ): Promise<readonly GitHubApiRecord[]> => {
      return paginatePullRequestCollection<GitHubApiRecord>(
        github,
        `${pullRequestPath(input)}/commits`,
        undefined,
        signal,
      );
    },
  },
  {
    name: "github_pull_request_get_diff",
    domain: "pull-request",
    action: "get-diff",
    description: "Get the unified diff for a pull request as plain text.",
    access: "read",
    inputSchema: pullRequestIdentitySchema,
    execute: async (
      input: PullRequestIdentity,
      { github, signal },
    ): Promise<string> => {
      const response = await github.rest.requestRaw({
        path: pullRequestPath(input),
        headers: { Accept: "application/vnd.github.v3.diff" },
        signal,
      });
      return response.text();
    },
  },
  {
    name: "github_pull_request_get_patch",
    domain: "pull-request",
    action: "get-patch",
    description: "Get the patch representation for a pull request as plain text.",
    access: "read",
    inputSchema: pullRequestIdentitySchema,
    execute: async (
      input: PullRequestIdentity,
      { github, signal },
    ): Promise<string> => {
      const response = await github.rest.requestRaw({
        path: pullRequestPath(input),
        headers: { Accept: "application/vnd.github.v3.patch" },
        signal,
      });
      return response.text();
    },
  },
  {
    name: "github_pull_request_list_reviews",
    domain: "pull-request",
    action: "list-reviews",
    description: "List reviews submitted on a pull request.",
    access: "read",
    inputSchema: pullRequestIdentitySchema,
    execute: async (
      input: PullRequestIdentity,
      { github, signal },
    ): Promise<readonly GitHubPullRequestReview[]> => {
      return paginatePullRequestCollection<GitHubPullRequestReview>(
        github,
        `${pullRequestPath(input)}/reviews`,
        undefined,
        signal,
      );
    },
  },
  {
    name: "github_pull_request_create_review",
    domain: "pull-request",
    action: "create-review",
    description: "Submit an approve, request-changes, or comment review on a pull request.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        pullRequestNumber: integerProperty("Pull request number."),
        body: stringProperty("Review summary comment.", 0),
        event: { type: "string", enum: ["APPROVE", "REQUEST_CHANGES", "COMMENT"] },
        commit_id: stringProperty("Optional commit SHA to review."),
        comments: objectArrayProperty(
          "Inline findings attached to the submitted review itself — one review on the PR instead of an empty review wrapper per standalone comment.",
          objectInput(
            {
              path: stringProperty("Repository-relative path of the changed file."),
              line: integerProperty("Line number in the diff."),
              body: stringProperty("Inline comment body."),
              side: { type: "string", enum: ["LEFT", "RIGHT"], description: "Diff side the line number refers to." },
              start_line: integerProperty("Optional first line for a multi-line comment."),
              start_side: { type: "string", enum: ["LEFT", "RIGHT"], description: "Diff side the start_line refers to." },
            },
            ["path", "line", "body"],
          ),
        ),
      },
      ["owner", "repo", "pullRequestNumber", "event"],
    ),
    execute: async (
      input: PullRequestReviewInput,
      { github, signal },
    ): Promise<GitHubPullRequestReview> => {
      const response = await github.rest.request<GitHubPullRequestReview>({
        method: "POST",
        path: `${pullRequestPath(input)}/reviews`,
        body: {
          event: input.event,
          ...(input.body === undefined ? {} : { body: input.body }),
          ...(input.commit_id === undefined ? {} : { commit_id: input.commit_id }),
          ...(input.comments === undefined ? {} : { comments: input.comments }),
        },
        signal,
      });
      return response.data as GitHubPullRequestReview;
    },
  },
  {
    name: "github_pull_request_request_reviewers",
    domain: "pull-request",
    action: "request-reviewers",
    description: "Request reviews from users and teams on a pull request.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        pullRequestNumber: integerProperty("Pull request number."),
        reviewers: stringArrayProperty("GitHub usernames to request."),
        team_reviewers: stringArrayProperty("Team slugs to request."),
      },
      ["owner", "repo", "pullRequestNumber"],
    ),
    execute: async (
      input: PullRequestReviewersInput,
      { github, signal },
    ): Promise<GitHubPullRequest> => {
      if ((input.reviewers?.length ?? 0) === 0 && (input.team_reviewers?.length ?? 0) === 0) {
        throw new Error("At least one user or team reviewer must be provided");
      }
      const response = await github.rest.request<GitHubPullRequest>({
        method: "POST",
        path: `${pullRequestPath(input)}/requested_reviewers`,
        body: {
          ...(input.reviewers === undefined ? {} : { reviewers: input.reviewers }),
          ...(input.team_reviewers === undefined ? {} : { team_reviewers: input.team_reviewers }),
        },
        signal,
      });
      return response.data as GitHubPullRequest;
    },
  },
  {
    name: "github_pull_request_remove_reviewers",
    domain: "pull-request",
    action: "remove-reviewers",
    description: "Remove requested reviewers from a pull request.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        pullRequestNumber: integerProperty("Pull request number."),
        reviewers: stringArrayProperty("GitHub usernames to remove."),
        team_reviewers: stringArrayProperty("Team slugs to remove."),
      },
      ["owner", "repo", "pullRequestNumber"],
    ),
    execute: async (
      input: PullRequestReviewersInput,
      { github, signal },
    ): Promise<void> => {
      if ((input.reviewers?.length ?? 0) === 0 && (input.team_reviewers?.length ?? 0) === 0) {
        throw new Error("At least one user or team reviewer must be provided");
      }
      await github.rest.request({
        method: "DELETE",
        path: `${pullRequestPath(input)}/requested_reviewers`,
        body: {
          ...(input.reviewers === undefined ? {} : { reviewers: input.reviewers }),
          ...(input.team_reviewers === undefined ? {} : { team_reviewers: input.team_reviewers }),
        },
        signal,
      });
    },
  },
  {
    name: "github_pull_request_mark_ready",
    domain: "pull-request",
    action: "mark-ready",
    description: "Convert a draft pull request to ready for review.",
    access: "write",
    inputSchema: pullRequestIdentitySchema,
    execute: async (
      input: PullRequestIdentity,
      { github, signal },
    ): Promise<GitHubPullRequest> => {
      const pullRequest = await github.rest.request<GitHubPullRequest & { readonly node_id?: string }>({
        path: pullRequestPath(input),
        signal,
      });
      const nodeId = pullRequest.data?.node_id;
      if (typeof nodeId !== "string" || nodeId === "") {
        throw new Error("GitHub did not return the pull request node ID required for this mutation");
      }
      const result = await github.graphql.request<{
        readonly markPullRequestReadyForReview?: {
          readonly pullRequest?: { readonly isDraft?: boolean } | null;
        } | null;
      }>({
        query: "mutation MarkPullRequestReadyForReview($pullRequestId: ID!) { markPullRequestReadyForReview(input: { pullRequestId: $pullRequestId }) { pullRequest { isDraft } } }",
        operationName: "MarkPullRequestReadyForReview",
        variables: { pullRequestId: nodeId },
        signal,
      });
      if (
        result.errors.length > 0 ||
        result.data?.markPullRequestReadyForReview?.pullRequest == null
      ) {
        throw new GitHubPullRequestGraphQLExecutionError(
          result.data,
          result.errors.length > 0
            ? result.errors
            : [{ message: "GitHub did not confirm the pull request ready transition" }],
        );
      }
      return { ...(pullRequest.data as GitHubPullRequest), draft: false };
    },
  },
  {
    name: "github_pull_request_convert_to_draft",
    domain: "pull-request",
    action: "convert-to-draft",
    description: "Convert an open pull request to draft state.",
    access: "write",
    inputSchema: pullRequestIdentitySchema,
    execute: async (
      input: PullRequestIdentity,
      { github, signal },
    ): Promise<GitHubPullRequest> => {
      const pullRequest = await github.rest.request<GitHubPullRequest & { readonly node_id?: string }>({
        path: pullRequestPath(input),
        signal,
      });
      const nodeId = pullRequest.data?.node_id;
      if (typeof nodeId !== "string" || nodeId === "") {
        throw new Error("GitHub did not return the pull request node ID required for this mutation");
      }
      const result = await github.graphql.request<{
        readonly convertPullRequestToDraft?: {
          readonly pullRequest?: { readonly isDraft?: boolean } | null;
        } | null;
      }>({
        query: "mutation ConvertPullRequestToDraft($pullRequestId: ID!) { convertPullRequestToDraft(input: { pullRequestId: $pullRequestId }) { pullRequest { isDraft } } }",
        operationName: "ConvertPullRequestToDraft",
        variables: { pullRequestId: nodeId },
        signal,
      });
      if (
        result.errors.length > 0 ||
        result.data?.convertPullRequestToDraft?.pullRequest == null
      ) {
        throw new GitHubPullRequestGraphQLExecutionError(
          result.data,
          result.errors.length > 0
            ? result.errors
            : [{ message: "GitHub did not confirm the draft transition" }],
        );
      }
      return { ...(pullRequest.data as GitHubPullRequest), draft: true };
    },
  },
  {
    name: "github_pull_request_update_branch",
    domain: "pull-request",
    action: "update-branch",
    description: "Update a pull request branch with the latest base branch changes.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        pullRequestNumber: integerProperty("Pull request number."),
        expected_head_sha: stringProperty("Optional expected head commit SHA."),
      },
      ["owner", "repo", "pullRequestNumber"],
    ),
    execute: async (
      input: PullRequestUpdateBranchInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const response = await github.rest.request<GitHubApiRecord>({
        method: "POST",
        path: `${pullRequestPath(input)}/update-branch`,
        body: input.expected_head_sha === undefined
          ? {}
          : { expected_head_sha: input.expected_head_sha },
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_pull_request_revert",
    domain: "pull-request",
    action: "revert",
    description: "Create a new pull request that reverts the changes from a merged pull request.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        pullRequestNumber: integerProperty("Merged pull request number."),
        title: stringProperty("Optional revert pull request title."),
        body: stringProperty("Optional revert pull request description.", 0),
        draft: { type: "boolean", description: "Create the revert pull request as a draft." },
      },
      ["owner", "repo", "pullRequestNumber"],
    ),
    execute: async (
      input: PullRequestRevertInput,
      { github, signal },
    ): Promise<GitHubPullRequest> => {
      const current = await github.rest.request<{ node_id?: string }>({
        path: pullRequestPath(input),
        signal,
      });
      const nodeId = current.data?.node_id;
      if (typeof nodeId !== "string" || nodeId === "") {
        throw new GitHubPullRequestGraphQLExecutionError(current.data ?? null, [{
          message: "GitHub did not return the pull request node ID required for revert",
        }]);
      }
      const result = await github.graphql.request<{
        revertPullRequest?: { revertPullRequest?: GitHubPullRequest | null } | null;
      }>({
        query: `mutation RevertPullRequest(
          $pullRequestId: ID!,
          $title: String,
          $body: String,
          $draft: Boolean
        ) {
          revertPullRequest(input: {
            pullRequestId: $pullRequestId,
            title: $title,
            body: $body,
            draft: $draft
          }) {
            revertPullRequest {
              id
              number
              title
              state
              html_url
              draft
              head { ref sha }
              base { ref sha }
            }
          }
        }`,
        operationName: "RevertPullRequest",
        variables: {
          pullRequestId: nodeId,
          ...(input.title === undefined ? {} : { title: input.title }),
          ...(input.body === undefined ? {} : { body: input.body }),
          ...(input.draft === undefined ? {} : { draft: input.draft }),
        },
        signal,
      });
      if (
        result.errors.length > 0 ||
        result.data?.revertPullRequest?.revertPullRequest == null
      ) {
        throw new GitHubPullRequestGraphQLExecutionError(
          result.data,
          result.errors.length > 0
            ? result.errors
            : [{ message: "GitHub did not return the revert pull request" }],
        );
      }
      return result.data.revertPullRequest.revertPullRequest;
    },
  },
  {
    name: "github_pull_request_enable_auto_merge",
    domain: "pull-request",
    action: "enable-auto-merge",
    description: "Enable GitHub auto-merge for a pull request after required checks and reviews pass.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        pullRequestNumber: integerProperty("Pull request number."),
        mergeMethod: { type: "string", enum: ["MERGE", "SQUASH", "REBASE"] },
        expectedHeadSha: stringProperty("Optional expected head commit SHA."),
        commitHeadline: stringProperty("Optional merge commit headline.", 0),
        commitBody: stringProperty("Optional merge commit body.", 0),
        includeStack: { type: "boolean", description: "Enable auto-merge for the whole eligible stack." },
        authorEmail: stringProperty("Optional email address for the merge commit."),
      },
      ["owner", "repo", "pullRequestNumber"],
    ),
    execute: async (
      input: PullRequestAutoMergeInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const current = await github.rest.request<{ node_id?: string }>({
        path: pullRequestPath(input),
        signal,
      });
      const nodeId = current.data?.node_id;
      if (typeof nodeId !== "string" || nodeId === "") {
        throw new GitHubPullRequestGraphQLExecutionError(current.data ?? null, [{
          message: "GitHub did not return the pull request node ID required for auto-merge",
        }]);
      }
      const result = await github.graphql.request<GitHubApiRecord>({
        query: `mutation EnablePullRequestAutoMerge(
          $pullRequestId: ID!,
          $mergeMethod: PullRequestMergeMethod,
          $expectedHeadOid: GitObjectID,
          $commitHeadline: String,
          $commitBody: String,
          $includeStack: Boolean,
          $authorEmail: String
        ) {
          enablePullRequestAutoMerge(input: {
            pullRequestId: $pullRequestId,
            mergeMethod: $mergeMethod,
            expectedHeadOid: $expectedHeadOid,
            commitHeadline: $commitHeadline,
            commitBody: $commitBody,
            includeStack: $includeStack,
            authorEmail: $authorEmail
          }) {
            pullRequest {
              id
              autoMergeRequest { mergeMethod enabledAt }
            }
          }
        }`,
        operationName: "EnablePullRequestAutoMerge",
        variables: {
          pullRequestId: nodeId,
          ...(input.mergeMethod === undefined ? {} : { mergeMethod: input.mergeMethod }),
          ...(input.expectedHeadSha === undefined ? {} : { expectedHeadOid: input.expectedHeadSha }),
          ...(input.commitHeadline === undefined ? {} : { commitHeadline: input.commitHeadline }),
          ...(input.commitBody === undefined ? {} : { commitBody: input.commitBody }),
          ...(input.includeStack === undefined ? {} : { includeStack: input.includeStack }),
          ...(input.authorEmail === undefined ? {} : { authorEmail: input.authorEmail }),
        },
        signal,
      });
      if (result.errors.length > 0 || result.data === null) {
        throw new GitHubPullRequestGraphQLExecutionError(
          result.data,
          result.errors.length > 0
            ? result.errors
            : [{ message: "GitHub did not confirm enabling pull request auto-merge" }],
        );
      }
      return result.data as GitHubApiRecord;
    },
  },
  {
    name: "github_pull_request_disable_auto_merge",
    domain: "pull-request",
    action: "disable-auto-merge",
    description: "Disable GitHub auto-merge for a pull request.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        pullRequestNumber: integerProperty("Pull request number."),
        includeStack: { type: "boolean", description: "Also disable auto-merge for the associated stack." },
      },
      ["owner", "repo", "pullRequestNumber"],
    ),
    execute: async (
      input: PullRequestAutoMergeToggleInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const current = await github.rest.request<{ node_id?: string }>({
        path: pullRequestPath(input),
        signal,
      });
      const nodeId = current.data?.node_id;
      if (typeof nodeId !== "string" || nodeId === "") {
        throw new GitHubPullRequestGraphQLExecutionError(current.data ?? null, [{
          message: "GitHub did not return the pull request node ID required to disable auto-merge",
        }]);
      }
      const result = await github.graphql.request<GitHubApiRecord>({
        query: `mutation DisablePullRequestAutoMerge(
          $pullRequestId: ID!,
          $includeStack: Boolean
        ) {
          disablePullRequestAutoMerge(input: {
            pullRequestId: $pullRequestId,
            includeStack: $includeStack
          }) {
            pullRequest { id autoMergeRequest { mergeMethod } }
          }
        }`,
        operationName: "DisablePullRequestAutoMerge",
        variables: {
          pullRequestId: nodeId,
          ...(input.includeStack === undefined ? {} : { includeStack: input.includeStack }),
        },
        signal,
      });
      if (result.errors.length > 0 || result.data === null) {
        throw new GitHubPullRequestGraphQLExecutionError(
          result.data,
          result.errors.length > 0
            ? result.errors
            : [{ message: "GitHub did not confirm disabling pull request auto-merge" }],
        );
      }
      return result.data as GitHubApiRecord;
    },
  },
  {
    name: "github_pull_request_list_check_runs",
    domain: "pull-request",
    action: "list-check-runs",
    description: "List check runs associated with the current head commit of a pull request.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        pullRequestNumber: integerProperty("Pull request number."),
        check_name: stringProperty("Optional check run name."),
        status: { type: "string", enum: ["queued", "in_progress", "completed"] },
        filter: { type: "string", enum: ["latest", "all"] },
        per_page: { type: "integer" as const, minimum: 1, maximum: 100, description: "Number of check runs per page (1–100)." },
        page: integerProperty("Page number.", 1),
      },
      ["owner", "repo", "pullRequestNumber"],
    ),
    execute: async (
      input: PullRequestCheckRunsInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const pullRequest = await github.rest.request<{ head?: { sha?: string } }>({
        path: pullRequestPath(input),
        signal,
      });
      const headSha = pullRequest.data?.head?.sha;
      if (typeof headSha !== "string" || headSha === "") {
        throw new GitHubPullRequestGraphQLExecutionError(pullRequest.data ?? null, [{
          message: "GitHub did not return the pull request head SHA required to list check runs",
        }]);
      }
      const response = await github.rest.request<GitHubApiRecord>({
        path: `${repositoryPath(input)}/commits/${encodeURIComponent(headSha)}/check-runs`,
        query: {
          ...(input.check_name === undefined ? {} : { check_name: input.check_name }),
          ...(input.status === undefined ? {} : { status: input.status }),
          ...(input.filter === undefined ? {} : { filter: input.filter }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_pull_request_get_commit_status",
    domain: "pull-request",
    action: "get-commit-status",
    description: "Get the combined commit status for the current head commit of a pull request.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        pullRequestNumber: integerProperty("Pull request number."),
      },
      ["owner", "repo", "pullRequestNumber"],
    ),
    execute: async (
      input: PullRequestChecksInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const pullRequest = await github.rest.request<{ head?: { sha?: string } }>({
        path: pullRequestPath(input),
        signal,
      });
      const headSha = pullRequest.data?.head?.sha;
      if (typeof headSha !== "string" || headSha === "") {
        throw new GitHubPullRequestGraphQLExecutionError(pullRequest.data ?? null, [{
          message: "GitHub did not return the pull request head SHA required to read commit status",
        }]);
      }
      const response = await github.rest.request<GitHubApiRecord>({
        path: `${repositoryPath(input)}/commits/${encodeURIComponent(headSha)}/status`,
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
  {
    name: "github_pull_request_get_merge_metadata",
    domain: "pull-request",
    action: "get-merge-metadata",
    description: "Get GraphQL mergeability, merge-state, review-decision, merge commit, and auto-merge metadata for a pull request.",
    access: "read",
    inputSchema: pullRequestIdentitySchema,
    execute: async (
      input: PullRequestIdentity,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const result = await github.graphql.request<{
        repository?: {
          pullRequest?: GitHubApiRecord | null;
        } | null;
      }>({
        query: `query PullRequestMergeMetadata(
          $owner: String!,
          $repo: String!,
          $number: Int!
        ) {
          repository(owner: $owner, name: $repo) {
            pullRequest(number: $number) {
              id
              number
              isDraft
              merged
              mergedAt
              mergedBy { login }
              mergeable
              mergeStateStatus
              reviewDecision
              mergeCommit { oid url }
              autoMergeRequest { mergeMethod enabledAt }
            }
          }
        }`,
        operationName: "PullRequestMergeMetadata",
        variables: {
          owner: input.owner,
          repo: input.repo,
          number: input.pullRequestNumber,
        },
        signal,
      });
      if (
        result.errors.length > 0 ||
        result.data?.repository?.pullRequest == null
      ) {
        throw new GitHubPullRequestGraphQLExecutionError(
          result.data,
          result.errors.length > 0
            ? result.errors
            : [{ message: "GitHub did not return the requested pull request merge metadata" }],
        );
      }
      return result.data.repository.pullRequest;
    },
  },
  {
    name: "github_pull_request_list_status_check_rollup_contexts",
    domain: "pull-request",
    action: "list-status-check-rollup-contexts",
    description: "List every check run and commit status context in the pull request status rollup using bounded GraphQL cursor pagination.",
    access: "read",
    inputSchema: pullRequestIdentitySchema,
    execute: async (
      input: PullRequestIdentity,
      { github, signal },
    ): Promise<readonly GitHubApiRecord[]> => {
      const result = await github.graphql.paginate<
        PullRequestStatusRollupPage,
        GitHubApiRecord
      >(
        {
          query: `query PullRequestStatusCheckRollup(
            $owner: String!,
            $repo: String!,
            $number: Int!,
            $after: String
          ) {
            repository(owner: $owner, name: $repo) {
              pullRequest(number: $number) {
                statusCheckRollup {
                  state
                  contexts(first: 100, after: $after) {
                    nodes {
                      __typename
                      ... on CheckRun {
                        id
                        name
                        status
                        conclusion
                        detailsUrl
                      }
                      ... on StatusContext {
                        id
                        context
                        state
                        targetUrl
                      }
                    }
                    pageInfo { endCursor hasNextPage }
                  }
                }
              }
            }
          }`,
          operationName: "PullRequestStatusCheckRollup",
          variables: {
            owner: input.owner,
            repo: input.repo,
            number: input.pullRequestNumber,
            after: null,
          },
          signal,
        },
        {
          maxPages: 20,
          maxItems: 2_000,
          getItems: data => {
            const pullRequest = data.repository?.pullRequest;
            if (pullRequest === null || pullRequest === undefined) {
              throw new GitHubPullRequestGraphQLExecutionError(null, [{
                message: "GitHub did not return the requested pull request",
              }]);
            }
            return pullRequest.statusCheckRollup?.contexts.nodes ?? [];
          },
          getPageInfo: data => {
            const pullRequest = data.repository?.pullRequest;
            if (pullRequest === null || pullRequest === undefined) {
              throw new GitHubPullRequestGraphQLExecutionError(null, [{
                message: "GitHub did not return the requested pull request",
              }]);
            }
            return pullRequest.statusCheckRollup?.contexts.pageInfo ?? {
              endCursor: null,
              hasNextPage: false,
            };
          },
          withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
        },
      );
      return result.items;
    },
  },
  {
    name: "github_pull_request_list_check_suites",
    domain: "pull-request",
    action: "list-check-suites",
    description: "List check suites associated with the current pull request head commit.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        pullRequestNumber: integerProperty("Pull request number."),
        app_id: integerProperty("Filter check suites for an app ID."),
        check_name: stringProperty("Filter check suites by check name."),
        ...paginationProperties,
      },
      ["owner", "repo", "pullRequestNumber"],
    ),
    execute: async (
      input: PullRequestCheckSuitesInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      const pullRequest = await github.rest.request<{ head?: { sha?: string } }>({
        path: pullRequestPath(input),
        signal,
      });
      const headSha = pullRequest.data?.head?.sha;
      if (typeof headSha !== "string" || headSha === "") {
        throw new GitHubPullRequestGraphQLExecutionError(pullRequest.data ?? null, [{
          message: "GitHub did not return the pull request head SHA required to list check suites",
        }]);
      }
      const response = await github.rest.request<GitHubApiRecord>({
        path: `${repositoryPath(input)}/commits/${encodeURIComponent(headSha)}/check-suites`,
        query: {
          ...(input.app_id === undefined ? {} : { app_id: input.app_id }),
          ...(input.check_name === undefined ? {} : { check_name: input.check_name }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data as GitHubApiRecord;
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerPullRequestOperations(
  registry: GitHubOperationRegistry,
): GitHubPullRequestsApi {
  registry.registerMany(pullRequestOperations);

  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    get: (input, signal) =>
      invoke("github_pull_request_get", input, signal),
    list: (input, signal) =>
      invoke("github_pull_request_list", input, signal),
    create: (input, signal) =>
      invoke("github_pull_request_create", input, signal),
    update: (input, signal) =>
      invoke("github_pull_request_update", input, signal),
    close: (input, signal) =>
      invoke("github_pull_request_close", input, signal),
    reopen: (input, signal) =>
      invoke("github_pull_request_reopen", input, signal),
    merge: (input, signal) =>
      invoke("github_pull_request_merge", input, signal),
    listFiles: (input, signal) =>
      invoke("github_pull_request_list_files", input, signal),
    listCommits: (input, signal) =>
      invoke("github_pull_request_list_commits", input, signal),
    getDiff: (input, signal) =>
      invoke("github_pull_request_get_diff", input, signal),
    getPatch: (input, signal) =>
      invoke("github_pull_request_get_patch", input, signal),
    listReviews: (input, signal) =>
      invoke("github_pull_request_list_reviews", input, signal),
    createReview: (input, signal) =>
      invoke("github_pull_request_create_review", input, signal),
    requestReviewers: (input, signal) =>
      invoke("github_pull_request_request_reviewers", input, signal),
    removeReviewers: (input, signal) =>
      invoke("github_pull_request_remove_reviewers", input, signal),
    markReadyForReview: (input, signal) =>
      invoke("github_pull_request_mark_ready", input, signal),
    convertToDraft: (input, signal) =>
      invoke("github_pull_request_convert_to_draft", input, signal),
    updateBranch: (input, signal) =>
      invoke("github_pull_request_update_branch", input, signal),
    revert: (input, signal) =>
      invoke("github_pull_request_revert", input, signal),
    enableAutoMerge: (input, signal) =>
      invoke("github_pull_request_enable_auto_merge", input, signal),
    disableAutoMerge: (input, signal) =>
      invoke("github_pull_request_disable_auto_merge", input, signal),
    listCheckRuns: (input, signal) =>
      invoke("github_pull_request_list_check_runs", input, signal),
    getCommitStatus: (input, signal) =>
      invoke("github_pull_request_get_commit_status", input, signal),
    getMergeMetadata: (input, signal) =>
      invoke("github_pull_request_get_merge_metadata", input, signal),
    listStatusCheckRollupContexts: (input, signal) =>
      invoke("github_pull_request_list_status_check_rollup_contexts", input, signal),
    listCheckSuites: (input, signal) =>
      invoke("github_pull_request_list_check_suites", input, signal),
  };
}
