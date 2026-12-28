# Public API reference

This document describes the package-root exports in the built `@aliaksandrzh/azh-gh` artifact. Domain operation inventories and API endpoint mappings are in [coverage.md](coverage.md); the package root is the supported import boundary.

## Runtime requirements and imports

The package is ESM and requires Node.js 26 or newer. Import from `@aliaksandrzh/azh-gh`; internal `src/*` paths are not part of the export map.

```ts
import {
  createGitHubClient,
  createGitHubRestClient,
  createGitHubGraphQLClient,
  createGitHubHttpHandler,
  createGitHubMcpTools,
  registerGitHubMcpTools,
  GitHubOperationRegistry,
} from "@aliaksandrzh/azh-gh";

import type {
  GitHubClient,
  GitHubClientOptions,
  GitHubTokenProvider,
  GitHubRestRequest,
  GitHubGraphQLRequest,
  GitHubPaginationResult,
} from "@aliaksandrzh/azh-gh";
```

## Shared client used by the examples

The following fragments use a client configured with a token supplied by the running application:

```ts
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error("GITHUB_TOKEN is required");
const github = createGitHubClient({ token });
```

The package itself does not read the environment; the caller reads the secret and passes it through the public constructor. The consumer fixture executes this quick-start flow with a fixture token and mocked Fetch.

## Composed client contract

`createGitHubClient(options)` validates one `GitHubClientOptions` object and returns a `GitHubClient` containing:

| Property | Contract |
|---|---|
| `rest` | Configured `GitHubRestClient` |
| `graphql` | Configured `GitHubGraphQLClient` |
| `operations` | Canonical `GitHubOperationRegistry` |
| `repositories`, `issues`, `pullRequests`, `reviews`, `search`, `actions`, `discussions`, `projects`, `labels`, `checks`, `commitStatuses` | Typed domain APIs |
| `endpoints` | Read-only normalized REST, GraphQL, web, and upload endpoint strings |

Standalone `createGitHubRestClient(options)` and `createGitHubGraphQLClient(options)` create one API client without the domain registry. They accept the same credential, endpoint, timeout, Fetch, and retry options.

## Configuration types and defaults

The package exports `GitHubClientOptions`, `GitHubClientBaseOptions`, `GitHubEndpoints`, `GitHubApiKind`, `GitHubTokenProvider`, `GitHubTokenProviderContext`, and `GitHubRetryOptions`.

`GitHubClientOptions` requires exactly one of:

- `token: string` — static consumer-supplied token;
- `tokenProvider: (context) => string | Promise<string>` — credential source invoked for REST or GraphQL requests. The context contains `api`, configured `host`, and an optional `AbortSignal`.

These fields are mutually exclusive. The library does not read environment variables or discover machine credentials.

| Option | Default / behavior |
|---|---|
| `endpoints` | GitHub.com REST `https://api.github.com`, GraphQL `https://api.github.com/graphql`, web `https://github.com`, upload `https://uploads.github.com` |
| `apiVersion` | `2022-11-28` |
| `userAgent` | `azh-gh` |
| `fetch` | `globalThis.fetch` |
| `timeoutMs` | `30_000` |
| `retry` | 2 retries, 250 ms base delay, 5,000 ms maximum delay, statuses 408/429/500/502/503/504 |
| `downloadHosts` | `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, `.blob.core.windows.net`, `.s3.amazonaws.com` |

For GitHub Enterprise Server, supply `restBaseUrl`, `graphqlUrl`, and `webBaseUrl`; `uploadBaseUrl` is optional and defaults to the REST base. Endpoints must be absolute HTTPS URLs without embedded credentials, query strings, or fragments. HTTP is allowed only for loopback hosts used in local tests.

## REST contract

Public request and response types include `GitHubRestRequest`, `GitHubRestResponse<T>`, `GitHubHttpMethod`, `GitHubQuery`, `GitHubQueryValue`, `GitHubRequestBody`, `GitHubResponseMetadata`, `GitHubRateLimit`, and `GitHubRestUploadRequest`.

- `request<T>(request)` parses a JSON API response and returns `api`, `status`, `headers`, `requestId`, `rateLimit`, and optional `data`.
- `requestRaw(request)` returns the unconsumed Fetch `Response`. The caller must consume or cancel its body.
- `upload<T>(request)` sends binary content to the configured upload endpoint; provide API-relative `path`, `contentType`, and binary `body`.
- `download(request)` handles GitHub API download redirects and applies external-host policy.
- `downloadUrl({ url, signal })` requests an external URL without sending GitHub credentials.
- `paginate<TPage, TItem>(request, options)` follows REST `Link` `rel="next"` URLs using an optional `getItems` extractor.

REST paths must begin with `/` and are relative to the configured API base path. Absolute URLs, traversal, encoded separators, and control characters are rejected. Query values may be strings, numbers, booleans, arrays of those primitives, or `URLSearchParams`. Object/array bodies are JSON-serialized; binary, `FormData`, `URLSearchParams`, and stream bodies are passed to Fetch. Protected headers (including Authorization, Host, User-Agent, Content-Length, proxy authorization, and GitHub API version) cannot be overridden.

### REST request example

```ts
const response = await github.rest.request<{ full_name: string }>({
  path: "/repos/octo-org/octo-repo",
});

if (response.data === undefined) throw new Error("Repository response was empty");
console.log(response.data.full_name, response.requestId);
```

## Pagination contract

REST and GraphQL pagination default to a maximum of 10 pages and 1,000 items. Supply `maxPages` and/or `maxItems` to lower or raise those bounds. The returned `GitHubPaginationResult<T>` includes:

- `items`: accumulated items;
- `pages`: number of pages read;
- `hasMore`: whether the server reports a next page;
- `truncated`: whether a configured bound stopped traversal;
- `nextUrl`: REST continuation URL, otherwise `null`;
- `nextCursor`: optional GraphQL cursor;
- `errors`: optional GraphQL errors accumulated alongside partial data.

A collection that is truncated, has more pages, or includes GraphQL errors must not be presented as complete without further handling. Search endpoints have their own GitHub limit of 1,000 results per query and their typed methods return one requested page.

## GraphQL contract

Public types include `GitHubGraphQLRequest`, `GitHubGraphQLResponse<T>`, `GitHubGraphQLErrorDetail`, `GitHubGraphQLErrorLocation`, `GitHubGraphQLPageInfo`, and `GitHubGraphQLPaginationOptions<TData, TItem>`.

`request<T>({ query, operationName, variables, headers, signal })` returns the HTTP metadata, `data` (which can be `null`), and an `errors` array. Partial data is retained when GitHub returns both `data` and `errors`. `paginate` uses caller-provided data/item/page-info extractors and a cursor-injection function.

```ts
const result = await github.graphql.request<{ viewer: { login: string } }>({
  query: "query Viewer { viewer { login } }",
  operationName: "Viewer",
});

if (result.data === null || result.errors.length > 0) {
  throw new Error("GraphQL query did not complete without errors");
}
console.log(result.data.viewer.login);
```

## Retry and cancellation policy

The default retry policy is bounded to two retries. Ordinary retry delays use capped exponential backoff; primary rate limits wait until their reset time, and secondary rate limits honor `Retry-After` or wait at least one minute when GitHub identifies a secondary limit.

- REST retries only `GET` and `HEAD`.
- GraphQL retries only one explicitly declared read-only `query` operation.
- Mutations, other REST methods, and ambiguous GraphQL documents are not replayed.
- Set `retry: false` to disable retries, or pass a partial `retry` object to override the defaults.

A single timeout budget covers credential resolution, network attempts, and retry delay. Caller cancellation is passed through the request and retry phases using `AbortSignal`.

## Operation registry

The composed client's `operations` is a `GitHubOperationRegistry`. Public metadata types are `GitHubOperationAccess`, `GitHubOperationDefinition`, `GitHubOperationDescriptor`, `GitHubOperationContext`, `GitHubOperationClient`, and `GitHubOperationRegistryOptions`.

- `list()` returns immutable operation descriptors;
- `get(name)` returns one descriptor or no result;
- `register(definition)` registers one operation;
- `registerMany(definitions)` atomically registers a group;
- `invoke(name, input, signal)` validates a JSON input object and invokes the registered handler.

Access is `read`, `write`, or `destructive`. It is metadata for a consumer's authorization layer, not a security check. Input schemas support a defined subset of JSON Schema: `type`, `enum`, `properties`, `required`, `additionalProperties`, `items`, `nullable`, `minLength`, `maxLength`, `minimum`, `maximum`, `minItems`, and `maxItems`. This is not a full JSON Schema validator. An optional output schema is immutable metadata and does not currently validate handler results.

## Error types

The package root exports these client errors:

| Error | Meaning |
|---|---|
| `GitHubConfigurationError` | Invalid endpoint or client option |
| `GitHubCredentialError` | Token provider failed or returned an invalid token |
| `GitHubAbortError` | Caller cancelled the request |
| `GitHubTimeoutError` | The request exceeded `timeoutMs` |
| `GitHubTransportError` | No HTTP response was received |
| `GitHubHttpError` | GitHub returned a non-success HTTP response |
| `GitHubApiValidationError` | GitHub returned API validation errors |
| `GitHubRateLimitError` | GitHub primary or secondary rate limit |
| `GitHubGraphQLError` | GraphQL execution returned errors |
| `GitHubResponseError` | A JSON request received an invalid/non-JSON response |
| `GitHubPaginationError` | Pagination response or continuation was invalid |
| `GitHubRedirectError` | A redirect violated the configured host policy |

Registry/schema failures are represented by `GitHubOperationAlreadyRegisteredError`, `GitHubOperationDefinitionError`, `GitHubOperationInputError`, `GitHubOperationNotFoundError`, `GitHubOperationRegistryError`, and `GitHubJsonSchemaDefinitionError`.

HTTP and MCP adapters normalize errors separately; their public error contracts are documented in [http.md](http.md) and [mcp.md](mcp.md).

## Uploads and downloads

Upload requests accept a non-empty MIME `contentType` and a binary `BodyInit`. The upload endpoint is configured separately on GitHub.com and may use the REST base on Enterprise.

Downloads can yield a raw `Response` whose body is owned by the caller. Consume or cancel it. Redirects to external storage require HTTPS and an allowlisted hostname; GitHub credentials and caller headers are removed before an external request. The default allowlist is described in [security.md](security.md).

## HTTP and MCP exports

- `createGitHubHttpHandler({ github, basePath?, maxBodyBytes? })` returns a Node.js `RequestListener`.
- `createGitHubMcpTools({ github, maxOutputBytes?, maxBinaryBytes? })` returns `list()` and `call()`.
- `registerGitHubMcpTools(registrar, options)` registers every descriptor with the consumer's tool registrar and returns the dispatcher.
- Corresponding option and result types are exported from the package root.

These adapters reuse the composed client's operation registry and do not start a server or select a transport.

---

## Domain API examples

## GitHub issues

```ts
import { createGitHubClient } from "@aliaksandrzh/azh-gh";

const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error("GITHUB_TOKEN is required");
const github = createGitHubClient({ token });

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

## GitHub labels

The `github.labels` namespace manages repository label resources through the shared REST client and canonical operation registry.

```ts
const labels = await github.labels.list({
  owner: "octo-org",
  repo: "octo-repo",
});

const created = await github.labels.create({
  owner: "octo-org",
  repo: "octo-repo",
  name: "bug",
  color: "f29513",
  description: "Something isn't working",
});

const updated = await github.labels.update({
  owner: "octo-org",
  repo: "octo-repo",
  name: created.name,
  newName: "defect",
  color: "d73a4a",
});

const label = await github.labels.get({
  owner: "octo-org",
  repo: "octo-repo",
  name: updated.name,
});

await github.labels.delete({
  owner: "octo-org",
  repo: "octo-repo",
  name: label.name,
});
```

The list method follows REST `Link` pagination (up to 10 pages / 1,000 labels) and defaults to `per_page: 100`. Set `page` and `per_page` to choose the starting page and page size. Label names cannot be empty or whitespace-only; colors must be six hexadecimal RGB digits without `#`; descriptions may contain up to 100 characters. For a rename, `name` identifies the existing label and `newName` is sent as GitHub's `new_name` field. Use the returned label name for subsequent requests.

All five methods accept an optional final `AbortSignal` and are registered as `github_label_*` operations for the shared HTTP/MCP registry. GitHub permission and API errors propagate through the shared REST client. Issue-level label assignment remains part of `github.issues`.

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


## GitHub search

The `github.search` namespace provides typed search methods for repositories, code, issues, pull requests, commits, and public users. Each method uses the configured REST client and preserves the original search response envelope.

```ts
const repositories = await github.search.repositories({
  query: "node language:typescript",
  sort: "stars",
  order: "desc",
  per_page: 100,
  page: 1,
});

const code = await github.search.code({
  query: "createGitHubClient in:file repo:octo-org/azh-gh",
  sort: "indexed",
});

const issues = await github.search.issues({
  query: "repo:octo-org/azh-gh state:open",
  sort: "updated",
  advanced_search: true,
  search_type: "hybrid",
});

const pullRequests = await github.search.pullRequests({
  query: "repo:octo-org/azh-gh is:merged",
  sort: "created",
  order: "desc",
});

const commits = await github.search.commits({
  query: "repo:octo-org/azh-gh",
  sort: "author-date",
});

const users = await github.search.users({
  query: "octocat followers:>100",
  sort: "followers",
});
```

All search methods return `{ total_count, incomplete_results, items }`; issue search may also include `search_type`. These fields are returned as provided by GitHub: in particular, `incomplete_results: true` is not converted into a successful/complete result. Calls return the requested page without flattening the result envelope. Set `page` to retrieve another page; `per_page` must be between 1 and 100. GitHub search exposes at most 1,000 results for each query.

Issue and pull-request search share `/search/issues`. When the query does not already contain an explicit `is:issue`, `is:pr`, or `is:pull-request` qualifier, the corresponding method adds `is:issue` or `is:pr`. Existing resource-kind qualifiers are preserved. The issue-search methods support `advanced_search` and `search_type: "semantic" | "hybrid"`; omitted `search_type` uses GitHub's default lexical search.

The operation registry exposes the six methods as `github_search_*` read operations. They use the shared REST client, preserve GitHub permission and rate-limit errors, and accept an optional final `AbortSignal`. No credentials or live GitHub access are required by the unit tests.


## GitHub Discussions

The `github.discussions` namespace provides typed operations backed by the configured shared GraphQL client and canonical operation registry. Discussion resources, comments, and reactions have dedicated TypeScript types.

```ts
const categories = await github.discussions.listCategories({
  owner: "octo-org",
  repo: "octo-repo",
});

const discussions = await github.discussions.list({
  owner: "octo-org",
  repo: "octo-repo",
  categoryId: categories[0]?.id,
});

const discussion = await github.discussions.get({
  owner: "octo-org",
  repo: "octo-repo",
  number: 5,
});

const created = await github.discussions.create({
  owner: "octo-org",
  repo: "octo-repo",
  categoryId: categories[0]!.id,
  title: "Design discussion",
  body: "Proposal details",
});

const comment = await github.discussions.createComment({
  discussionId: created.id,
  body: "I agree with this direction.",
});

await github.discussions.replyToComment({
  discussionId: created.id,
  replyToId: comment.id,
  body: "Additional detail",
});

await github.discussions.markCommentAsAnswer({
  commentId: comment.id,
});

const reactions = await github.discussions.listReactions({
  subjectId: created.id,
});
```

Discussion, comment, and reaction list methods return a bounded pagination result containing `items`, `pages`, `hasMore`, `truncated`, `nextCursor`, and GraphQL `errors` when GitHub returns partial data. Cursor traversal is limited to 10 pages and 1,000 items by default. Inspect `hasMore` or `truncated` before treating the returned items as a complete collection.

`replyToComment` uses the documented `addDiscussionComment` mutation with `replyToId`. Accepted-answer methods work only for discussions in answerable categories. Reaction methods accept either a discussion ID or a discussion-comment ID. The namespace also supports editing and deleting comments, editing discussion title/body/category, and removing the authenticated user's reaction.

Every operation is registered as a `github_discussion_*` operation. Access metadata distinguishes reads, writes, and destructive comment deletion. GraphQL errors from mutations are exposed as `GitHubDiscussionGraphQLError` with the original partial data and error details; errors from paginated responses remain in the returned `errors` field. Methods accept an optional final `AbortSignal`. The consumer remains responsible for credentials and caller authorization.


## GitHub Projects V2

The `github.projects` namespace provides typed operations backed by the configured GraphQL client and canonical operation registry. It supports organization and user projects; `ownerType` defaults to `"organization"`.

```ts
const projects = await github.projects.list({
  owner: "octo-org",
});

const personalProjects = await github.projects.list({
  owner: "octocat",
  ownerType: "user",
});

const project = await github.projects.get({
  owner: "octo-org",
  number: 12,
});

const created = await github.projects.create({
  owner: "octo-org",
  title: "Roadmap",
  shortDescription: "Quarterly roadmap",
});

const fields = await github.projects.listFields({
  projectId: created.id,
});

const items = await github.projects.listItems({
  projectId: created.id,
});

const item = await github.projects.addItem({
  projectId: created.id,
  contentId: "ISSUE_NODE_ID",
});

await github.projects.updateItemField({
  projectId: created.id,
  itemId: item.id,
  fieldId: "FIELD_NODE_ID",
  value: { singleSelectOptionId: "OPTION_ID" },
});

await github.projects.createDraftIssue({
  projectId: created.id,
  title: "Investigate the migration",
  body: "Draft issue body",
});
```

Project, field, and item collection methods return bounded pagination results containing `items`, `pages`, `hasMore`, `truncated`, `nextCursor`, and GraphQL `errors` when GitHub returns partial data. Cursor traversal is limited to 10 pages and 1,000 items by default.

Project creation resolves the organization or user node ID first. GitHub's `createProjectV2` input does not accept a short description, so an optional `shortDescription` is applied in a separate `updateProjectV2` call after creation. Project field creation/update supports single-select, multi-select and iteration configuration; item field updates require exactly one supported value (text, number, date, single-select, multi-select, or iteration). Template operations are available only for organization-owned projects.

The namespace also supports project copy/update/close/delete, project field create/update/delete, item position/archive/unarchive/delete, repository link/unlink, and template mark/unmark. Classic Projects is retired and excluded. Views, status updates, teams, and collaborator operations remain tracked by #6. All methods accept an optional final `AbortSignal`; caller authorization remains the consumer's responsibility.

## GitHub Actions

The composed client exposes workflow, run, job, attempt, approval, deployment-review, artifact, and log operations through `github.actions`.

```ts
const workflows = await github.actions.listWorkflows({
  owner: "octo-org",
  repo: "octo-repo",
  per_page: 100,
});

await github.actions.dispatchWorkflow({
  owner: "octo-org",
  repo: "octo-repo",
  workflowId: "ci.yml",
  ref: "main",
  inputs: { environment: "staging" },
});

const runs = await github.actions.listRuns({
  owner: "octo-org",
  repo: "octo-repo",
  workflowId: "ci.yml",
  branch: "main",
  status: "completed",
  per_page: 50,
});

const run = await github.actions.watchRun({
  owner: "octo-org",
  repo: "octo-repo",
  runId: runs.workflow_runs[0]!.id,
  intervalMs: 5_000,
  timeoutMs: 300_000,
});

const jobs = await github.actions.listJobs({
  owner: "octo-org",
  repo: "octo-repo",
  runId: run.id,
});

const logs = await github.actions.downloadRunLogs({
  owner: "octo-org",
  repo: "octo-repo",
  runId: run.id,
});
// The returned Response body is owned by the caller and must be consumed or cancelled.
```

The namespace also supports workflow lookup and enable/disable, run lookup and cancellation, whole-run/failed-job/single-job reruns, force cancellation, run and log deletion, fork-run approval, run approval history, pending-deployment lookup/review, individual run-attempt lookup/job listing/log download, and artifact listing/download. List operations return one requested REST page. Artifact and log downloads return a raw `Response` through the credential-safe shared download client; GitHub credentials are not forwarded when the redirect moves to storage hosts. Pending-deployment review requires a comment and GitHub's `Deployments: write` permission. Actions secrets and variables remain separate domains.
