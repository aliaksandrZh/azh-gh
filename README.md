# @aliaksandrzh/azh-gh

A Node.js/TypeScript library that exposes GitHub functionality to consuming applications through one shared GitHub client, an HTTP handler, and an MCP server.

The consumer owns credentials, configuration, authorization of its callers, server lifecycle, and transport selection. This package is a dependency, not a daemon or a CLI executable.

> **Implementation status:** WP-0 through WP-5 core collaboration operations are complete. WP-6 domain operations and WP-7 extended administration are in progress. The package currently exposes 413 typed operations across 28 namespaces. WP-8 HTTP and WP-9 MCP adapters are implemented and CI-verified; remaining work is adapter test expansion, coverage/security audit, package-consumer verification, and documentation/release completion.

## 1. Product goal

Build a reusable package that makes the remote GitHub functionality available through three equivalent surfaces:

1. **TypeScript API** for direct use by the consuming application.
2. **HTTP API** for the consumer to mount on a Node.js HTTP server listening on TCP or a Unix domain socket.
3. **MCP server** for an agent, connected by a transport selected and started by the consumer.

All three surfaces must use the same domain-operation layer and the same configured GitHub client. An operation must not have three independent implementations.

The intended functional scope is the remote GitHub functionality exposed by GitHub CLI (`gh`) plus generic access to the GitHub REST and GraphQL APIs. Local CLI behavior is not part of this package.

## 2. Decisions and constraints

These are requirements, not implementation suggestions.

| Area | Decision |
|---|---|
| Repository/package | `aliaksandrZh/azh-gh`, package `@aliaksandrzh/azh-gh` |
| Runtime | Node.js 26 or newer |
| Language/module format | TypeScript, ESM, strict type checking |
| Package manager | pnpm 12.30.1, following `azh-ts-toolkit` |
| Distribution | GitHub Packages; generated `dist/` is not committed |
| Consumer model | Installed/imported as a dependency; no required executable |
| Credentials | Supplied by consumer through an injected provider or configuration |
| Other configuration | Supplied by consumer; no implicit machine configuration |
| HTTP | Package returns a handler; consumer creates/listens/closes the Node server |
| Unix socket | Consumer passes its socket path to its own Node server |
| MCP | Package returns an MCP server; consumer selects/connects/disconnects the transport |
| GitHub hosts | GitHub.com and explicitly configured GitHub Enterprise host/API URLs |
| API coverage | Typed operations plus generic REST and GraphQL access |
| Tests | Deterministic tests with mocked transport; no PAT required |
| Target branch | `main`; work is delivered through the feature PR |

### 2.1 Consumer responsibilities

The consumer owns:

- acquiring the GitHub PAT or other supported credential;
- storing, encrypting, rotating, revoking, and selecting credentials;
- choosing the GitHub host, REST API URL, GraphQL URL, API version, and any custom headers;
- choosing fetch/HTTP transport, proxy, TLS options, timeout, retry policy, and logging destination;
- constructing the GitHub client;
- creating and protecting its HTTP server, including TCP or Unix socket binding;
- creating and connecting the MCP transport;
- authenticating/authorizing its own HTTP callers and MCP clients;
- process supervision, shutdown, and application-specific telemetry.

The package may validate configuration and provide safe defaults, but every meaningful runtime setting must be overridable by the consumer. It must not infer settings from the machine where it runs.

### 2.2 Explicit non-goals

The package must not:

- read `.env`, shell variables, `gh` configuration, or arbitrary local config files;
- discover credentials using `gh auth`, keychains, credential stores, or GitHub CLI state;
- store, encrypt, decrypt, refresh, rotate, or revoke credentials;
- start a TCP listener, bind a Unix socket, spawn a child process, or install a background service;
- spawn or shell out to the `gh` executable;
- open a browser, launch an editor, open a terminal, or interactively prompt;
- perform local Git operations or manage local working trees;
- implement consumer-specific authorization policy.

### 2.3 Scope of “full GitHub functionality”

There are two complementary coverage requirements:

1. **GitHub CLI command parity:** every remote `gh` command family must be reviewed and classified. Remote operations must be available as typed operations, HTTP operations, and MCP tools. A CLI command that only orchestrates local files/processes is explicitly excluded.
2. **GitHub API reachability:** every GitHub REST endpoint and GraphQL operation must remain callable through generic REST/GraphQL interfaces, even when no typed operation or dedicated MCP tool exists.

The first requirement provides usable, discoverable tools. The second prevents the package from becoming a narrow wrapper that cannot perform an API operation until someone adds another method.

## 3. Why `cli/cli/api` is a reference, not a porting source

[`cli/cli/api`](https://github.com/cli/cli/tree/trunk/api) contains useful behavior and query examples for repositories, issues, pull requests, reviews, comments, organizations, and related GraphQL operations. It is not a standalone language-neutral API package: it is Go code and imports GitHub CLI internal packages such as `internal/ghrepo` and `internal/safeurl`.

[`cli/go-gh`](https://github.com/cli/go-gh) provides lower-level Go REST/GraphQL clients, but it is also Go and cannot be a runtime dependency of this TypeScript package without introducing an unwanted Go process/binding.

Use the CLI source as a **behavior and command-coverage reference**. Implement the TypeScript transport against GitHub's documented REST and GraphQL interfaces. Reuse an existing TypeScript GitHub API dependency only if its current maintenance, API coverage, typing, host support, and runtime behavior are verified and it does not prevent generic API access. Do not introduce a dependency merely to wrap a small portion of GitHub's API.

References:

- [GitHub CLI API implementation](https://github.com/cli/cli/tree/trunk/api)
- [GitHub CLI command implementations](https://github.com/cli/cli/tree/trunk/pkg/cmd)
- [GitHub REST API description / OpenAPI](https://github.com/github/rest-api-description)
- [GitHub REST API documentation](https://docs.github.com/en/rest)
- [GitHub GraphQL API documentation](https://docs.github.com/en/graphql)
- [Official MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- [azh-ts-toolkit package conventions](https://github.com/aliaksandrZh/azh-ts-toolkit)

The MCP SDK release line and public API must be checked at implementation time. Depend on a supported stable release; do not pin an alpha/beta release merely because it appears on the SDK repository's default branch. The consumer must be able to create the supported MCP transports without relying on an internal package implementation detail.

## 4. Architecture

The package is split into five layers.

### 4.1 Configuration and credentials

- A typed immutable client configuration describes one GitHub host/API target.
- The consumer supplies either a token value or an asynchronous token provider. Prefer the provider form for consumers that rotate credentials.
- The provider is called when making an upstream request, not once at module import time.
- The package does not cache credentials beyond what is required to construct the individual request.
- A client is bound to its configured GitHub host. Calls cannot supply an arbitrary target host or absolute URL.
- Multiple GitHub accounts/hosts are supported by creating multiple configured clients in the consumer and selecting the appropriate client there.

Proposed public contracts (names may be refined, semantics may not):

```ts
export interface GitHubCredentialContext {
  readonly signal?: AbortSignal;
}

export type GitHubTokenProvider = (
  context: GitHubCredentialContext,
) => string | undefined | Promise<string | undefined>;

export interface GitHubClientOptions {
  readonly tokenProvider: GitHubTokenProvider;
  readonly restBaseUrl?: string;
  readonly graphqlUrl?: string;
  readonly webBaseUrl?: string;
  readonly apiVersion?: string;
  readonly userAgent?: string;
  readonly fetch?: typeof globalThis.fetch;
  readonly timeoutMs?: number;
  readonly retry?: GitHubRetryOptions;
}

export function createGitHubClient(
  options: GitHubClientOptions,
): GitHubClient;
```

A direct static-token convenience option may be added, but it must not create a token-storage API or weaken the provider path. The exact option names are finalized before client implementation and then treated as public API.

### 4.2 Transport/client layer

- REST requests: method, relative path, query parameters, supported headers, body, response handling.
- GraphQL requests: query, variables, operation name, typed result decoding.
- REST pagination: parse and follow GitHub Link headers; support bounded page traversal and cancellation.
- GraphQL pagination: cursor traversal using a caller-supplied/typed connection selector, with bounded traversal and cancellation.
- Preserve useful upstream response metadata: status, headers, rate-limit information, request/correlation IDs.
- Normalize REST and GraphQL errors without losing status, error body, validation messages, or GraphQL partial-data/error details.
- Support JSON and non-JSON/binary responses for release assets, workflow artifacts, attestations, and other API operations that require them.
- Respect `AbortSignal`; propagate caller cancellation and enforce configured timeouts.
- Handle GitHub API version and required preview/feature headers as explicit client/operation configuration.
- Never leak Authorization headers or tokens into error objects, diagnostics, test snapshots, or logs.

### 4.3 Domain-operation layer

- Organize typed operations by GitHub domain.
- Each operation has one canonical name, description, input schema, output type, and read/write classification.
- Keep transport details in the client layer.
- Keep HTTP and MCP SDK types out of domain operations.
- Validate operation input before making network requests.
- Implement domain operations using REST and/or GraphQL as appropriate.
- Use the generic REST/GraphQL API when GitHub supports an operation that has no typed helper yet.

### 4.4 HTTP adapter

- A factory accepts the configured GitHub client and returns a Node-compatible request handler.
- It does not create, listen on, or close an HTTP server.
- The consumer can attach the returned handler to `http.createServer` and choose TCP or Unix socket binding.
- Typed operation routes and generic API routes both delegate to the same client/operation layer.
- It preserves JSON, text, and binary payloads where necessary.
- It maps input errors, GitHub errors, timeouts, and internal errors to documented HTTP responses.
- It never returns credentials or internal transport secrets.

### 4.5 MCP adapter

- A factory accepts the same configured GitHub client/operation registry and returns an MCP server instance.
- Tools are registered from the canonical operation definitions; do not maintain a second handwritten set of operation logic.
- Tool input schemas and descriptions are stable and explicit.
- Each tool result is based on the domain operation output, with sensible size limits and pagination guidance.
- Read-only and destructive operations are clearly described and annotated where the SDK/protocol supports it.
- Errors are translated into useful MCP tool errors without exposing credentials or unsafe internals.
- The package does not choose, connect, or manage stdio/HTTP/other MCP transports.

## 5. Public API shape

Illustrative usage:

```ts
import {
  createGitHubClient,
  createGitHubHttpHandler,
  createGitHubMcpTools,
} from "@aliaksandrzh/azh-gh";

const github = createGitHubClient({
  tokenProvider: async () => tokenFromConsumerVault(),
  restBaseUrl: "https://api.github.com",
});

// Direct TypeScript API.
const issue = await github.issues.get({
  owner: "octo-org",
  repo: "octo-repo",
  issueNumber: 123,
});

// HTTP adapter. Consumer starts and owns the server.
const handler = createGitHubHttpHandler({ github });
const server = createServer(handler);
server.listen("/run/my-app/github.sock");

// MCP adapter. Consumer selects and connects the transport.
const mcpServer = createGitHubMcpServer({ github });
// await mcpServer.connect(consumerSelectedTransport);
```

The package exposes generic `rest` and `graphql` clients from the start. Domain namespaces use plural resource names (for example `github.issues`, `github.pullRequests`, `github.repositories`) and are added incrementally with their typed operations. Core public type contracts are defined in `src/client/github-client-options.ts` and `src/client/github-api-types.ts`.

### 5.1 Required exports

The root package export must include:

- client factory and public configuration/credential types;
- client interface and REST/GraphQL request/response types;
- typed domain operation input/output types;
- HTTP handler factory and its options/types;
- MCP server factory and its options/types;
- normalized GitHub API errors and pagination types.

Subpath exports may be added for `/client`, `/http`, `/mcp`, `/types`, and domain modules if they materially improve use. Do not expose implementation-only files.

## 6. Canonical operation registry

A single operation registry is the source of truth for the typed operation surface, the HTTP dispatcher, and MCP tool registration.

Each operation descriptor contains:

- stable operation/tool name, e.g. `github_issue_get`;
- domain and action;
- description written for both API consumers and an agent;
- input JSON Schema (and corresponding TypeScript input type);
- output TypeScript type and documented output shape;
- read-only/write/destructive classification;
- invocation function that delegates to the configured client/domain implementation;
- pagination and result-size behavior where applicable.

The same descriptor must power:

- `github.operations` (typed/internal invocation surface);
- `GET /v1/operations` and `GET /v1/operations/{name}`;
- `POST /v1/operations/{name}`;
- one MCP tool with the same stable name and equivalent input schema.

A parity test must prove that every registered operation appears in the HTTP operation catalog and MCP tool catalog. No adapter is allowed to silently omit an operation.

## 7. Remote GitHub CLI command coverage inventory

This inventory is the command-parity baseline from the GitHub CLI repository. Every family must receive an explicit implementation status in the coverage matrix. A CLI verb that combines a remote API operation with local interaction must be split: retain the remote operation and exclude the local behavior.

| `gh` command family | Remote capabilities to expose |
|---|---|
| `gh api` | Generic REST requests, GraphQL queries/mutations, pagination, field/query input, raw response/header options where safe |
| `gh agent-task` | Create, list, and view remote GitHub agent/coding tasks where the host/API supports them |
| `gh attestation` | Retrieve, inspect, download, and verify repository/package attestations and related artifact metadata; trust-root data access |
| `gh codespace` | List/create/view/update/delete, start/stop, machine types, devcontainer metadata, export, and publish; logs/ports remain planned |
| `gh copilot` | Remote Copilot usage/metrics or administrative API operations exposed by the CLI and authorized by the configured token |
| `gh discussion` | List, view, create, edit, comment, reply, and reactions |
| `gh gist` | List, view, create, edit, rename, and delete gists |
| `gh gpg-key` | List, add, and delete GPG keys |
| `gh issue` | List, view, status, create, edit, close, reopen, delete, transfer, lock/unlock, pin/unpin, comments, artifacts, and related issue metadata |
| `gh label` | List, create, edit, delete, and clone labels between repositories |
| `gh org` | List organizations and expose organization/team operations available through the supported GitHub APIs |
| `gh pr` | List, view, status, checks, diff, create, edit, close, reopen, merge, ready/draft transition, revert, review, reviewer management, and update head branch |
| `gh project` | List, view, create, copy, edit, close, delete, link/unlink; list/create/edit/delete fields; list/add/create/edit/archive/delete items; mark templates |
| `gh release` | List, view, create, edit, delete, upload/download/delete assets, and verify release assets |
| `gh repo` | List, view, create, edit, delete, fork, rename, archive/unarchive, sync fork, set default branch, deploy keys, autolinks, read files/directories, and repository metadata/settings operations |
| `gh ruleset` | List, view, check/evaluate, create/update/delete rulesets and associated rules/conditions where API-supported |
| `gh run` | List, view, watch/poll, cancel, rerun, delete, download artifacts, inspect jobs and logs |
| `gh search` | Search code, commits, issues, pull requests, repositories, and other GitHub search resources |
| `gh secret` | List/get/set/delete repository/organization/environment secrets; manage selected repository access for organization secrets |
| `gh ssh-key` | List, add, and delete SSH keys |
| `gh variable` | Get, list, set, and delete repository/organization/environment variables |
| `gh workflow` | List, view, enable, disable, and dispatch/run workflows |
| `gh auth` remote-adjacent actions | Only operations that are actual remote GitHub API actions and do not manage consumer credentials; authentication/login/configuration itself is excluded |
| `gh status` | Retrieve remote notifications, review requests, assigned issues/PRs, and related status data when supported |
| `gh licenses` | Retrieve GitHub-hosted license metadata/choices where the command uses remote GitHub data |
| `gh api`-reachable other domains | Typed repository/organization webhooks, notifications, deployments/statuses, environments, branch policies, check runs/suites, commit statuses and GitHub Packages metadata/version lifecycle; generic REST/GraphQL for remaining repository security and documented resources |

### 7.1 Command-family verification checklist

For every row above:

- [ ] Inspect the current `cli/cli/pkg/cmd/<family>` implementation and identify all remote requests.
- [ ] Separate API work from local git, filesystem, terminal, browser, or credential behavior.
- [ ] Record every remote verb/action and required GitHub permissions/scopes.
- [ ] Map every retained action to a typed operation.
- [ ] Map the operation to its HTTP operation name/route.
- [ ] Map the operation to an MCP tool.
- [ ] Add input/output schemas and examples.
- [ ] Add transport/domain/HTTP/MCP tests.
- [ ] Mark unsupported host/API/permission cases explicitly; never report them as implemented.
- [ ] Add the mapping and status to `docs/coverage.md` during implementation.

### 7.2 Local CLI functionality explicitly excluded

Examples of excluded behavior:

- `gh auth login/logout/status/refresh`, token discovery, credential storage, and local auth configuration;
- browser opening, terminal prompts, interactive selection, shell completion, aliases, and CLI configuration;
- `gh repo clone`, `gh gist clone`, local Git checkout, local branch/worktree creation, and local repository discovery;
- `gh pr checkout` and the local Git operations in `gh issue develop`;
- Codespace SSH/session attachment, opening a local editor, and local port forwarding process management (remote port metadata/configuration remains in scope);
- local cache, extension installation/execution, CLI self-update, and terminal-only output formatting;
- any command whose only effect is local filesystem/process interaction.

When a command mixes local and remote behavior, expose the remote API operation only.

## 8. GitHub API coverage contract

### 8.1 REST API

- Use the official GitHub REST API description/OpenAPI data as the endpoint inventory.
- The generic REST client must support documented REST methods, path parameters, query parameters, JSON bodies, pagination, and non-JSON/binary bodies/responses.
- All requests are relative to the configured REST base URL. Never accept arbitrary absolute URLs from HTTP/MCP callers.
- The client must preserve required API version, user-agent, content negotiation, and operation-specific preview headers.
- API paths must be encoded safely; path traversal and host changes are rejected.
- The generic endpoint is the fallback for every documented REST operation not yet represented by a typed domain method.
- Release asset uploads use the configured `uploadBaseUrl` (GitHub.com defaults to `uploads.github.com`; GHES defaults to the REST endpoint). The client does not trust or follow arbitrary upload URLs returned in release metadata.
- Download redirects must be validated and must not forward Authorization to a different host.
- Keep the OpenAPI source/version/update date in `docs/coverage.md`.

### 8.2 GraphQL API

- Provide generic query and mutation execution with variables and typed caller-supplied result types.
- Support errors returned together with partial data; do not discard either.
- Support cursor pagination and standard GraphQL connection patterns.
- Keep GitHub GraphQL host configuration separate from REST URL construction.
- Typed operations use GraphQL where required, including operations for which GitHub does not expose a REST equivalent.
- The generic GraphQL endpoint/tool is the fallback for every schema operation not represented by a typed convenience operation.
- Document schema/version limitations and preview headers.

### 8.3 GitHub Enterprise

- No assumption that the host is `github.com`.
- REST and GraphQL URLs are explicit client configuration.
- Web/browser links returned by operations use the configured web base URL where applicable.
- No hardcoded `api.github.com` in domain operations.
- Test URL construction with GitHub.com and enterprise-style API base paths.
- Do not silently rewrite Enterprise URLs or infer host mappings.

## 9. HTTP API contract

### 9.1 Handler factory

Proposed public shape:

```ts
const handler = createGitHubHttpHandler({
  github,
  basePath: "/v1",
  maxBodyBytes: 10 * 1024 * 1024,
});

const server = createServer(handler);
server.listen("/run/consumer/github.sock");
```

The consumer owns the server, socket path, permissions, listening state, shutdown, authentication, and authorization.

The handler must be compatible with Node's `http.RequestListener` contract and must not import or require a specific web framework.

### 9.2 Required routes

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/v1/health` | Liveness of the handler; no GitHub token disclosure |
| `GET` | `/v1/operations` | List operation descriptors and capabilities |
| `GET` | `/v1/operations/{name}` | Retrieve one operation's description and input schema |
| `POST` | `/v1/operations/{name}` | Execute a typed operation from the canonical registry |
| `GET` | `/v1/github/rest/{path}` | Generic REST read request |
| GitHub REST methods | `/v1/github/rest/{path}` | Generic REST request with query/body passthrough, limited to supported methods |
| `POST` | `/v1/github/graphql` | GraphQL query/mutation |

The operation route is deliberately uniform: its `name` maps to the same stable operation/tool name used by MCP. The route catalog avoids maintaining a second route table for every operation while still exposing a callable endpoint for every registered operation.

### 9.3 HTTP request/response behavior

- The operation route accepts a JSON object matching the operation's input schema.
- Successful typed operations return a consistent JSON envelope containing the operation result and relevant metadata.
- Generic REST preserves upstream status, content type, relevant headers, and body. JSON is not forced for binary responses.
- GraphQL accepts `query`, optional `operationName`, and `variables`; returns data, errors, and selected response metadata.
- GitHub rate-limit and request-ID headers are returned through a documented allowlist.
- The handler propagates request disconnect/abort to the upstream request.
- Malformed JSON, schema errors, unsupported methods, excessive body size, missing operation, and unknown routes use stable error responses.
- Upstream GitHub HTTP errors preserve status and safe response details. Internal implementation details and credentials are omitted.
- No HTTP route allows callers to set `Authorization`, `Host`, `X-GitHub-Api-Version`, arbitrary upstream base URLs, or transport configuration.
- Query and path input are encoded/validated; callers cannot escape the configured API host.
- Binary upload/download requests are streamed or bounded safely; tests must cover memory limits and content integrity.
- Do not add a separate endpoint implementation for an operation if it can be represented in the registry.

### 9.4 HTTP documentation deliverables

- full route reference and operation dispatch behavior;
- route input and output examples;
- error/status mapping;
- JSON and binary handling;
- TCP server example;
- Unix socket server example;
- guidance for consumer-owned authentication and authorization.

## 10. MCP contract

### 10.1 Server factory

Proposed public shape:

```ts
const mcpServer = createGitHubMcpServer({
  github,
  name: "azh-gh",
  version: packageVersion,
});

// Consumer selects transport and connects/disconnects the server.
```

The factory returns an MCP server instance without starting stdio, opening a port, or connecting a transport.

### 10.2 Tool naming and schemas

- MCP tool names use the same stable names as operation registry entries, for example `github_issue_get`, `github_pull_request_merge`, and `github_repository_list`.
- Generic tools are `github_rest_request` and `github_graphql_query`.
- Each tool's description explains its effect and required IDs/repository coordinates.
- Each tool has a strict input schema derived from the canonical operation schema.
- Optional parameters remain optional; the MCP schema must not accidentally make them required.
- Mutations and destructive operations are clearly identified.
- Pagination has explicit limits/cursors; a tool must not fetch an unbounded dataset by default.
- Large diffs, logs, artifacts, binary data, and long file contents must have explicit behavior/limits and must not be blindly placed into tool text output.
- Tool results return structured content where supported and a readable text summary.
- Tool errors include actionable GitHub status/validation information without exposing credentials.
- Register every operation in the registry; verify operation/tool parity by test.

### 10.3 MCP lifecycle and transport

- The package creates/registers the server only.
- The consumer creates the transport, connects it, and closes it.
- Support the transports exposed by the stable official SDK selected at implementation time.
- Do not implement MCP protocol framing manually.
- Do not make the package depend on process stdio or a listening HTTP server.
- Document transport compatibility and version requirements so the consumer can use the SDK types without hidden version conflicts.

## 11. Operation inventory by domain

The following is the minimum typed-operation plan. The exact method names and input/output types must be enumerated in `docs/coverage.md` before declaring each domain complete.

### 11.1 Repositories

- get repository; list repositories visible to the credential; search repositories;
- create, edit/update, delete, rename, fork, archive, unarchive, sync fork;
- default branch get/set; repository topics get/set;
- list branches/tags/refs; get/create/update/delete refs where supported;
- commits get/list; compare commits/branches; commit status/check information;
- contents get/create/update/delete; list directory contents; create Git blobs, trees, and commits where API-supported;
- collaborators list/add/remove, permissions and invitations;
- deploy keys list/add/delete;
- autolinks list/create/update/delete;
- repository rulesets get/list/create/update/delete/evaluate;
- repository languages, metadata, license, readme, parent/fork/network metadata;
- GitHub-hosted repository settings exposed by REST/GraphQL.

### 11.2 Issues

- get, list, search, create, update, close, reopen, delete, transfer;
- lock/unlock conversations; pin/unpin where available;
- labels and assignees list/set/add/remove;
- milestones list/get/create/update/delete;
- issue types list/get/set where available;
- comments list/create/update/delete and reactions;
- sub-issues add/remove/list and issue dependency relationships where available;
- issue linked PRs, artifacts, and issue status/metadata;
- preserve issue-vs-pull-request distinction because GitHub REST issue endpoints also return PR objects.

### 11.3 Pull requests

- get, list, search, create, update, close, reopen;
- merge with supported merge methods and mergeability checks;
- mark ready/draft; update head branch; revert;
- commits, changed files, diff/patch, review comments, conversation comments;
- checks/status rollup and workflow/check details;
- requested reviewers and teams add/remove/list;
- review threads list, resolve/unresolve, reply;
- review creation, dismissal, and review state;
- reactions and metadata.

### 11.4 Discussions and comments

- list/get/create/update/delete discussions where API-supported;
- category lookup;
- list/create/update/delete comments and replies;
- reactions list/add/remove;
- discussion/issue/PR comment operations must use separate typed inputs when their API identifiers or mutation semantics differ.

### 11.5 Projects

- list/get/create/copy/update/close/delete;
- link/unlink repositories;
- list/create/update/delete fields;
- list/add/create/update/archive/delete items;
- update field values and item status;
- mark template;
- support Projects V2 through GraphQL; Classic Projects REST API is retired and excluded.

### 11.6 Actions, workflows, and runs

- list/get workflows; enable/disable; dispatch workflow runs;
- list/get workflow runs; filter by branch/event/status;
- list/get jobs and step metadata;
- cancel, rerun, rerun failed jobs, delete runs where supported;
- poll/watch a run using a cancellable bounded polling helper;
- fetch logs and list/download artifacts;
- inspect workflow run attempts and related commit/check metadata;
- support environment/branch/ref dispatch inputs.

### 11.7 Releases and assets

- list/get/create/update/delete releases;
- list assets; upload, download, and delete assets;
- verify release assets where supported by GitHub CLI workflows;
- handle binary streams and upload URL redirects without forwarding credentials to untrusted hosts.

### 11.8 Gists

- list/get/create/update/rename/delete gists;
- list files and revisions/history where supported;
- download contents;
- local clone is excluded.

### 11.9 Search

- search repositories, code, issues, pull requests, commits, users, and other documented GitHub search categories;
- expose all relevant qualifiers, sort, order, and page limits;
- preserve incomplete results and rate-limit details;
- use correct endpoint-specific pagination/maximum result limits.

### 11.10 Users, organizations, and teams

- current authenticated user/profile;
- public user lookup and user metadata;
- list organizations available to the credential;
- organization membership and repository access where permission allows;
- teams list/get and team membership operations supported by GitHub;
- organization projects and organization repository metadata;
- never imply that a permission-restricted endpoint is available to every token.

### 11.11 Secrets and variables

- list/get metadata, set, and delete repository/organization/environment secrets;
- manage the selected repository allowlist for organization secrets;
- list/get/set/delete variables at supported scopes;
- retrieve GitHub's scope-specific public key and pass it to the consumer-provided LibSodium sealed-box provider for secret writes;
- never return secret plaintext; never store the plaintext in package state, logs, errors, or test snapshots;
- test encryption input/output and API request construction with fixtures;
- respect environment/repository/organization permission differences.

### 11.12 Keys and security resources

- SSH key list/add/delete;
- GPG key list/add/delete;
- ruleset list/get/create/update/delete/evaluate;
- repository security/Dependabot/code-scanning/secret-scanning metadata and supported mutations;
- attestations retrieval/download/inspection/verification and trusted-root handling;
- package/container registry and artifact metadata where the GitHub API provides it.

### 11.13 Codespaces

- list/create/view/update/delete codespaces for the authenticated user and list user codespaces for a repository;
- list organization-billed codespaces and per-member codespaces; manage organization Codespaces visibility and selected-user access; stop/delete a member's codespace;
- create from repository ID, repository path, or pull request; select machine types and configure ref/location/devcontainer/working directory/idle timeout/retention;
- start/stop, update machine/display name/recent folders, publish an unpublished codespace, and export/read export status;
- list repository machine types, devcontainer configurations, default creation attributes, and check devcontainer permission acceptance;
- codespace logs and port visibility/configuration remain planned; local SSH/session connection, port-forward processes, and editor launch remain excluded.

### 11.14 Agent tasks and Copilot-related endpoints

- inspect the current CLI command implementation and the public/private/preview API dependencies;
- expose create/list/get operations only where the GitHub host provides a documented or intentionally supported API;
- label preview/experimental operations as such;
- do not invent a stable contract for undocumented APIs;
- cover Copilot usage/metrics/admin APIs only when available to the configured credential and host.

### 11.15 Other REST/GraphQL domains

Review the GitHub REST OpenAPI inventory and GraphQL schema for remote operations missing from the command-family list, including:

- notifications and subscriptions;
- webhooks;
- deployments and deployment statuses;
- commit statuses and check suites/runs;
- environments and environment protection;
- invitations, memberships, and repository collaborators;
- packages and package versions;
- repository security features;
- licenses and metadata;
- starring, watching, and subscriptions;
- any other documented GitHub resource not covered above.

These may initially be reachable through the generic API. Add typed operations and MCP tools when required for CLI parity or a coherent first-class API.

## 12. Core behavior and edge cases

### 12.1 Authentication

- Request the token from the consumer-supplied provider for each upstream request (or another explicitly documented rotation-safe strategy).
- Set the Authorization header inside the client, not from caller-provided HTTP/MCP input.
- Never include tokens in returned data, errors, debug traces, or thrown messages.
- Do not forward credentials across a redirect to a different host.
- Support missing/expired/insufficient credentials with clear errors that preserve HTTP status and GitHub's permission/scope hints when returned.
- No implicit fallback to another user's token or another configured host.

### 12.2 Pagination

- Provide manual page/cursor access and bounded automatic pagination.
- Allow callers/tools to set maximum pages/items.
- Stop on cancellation, missing next cursor, or maximum result bounds.
- Preserve endpoint-specific caps and GitHub's search limits.
- Do not silently truncate: include a `hasMore`/cursor/limit indicator in the output.

### 12.3 Rate limits and retries

- Parse primary rate-limit and secondary rate-limit responses/headers.
- Expose remaining quota, reset time, and retry-after metadata.
- Default retries are limited to safe idempotent reads and explicitly retryable transient responses.
- Do not automatically replay mutations unless the operation is known safe/idempotent and the retry policy explicitly allows it.
- Respect `Retry-After` and reset headers; use bounded backoff and cancellation.
- Do not hide a rate-limit error behind repeated retries.

### 12.4 Errors

- Define typed errors for configuration/validation, authentication/authorization, REST API, GraphQL API, rate limits, timeout/abort, transport, and internal adapter failures.
- Preserve upstream status, safe response body, GitHub request ID, error code/message, field validation errors, and GraphQL partial data/errors.
- Error serialization is separately defined for direct TS, HTTP, and MCP.
- Never serialize request headers, credentials, or raw objects that can contain secrets.

### 12.5 Resource limits and streaming

- Configure maximum JSON request size for HTTP.
- Bound tool output, pagination, logs, diffs, file content, and metadata result count.
- Use streaming or bounded buffering for binary uploads/downloads.
- Propagate cancellation to streaming requests.
- Do not eagerly load entire release assets or workflow artifacts into memory without an explicit consumer request/limit.

## 13. Planned source layout

The source layout should keep domain code independent of transport adapters.

```text
src/
  client/
    github.client.ts
    github.client-options.ts
    credentials.ts
    rest.client.ts
    graphql.client.ts
    pagination.ts
    rate-limit.ts
    retry.ts
    errors.ts
    types.ts
  operations/
    operation.ts
    operation-registry.ts
    repository/
    issue/
    pull-request/
    review/
    comment/
    discussion/
    project/
    action/
    workflow/
    release/
    gist/
    search/
    organization/
    user/
    secret/
    variable/
    key/
    ruleset/
    codespace/
    attestation/
    agent-task/
    copilot/
    other/
  http/
    github-http-handler.ts
    operation-routes.ts
    rest-route.ts
    graphql-route.ts
    request-body.ts
    response.ts
    errors.ts
  mcp/
    github-mcp-server.ts
    operation-tools.ts
    rest-tool.ts
    graphql-tool.ts
    errors.ts
  index.ts
tests/
  client/
  operations/
  http/
  mcp/
  fixtures/
docs/
  coverage.md
  api.md
  http.md
  mcp.md
  security.md
.github/
  workflows/
```

Use singular filenames and keep naming consistent with the existing TypeScript packages. Do not create large generic utility abstractions unless multiple real call sites require them. The final structure may change after the first implementation slices, but client, operation, HTTP, and MCP responsibilities must remain separate.

## 14. Implementation work packages

Execute these work packages in order. Update the checkboxes and progress record in this README after each completed package so a later implementation session can resume without reconstructing the plan from chat history.

### WP-0 — Repository and package bootstrap

- [x] Inspect the current repository and existing branch/PR state before modifying files.
- [x] Mirror the relevant package conventions of `azh-ts-toolkit`: package name, ESM, Node 26, pnpm 12.30.1, TypeScript strict settings, build output, exports, and GitHub Packages publishing.
- [x] Create `package.json`, `pnpm-lock.yaml`, TypeScript configs, `.gitignore`, and initial `src/index.ts`.
- [x] Add scripts for build, typecheck, unit tests, and any required integration-style tests.
- [x] Ensure generated `dist/` is ignored and not committed.
- [x] Add the initial CI workflow.
- [x] Verify a clean frozen install, typecheck, test run, and build.

**Exit criteria:** complete. CI run [#52134313905](https://github.com/aliaksandrZh/azh-gh/actions/runs/52134313905) passed frozen install, typecheck, tests, build, and the generated-output/ignore check on Node.js 26. No runtime GitHub behavior is implemented in WP-0.

### WP-1 — Public API and configuration contracts

- [x] Finalize public export names and domain namespace convention (plural resource namespaces; generic `rest` and `graphql`).
- [x] Finalize client options and credential-provider signature; static token and provider are mutually exclusive.
- [x] Finalize one-host-per-client behavior; GitHub.com defaults and explicit three-URL Enterprise endpoints.
- [x] Finalize injectable fetch and per-request AbortSignal contracts.
- [x] Finalize REST/GraphQL request, response, pagination, and rate-limit types.
- [x] Add type-level tests for credential option contracts.
- [x] Document configuration semantics before implementing transports.

**Exit criteria:** core contracts are defined and tested in source. The transport/client implementation in WP-2/WP-3 must honor these types; any public API change requires updating this blueprint and tests.

### WP-2 — REST transport/client

- [x] Implement URL/path/query construction constrained to the configured host.
- [x] Implement consumer-provided token retrieval and Authorization header injection.
- [x] Implement API-version and default-header handling.
- [x] Implement JSON request/response processing and no-content responses.
- [x] Implement text, octet-stream, and streaming/binary responses.
- [x] Implement timeout and AbortSignal propagation.
- [x] Implement redirect policy that never forwards credentials across host boundaries.
- [x] Implement normalized REST errors, including request ID and validation details.
- [x] Implement Link-header parsing and bounded pagination, including explicit truncation state.
- [x] Implement rate-limit parsing and bounded retry policy that does not replay mutations.
- [x] Add unit tests for every item, including malformed URL/path and unsafe redirect cases.

**Exit criteria:** complete. CI run [#52136020774](https://github.com/aliaksandrZh/azh-gh/actions/runs/52136020774) passed frozen install, typecheck, REST/client tests, build, and the generated-output/ignore check. Tests cover JSON, no-content/304, text/binary raw responses, streaming request bodies, pagination bounds/truncation, rate limits, retries, credentials, and abort/timeout behavior.

### WP-3 — GraphQL transport/client

- [x] Implement GraphQL query and mutation requests against configured GraphQL URL.
- [x] Implement variables and operation-name support.
- [x] Preserve partial data when GraphQL returns both data and errors.
- [x] Normalize GraphQL errors with path/extensions where present.
- [x] Implement cursor pagination helpers and bounds.
- [x] Support configurable preview/feature headers.
- [x] Add tests for success, partial failure, full failure, pagination, cancellation, and Enterprise URLs.

**Exit criteria:** complete. CI run [#52136805268](https://github.com/aliaksandrZh/azh-gh/actions/runs/52136805268) passed frozen install, typecheck, unit tests, build, and the generated-output/ignore check. The composed client exposes REST and GraphQL through one shared configuration and credentials provider.

### WP-4 — Operation registry foundation

- [x] Define canonical operation descriptor and naming conventions.
- [x] Define JSON Schema validation contract for operation inputs.
- [x] Define operation result/error contract and read/write/destructive metadata.
- [x] Implement registry discovery and invocation against the shared GitHub client.
- [x] Add tests for registration, duplicate names, invalid input, invocation, and stable descriptors.
- [x] Keep operation descriptors independent of HTTP and MCP SDK types; registry imports only client operation contracts and JSON Schema.

**Exit criteria:** complete. CI run [#52137332982](https://github.com/aliaksandrZh/azh-gh/actions/runs/52137332982) passed frozen install, typecheck, registry/schema tests, build, and the generated-output/ignore check. A consumer can register typed operations, list/get immutable descriptors, validate input, and invoke operations through the same shared GitHub client context.

### WP-5 — Typed domain operations, batch A (core collaboration)

- [x] Repositories: get/list/create/update/delete/fork; branches; compare; contents; topics; repository search; rename/archive/unarchive; sync fork; refs/tags/commits; collaborators; deploy keys; autolinks; languages/contributors; branch protection; vulnerability alerts; Dependabot security updates (46 registered operations).
- [x] Repository rulesets: list/get/create/update/delete are implemented in the separate `github.rulesets` namespace (5 operations).
- [ ] Repository security remaining: Dependabot alert list/get/update/dismiss; Code Scanning alert list/get/update/dismiss/instances; Secret Scanning alert list/get/update/dismiss/locations; and repository/organization security configuration endpoints where the public API supports them.
- [x] Issues: get/list/create/update/close/reopen/delete; labels; assignees; comments; lock/unlock; reactions; transfer; pin/unpin; milestones; parent/sub-issues; ordering; dependencies; issue types (39 registered operations). Issue deletion uses GraphQL `deleteIssue`; pinning and issue-type assignment use GraphQL mutations.
- [x] Confirmed no separate issue attachment/artifact resource in the documented GitHub issue API; any newly discovered issue metadata belongs in WP-10 coverage audit.
- [x] Pull requests: lifecycle/merge; files/diff/commits/reviews; reviewer requests; ready/draft; update branch; revert; auto-merge; check runs; check suites; combined commit status; merge-state/review-decision metadata; fully paginated check/status rollup contexts (25 registered operations).
- [x] Reviews and comments: inline comments/replies/update/delete; dismiss review; review thread list/resolve/unresolve; inline-comment reactions; cursor-paginated nested thread comments (13 registered operations).
- [x] Add JSON Schema input validation and typed result contracts for every built-in operation.
- [x] Add unit tests for operation mapping, input validation, status metadata, pagination, and destructive classifications.
- [x] Add `docs/coverage.md` with the current `gh` command mapping and operation coverage status.

**Exit criteria:** complete. The core repository/issue/PR/review workflow is exposed through direct TypeScript namespaces and the canonical registry. CI run [#52143217677](https://github.com/aliaksandrZh/azh-gh/actions/runs/52143217677) passed install, typecheck, unit tests, build, and the generated-output/ignore check.

### WP-6 — Typed domain operations, batch B (collaboration and delivery)

- [x] Discussions: list categories/discussions, get, create/update, list/create/update/delete comments, reply, mark/unmark accepted answers, and add/list/remove reactions.
- [x] Projects V2: list/get/create/update/delete; list fields/items; add/delete/archive/unarchive items; update item positions and field values; create/update/delete custom fields; create draft issues; copy projects; link/unlink repositories; mark/unmark templates (22 registered operations).
- [ ] Projects V2 remaining: project views/status updates, team linking/collaborator administration, and additional project workflow metadata. Classic Projects REST API was sunset on April 1, 2025 and is excluded.
- [x] Actions workflows/runs/jobs: dispatch, enable/disable, run filters, watch, cancel/force-cancel, rerun/retry (including one job and optional debug/debugger), run deletion, fork-run approval, run approvals and pending deployment review.
- [x] Actions artifact, workflow-run, workflow-attempt, and job-log downloads through validated HTTPS redirects; external storage requests never receive GitHub credentials.
- [x] Actions watch/poll helper with bounded polling, timeout, and cancellation.
- [x] Actions workflow-run attempts: get run attempt, list jobs for attempt, and download attempt logs.
- [x] Releases: list/get/latest/by-tag/create/update/delete; list/delete/download assets through safe redirects.
- [x] Releases: binary asset upload through the configured trusted upload endpoint (`uploadBaseUrl`); custom Enterprise upload endpoint is supported.
- [ ] Releases: cryptographic asset/signature verification and trust-policy validation.
- [x] Gists: list/get/create/update/delete, including file add/update/delete via the Gists API.
- [x] Gists: list/get/create/update/delete comments; rename files through the Gist update endpoint's file map.
- [x] Gists: public/user/starred listings, forks, revisions, commit history, and star/unstar state.
- [x] Gists remaining: local clone is intentionally excluded because it is a local Git operation.
- [x] Search repositories, code, issues, pull requests, commits, and users with typed qualifiers and result metadata.
- [ ] Add schemas, types, tests, and gh command mappings for each operation.

**Exit criteria:** all these domains expose working direct TypeScript operations with deterministic tests.

### WP-7 — Typed domain operations, batch C (administration and extended API)

- [x] Users and organizations: current user/public user lookup, authenticated email list/add/delete and primary visibility management, organization list/get/members/repos/invitations, team list/get/members/repos, team membership get/add/remove, and organization membership get/set/remove.
- [ ] Users/organizations remaining: enterprise administration, organization/repository security configurations, and the remaining organization policy/settings endpoints where public API support exists.
- [x] Actions Variables: list/get/set/delete at repository, organization, and environment scopes.
- [x] Actions Secrets: list/get/public-key/set/delete at repository, organization, and environment scopes; set uses a caller-supplied LibSodium sealed-box provider and sends only ciphertext to GitHub.
- [x] Actions Secrets: list/set/add/remove selected repositories for organization secrets with selected visibility.
- [ ] Actions Secrets remaining: repository/organization secret synchronization workflows.
- [x] SSH and GPG public keys: list/add/delete for the authenticated account.
- [ ] Local key generation and file management are excluded; further account key metadata/verification operations remain subject to API availability.
- [x] Repository and organization rulesets: list/get/create/update/delete with typed scope handling (5 registered operations).
- [ ] Rulesets remaining: condition/rule builder convenience types and further policy metadata; generic payloads currently preserve GitHub's full documented ruleset schema.
- [x] Codespaces remote lifecycle, creation, machines, devcontainer metadata, export, and publish (25 registered operations).
- [ ] Codespace logs and port visibility/configuration; local SSH/tunnel/editor operations remain excluded.
- [x] Artifact Attestations: repository create/list, organization and user list/bulk-list/delete, organization repository listing, and credential-free signed bundle download (14 operations).
- [ ] Local attestation signature/identity verification and TUF trusted-root fetch/verification.
- [ ] Agent-task and Copilot operations where documented/available.
- [x] Notifications and thread subscriptions.
- [x] Repository and organization Webhooks: 23 operations for CRUD, configuration, deliveries, redelivery, ping, and repository push-test.
- [x] Deployments and deployment statuses: 7 operations for repository deployment creation/list/get/delete and status list/create/get.
- [x] Environments and custom deployment branch policies: 9 operations for CRUD and branch policy lifecycle.
- [x] Checks API: 12 operations for check runs/suites, annotations, rerequests, and auto-trigger preferences; writes require GitHub App authentication.
- [x] Commit statuses: 3 operations for combined status, status history, and status creation.
- [x] GitHub Packages: 27 operations for package metadata and version list/get/delete/restore across organization, authenticated-user, and named-user scopes; registry artifact push/pull protocols remain consumer responsibilities.
- [ ] Remaining REST/GraphQL domains: Dependabot alert records, Code Scanning alert lifecycle/instances, Secret Scanning alert lifecycle/locations, security configurations, Projects V2 views/team-collaborator administration, and Copilot/agent-task API availability.
- [ ] Add explicit availability/permission tests for security alerts/configuration, Code Scanning/Secret Scanning, Enterprise/organization policy endpoints, and any preview/host-restricted APIs.

**Exit criteria:** every remote gh command family is classified and either implemented as a typed operation or explicitly recorded as unavailable/unsupported with reason; generic REST/GraphQL still covers remaining API operations.

### WP-8 — HTTP adapter

- [x] Implement a Node-compatible handler factory; do not bind/listen.
- [x] Implement health endpoint.
- [x] Implement operation catalog and operation schema endpoints.
- [x] Implement operation dispatch endpoint backed by the canonical registry.
- [x] Implement generic REST passthrough using the configured REST client.
- [x] Implement GraphQL endpoint using the configured GraphQL client.
- [x] Implement method/path/query/body validation and request-size limits.
- [x] Implement JSON/text/binary response handling.
- [x] Implement status/error mapping and safe response-header allowlist.
- [x] Propagate request cancellation and configured timeouts.
- [ ] Expand HTTP tests to cover every route/method, upstream response class, binary edge case, and cancellation path.
- [x] Add examples for consumer-owned TCP and Unix socket servers.

**Exit criteria:** every registered operation is callable via HTTP and both generic API routes work against mocked upstream responses.

### WP-9 — MCP adapter

- [x] Keep MCP server/transport lifecycle with the consumer; no SDK runtime dependency is required by this package.
- [x] Implement an MCP-compatible tool catalog and dispatcher over the canonical registry.
- [x] Register every operation as a tool with the same stable name and input schema.
- [x] Add generic REST and GraphQL tools.
- [x] Add bounded JSON/text/binary output formatting.
- [x] Add read/write/destructive intent annotations.
- [x] Normalize tool errors and ensure credentials are not exposed.
- [x] Add tool parity, invocation, generic API, binary result, and output-limit tests.
- [x] Add a consumer integration guide showing how its own MCP SDK server maps tools/list and tools/call to this package.

**Exit criteria:** every registered operation is callable through the MCP tool dispatcher; the consumer controls server, transport, authorization, and lifecycle.

### WP-10 — Coverage audit and gap closure

- [ ] Compare the coverage matrix against current `cli/cli/pkg/cmd` remote command families.
- [ ] Compare generic REST support against the selected GitHub REST OpenAPI source/version.
- [ ] Audit GraphQL usage and operations, including mutations only available through GraphQL.
- [ ] Search for every use of a hardcoded GitHub host, API URL, credential lookup, environment read, or shell/process call.
- [ ] Verify Enterprise URL handling for each domain.
- [ ] Verify HTTP/MCP operation parity automatically.
- [ ] Resolve every coverage gap or document why it is impossible/unsupported on GitHub's side.
- [ ] Ensure experimental/private/permission-gated operations are clearly labeled rather than represented as universally available.

**Exit criteria:** no unknown coverage gaps remain; the coverage document records source, status, limitations, and tests for each command family/domain.

### WP-11 — Documentation, package delivery, and final verification

- [ ] Complete README usage and configuration sections.
- [ ] Complete direct TypeScript API reference.
- [ ] Complete HTTP route/contract reference.
- [ ] Complete MCP tool reference.
- [ ] Complete `docs/coverage.md` and security documentation.
- [ ] Add GitHub Enterprise examples.
- [ ] Add package installation/publishing instructions following `azh-ts-toolkit`.
- [ ] Add publishing workflow triggered by a matching version tag/manual dispatch.
- [ ] CI runs frozen install, typecheck, unit tests, and build without PAT secrets.
- [ ] Add tests checking generated `dist/` is not committed.
- [ ] Run all checks locally and in GitHub Actions; fix failures before declaring completion.
- [ ] Verify package exports by importing the built package in a clean consumer fixture.
- [ ] Review the final diff for unrelated files/configuration changes.

**Exit criteria:** a clean consumer can install and use the package; CI is green; docs and coverage matrix match the actual implementation; final PR is ready for merge to `main`.

## 15. Test matrix

All tests use injected/mocked fetch or transport. Unit tests must not require a GitHub PAT or depend on GitHub availability.

| Area | Required cases |
|---|---|
| Configuration | valid/invalid URLs; Enterprise paths; missing token provider; option defaults; no environment reads |
| Credentials | provider called for requests; rotation is observed; missing token; rejected provider; token never appears in output |
| REST | each HTTP method; query encoding; JSON; no content; text; binary; malformed JSON; upstream errors |
| Host/security | path traversal; absolute URL rejection; host mismatch; redirect to another host; Authorization not forwarded |
| Cancellation | abort before request; abort while pending; timeout; client disconnect |
| Pagination | next/last Link relations; opaque cursors; max pages/items; empty page; cancellation; endpoint limits |
| Rate limits | primary/secondary limit; Retry-After; reset headers; bounded retries; no unsafe mutation retry |
| GraphQL | query; mutation; variables; operation name; partial data + errors; cursor pagination; invalid payload |
| Domain operations | correct method/path/query/body; input validation; result decoding; permission/error behavior |
| HTTP | route dispatch; unknown route/tool; invalid input; status mapping; safe headers; size limits; JSON/binary streams |
| MCP | every registry operation registered; tool schema parity; tool call result; tool error; output limits; destructive metadata |
| Secrets | public-key retrieval; encryption payload; no plaintext returned/logged/snapshotted |
| Packaging | ESM imports; root/subpath exports; declarations; built consumer fixture; no committed `dist/` |

For each domain operation, test at least the request construction and response mapping. Shared helpers need their own edge-case tests. Do not substitute "mock the method under test" for testing the actual request path.

## 16. CI and release plan

Follow the relevant conventions of `azh-ts-toolkit`:

- Node.js 26;
- pnpm 12.30.1;
- ESM and TypeScript strict mode;
- `src/` as source and generated `dist/` excluded from Git;
- package exports point to built JS and declaration files;
- GitHub Packages scope `@aliaksandrzh`;
- no committed project-level authentication token or `.npmrc` secret.

Required CI checks on pushes and pull requests targeting `main`:

1. checkout;
2. install pnpm 12.30.1 and Node 26;
3. frozen dependency install;
4. typecheck;
5. unit tests;
6. build;
7. verify generated build output is not an unexpected tracked change;
8. optionally verify public package exports in a clean consumer fixture.

CI must not use a personal PAT or a live GitHub account. Do not add a live API test as a required check.

Publishing workflow:

- run on a version tag matching `package.json` or manual dispatch with an explicit version check;
- use `GITHUB_TOKEN` with only required `packages: write` permission;
- repeat typecheck/tests/build before publishing;
- publish to GitHub Packages;
- do not commit generated `dist/`.

Do not change unrelated workflow triggers, permissions, or CI behavior outside this package's requirements.

## 17. Documentation deliverables

README and docs must contain:

- package purpose, scope, non-goals, and consumer/package responsibility split;
- install/configure/use examples;
- credential provider contract and token rotation behavior;
- GitHub.com and Enterprise configuration;
- direct TypeScript client and domain operation API;
- HTTP route table, operation discovery, errors, binary handling, and TCP/Unix-socket examples;
- MCP factory, tool list/schema conventions, transport selection, and lifecycle example;
- operation/CLI/API coverage matrix with limitations;
- pagination, rate limits, retries, cancellation, timeouts, and error formats;
- security notes about caller authorization, credential isolation, host restrictions, redirects, and secret handling;
- Node/pnpm requirements, exports, CI, and GitHub Packages publishing.

Examples must be runnable against the actual exported API; do not leave placeholder APIs in the final documentation.

## 18. Acceptance criteria

The implementation is complete only when all criteria below are true:

1. The consumer can install `@aliaksandrzh/azh-gh` from GitHub Packages and import it without installing or running the `gh` CLI.
2. The consumer supplies all credentials/configuration; the package reads no machine-local configuration and stores no credentials.
3. The consumer can create a client and execute typed GitHub operations directly.
4. The consumer can mount the HTTP handler on its own Node server using either TCP or a Unix socket.
5. The consumer can create the MCP server and connect it through a transport selected by the consumer.
6. HTTP and MCP expose the same registered operation set and delegate to the same operation/client layer.
7. Generic REST supports all documented REST methods/path/query/body patterns required by GitHub APIs.
8. Generic GraphQL supports queries, mutations, variables, partial data/errors, and pagination.
9. The command coverage matrix accounts for all remote GitHub CLI command families and documents excluded local behavior.
10. GitHub.com and explicitly configured GitHub Enterprise endpoints work.
11. Pagination, rate limits, cancellation, timeouts, error mapping, and binary operations have tests.
12. Sensitive credentials are not exposed in logs, tool results, HTTP responses, or errors.
13. Tests do not require a real PAT or live GitHub API access.
14. CI passes frozen install, typecheck, tests, and build.
15. A clean consumer fixture can import and use the built package exports.
16. README and reference docs describe the implemented API, not planned or outdated APIs.
17. The final pull request contains no unrelated changes and is ready to merge to `main`.

## 19. Progress tracking

Update this table and the work-package checkboxes in the same PR whenever a work package is completed. This is the handoff point for future sessions; do not rely on conversation context to remember implementation status.

| Work package | Status | Completion evidence |
|---|---|---|
| WP-0 Repository/package bootstrap | Completed | CI run [#52134313905](https://github.com/aliaksandrZh/azh-gh/actions/runs/52134313905): frozen install, typecheck, Vitest, build, and generated-output/ignore check all passed. |
| WP-1 Public API/configuration contracts | Completed | Core client/configuration/request/response/pagination/rate-limit/error types are exported and type-tested. CI run [#52134686495](https://github.com/aliaksandrZh/azh-gh/actions/runs/52134686495) passed. |
| WP-2 REST transport/client | Completed | CI run [#52140616476](https://github.com/aliaksandrZh/azh-gh/actions/runs/52140616476) passed. Covers host/path protection, credentials, headers, JSON/raw/binary/streaming, body-less 2xx responses, rate limits, retry policy, pagination/truncation, timeout/abort, and allowlisted binary downloads without external credential forwarding. |
| WP-3 GraphQL transport/client | Completed | CI run [#52136805268](https://github.com/aliaksandrZh/azh-gh/actions/runs/52136805268) passed. Covers query/mutation, variables, partial data/errors, feature headers, cursor pagination, rate-limit retries for queries, Enterprise endpoints, abort/timeout, and composed client factory. |
| WP-4 Operation registry | Completed | CI run [#52137332982](https://github.com/aliaksandrZh/azh-gh/actions/runs/52137332982) passed. Covers typed descriptors, JSON Schema validation, duplicate/unknown operations, invocation, immutable metadata, sync/async handlers, and heterogeneous batch registration. |
| WP-5 Domain operations A: repositories/issues/PR/reviews | Completed | 123 typed operations: `repositories` 46, `issues` 39, `pullRequests` 25, `reviews` 13. CI run [#52143217677](https://github.com/aliaksandrZh/azh-gh/actions/runs/52143217677) passed. Extended rulesets/security administration remains in WP-7. |
| WP-6 Domain operations B: discussions/projects/Actions/releases/gists/search | In progress | Added six Search, twenty-eight Actions, twenty Gist, eleven Release, fifteen Discussion, and twenty-two Projects V2 operations. Gists now cover all remote REST resource families; Project V2 covers project/item/field/repository/template lifecycle. Actions has bounded run watching, run-attempt inspection, approval/deployment review, lifecycle controls, and credential-safe artifact/log downloads. CI run [#52145394187](https://github.com/aliaksandrZh/azh-gh/actions/runs/52145394187) passed. Remaining domain gaps are listed in the WP-6 checklist and `docs/coverage.md`. |
| WP-7 Domain operations C: administration/extended API | In progress | Added 7 user operations, 17 organization/team operations, 6 SSH/GPG key operations, 4 Actions variable operations, 5 ruleset operations, 9 Actions secret operations, 25 Codespaces operations, 10 notification operations, 23 repository/organization webhook operations, 7 deployment/status operations, and 14 artifact attestation operations. Secrets use an injected caller-owned LibSodium sealed-box provider; GitHub receives only ciphertext. Codespaces cover user/repository/PR creation, lifecycle, organization access administration, machines, devcontainer metadata, export, and publish; logs/ports remain. Notifications cover inbox listing, thread state, and subscriptions. CI run [#52149700997](https://github.com/aliaksandrZh/azh-gh/actions/runs/52149700997) passed typecheck, 262 tests, build, and generated-output/ignore checks. |
| WP-8 HTTP adapter | In progress | Implemented `createGitHubHttpHandler`, health/catalog/operation routes, generic REST and GraphQL routes, body limits, error mapping, cancellation, and streamed JSON/binary responses. CI run [#52146269933](https://github.com/aliaksandrZh/azh-gh/actions/runs/52146269933) passed; comprehensive route/error/cancellation test expansion and security audit remain. |
| WP-9 MCP adapter | Completed | `createGitHubMcpTools` and `registerGitHubMcpTools` expose the complete registry, generic REST/GraphQL tools, annotations, binary embedded resources, bounded streaming, and consumer integration docs. CI run [#52146269933](https://github.com/aliaksandrZh/azh-gh/actions/runs/52146269933) passed. |
| WP-10 Coverage audit/gap closure | In progress | Reconciled the current 413-operation inventory with the `gh` command matrix. Remaining specific gaps are recorded in WP-5/WP-6/WP-7 and `docs/coverage.md`; full `cli/cli`, REST OpenAPI, GraphQL, Enterprise, and security review remains. |
| WP-11 Documentation/package/final verification | In progress | README, API reference sections, coverage matrix, and PR progress summary are maintained. Clean-consumer fixture, complete HTTP reference, exhaustive MCP reference, Enterprise examples, package publishing workflow, and final security review remain. |

**Current implementation point:** the package exposes 413 typed operations across 28 namespaces, including repository/issue/PR collaboration, Actions, Releases and binary asset uploads, Discussions, Projects V2, organization/user administration, Webhooks, Notifications, Deployments, Environments, Checks, Commit statuses, GitHub Packages metadata/version lifecycle, and artifact attestation metadata/bundle retrieval. Classic Projects REST is retired and excluded. WP-6 and WP-7 still have documented typed-operation gaps. HTTP and MCP adapters remain in place; final coverage/security and package-consumer work remain. Keep implementation changes in `task-1-github-api-mcp` and keep the PR targeting `main`.

## 20. Development

Use Node.js 26 and pnpm 12.30.1. Generated files belong in `dist/` and are not committed. Keep source filenames singular and preserve the repository's existing formatting conventions.


## 21. Current implementation snapshot

This section is the current implementation handoff snapshot. The detailed work-package checklists and `docs/coverage.md` remain authoritative for individual operations.

### Implemented built-in domains

| Domain | Registered operations | Consumer TypeScript namespace |
|---|---:|---|
| Repositories | 46 | `github.repositories` |
| Issues | 39 | `github.issues` |
| Pull requests | 25 | `github.pullRequests` |
| Reviews | 13 | `github.reviews` |
| Search | 6 | `github.search` |
| Actions | 16 | `github.actions` |
| Users | 7 | `github.users` |
| Organizations/teams | 17 | `github.organizations` |
| SSH keys | 3 | `github.sshKeys` |
| GPG keys | 3 | `github.gpgKeys` |
| Actions variables | 4 | `github.variables` |
| Labels | 5 | `github.labels` |
| Milestones | 5 | `github.milestones` |
| Gists | 20 | `github.gists` |
| Releases | 10 | `github.releases` |
| Discussions | 15 | `github.discussions` |
| Projects V2 | 22 | `github.projects` |
| Rulesets | 5 | `github.rulesets` |
| Secrets | 9 | `github.secrets` |
| Codespaces | 18 | `github.codespaces` |
| **Total built-in operations** | **288** | **20 namespaces** |

The generic REST and GraphQL clients are additional API access surfaces. The MCP catalog exposes all 288 built-in operations plus `github_rest_request` and `github_graphql_query`.

### Adapter implementation

- HTTP: consumer-mounted Node `RequestListener`, operation catalog/dispatch, generic REST and GraphQL routes, JSON error mapping, request body limits, and streaming upstream responses.
- MCP: transport-independent tool catalog/dispatcher, read/write/destructive annotations, generic REST/GraphQL tools, bounded outputs, embedded binary resources, and a registrar callback.
- The consumer owns the HTTP server, MCP server, transport selection, authorization, credentials, and lifecycle. No daemon is started by the package.

### Remaining work

- Finish the unimplemented typed operations recorded as Planned in `docs/coverage.md`, especially additional org/user administration, attestations, packages, Check Runs edge cases, and extended repo/issue/PR APIs.
- Verify and complete HTTP/MCP adapter tests and run all checks on the latest branch head.
- Audit operation coverage against the current `gh` remote command families and the current GitHub REST API inventory.
- Finish security review, package consumer fixture, full documentation, and CI verification before the PR is considered complete.

The presence of generic REST/GraphQL access does not mean a command family is complete: every retained remote `gh` operation still requires an explicit coverage status in `docs/coverage.md`.
