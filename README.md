# @aliaksandrzh/azh-gh

A TypeScript library that exposes GitHub functionality to consuming applications through a shared GitHub client, an HTTP API handler, and an MCP server.

The consumer owns process lifecycle, credentials, and runtime configuration. This package does not start a daemon, read environment files, locate credentials, or persist tokens.

## Implementation plan

This document is the implementation plan for the initial release. Implementation is delivered through the feature branch and pull request targeting `main`.

### 1. Goals

- Provide a reusable Node.js/TypeScript package for GitHub operations.
- Cover the remote GitHub functionality exposed by `gh`: repositories, issues, pull requests, reviews, comments, search, Actions, releases, organizations, projects, discussions, and other GitHub API domains.
- Expose the same capabilities through:
  - a typed TypeScript client;
  - an HTTP request handler that the consumer can mount on its own HTTP server or Unix socket;
  - an MCP server with callable tools for an agent.
- Keep one shared client and operation layer. HTTP endpoints and MCP tools must delegate to the same operations rather than reimplementing GitHub behavior.
- Keep the package usable as a dependency without requiring a separately installed `gh` executable or a running `azh-gh` process.

### 2. Non-goals and ownership boundaries

The consumer is responsible for:

- obtaining, storing, rotating, and supplying GitHub tokens;
- choosing the GitHub host, including GitHub Enterprise configuration;
- supplying timeouts, API version, user-agent, proxy/transport, and other runtime configuration;
- starting and stopping HTTP servers and choosing TCP or Unix socket paths;
- creating and connecting MCP transports and managing their lifecycle;
- authorization between its own callers/agents and the exposed endpoints/tools;
- application-specific logging, secrets management, and process supervision.

This package must not:

- read `.env` or any consumer configuration files;
- read tokens from disk, environment variables, `gh auth`, keychains, or credential stores;
- persist or manage tokens;
- bind/listen on a TCP port or Unix socket by itself;
- spawn the `gh` CLI or require it at runtime;
- silently select a token or host using machine-local state.

Local CLI behavior is out of scope (for example browser launching, interactive login/logout, local configuration management, terminal prompts, and shell completion). The target is remote GitHub functionality.

### 3. Architecture

The package will have four layers:

1. **GitHub transport/client**
   - REST and GraphQL request execution.
   - Authentication through credentials supplied by the consumer.
   - GitHub.com and configurable GitHub Enterprise hosts/API endpoints.
   - API version and default headers.
   - Context/AbortSignal cancellation, request timeouts, and injectable fetch/HTTP transport.
   - REST and GraphQL error normalization without discarding useful response details.
   - REST Link-header and GraphQL cursor pagination.
   - Rate-limit metadata and a documented retry policy for retryable responses.
   - Raw REST and GraphQL methods as the complete escape hatch for GitHub API coverage.

2. **Domain operations**
   - Typed, reusable operations grouped by GitHub domain.
   - Shared request/response types and validation.
   - No dependency on HTTP routing or MCP SDK types.
   - Generic REST/GraphQL access remains available when a specialized operation is not present.

3. **HTTP adapter**
   - A handler/request-listener factory; it does not create or start a server.
   - The consumer mounts the handler on Node's HTTP server and may listen on either TCP or a Unix socket.
   - Routes delegate to the shared client/domain operations.
   - Generic REST and GraphQL proxy routes ensure access to the full GitHub API surface, including endpoints without specialized wrappers.
   - Structured JSON errors, predictable status codes, input validation, and request cancellation.
   - No token is returned in responses or logs.

4. **MCP adapter**
   - A factory that returns an MCP server instance; it does not start a process or choose a transport.
   - Tools are backed by the same domain operations as the HTTP adapter.
   - Tool names and input schemas are stable, explicit, and documented.
   - Generic REST and GraphQL tools provide fallback access to the complete API.
   - Tool errors are converted into actionable MCP errors without leaking credentials.

### 4. Consumer-facing API

The intended shape (names may be refined while implementing, but ownership boundaries must remain):

```ts
import {
  createGitHubClient,
  createGitHubHttpHandler,
  createGitHubMcpServer,
} from "@aliaksandrzh/azh-gh";

const github = createGitHubClient({
  tokenProvider,
  host: "github.com",
  // Optional API URL, API version, fetch/transport, timeout, and retry settings.
});

const httpHandler = createGitHubHttpHandler({ github });
const mcpServer = createGitHubMcpServer({ github });

// The consumer owns server and transport lifecycle:
// - mount httpHandler on its own Node HTTP server (TCP or Unix socket);
// - connect mcpServer to the MCP transport selected by the consumer.
```

The token provider is an injected contract. It must support the configured host and allow a consumer to supply or rotate credentials without reconstructing the domain/API layer. The package must never require a particular token storage implementation.

### 5. GitHub functionality scope

The initial implementation will include typed operations and corresponding MCP tools for the following domains. Exact operations will be enumerated in the API reference as they are implemented.

- **Repositories:** repository metadata, listing, creation, update, deletion, forks, collaborators, permissions, topics, branches, tags, refs, commits, comparisons, contents/files, trees, and repository settings exposed by the GitHub API.
- **Issues:** get/list/search, create/update, close/reopen, labels, assignees, milestones, issue types, sub-issues, issue dependencies, comments, and reactions.
- **Pull requests:** get/list/search, create/update, close/reopen, merge, draft/ready transitions, branch updates, changed files, commits, diff/patch, checks/statuses, and merge metadata.
- **Reviews and review comments:** list/create/dismiss reviews, request/remove reviewers, review threads, inline comments and replies, resolve/unresolve threads, and reactions.
- **Comments:** issue/PR conversation comments and their CRUD/reaction operations where supported by GitHub.
- **Search:** repositories, code, issues, pull requests, commits, users, and other search resources exposed by GitHub.
- **Actions:** workflows, workflow runs, jobs, reruns/cancellation, logs, artifacts, and workflow-related metadata.
- **Releases:** list/get/create/update/delete releases and release assets, including upload/download support where the GitHub API provides it.
- **Organizations and users:** organization/repository membership and team information, user/profile data, and related public/authorized resources.
- **Projects:** Projects (including Projects V2) and their items, fields, and mutations supported by GitHub.
- **Discussions:** list/read/create/update discussions, comments, and reactions where supported by GitHub.
- **Other remote API domains:** gists, notifications, webhooks, labels, milestones, rulesets, deploy keys, invitations, starring/watching, and other GitHub REST/GraphQL resources.

The domain list is not a restriction on API reach. Generic REST/GraphQL access must allow the consumer/agent to call GitHub API operations that do not yet have typed convenience methods or dedicated tools.

### 6. HTTP API

The HTTP adapter will expose:

- a health/readiness endpoint that does not disclose credentials;
- a REST passthrough endpoint preserving the GitHub HTTP method, path, query, and supported request body;
- a GraphQL endpoint accepting a query and variables;
- typed domain endpoints for the implemented high-level operations;
- consistent JSON response and error formats;
- pagination metadata and relevant GitHub rate-limit headers;
- request cancellation propagation and safe handling of upstream errors.

The adapter must not accept arbitrary upstream URLs or allow callers to override authentication/host headers. Requests are scoped to the GitHub host/API endpoint configured by the consumer. Upload/download endpoints will handle binary bodies and responses without corrupting them.

The HTTP contract, route table, schemas, and examples will be documented in the README/API reference. The consumer remains responsible for protecting the handler from unauthorized callers.

### 7. MCP tools

The MCP server will register domain-oriented tools corresponding to the typed operations:

- repository tools;
- issue tools;
- pull request tools;
- review and comment tools;
- search tools;
- Actions tools;
- release tools;
- organization/user tools;
- project and discussion tools;
- other implemented GitHub API domains.

In addition, generic REST and GraphQL tools will expose the complete GitHub API surface. Tool descriptions and JSON input schemas must clearly state required identifiers, pagination behavior, destructive effects, and expected results. Read and write operations must be distinguishable. The MCP server factory will accept the shared client and return an unconnected server instance; transport selection and connection belong to the consumer.

### 8. Testing strategy

- Unit tests for configuration validation, credentials injection/rotation, URL and host handling, request construction, pagination, rate-limit parsing, error mapping, and retry behavior.
- Domain operation tests using an injected mock fetch/transport. Tests must verify requests and decoded results, not just mocked method calls.
- HTTP tests covering every route family, methods, validation, status mapping, body handling, pagination, cancellation, and upstream errors.
- MCP tests covering tool registration, input schemas, invocation, successful results, failures, and delegation to the shared operations.
- Security tests ensuring authorization headers/tokens are not exposed in output, errors, or logs, and callers cannot redirect requests to arbitrary hosts.
- No test requires a real PAT or a live GitHub account. Optional live integration tests, if added, must be opt-in and must not be required by CI.

Tests must use normal per-test setup/teardown so mocks, handlers, and shared state do not leak between tests.

### 9. CI and package delivery

- Follow the package conventions of [azh-ts-toolkit](https://github.com/aliaksandrZh/azh-ts-toolkit): TypeScript ESM package, Node.js 26+, pnpm 12.30.1, source under `src`, generated `dist` not committed, declarations included in build output, and GitHub Packages publishing.
- CI on pushes and pull requests to `main` must install from the frozen lockfile and run typecheck, unit tests, and build.
- CI must verify the generated build does not introduce uncommitted changes to tracked source.
- CI must not need GitHub PAT secrets or live GitHub API access.
- A separate publishing workflow will publish version tags to GitHub Packages after checks pass.
- Package exports and installation instructions will be documented.

### 10. Documentation deliverables

- Installation from GitHub Packages.
- Consumer configuration and token-provider contract.
- Complete public TypeScript API reference.
- HTTP route reference with request/response examples.
- MCP tool reference with input/output examples.
- Examples showing consumer-owned Node HTTP server on TCP and Unix socket.
- Example showing consumer-owned MCP transport setup.
- GitHub Enterprise configuration.
- Error, pagination, rate-limit, timeout, and retry behavior.
- Security and authorization responsibilities.

### 11. Acceptance criteria

The initial release is complete when:

1. A consumer can install the package and construct a client using only its own credentials/configuration.
2. The consumer can use the typed API without starting any process.
3. The consumer can mount the HTTP handler on its own TCP or Unix-socket Node server and successfully execute GitHub operations.
4. An MCP client can connect through a consumer-selected transport and invoke the domain tools.
5. HTTP endpoints and MCP tools delegate to the same operation/client layer.
6. Generic REST and GraphQL interfaces can reach GitHub API resources without dedicated wrappers.
7. GitHub.com and configured GitHub Enterprise hosts work.
8. Unit tests cover the client, domain operations, HTTP adapter, and MCP adapter.
9. CI passes typecheck, tests, and build without PAT secrets.
10. README/API documentation is sufficient to integrate the package without reading its implementation.

## Development

The implementation will use the repository's pinned Node.js and pnpm versions. Generated output is built locally/for publishing and is not committed.
