import { GitHubGraphQLExecutionError } from "../../client/github-errors.ts";
import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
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
} from "../github-domain-types.ts";

type PullRequestIdentity = {
  readonly owner: string;
  readonly repo: string;
  readonly pullRequestNumber: number;
};

type PullRequestListInput = {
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

type PullRequestCreateInput = {
  readonly owner: string;
  readonly repo: string;
  readonly title: string;
  readonly head: string;
  readonly base: string;
  readonly body?: string;
  readonly draft?: boolean;
  readonly maintainer_can_modify?: boolean;
};

type PullRequestUpdateInput = PullRequestIdentity & {
  readonly title?: string;
  readonly body?: string;
  readonly state?: "open" | "closed";
  readonly base?: string;
  readonly maintainer_can_modify?: boolean;
};

type PullRequestMergeInput = PullRequestIdentity & {
  readonly merge_method?: "merge" | "squash" | "rebase";
  readonly commit_title?: string;
  readonly commit_message?: string;
  readonly sha?: string;
};

type PullRequestReviewInput = PullRequestIdentity & {
  readonly body?: string;
  readonly event: "APPROVE" | "REQUEST_CHANGES" | "COMMENT";
  readonly commit_id?: string;
  readonly comments?: readonly GitHubApiRecord[];
};

type PullRequestReviewersInput = PullRequestIdentity & {
  readonly reviewers?: readonly string[];
  readonly team_reviewers?: readonly string[];
};

type PullRequestUpdateBranchInput = PullRequestIdentity & {
  readonly expected_head_sha?: string;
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
  listReviews(input: PullRequestIdentity, signal?: AbortSignal): Promise<readonly GitHubPullRequestReview[]>;
  createReview(input: PullRequestReviewInput, signal?: AbortSignal): Promise<GitHubPullRequestReview>;
  requestReviewers(input: PullRequestReviewersInput, signal?: AbortSignal): Promise<GitHubPullRequest>;
  removeReviewers(input: PullRequestReviewersInput, signal?: AbortSignal): Promise<void>;
  markReadyForReview(input: PullRequestIdentity, signal?: AbortSignal): Promise<GitHubPullRequest>;
  convertToDraft(input: PullRequestIdentity, signal?: AbortSignal): Promise<GitHubPullRequest>;
  updateBranch(input: PullRequestUpdateBranchInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
}

const pullRequestIdentitySchema = objectInput(
  {
    ...ownerRepoProperties,
    pullRequestNumber: integerProperty("Pull request number."),
  },
  ["owner", "repo", "pullRequestNumber"],
);

const paginationProperties = {
  per_page: integerProperty("Number of items per page.", 1),
  page: integerProperty("Page number.", 1),
};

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
      const response = await github.rest.request<readonly GitHubPullRequest[]>({
        path: `${repositoryPath(input)}/pulls`,
        query,
        signal,
      });
      return response.data ?? [];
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
      const response = await github.rest.request<readonly GitHubPullRequestFile[]>({
        path: `${pullRequestPath(input)}/files`,
        signal,
      });
      return response.data ?? [];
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
      const response = await github.rest.request<readonly GitHubApiRecord[]>({
        path: `${pullRequestPath(input)}/commits`,
        signal,
      });
      return response.data ?? [];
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
      const response = await github.rest.request<readonly GitHubPullRequestReview[]>({
        path: `${pullRequestPath(input)}/reviews`,
        signal,
      });
      return response.data ?? [];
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
        comments: {
          type: "array",
          description: "Optional inline review comments.",
          items: { type: "object" },
        },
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
        throw new GitHubGraphQLExecutionError(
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
        throw new GitHubGraphQLExecutionError(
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
  };
}
