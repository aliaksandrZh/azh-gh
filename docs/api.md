# Public API contracts

This page records the stable public client and core types. The REST, GraphQL, and composed client factories are implemented. Domain namespaces and HTTP/MCP factories are added in later work packages.

## Client configuration

`createGitHubClient` accepts `GitHubClientOptions` and creates one client with REST and GraphQL surfaces bound to the same host and credential provider.

```ts
import { createGitHubClient } from "@aliaksandrzh/azh-gh";

const github = createGitHubClient({
  tokenProvider: async ({ api, host, signal }) =>
    consumerCredentialProvider.getToken({ api, host, signal }),
});

const repository = await github.rest.request({
  path: "/repos/octo-org/octo-repo",
});

const viewer = await github.graphql.request({
  query: "query { viewer { login } }",
});
```

The client factory accepts `GitHubClientOptions`. Exactly one credential source is required:

- `token`: a static string supplied by the consumer;
- `tokenProvider`: a synchronous or asynchronous function called for each upstream request.

The two options are mutually exclusive. The provider receives `api` (`rest` or `graphql`), the request host, and the optional abort signal. It does not receive arbitrary request headers or an arbitrary upstream URL.

`endpoints` may be omitted for GitHub.com. GitHub Enterprise consumers supply all three URLs: `restBaseUrl`, `graphqlUrl`, and `webBaseUrl`. The client represents one configured host; consumers create multiple clients when they need separate hosts or credentials.

The consumer may supply:

- `apiVersion` and `userAgent`;
- `fetch` for custom networking or deterministic tests;
- `timeoutMs`;
- `retry` options or `false` to disable retries.

Defaults and validation behavior are implemented and tested with the transport in WP-2.

## REST contract

`GitHubRestClient` exposes:

- `request<TData>(request)` for JSON API responses;
- `requestRaw(request)` for an unconsumed Fetch `Response`, which the caller must consume or cancel;
- `download(request)` for binary or archive resources that may redirect to a signed external URL;
- `paginate<TPage, TItem>(request, options)` for bounded REST Link-header pagination.

`requestRaw` preserves non-JSON and binary response bodies and returns the upstream Fetch `Response` without consuming it. The caller must consume or cancel that body. `download` follows a bounded redirect chain manually: redirects within the configured REST API base path may use the consumer credential, while external redirects must use HTTPS and never receive GitHub credentials or caller-supplied headers. The final response body remains owned by the caller. Request bodies may be JSON objects/arrays or supported Fetch `BodyInit` values, including streams.

REST paths are API-relative paths, never arbitrary absolute URLs. Query parameters, request headers, body, and cancellation are explicit. The implementation is responsible for preventing caller-supplied headers from overriding authentication or host configuration.

A typed response includes `data`, HTTP status, response headers, request ID, and parsed rate-limit metadata.

## GraphQL contract

`GitHubGraphQLClient` exposes:

- `request<TData>(request)` with query, variables, operation name, per-request feature headers, and signal;
- `paginate<TData, TItem>(request, options)` with explicit `getItems`, `getPageInfo`, and `withCursor` callbacks plus optional page/item bounds.

GraphQL responses preserve partial data and normalized error details (message, locations, path, and extensions) when GitHub returns both. An HTTP-level failure is surfaced as a typed GitHub API error. Automatic retries apply only to read-only query operations; mutations and ambiguous documents are never replayed. Cursor pagination preserves errors from all pages. When pagination cannot continue because GitHub returned errors without data, `GitHubGraphQLExecutionError` exposes the partial result accumulated so far and the GraphQL errors.

## Common types

- `GitHubRateLimit`: limit, remaining, used, reset time, resource, and retry-after metadata.
- `GitHubPaginationResult<T>`: returned items, page count, whether more data exists, whether a configured bound truncated the result, and the next URL/cursor where applicable. When `truncated` is true because `maxItems` cuts a page in the middle, there is no resumable next-page URL for the omitted items from that same page; repeat the request with a larger `maxItems` to retrieve a complete result.
- `GitHubRetryOptions`: bounded retry count, initial/max delay, and retryable status codes. Implementations must not replay mutations by default.
- `GitHubClient`: one client exposing the REST and GraphQL clients and normalized configured endpoints.

## Domain namespace convention

Typed domain operations use plural namespaces on `GitHubClient`: `repositories`, `issues`, `pullRequests`, `reviews`, `comments`, `discussions`, `projects`, `actions`, `workflows`, `releases`, `gists`, `search`, `organizations`, `users`, `secrets`, `variables`, `keys`, `rulesets`, `codespaces`, and other remote API domains from the coverage inventory. A namespace is exported only when its operation implementation is added; no empty placeholder namespaces are exposed.

## Current implementation state

The composed client factory, REST transport, GraphQL transport, credential injection, pagination, rate-limit metadata, and normalized errors are implemented. Domain operation namespaces, HTTP handler, and MCP server factory are implemented in their respective work packages. See the [implementation progress table](../README.md#19-progress-tracking).


## Operation registry

Every typed operation is registered through `github.operations`. Operation descriptors are the source of truth for operation discovery, input validation, invocation, and later HTTP/MCP adapter registration.

```ts
github.operations.register({
  name: "github_issue_get",
  domain: "issue",
  action: "get",
  description: "Get an issue by repository and issue number.",
  access: "read",
  inputSchema: {
    type: "object",
    properties: {
      owner: { type: "string", minLength: 1 },
      repo: { type: "string", minLength: 1 },
      issueNumber: { type: "integer", minimum: 1 },
    },
    required: ["owner", "repo", "issueNumber"],
    additionalProperties: false,
  },
  execute: async ({ owner, repo, issueNumber }, { github, signal }) => {
    const response = await github.rest.request({
      path: `/repos/${owner}/${repo}/issues/${issueNumber}`,
      signal,
    });
    return response.data;
  },
});

const operations = github.operations.list();
const issueOperation = github.operations.get("github_issue_get");
const issue = await github.operations.invoke("github_issue_get", {
  owner: "octo-org",
  repo: "octo-repo",
  issueNumber: 123,
});
```

The example shows the registry contract. Built-in domain operations are added incrementally and registered by the package; consumers can register additional operations where required. Operation names must start with `github_`, input schemas must describe an object, and access is classified as `read`, `write`, or `destructive`. Descriptor metadata is immutable and does not expose executable function references.

`GitHubOperationInputError` includes the validation issues; `GitHubOperationNotFoundError` identifies an unknown operation.


## Built-in domain namespaces

The current client registers built-in repository, issue, pull request, and review operations when `createGitHubClient` is called. Each method delegates to the canonical operation registry; HTTP and MCP adapters will use the same descriptors.

```ts
const repository = await github.repositories.get({
  owner: "octo-org",
  repo: "octo-repo",
});

const issue = await github.issues.create({
  owner: "octo-org",
  repo: "octo-repo",
  title: "Investigate the failure",
  labels: ["bug"],
});

const pullRequest = await github.pullRequests.create({
  owner: "octo-org",
  repo: "octo-repo",
  title: "Fix the failure",
  head: "fix/failure",
  base: "main",
  draft: true,
});

const diff = await github.pullRequests.getDiff({
  owner: "octo-org",
  repo: "octo-repo",
  pullRequestNumber: pullRequest.number,
});

const threads = await github.reviews.listThreads({
  owner: "octo-org",
  repo: "octo-repo",
  pullRequestNumber: pullRequest.number,
});
```

See [coverage.md](coverage.md) for the current built-in operation inventory and remaining command-family work.


## Search and Actions

The client exposes `github.search` and `github.actions`. Search results preserve GitHub's `total_count` and `incomplete_results` metadata.

```ts
const prs = await github.search.pullRequests({
  query: "repo:octo-org/octo-repo is:open",
  per_page: 50,
});

const runs = await github.actions.listRuns({
  owner: "octo-org",
  repo: "octo-repo",
  branch: "main",
  status: "completed",
});

const jobs = await github.actions.listJobs({
  owner: "octo-org",
  repo: "octo-repo",
  runId: runs.workflow_runs[0]!.id,
});

const attempt = await github.actions.getRunAttempt({
  owner: "octo-org",
  repo: "octo-repo",
  runId: runs.workflow_runs[0]!.id,
  attemptNumber: 2,
});

const attemptJobs = await github.actions.listJobsForRunAttempt({
  owner: "octo-org",
  repo: "octo-repo",
  runId: attempt.id,
  attemptNumber: 2,
});

await github.actions.rerunJob({
  owner: "octo-org",
  repo: "octo-repo",
  jobId: attemptJobs.jobs[0]!.id,
  enable_debug_logging: true,
  enable_debugger: false,
});

await github.actions.rerun({
  owner: "octo-org",
  repo: "octo-repo",
  runId: attempt.id,
  enable_debug_logging: true,
});

const pendingDeployments = await github.actions.getPendingDeployments({
  owner: "octo-org",
  repo: "octo-repo",
  runId: attempt.id,
});

await github.actions.reviewPendingDeployments({
  owner: "octo-org",
  repo: "octo-repo",
  runId: attempt.id,
  environment_ids: pendingDeployments.map(item => Number((item.environment as { id: number }).id)),
  state: "approved",
  comment: "Deployment review passed.",
});
```

Actions run controls also include `downloadJobLogs`, `forceCancelRun`, `deleteRun`, `deleteRunLogs`, `approveRun` for eligible fork pull-request runs, `getRunApprovals`, and attempt-specific log downloads. Deletion and force cancellation are classified as destructive operations. Rerun methods accept optional debug-logging settings; individual job reruns also support GitHub's debugger flag.

Actions artifact, workflow-run, run-attempt, and individual job-log downloads return an unconsumed Fetch `Response` so the consumer can stream or save the body. The REST download path follows redirects manually, requires HTTPS, validates each redirect host against `downloadHosts`, and never forwards GitHub credentials or caller headers to external storage hosts.

By default, the download host allowlist contains GitHub's commonly used asset/storage hosts (GitHub asset hosts, Azure Blob storage and S3 storage suffixes). GitHub Enterprise consumers can set `downloadHosts` to an explicit list of exact hostnames or DNS suffixes (a suffix entry begins with a dot). Supplying this option replaces the defaults. Redirect chains are bounded to five hops. Only GET/HEAD download requests are accepted.


## Gists and Releases

```ts
const gist = await github.gists.create({
  description: "Agent notes",
  public: false,
  files: { "notes.md": { content: "# Notes" } },
});

await github.gists.update({
  gistId: gist.id,
  files: { "old.md": { content: null } },
});

const release = await github.releases.getLatest({
  owner: "octo-org",
  repo: "octo-repo",
});

const assets = await github.releases.listAssets({
  owner: "octo-org",
  repo: "octo-repo",
  releaseId: release.id,
});

const archive = await github.releases.downloadAsset({
  owner: "octo-org",
  repo: "octo-repo",
  releaseId: release.id,
  assetId: assets[0]!.id,
});

const uploaded = await github.releases.uploadAsset({
  owner: "octo-org",
  repo: "octo-repo",
  releaseId: release.id,
  name: "application.zip",
  content_type: "application/zip",
  label: "Linux application",
  content_base64: fileBytes.toString("base64"),
});
```

Release asset downloads return an unconsumed Fetch `Response`; use `arrayBuffer()`, `text()`, or stream `body` according to the asset type. Redirect handling uses the configured download host allowlist.

Asset upload accepts Base64-encoded binary contents and decodes them before sending the request with the caller-supplied MIME type. The upload host is not taken from the release response's `upload_url`: GitHub.com defaults to `https://uploads.github.com`, while GitHub Enterprise defaults to the configured REST endpoint. Enterprise consumers can set `endpoints.uploadBaseUrl` explicitly when their installation uses a separate upload hostname. The upload request sends the consumer token only to this configured endpoint.


## Discussions

The `github.discussions` namespace covers repository discussion categories, cursor-paginated discussion listing, get/create/update, cursor-paginated comments, comment creation/replies, accepted-answer transitions, and reactions.

```ts
const categories = await github.discussions.listCategories({
  owner: "octo-org",
  repo: "octo-repo",
});

const discussions = await github.discussions.list({
  owner: "octo-org",
  repo: "octo-repo",
  categoryId: categories[0]!.id,
});

const comment = await github.discussions.createComment({
  discussionId: discussions[0]!.id,
  body: "A useful detail.",
});

await github.discussions.markCommentAsAnswer({ commentId: comment.id });
```

Discussion creation accepts a category node ID; the client resolves the repository node ID before calling the GraphQL mutation.


## Projects V2

The `github.projects` namespace supports organization Projects V2, including project lifecycle, field/item listing, adding/removing/archiving items, field value updates, and draft issues.

```ts
const project = await github.projects.get({
  owner: "octo-org",
  number: 12,
});

const items = await github.projects.listItems({
  projectId: project.id,
});

const itemId = await github.projects.addItem({
  projectId: project.id,
  contentId: issue.node_id,
});

await github.projects.updateItemField({
  projectId: project.id,
  itemId,
  fieldId: statusField.id,
  value: { singleSelectOptionId: doneOption.id },
});
```

Project creation resolves the organization node ID before calling `createProjectV2`. Project/list-item/field connections use bounded cursor pagination. This namespace currently targets Projects V2; classic Projects and further organization/user project workflows remain in the coverage plan.


## MCP tools integration

`createGitHubMcpTools({ github })` returns the complete operation catalog and a `call(name, arguments, signal)` dispatcher. `registerGitHubMcpTools(registrar, { github })` can register the same tools through a small consumer-defined callback interface.

The package does not create or connect an MCP server. The consumer maps its chosen MCP SDK's `tools/list` request to `tools.list()` and `tools/call` request to `tools.call(name, arguments)`. See [mcp.md](mcp.md) for a complete integration example and output limits.


## Issue hierarchy and issue types

The `github.issues` namespace covers issue parent/sub-issue relationships, ordering, dependencies, and issue types in addition to issue lifecycle and comments.

```ts
const parent = await github.issues.getParentIssue({
  owner: "octo-org",
  repo: "octo-repo",
  issueNumber: 123,
});

const children = await github.issues.listSubIssues({
  owner: "octo-org",
  repo: "octo-repo",
  issueNumber: 123,
});

await github.issues.addSubIssue({
  owner: "octo-org",
  repo: "octo-repo",
  issueNumber: 123,
  sub_issue_id: child.id,
});

const blockedBy = await github.issues.listBlockedBy({
  owner: "octo-org",
  repo: "octo-repo",
  issueNumber: 123,
});

const issueTypes = await github.issues.listIssueTypesForRepository({
  owner: "octo-org",
  repo: "octo-repo",
});

await github.issues.setIssueType({
  owner: "octo-org",
  repo: "octo-repo",
  issueNumber: 123,
  issueTypeNodeId: issueTypes[0]!.node_id,
});

// Clear the issue type by passing null.
await github.issues.setIssueType({
  owner: "octo-org",
  repo: "octo-repo",
  issueNumber: 123,
  issueTypeNodeId: null,
});
```

Sub-issue and dependency endpoints use GitHub's numeric database IDs. Issue-type assignment uses GraphQL node IDs. Reprioritization requires exactly one of `after_id` or `before_id`.

## Pull request automation and checks

The `github.pullRequests` namespace supports revert PR creation, auto-merge controls, and check metadata on the current head commit.

```ts
await github.pullRequests.enableAutoMerge({
  owner: "octo-org",
  repo: "octo-repo",
  pullRequestNumber: 123,
  mergeMethod: "SQUASH",
  expectedHeadSha: pullRequest.head.sha,
});

const checkRuns = await github.pullRequests.listCheckRuns({
  owner: "octo-org",
  repo: "octo-repo",
  pullRequestNumber: 123,
});

const combinedStatus = await github.pullRequests.getCommitStatus({
  owner: "octo-org",
  repo: "octo-repo",
  pullRequestNumber: 123,
});
```

Check-run and combined-status methods first read the pull request head SHA, then query the check/status endpoint for that immutable commit. GraphQL auto-merge methods resolve the pull request node ID before calling the mutation.

## Review comments and reactions

`github.reviews.listThreadComments({ threadId })` returns the nested comments for a GraphQL review-thread node using bounded cursor pagination. Inline review-comment reactions are available through `listCommentReactions`, `addCommentReaction`, and `deleteCommentReaction`.


## Users and organizations

```ts
const authenticatedUser = await github.users.getCurrent();
const organization = await github.organizations.get({
  organization: "octo-org",
});
const teams = await github.organizations.listTeams({
  organization: organization.login,
});
const membership = await github.organizations.getTeamMembership({
  organization: organization.login,
  teamSlug: teams[0]!.slug,
  username: authenticatedUser.login,
});
```

Organization team membership writes require the corresponding GitHub organization permissions. The API response retains GitHub's membership state and role.


## SSH and GPG keys

The authenticated account's public keys are available through separate namespaces:

```ts
const sshKeys = await github.sshKeys.list();
const gpgKeys = await github.gpgKeys.list();

await github.sshKeys.add({
  title: "Workstation",
  key: "ssh-ed25519 AAAA...",
});

await github.gpgKeys.add({
  armoredPublicKey: "-----BEGIN PGP PUBLIC KEY BLOCK-----...",
});
```

The consumer supplies public-key text. This package does not generate private keys or read local key files.


## Actions variables

`github.variables` accepts a `scope` and target details for repository, organization, or environment variables.

```ts
const vars = await github.variables.list({
  scope: "environment",
  owner: "octo-org",
  repo: "octo-repo",
  environment: "production",
});

await github.variables.set({
  scope: "environment",
  owner: "octo-org",
  repo: "octo-repo",
  environment: "production",
  name: "DEPLOY_REGION",
  value: "eu-west",
});
```

The set operation checks whether the variable exists and then calls the appropriate create/update endpoint. Secrets are a separate namespace and require GitHub public-key encryption.


## Actions secrets

The `github.secrets` namespace supports listing, reading metadata, setting, and deleting repository, organization, and environment secrets. For write operations, the package retrieves the scope-specific public key and calls the consumer-provided `secretEncryptionProvider.seal(publicKey, plaintext, signal)`. The provider must implement GitHub's LibSodium sealed-box construction and return standard Base64 ciphertext. The package does not implement cryptography or store secret values.

Organization secrets support explicit visibility and selected-repository allowlists:

```ts
const selected = await github.secrets.listSelectedRepositories({
  scope: "organization",
  organization: "octo-org",
  secretName: "DEPLOY_TOKEN",
  per_page: 50,
});

await github.secrets.setSelectedRepositories({
  scope: "organization",
  organization: "octo-org",
  secretName: "DEPLOY_TOKEN",
  repositoryIds: [123, 456],
});

await github.secrets.addSelectedRepository({
  scope: "organization",
  organization: "octo-org",
  secretName: "DEPLOY_TOKEN",
  repositoryId: 789,
});

await github.secrets.removeSelectedRepository({
  scope: "organization",
  organization: "octo-org",
  secretName: "DEPLOY_TOKEN",
  repositoryId: 789,
});
```

## Webhooks

The `github.webhooks` namespace separates repository and organization webhook administration. Both scopes support list/create/get/update/delete, independent configuration reads and partial configuration updates, delivery listing and inspection, delivery redelivery, and ping. Repository scope also supports the dedicated push-test endpoint.

```ts
const repositoryHooks = await github.webhooks.repository.list({
  owner: "octo-org",
  repo: "octo-repo",
});

const repositoryHook = await github.webhooks.repository.create({
  owner: "octo-org",
  repo: "octo-repo",
  config: {
    url: "https://hooks.example.test/github",
    content_type: "json",
    secret: signingSecret,
  },
  events: ["push", "pull_request"],
});

await github.webhooks.repository.update({
  owner: "octo-org",
  repo: "octo-repo",
  hookId: repositoryHook.id,
  add_events: ["issues"],
});

const deliveries = await github.webhooks.repository.listDeliveries({
  owner: "octo-org",
  repo: "octo-repo",
  hookId: repositoryHook.id,
  per_page: 50,
  status: "failure",
});

await github.webhooks.repository.redeliverDelivery({
  owner: "octo-org",
  repo: "octo-repo",
  hookId: repositoryHook.id,
  deliveryId: deliveries[0]!.id,
});

await github.webhooks.repository.ping({
  owner: "octo-org",
  repo: "octo-repo",
  hookId: repositoryHook.id,
});

await github.webhooks.repository.testPush({
  owner: "octo-org",
  repo: "octo-repo",
  hookId: repositoryHook.id,
});
```

Organization hooks use the parallel `github.webhooks.organization` methods and an `organization` target property. Organization webhooks additionally accept basic-auth `username` and `password` configuration. The organization endpoints require organization-owner access; classic PATs need `admin:org_hook`, and fine-grained tokens need the organization Webhooks permission.

Webhook secrets and organization basic-auth passwords are only sent in write request bodies. GitHub masks stored secrets in configuration responses. Updating a whole webhook without including a previously configured signing secret removes that secret; pass the existing or a replacement secret when using `update`. Use `updateConfig` for a partial configuration change. Delivery pagination uses the cursor from the response Link header. Redelivery is limited by GitHub to deliveries from the previous three days.

The package only configures remote GitHub webhooks and inspects/redelivers their deliveries. It does not start an inbound webhook receiver or process HTTP POST payloads; the consumer owns the receiver, signature verification, retries, and event processing.

## Notifications

The `github.notifications` namespace exposes the authenticated user's notification inbox and thread subscriptions.

```ts
const inbox = await github.notifications.list({
  all: false,
  participating: true,
  per_page: 50,
});

const repositoryInbox = await github.notifications.listForRepository({
  owner: "octo-org",
  repo: "octo-repo",
  all: true,
});

const thread = await github.notifications.getThread({
  threadId: inbox[0]!.id,
});

await github.notifications.markThreadAsRead({ threadId: thread.id });
await github.notifications.markThreadAsDone({ threadId: thread.id });

const subscription = await github.notifications.getThreadSubscription({
  threadId: thread.id,
});

await github.notifications.setThreadSubscription({
  threadId: thread.id,
  ignored: true,
});

await github.notifications.markRepositoryAsRead({
  owner: "octo-org",
  repo: "octo-repo",
});
```

The namespace also supports marking all notifications as read and deleting a thread subscription. List filters include `all`, `is_done`, `participating`, `since`, and `before`. Notifications endpoints use GitHub's documented notification permissions; several write endpoints do not support fine-grained personal access tokens. The consumer supplies a token with the required permissions.

## Codespaces

The `github.codespaces` namespace covers documented remote REST operations. Creation can start from a repository ID, repository, or pull request. Shared creation options map to GitHub's REST payload fields (`ref`, `geo`, `location`, `machine`, `devcontainer_path`, `working_directory`, idle timeout, display name, retention period, and multi-repository permission opt-out).

```ts
const current = await github.codespaces.list({
  per_page: 50,
  repository_id: 123,
});

const codespaces = await github.codespaces.listForRepository({
  owner: "octo-org",
  repo: "octo-repo",
});

const created = await github.codespaces.createFromPullRequest({
  owner: "octo-org",
  repo: "octo-repo",
  pullNumber: 42,
  ref: "feature/branch",
  geo: "EuropeWest",
  machine: "standardLinux",
  idleTimeoutMinutes: 45,
  retentionPeriodMinutes: 1440,
});

await github.codespaces.stop({ codespaceName: created.name });
await github.codespaces.start({ codespaceName: created.name });

const machineTypes = await github.codespaces.listRepositoryMachines({
  owner: "octo-org",
  repo: "octo-repo",
  ref: "main",
});

const devcontainers = await github.codespaces.listDevcontainerConfigs({
  owner: "octo-org",
  repo: "octo-repo",
});

const exportStatus = await github.codespaces.export({
  codespaceName: created.name,
});
```

The client also exposes update/delete/get, machine types for an existing codespace, default creation attributes, devcontainer permission checks, export status, and publishing an unpublished codespace. Organization administration is available through `listForOrganization`, `listForOrganizationMember`, `setOrganizationAccess`, `addOrganizationAccessUsers`, `removeOrganizationAccessUsers`, `stopOrganizationMemberCodespace`, and `deleteOrganizationMemberCodespace`:

```ts
const billedCodespaces = await github.codespaces.listForOrganization({
  organization: "octo-org",
  per_page: 50,
});

await github.codespaces.setOrganizationAccess({
  organization: "octo-org",
  visibility: "selected_members",
  selectedUsernames: ["octocat", "hubot"],
});

await github.codespaces.addOrganizationAccessUsers({
  organization: "octo-org",
  usernames: ["new-member"],
});

const memberCodespaces = await github.codespaces.listForOrganizationMember({
  organization: "octo-org",
  username: "octocat",
});

await github.codespaces.stopOrganizationMemberCodespace({
  organization: "octo-org",
  username: "octocat",
  codespaceName: memberCodespaces.codespaces[0]!.name,
});
```

Organization management requires the documented organization Codespaces permissions; classic PATs need `admin:org`. Removal of user access and deletion of a member's codespace are classified as destructive operations. Delete is classified as destructive. These are remote API calls; the consumer remains responsible for authorization and any local orchestration.

SSH/session attachment, editor launch, and local port forwarding are not REST operations and are not implemented here. Codespace logs and remote port visibility/configuration remain explicit coverage gaps rather than implied functionality.

## Labels and milestones

```ts
const labels = await github.labels.list({
  owner: "octo-org",
  repo: "octo-repo",
});

await github.labels.create({
  owner: "octo-org",
  repo: "octo-repo",
  name: "needs-triage",
  color: "ededed",
  description: "Requires triage",
});

const milestone = await github.milestones.create({
  owner: "octo-org",
  repo: "octo-repo",
  title: "v2.0",
  due_on: "2027-01-01T00:00:00Z",
});

await github.milestones.update({
  owner: "octo-org",
  repo: "octo-repo",
  milestoneNumber: milestone.number,
  state: "closed",
});
```


## Repository protection and security settings

Repository administration includes branch protection and dependency security switches.

```ts
const branchProtection = await github.repositories.getBranchProtection({
  owner: "octo-org",
  repo: "octo-repo",
  branch: "main",
});

await github.repositories.updateBranchProtection({
  owner: "octo-org",
  repo: "octo-repo",
  branch: "main",
  protection: {
    required_status_checks: { strict: true, contexts: ["CI"] },
    enforce_admins: true,
    required_pull_request_reviews: { required_approving_review_count: 2 },
    restrictions: null,
  },
});

const alertsEnabled = await github.repositories.areVulnerabilityAlertsEnabled({
  owner: "octo-org",
  repo: "octo-repo",
});

const dependabotUpdatesEnabled =
  await github.repositories.areAutomatedSecurityFixesEnabled({
    owner: "octo-org",
    repo: "octo-repo",
  });
```

The check methods return `false` when GitHub reports HTTP 404 for a disabled feature; other API errors are propagated. Enable/disable methods use the corresponding repository PUT/DELETE endpoints. Branch-protection payload is passed through as supplied and validated as an object; GitHub remains the authority for its supported protection fields.

## Pull request merge and checks metadata

`github.pullRequests.getMergeMetadata` returns GraphQL mergeability, merge-state status, review decision, merge commit, merged actor/time, and auto-merge state. `listStatusCheckRollupContexts` follows the nested GraphQL cursor connection and returns both CheckRun and StatusContext nodes, bounded to 20 pages/2,000 contexts per call. `listCheckSuites` reads check suites for the current PR head SHA.


## Gist comments and file rename

The `github.gists` namespace supports listing, reading, creating, updating, and deleting gist comments.

```ts
const comments = await github.gists.listComments({
  gistId: gist.id,
  per_page: 50,
});

const comment = await github.gists.createComment({
  gistId: gist.id,
  body: "A useful note.",
});

await github.gists.updateComment({
  gistId: gist.id,
  commentId: comment.id,
  body: "An updated note.",
});

await github.gists.deleteComment({
  gistId: gist.id,
  commentId: comment.id,
});
```

A gist file can be renamed through `github.gists.update`: set the old filename to `{ content: null }` and include the new filename with its replacement content. Gist comments use dedicated REST endpoints under `/gists/{gist_id}/comments`.

## Project V2 custom fields and item lifecycle

The `github.projects` namespace includes item unarchive/reordering, custom field creation/update/deletion, repository links, project copying, and template state.

```ts
const priority = await github.projects.createField({
  projectId: project.id,
  name: "Priority",
  dataType: "SINGLE_SELECT",
  singleSelectOptions: [
    { name: "High", description: "High priority", color: "RED" },
    { name: "Low", description: "Low priority", color: "GREEN" },
  ],
});

await github.projects.updateItemPosition({
  projectId: project.id,
  itemId,
  afterId: previousItemId,
});

await github.projects.markAsTemplate({ projectId: project.id });
await github.projects.unmarkAsTemplate({ projectId: project.id });
```

Omit `afterId` to move an item to the top. Copying requires the node ID of the new owner. Linking/unlinking requires repository node IDs. Custom field deletion is destructive; creating a single-select field requires at least one option.


## Gist discovery, history, forks, and stars

The `github.gists` namespace covers public, starred, and per-user gist collections, as well as forks and revision history.

```ts
const publicGists = await github.gists.listPublic({ per_page: 50 });
const starredGists = await github.gists.listStarred();
const userGists = await github.gists.listForUser({ username: "octocat" });

const forks = await github.gists.listForks({ gistId: gist.id });
const fork = await github.gists.fork({ gistId: gist.id });
const commits = await github.gists.listCommits({ gistId: gist.id });
const revision = await github.gists.getRevision({
  gistId: gist.id,
  sha: commits[0]!.version,
});

const isStarred = await github.gists.isStarred({ gistId: gist.id });
await github.gists.star({ gistId: gist.id });
await github.gists.unstar({ gistId: gist.id });
```

`isStarred` maps GitHub's 404 response to `false`; other API errors are propagated. Local cloning is not part of this package because it is a local Git workflow.


## Repository and organization rulesets

The `github.rulesets` namespace supports listing, reading, creating, replacing, and deleting rulesets at repository and organization scope.

```ts
const repositoryRulesets = await github.rulesets.list({
  scope: "repository",
  owner: "octo-org",
  repo: "octo-repo",
  includes_parents: true,
});

const organizationRuleset = await github.rulesets.get({
  scope: "organization",
  owner: "octo-org",
  rulesetId: 42,
});

const created = await github.rulesets.create({
  scope: "repository",
  owner: "octo-org",
  repo: "octo-repo",
  ruleset: {
    name: "Protect default branch",
    target: "branch",
    enforcement: "active",
    conditions: {
      ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] },
    },
    rules: [{ type: "required_signatures" }],
    bypass_actors: [],
  },
});
```

Organization scope does not accept a repository name. Repository scope requires one. The ruleset object is passed through to GitHub so the complete native rules/conditions schema stays available without duplicating every ruleset rule in the local type model.


## Organization repositories, invitations, and memberships

The `github.organizations` namespace covers organization repository discovery, pending invitations, and membership role changes in addition to team membership.

```ts
const repositories = await github.organizations.listRepositories({
  organization: "octo-org",
  type: "private",
  sort: "updated",
  direction: "desc",
  per_page: 50,
});

const invitations = await github.organizations.listInvitations({
  organization: "octo-org",
});

const invitation = await github.organizations.createInvitation({
  organization: "octo-org",
  email: "new-member@example.test",
  role: "direct_member",
  team_ids: [12, 26],
});

await github.organizations.cancelInvitation({
  organization: "octo-org",
  invitationId: invitation.id,
});

await github.organizations.setMembership({
  organization: "octo-org",
  username: "octocat",
  role: "admin",
});
```

Invitation creation requires exactly one of `invitee_id` or `email`; the caller must have organization-owner privileges. Organization membership is distinct from team membership. Removing membership is a destructive operation.


## GitHub Actions Secrets

The `github.secrets` namespace supports listing/reading secret metadata, fetching the corresponding public key, writing encrypted values, and deleting secrets at repository, organization, and environment scope.

The package deliberately does not implement cryptographic primitives or add a runtime crypto dependency. The consumer injects a `GitHubSecretEncryptionProvider` whose `seal(publicKey, plaintext)` method must implement GitHub's LibSodium sealed-box algorithm and return standard Base64 ciphertext.

```ts
import type { GitHubSecretEncryptionProvider } from "@aliaksandrzh/azh-gh";

const secretEncryptionProvider: GitHubSecretEncryptionProvider = {
  async seal(publicKey, plaintext) {
    // Use the consumer's LibSodium binding to:
    // 1. decode publicKey from Base64,
    // 2. encrypt UTF-8 plaintext with crypto_box_seal,
    // 3. return the ciphertext encoded as standard Base64.
    return consumerLibsodiumSealedBox(publicKey, plaintext);
  },
};

const github = createGitHubClient({
  tokenProvider,
  secretEncryptionProvider,
});

await github.secrets.set({
  scope: "repository",
  owner: "octo-org",
  repo: "octo-repo",
  secretName: "DEPLOY_TOKEN",
  value: deployToken,
});

await github.secrets.set({
  scope: "organization",
  organization: "octo-org",
  secretName: "SHARED_TOKEN",
  value: sharedToken,
  visibility: "selected",
  selected_repository_ids: [101, 202],
});
```

The provider receives the GitHub public key and plaintext only in-process. The GitHub PUT request contains only `encrypted_value` and `key_id` (plus organization visibility metadata when applicable). Secret list/get operations return GitHub metadata only; GitHub does not return secret values. The package does not store secrets or log plaintext. A missing provider or invalid non-Base64 ciphertext is rejected before the secret write request.

For organization secrets with `visibility: "selected"`, manage the allowlist separately:

```ts
const allowed = await github.secrets.listSelectedRepositories({
  scope: "organization",
  organization: "octo-org",
  secretName: "SHARED_TOKEN",
});

await github.secrets.addSelectedRepository({
  scope: "organization",
  organization: "octo-org",
  secretName: "SHARED_TOKEN",
  repositoryId: 303,
});

await github.secrets.removeSelectedRepository({
  scope: "organization",
  organization: "octo-org",
  secretName: "SHARED_TOKEN",
  repositoryId: 404,
});
```


## GitHub Codespaces

The `github.codespaces` namespace supports user/repository/PR codespace creation, listing, lifecycle transitions, machine discovery, devcontainer metadata, export state, and publishing.

```ts
const available = await github.codespaces.getDefaultAttributes({
  owner: "octo-org",
  repo: "octo-repo",
  ref: "main",
});

const codespace = await github.codespaces.createForRepository({
  owner: "octo-org",
  repo: "octo-repo",
  ref: "main",
  geo: "EuropeWest",
  machine: "standardLinux",
});

await github.codespaces.stop({ codespaceName: codespace.name });
await github.codespaces.start({ codespaceName: codespace.name });

const exportState = await github.codespaces.export({
  codespaceName: codespace.name,
});
const latestExport = await github.codespaces.getExport({
  codespaceName: codespace.name,
  exportId: "latest",
});
```

Codespace creation and export are asynchronous GitHub operations; the returned state may need to be polled with `get` or `getExport`. The current GitHub Codespaces REST reference does not expose a log retrieval or port-forwarding API. Local tunnels, SSH transport, and editor integration remain consumer responsibilities.


## Deployments and deployment statuses

The `github.deployments` namespace manages repository deployment requests and their status history. Creation requires a branch, tag, or commit SHA. Optional properties control commit-context checks, automatic merging, environment, task, event payload, and transient/production environment flags.

```ts
const deployments = await github.deployments.list({
  owner: "octo-org",
  repo: "octo-repo",
  ref: "main",
  environment: "staging",
  per_page: 50,
});

const deployment = await github.deployments.create({
  owner: "octo-org",
  repo: "octo-repo",
  ref: "release/v1.2.3",
  task: "deploy",
  required_contexts: [],
  payload: { version: "1.2.3" },
  environment: "staging",
  transient_environment: true,
  production_environment: false,
});

const statuses = await github.deployments.listStatuses({
  owner: "octo-org",
  repo: "octo-repo",
  deploymentId: deployment.id,
});

await github.deployments.createStatus({
  owner: "octo-org",
  repo: "octo-repo",
  deploymentId: deployment.id,
  state: "in_progress",
  log_url: "https://deploy.example.test/runs/42",
  description: "Deploy is running",
  environment_url: "https://staging.example.test",
});

await github.deployments.createStatus({
  owner: "octo-org",
  repo: "octo-repo",
  deploymentId: deployment.id,
  state: "success",
  log_url: "https://deploy.example.test/runs/42",
  description: "Deployment completed",
});
```

Supported states are `error`, `failure`, `inactive`, `in_progress`, `queued`, `pending`, and `success`. The status API also exposes `target_url` for legacy integrations, `log_url`, environment fields, and `auto_inactive`. GitHub retains prior deployment statuses for 90 days. Deleting a deployment is destructive; where a repository has multiple deployments, GitHub only allows inactive deployments to be deleted.

Creating a deployment only requests a deployment and dispatches a `deployment` event. GitHub does not connect to or deploy to the user's servers. The consumer's external integration must receive the event, perform the deployment, and report status updates. Fine-grained tokens need the repository Deployments permission (read for reads, write for creation/status/deletion); classic PATs need `repo` or `repo_deployment` scope. GitHub's `repo_deployment` scope is narrower and does not grant repository code access.



## Environments and deployment branch policies

The `github.environments` namespace supports repository environment listing, retrieval, creation/update, deletion, and custom branch-policy lifecycle.

```ts
const environments = await github.environments.list({
  owner: "octo-org",
  repo: "octo-repo",
  per_page: 50,
});

const staging = await github.environments.createOrUpdate({
  owner: "octo-org",
  repo: "octo-repo",
  environmentName: "staging",
  wait_timer: 15,
  prevent_self_review: true,
  reviewers: [
    { type: "User", id: 123 },
    { type: "Team", id: 456 },
  ],
  deployment_branch_policy: {
    protected_branches: false,
    custom_branch_policies: true,
  },
});

const policies = await github.environments.listBranchPolicies({
  owner: "octo-org",
  repo: "octo-repo",
  environmentName: staging.name,
});

await github.environments.createBranchPolicy({
  owner: "octo-org",
  repo: "octo-repo",
  environmentName: staging.name,
  name: "release/*",
  type: "branch",
});
```

The environment update supports wait timers (0 through 43,200 minutes), up to six user/team reviewers, self-review prevention, and the deployment branch policy switch. The two policy flags must be opposite values; use `deployment_branch_policy: null` to allow all branches. Custom branch-policy endpoints only work when `custom_branch_policies` is enabled. Branch policy patterns support branch or tag targets; wildcard characters do not match slashes.

Environment listing/get and policy listing/get require fine-grained Actions read permission. Environment create/update/delete and branch-policy create/update/delete require Administration write permission. Classic PATs require `repo` scope for private repositories. Environment secrets are managed separately through `github.secrets`; this namespace does not duplicate secret APIs. GitHub plan restrictions can limit environments and protection rules on private/internal repositories.



## Checks API

The `github.checks` namespace exposes GitHub Check Runs and Check Suites through the dedicated Checks API. Reads are available to user/PAT/OAuth or GitHub App tokens with Checks read permission. Check run/suite creation, updates, rerequests, and suite preference writes require GitHub App authentication with Checks write permission. The consumer must supply the GitHub App installation or user access token; the package does not manage app registration or token minting.

```ts
const checkRuns = await github.checks.runs.listForRef({
  owner: "octo-org",
  repo: "octo-repo",
  ref: "main",
  filter: "latest",
  per_page: 50,
});

const checkRun = await github.checks.runs.create({
  owner: "octo-org",
  repo: "octo-repo",
  name: "integration-tests",
  head_sha: "abc123",
  status: "in_progress",
  started_at: new Date().toISOString(),
  output: {
    title: "Integration tests running",
    summary: "The test worker accepted the job.",
  },
});

await github.checks.runs.update({
  owner: "octo-org",
  repo: "octo-repo",
  checkRunId: checkRun.id,
  status: "completed",
  conclusion: "success",
  completed_at: new Date().toISOString(),
  output: {
    title: "Integration tests passed",
    summary: "All test suites passed.",
    annotations: [{
      path: "src/worker.ts",
      start_line: 42,
      end_line: 42,
      annotation_level: "notice",
      message: "Worker completed.",
    }],
  },
});

const suites = await github.checks.suites.listForRef({
  owner: "octo-org",
  repo: "octo-repo",
  ref: "main",
});
```

Check run writes support queued/in-progress/completed and documented terminal conclusions. Output annotations are limited to 50 per request; additional annotations must be sent in separate updates. Rerequest operations are GitHub App-only. The namespace also supports check-suite creation/inspection, listing suite check runs, and per-repository automatic check trigger preferences.

## Commit statuses

The legacy `github.commitStatuses` namespace is distinct from Check Runs and continues to support non-GitHub-App integrations.

```ts
const combined = await github.commitStatuses.getCombined({
  owner: "octo-org",
  repo: "octo-repo",
  ref: "main",
});

const history = await github.commitStatuses.list({
  owner: "octo-org",
  repo: "octo-repo",
  ref: "main",
  per_page: 50,
});

await github.commitStatuses.create({
  owner: "octo-org",
  repo: "octo-repo",
  ref: "abc123",
  state: "success",
  context: "continuous-integration",
  description: "All jobs passed.",
  target_url: "https://ci.example.test/runs/42",
});
```

Commit Statuses supports `error`, `failure`, `pending`, and `success`. Reads and writes require the repository Commit statuses permission for fine-grained tokens. This API should be used for legacy status contexts; new GitHub App integrations should generally use the Checks API.


## GitHub Packages

The `github.packages` namespace manages package metadata and versions in three scopes: organization, authenticated user, and named user. Each scope supports list/get/delete/restore for packages, list/get/delete/restore for package versions, and Docker registry migration conflict listing.

```ts
const organizationPackages = await github.packages.organization.list({
  organization: "octo-org",
  packageType: "npm",
  visibility: "private",
  per_page: 50,
});

const packageMetadata = await github.packages.organization.get({
  organization: "octo-org",
  packageType: "npm",
  packageName: "@scope/demo",
});

const versions = await github.packages.organization.listVersions({
  organization: "octo-org",
  packageType: "npm",
  packageName: "@scope/demo",
  state: "active",
  per_page: 50,
});

const version = await github.packages.organization.getVersion({
  organization: "octo-org",
  packageType: "npm",
  packageName: "@scope/demo",
  versionId: versions[0]!.id,
});

await github.packages.organization.deleteVersion({
  organization: "octo-org",
  packageType: "npm",
  packageName: "@scope/demo",
  versionId: version.id,
});

await github.packages.authenticatedUser.restore({
  packageType: "container",
  packageName: "octo/api",
  token: packageRestoreToken,
});

const publicUserPackages = await github.packages.user.list({
  username: "octocat",
  packageType: "container",
  visibility: "public",
});
```

Package types supported by these REST metadata operations are `npm`, `maven`, `rubygems`, `docker`, `nuget`, and `container`. Scoped npm names such as `@scope/demo` and container names containing slashes are encoded as one path parameter. Package and version deletions are classified as destructive operations. The authenticated-user namespace uses `github.packages.authenticatedUser` and does not require an owner property.

Fine-grained token requirements depend on the owner scope and endpoint permission. Classic PATs generally use `read:packages` for reads, `write:packages` for package writes, and `delete:packages` in addition to package access for destructive deletion. Package restore endpoints may accept a package token as a query parameter. Deleted packages and versions can only be restored within GitHub's retention period and while the namespace remains available.

This namespace exposes REST metadata/version management only. Publishing or downloading package contents uses each registry's protocol (npm, Maven, NuGet, RubyGems, Docker/container); artifact push/pull remains the responsibility of the consumer's registry client.


## Artifact Attestations

The `github.attestations` namespace covers GitHub's documented REST surface for repository, organization, and user artifact attestations. It supports creating a repository attestation bundle, listing attestations by subject digest or bulk subject digests, deleting attestations in bulk/by digest/by ID where supported, listing organization repositories that have attestations, and downloading signed bundles.

```ts
const repositoryAttestations = await github.attestations.repository.list({
  owner: "octo-org",
  repo: "octo-repo",
  subjectDigest: "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  per_page: 50,
});

const organizationAttestations = await github.attestations.organization.listBulk({
  organization: "octo-org",
  subjectDigests: [
    "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  ],
  predicate_type: "provenance",
});

const bundle = await github.attestations.downloadBundle({
  bundleUrl: repositoryAttestations.attestations[0]!.bundle_url,
});
const bundleBytes = await bundle.arrayBuffer();
```

Repository attestation creation accepts a Sigstore Bundle object. Organization/user namespaces expose single-digest and bulk listing plus bulk, digest, and ID deletion. Organization scope additionally lists repositories that have created at least one attested artifact.

Signed `bundle_url` downloads use `rest.downloadUrl`: the initial URL and every redirect must use HTTPS on a hostname allowed by the client's `downloadHosts` setting. GitHub authorization headers and credentials are never forwarded to the external storage host. Add your GitHub Enterprise storage hostname to `downloadHosts` when needed.

**Security boundary:** storing or downloading a bundle does not verify its cryptographic signature, timestamp, certificate chain, or signer identity. Verification requires Sigstore/Rekor trust evaluation and policy checks. Local `gh attestation verify` and TUF trusted-root retrieval/verification are not implemented by this namespace; generic REST remains available for related documented API resources.
