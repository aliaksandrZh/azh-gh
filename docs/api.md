# Public API reference

## GitHub issues

```ts
import { createGitHubClient } from "@aliaksandrzh/azh-gh";

const github = createGitHubClient({
  tokenProvider: ({ api, host, signal }) =>
    tokenService.getToken({ api, host, signal }),
});

const issue = await github.issues.get({
  owner: "octo-org",
  repo: "octo-repo",
  issueNumber: 42,
});

const openIssues = await github.issues.list({
  owner: "octo-org",
  repo: "octo-repo",
  state: "open",
  per_page: 100,
});

const created = await github.issues.create({
  owner: "octo-org",
  repo: "octo-repo",
  title: "Track the migration",
});

await github.issues.addLabels({
  owner: "octo-org",
  repo: "octo-repo",
  issueNumber: created.number,
  labels: ["migration"],
});

await github.issues.addBlockedBy({
  owner: "octo-org",
  repo: "octo-repo",
  issueNumber: created.number,
  issue_id: 123456,
});
```

The `github.issues` namespace is backed by the same REST client, GraphQL client, and operation registry returned by `createGitHubClient`. Every method accepts an optional final `AbortSignal`.

The namespace includes issue CRUD and state transitions; conversation comments; label listing/addition/removal/replacement and assignable-user discovery; locking; reactions; transfer and pinning; issue milestone references; parent/sub-issue lookup and management; blocking relationships; and issue-type discovery and assignment.

GitHub's repository issues endpoint also returns pull requests. `github.issues.list()` returns `GitHubIssueListItem[]`: ordinary issues have no `pull_request` property, while `GitHubPullRequestIssue` requires it. This keeps the distinction in the public TypeScript contract.

The operation registry exposes the same methods as `github_issue_*` operations. Use `github.operations.list()` to inspect descriptors and `github.operations.invoke(name, input, signal)` to invoke them through the canonical registry. Access metadata distinguishes reads, writes, and destructive operations. Caller authorization remains the consumer's responsibility.

Issue deletion and issue-type assignment use GitHub GraphQL mutations where the REST API does not provide the required operation. No operation creates or manages credentials; the consumer supplies a token or token provider.


Milestone resource CRUD and label resource CRUD belong to their dedicated namespaces; issue creation and updates can reference milestone numbers, while issue label methods apply labels to an issue.

## GitHub pull requests

The `github.pullRequests` namespace provides typed operations backed by the same REST client, GraphQL client, and canonical operation registry.

```ts
const pullRequest = await github.pullRequests.get({
  owner: "octo-org",
  repo: "octo-repo",
  pullRequestNumber: 42,
});

const files = await github.pullRequests.listFiles({
  owner: "octo-org",
  repo: "octo-repo",
  pullRequestNumber: 42,
});

const diff = await github.pullRequests.getDiff({
  owner: "octo-org",
  repo: "octo-repo",
  pullRequestNumber: 42,
});

const patch = await github.pullRequests.getPatch({
  owner: "octo-org",
  repo: "octo-repo",
  pullRequestNumber: 42,
});

await github.pullRequests.requestReviewers({
  owner: "octo-org",
  repo: "octo-repo",
  pullRequestNumber: 42,
  reviewers: ["octocat"],
});
```

The namespace covers pull request lifecycle and merge, files/commits/diff/patch, review listing and submission, requested reviewers, draft/ready transitions, branch updates, revert, auto-merge, and head-commit check runs/status. Collection methods use bounded REST pagination; status rollup contexts use bounded GraphQL cursor pagination. Methods accept an optional final `AbortSignal`.

Inline review threads, inline review comments/reactions, and review-thread resolution belong to the separate `reviews` domain. Pull request review submission here is limited to the overall review event and summary body.

Every method is also registered as a `github_pull_request_*` operation. The registry metadata identifies read, write, and destructive actions; caller authorization remains the consumer's responsibility. The package does not create credentials or perform live API requests in its unit tests.


## GitHub repositories

The `github.repositories` namespace exposes typed repository, branch, ref, contents, topic, collaborator, deploy-key, autolink, language, contributor, and repository-security operations through the same configured REST client and canonical operation registry.

```ts
const repository = await github.repositories.get({
  owner: "octo-org",
  repo: "octo-repo",
});

const branches = await github.repositories.listBranches({
  owner: "octo-org",
  repo: "octo-repo",
  protected: true,
});

const comparison = await github.repositories.compare({
  owner: "octo-org",
  repo: "octo-repo",
  base: "main",
  head: "feature/my-change",
});

const content = await github.repositories.getContent({
  owner: "octo-org",
  repo: "octo-repo",
  path: "docs/guide.md",
  ref: "main",
});

await github.repositories.createOrUpdateFile({
  owner: "octo-org",
  repo: "octo-repo",
  path: "docs/generated.md",
  content: "# Generated documentation",
  message: "Add generated documentation",
});

const protection = await github.repositories.getBranchProtection({
  owner: "octo-org",
  repo: "octo-repo",
  branch: "main",
});
```

The namespace includes repository lookup/list/create/update/delete/fork; rename, archive/unarchive, and fork synchronization; branch lookup/list/creation; commit lookup/list and comparison; Git ref create/update/delete; file and directory contents; repository topics; collaborator, deploy-key, and autolink management; languages and contributors; branch protection; vulnerability-alert state; and Dependabot security-fix state.

Repository collection methods follow GitHub `Link` pagination with a bounded traversal of at most 10 pages and 1,000 items. Repository search preserves GitHub's search-result envelope and accepts explicit `page` and `per_page` values. Methods accept an optional final `AbortSignal`.

Every method is registered as a `github_repository_*` operation and can be invoked through `github.operations`. Access metadata distinguishes reads, writes, and destructive operations; caller authorization remains the consumer's responsibility. Repository rulesets remain in the separate Rulesets domain. Dependabot alert records and broader repository/organization security configuration remain in their follow-up coverage issues.


## GitHub reviews

The `github.reviews` namespace provides inline review comments, review dismissal, review threads, and comment reactions. Overall review listing/submission and reviewer-request management remain in `github.pullRequests`.

```ts
const pullRequest = {
  owner: "octo-org",
  repo: "octo-repo",
  pullRequestNumber: 42,
};

const inlineComments = await github.reviews.listPullRequestComments(pullRequest);

const comment = await github.reviews.createInlineComment({
  ...pullRequest,
  body: "Please rename this variable",
  path: "src/index.ts",
  commit_id: "head-sha",
  line: 12,
  side: "RIGHT",
});

await github.reviews.replyToComment({
  ...pullRequest,
  commentId: comment.id,
  body: "I will address this in the next commit.",
});

const threads = await github.reviews.listThreads(pullRequest);
const threadComments = threads[0]
  ? await github.reviews.listThreadComments({ threadId: threads[0].id })
  : [];

if (threads[0] && !threads[0].isResolved) {
  await github.reviews.resolveThread({ threadId: threads[0].id });
}

await github.reviews.addCommentReaction({
  owner: "octo-org",
  repo: "octo-repo",
  commentId: comment.id,
  content: "rocket",
});

await github.reviews.dismissReview({
  reviewNodeId: "PRR_kwDOExample",
  message: "Superseded by a newer review.",
});
```

Inline review comment listing and comment-reaction listing follow REST Link pagination with bounded traversal. Review threads and nested thread comments use bounded GraphQL cursor pagination. The namespace also supports editing and deleting inline comments, deleting reactions, and unresolving threads. Every method accepts an optional final `AbortSignal`.

Each method is registered as a `github_review_*` operation. Access metadata distinguishes reads, writes, and destructive operations; caller authorization remains the consumer's responsibility. The package does not create credentials or perform live API requests in its unit tests.
