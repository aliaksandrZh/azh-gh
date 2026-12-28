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
