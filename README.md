# @aliaksandrzh/azh-gh

A Node.js library for GitHub REST and GraphQL APIs. It provides one configured client, 413 typed operations, a consumer-mounted HTTP handler, and an MCP tool catalog/dispatcher.

The package is designed to be installed as a dependency. It does not run as a daemon or replace the `gh` CLI.

> **Current implementation:** 413 typed operations across 28 namespaces are implemented. The package provides direct TypeScript, HTTP, and MCP access to the same operation registry. This is substantial GitHub API coverage, not a claim of complete `gh` CLI parity. The exact implemented surface and known gaps are recorded in [docs/coverage.md](docs/coverage.md).

## Requirements

- Node.js 26 or newer.
- ESM.
- No runtime third-party dependencies.

## Installation

The package is configured for GitHub Packages. The publishing workflow is still tracked separately in [issue #17](https://github.com/aliaksandrZh/azh-gh/issues/17); the package is not yet available to install until it has been published.

Configure the GitHub Packages registry in the consuming project:

```ini
@aliaksandrzh:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

Provide `NODE_AUTH_TOKEN` through the consuming environment or CI secret store. Do not commit the token or a file containing its value. After the package is published, install it with:

```bash
pnpm add @aliaksandrzh/azh-gh
```

## Quick start

The consumer supplies the GitHub credential. A token provider is useful when credentials can rotate because it is called for upstream requests.

```ts
import { createGitHubClient } from "@aliaksandrzh/azh-gh";

const github = createGitHubClient({
  tokenProvider: async ({ api, host, signal }) =>
    credentialStore.getGitHubToken({ api, host, signal }),
});

const issue = await github.issues.get({
  owner: "octo-org",
  repo: "octo-repo",
  issueNumber: 123,
});

const response = await github.rest.request({
  path: "/repos/octo-org/octo-repo",
});

const viewer = await github.graphql.request({
  query: "query { viewer { login } }",
});
```

A static token can also be supplied directly:

```ts
const github = createGitHubClient({ token: process.env.GITHUB_TOKEN! });
```

The package does not read environment variables itself. The example reads the variable in consumer code and passes its value to the client.

## Client configuration

`createGitHubClient(options)` accepts exactly one credential source: `token` or `tokenProvider`.

Common options:

| Option | Purpose |
|---|---|
| `token` | Static token supplied by the consumer. Mutually exclusive with `tokenProvider`. |
| `tokenProvider` | Sync or async provider called for REST/GraphQL requests. Receives the API kind, configured host, and optional abort signal. |
| `endpoints` | REST, GraphQL, and web URLs for one GitHub host. Omit for GitHub.com. |
| `apiVersion`, `userAgent` | API version and User-Agent configuration. |
| `fetch` | Optional Fetch implementation supplied by the consumer. |
| `timeoutMs`, `retry` | Request timeout and bounded retry policy. Set `retry: false` to disable retries. |
| `downloadHosts` | Allowed HTTPS hosts for external download redirects. |
| `secretEncryptionProvider` | Consumer-supplied LibSodium sealed-box implementation for Actions secret writes. |

For GitHub Enterprise, provide all three host URLs:

```ts
const github = createGitHubClient({
  tokenProvider,
  endpoints: {
    restBaseUrl: "https://github.example.com/api/v3",
    graphqlUrl: "https://github.example.com/api/graphql",
    webBaseUrl: "https://github.example.com",
  },
});
```

A client is bound to one configured GitHub host. Create separate clients when the consumer needs different hosts or credentials.

## API surfaces

### REST

`github.rest` provides:

- `request()` for typed JSON responses and response metadata;
- `requestRaw()` for an unconsumed Fetch `Response`;
- `upload()` for binary uploads to the configured GitHub upload endpoint;
- `download()` and `downloadUrl()` for downloads and signed external URLs;
- `paginate()` for bounded Link-header pagination.

REST paths are relative to the configured API host. The client does not accept arbitrary absolute URLs. External download redirects must use HTTPS and an allowed hostname; GitHub credentials and original caller headers are not forwarded to external storage hosts.

### GraphQL

`github.graphql` provides `request()` for queries and mutations and `paginate()` for cursor connections. Responses preserve partial data and normalized GraphQL errors. Automatic retries are limited to retry-safe query requests; mutations are not replayed automatically.

### Typed operations and registry

Domain-specific methods are available directly on the client, for example `github.repositories`, `github.issues`, and `github.pullRequests`.

Every typed operation is registered in `github.operations`. The registry provides:

- `list()` to inspect operation descriptors;
- `get(name)` to inspect one operation and its input schema;
- `invoke(name, input, signal)` to validate and execute an operation.

The registry is also the source of truth for the HTTP operation routes and MCP tool catalog. Operation metadata distinguishes `read`, `write`, and `destructive` actions. These labels describe intent; they do not replace consumer authorization.

## Implemented typed-operation coverage

The following inventory describes the current built-in API, not the full set of possible endpoints reachable through generic REST or GraphQL.

| Area | Namespace | Operations | Implemented coverage |
|---|---|---:|---|
| Core collaboration | `repositories` | 46 | Repository lifecycle, branches, refs, tags, commits, compare, contents, topics, collaborators, deploy keys, autolinks, languages/contributors, branch protection, vulnerability-alert state, and Dependabot security-fix state. |
| Core collaboration | `issues` | 39 | Issue lifecycle, comments, labels/assignees, locks, reactions, transfer, pinning, milestones, sub-issues, dependencies, and issue types. |
| Core collaboration | `pullRequests` | 25 | Pull request lifecycle and merge, files/diff/commits, reviews/reviewer requests, draft/ready, branch update, revert, auto-merge, check/status lookups. |
| Core collaboration | `reviews` | 13 | Inline comments/replies, review dismissal, review threads, thread resolution, nested thread comments, and reactions. |
| Search and automation | `search` | 6 | Repository, code, issue, pull request, commit, and user search. |
| Search and automation | `actions` | 28 | Workflow and run lifecycle, dispatch, jobs and attempts, polling/watch, reruns, approvals, pending deployment review, artifacts, and credential-safe log downloads. |
| Collaboration | `discussions` | 15 | Categories, discussions, comments/replies, accepted answers, and reactions through GraphQL. |
| Collaboration | `gists` | 20 | Gist and comment lifecycle, public/user/starred lists, forks, revisions/history, and stars. |
| Releases | `releases` | 11 | Release lifecycle/latest/by-tag and asset list/upload/download/delete. |
| Project management | `projects` | 22 | Projects V2 project/field/item lifecycle, draft issues, repository links, copy, and templates. |
| Accounts and administration | `users` | 7 | Authenticated/public user lookup and account email operations. |
| Accounts and administration | `organizations` | 17 | Organization lookup, members, teams, team membership/repositories, organization repositories, invitations, and membership lifecycle. |
| Accounts and administration | `sshKeys` | 3 | Authenticated-account SSH key list/add/delete. |
| Accounts and administration | `gpgKeys` | 3 | Authenticated-account GPG key list/add/delete. |
| Actions configuration | `variables` | 4 | Actions variable operations at supported repository, organization, and environment scopes. |
| Actions configuration | `secrets` | 9 | Secret metadata/CRUD and organization selected-repository access. Writes use the consumer-supplied sealed-box provider. |
| Repository policy | `rulesets` | 5 | Repository and organization ruleset list/get/create/update/delete. |
| Development environments | `codespaces` | 25 | Codespace lifecycle, creation, machines, devcontainer metadata/permissions, export/publish, and organization access administration. |
| Notifications | `notifications` | 10 | Inbox/repository notification listing, thread read/done state, repository read state, and subscriptions. |
| Repository metadata | `labels` | 5 | Label list/get/create/update/delete. |
| Repository metadata | `milestones` | 5 | Milestone list/get/create/update/delete. |
| Integrations | `webhooks` | 23 | Repository/organization webhook CRUD, config, deliveries, redelivery, ping, and repository push-test. |
| Deployment | `deployments` | 7 | Deployment lifecycle and deployment status list/create/get. |
| Deployment | `environments` | 9 | Environment CRUD and custom deployment branch-policy lifecycle. |
| Checks and statuses | `checks` | 12 | Check runs/suites, annotations, rerequests, and trigger preferences. Some write operations require GitHub App authentication. |
| Checks and statuses | `commitStatuses` | 3 | Combined commit status, status history, and status creation. |
| Packages | `packages` | 27 | Package/version metadata lifecycle for organization, authenticated-user, and named-user scopes. |
| Supply chain | `attestations` | 14 | Attestation creation/listing/deletion and credential-safe signed bundle download. |
|  | **Total** | **413** | **28 namespaces** |

All built-in operations are available through the TypeScript client and the shared operation registry. The HTTP and MCP adapters expose the same registered operation set. See [docs/coverage.md](docs/coverage.md) for the detailed endpoint-by-endpoint inventory, permissions, and CLI coverage status.

## HTTP handler

The package exports `createGitHubHttpHandler({ github, basePath?, maxBodyBytes? })`. It returns a Node.js `RequestListener`; it does not create or start an HTTP server.

```ts
import { createServer } from "node:http";
import {
  createGitHubClient,
  createGitHubHttpHandler,
} from "@aliaksandrzh/azh-gh";

const github = createGitHubClient({ tokenProvider });
const handler = createGitHubHttpHandler({
  github,
  basePath: "/v1",
  maxBodyBytes: 10 * 1024 * 1024,
});

const server = createServer(handler);
server.listen(3000, "127.0.0.1");
// The consumer owns server startup, authorization, and shutdown.
```

Default routes:

| Method | Route | Description |
|---|---|---|
| GET | `/v1/health` | Handler liveness. |
| GET | `/v1/operations` | Operation catalog. |
| GET | `/v1/operations/{name}` | Operation descriptor and input schema. |
| POST | `/v1/operations/{name}` | Execute a typed operation. |
| GET/HEAD/POST/PUT/PATCH/DELETE | `/v1/github/rest/{path}` | Generic REST request. |
| POST | `/v1/github/graphql` | Generic GraphQL query or mutation. |

The default base path is `/v1`; the default maximum request body is 10 MiB. JSON results are returned as JSON. Binary/download responses are streamed. See [docs/http.md](docs/http.md) for route behavior, error mapping, and examples.

## MCP tool catalog and dispatcher

The package exports `createGitHubMcpTools({ github, maxOutputBytes?, maxBinaryBytes? })` and `registerGitHubMcpTools(registrar, options)`.

```ts
import {
  createGitHubClient,
  createGitHubMcpTools,
} from "@aliaksandrzh/azh-gh";

const github = createGitHubClient({ tokenProvider });
const tools = createGitHubMcpTools({ github });

const definitions = tools.list();
const result = await tools.call("github_issue_get", {
  owner: "octo-org",
  repo: "octo-repo",
  issueNumber: 123,
});
```

The catalog includes every registered operation plus `github_rest_request` and `github_graphql_query`. The package does not create an MCP server or choose/connect a transport. The consumer adapts `list()` and `call()` to its MCP SDK and applies caller authorization.

Default output limits are 512 KiB for JSON/text and 5 MiB for binary resources. Oversized results return an error; use the HTTP adapter to stream large or binary responses. See [docs/mcp.md](docs/mcp.md) for integration details.

## Credentials and security

The consumer is responsible for acquiring, storing, rotating, and revoking credentials, authenticating its own callers, and authorizing access to operations.

The package:

- does not read `.env`, shell variables, `gh` configuration, local credential stores, or keychain data;
- does not persist or manage tokens;
- binds requests to the configured GitHub host and does not accept arbitrary REST URLs;
- prevents callers from overriding authentication and host-control headers;
- does not forward GitHub credentials to external download hosts;
- bounds pagination, retries, timeouts, HTTP request bodies, and MCP output;
- distinguishes read, write, and destructive operations in registry metadata.

Actions secret writes require a `secretEncryptionProvider` supplied by the consumer. The provider implements GitHub's LibSodium sealed-box encryption contract; the package does not include or implement cryptographic primitives. Plaintext secret values are encrypted for the GitHub request and are not returned by the API.

The HTTP handler and MCP dispatcher do not implement application authentication or authorization. Do not expose them to untrusted callers without protecting them in the consuming application. See [docs/security.md](docs/security.md).

## Known gaps and follow-up work

The current operation set is not full `gh` parity. Remaining work is tracked independently:

### API coverage

- [#2 Dependabot alert operations](https://github.com/aliaksandrZh/azh-gh/issues/2)
- [#3 Code Scanning alert operations](https://github.com/aliaksandrZh/azh-gh/issues/3)
- [#4 Secret Scanning alerts, locations, and bypass requests](https://github.com/aliaksandrZh/azh-gh/issues/4)
- [#5 Repository and organization security configuration](https://github.com/aliaksandrZh/azh-gh/issues/5)
- [#6 Remaining Projects V2 operations](https://github.com/aliaksandrZh/azh-gh/issues/6)
- [#7 Enterprise and organization/repository administration](https://github.com/aliaksandrZh/azh-gh/issues/7)
- [#8 Actions secret synchronization workflows](https://github.com/aliaksandrZh/azh-gh/issues/8)
- [#9 Strongly typed ruleset rule/condition builders](https://github.com/aliaksandrZh/azh-gh/issues/9)
- [#10 Artifact attestation signature and trust verification](https://github.com/aliaksandrZh/azh-gh/issues/10)
- [#11 Public Copilot and agent-task API audit](https://github.com/aliaksandrZh/azh-gh/issues/11)
- [#12 `gh status` aggregation and remaining remote CLI parity](https://github.com/aliaksandrZh/azh-gh/issues/12)
- [#13 Comprehensive `gh`, REST, GraphQL, and Enterprise coverage audit](https://github.com/aliaksandrZh/azh-gh/issues/13)

### Adapter, packaging, and release

- [#14 HTTP adapter route, streaming, cancellation, and security tests](https://github.com/aliaksandrZh/azh-gh/issues/14)
- [#15 MCP adapter security and integration audit](https://github.com/aliaksandrZh/azh-gh/issues/15)
- [#16 Clean consumer fixture for the built package](https://github.com/aliaksandrZh/azh-gh/issues/16)
- [#17 GitHub Packages publishing workflow](https://github.com/aliaksandrZh/azh-gh/issues/17)
- [#18 Complete API, HTTP, MCP, Enterprise, and security documentation](https://github.com/aliaksandrZh/azh-gh/issues/18)
- [#19 Final verification and merge-readiness review](https://github.com/aliaksandrZh/azh-gh/issues/19)

Explicit exclusions and API limitations:

- GitHub Projects (classic) is retired; only Projects V2 is in scope.
- Codespaces SSH logs, local port forwarding/tunnels, and editor launch are CLI/local behavior, not implemented REST operations.
- GitHub Packages operations manage package/version metadata; registry protocols for pushing and pulling artifacts remain the consumer's responsibility.
- Attestation bundle retrieval is implemented; signature, certificate, identity, Rekor, and TUF trust verification are not.
- Local Git operations, shell/process execution, browser/editor interaction, and credential discovery remain outside the package.

## Development and verification

The repository uses Node.js 26 and pnpm 12.30.1.

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
```

Tests use mocked transports and do not require a GitHub PAT or live GitHub API access. The current PR's latest reported CI run passed on commit `1f28bb5a5420c56279f4ceb0b52786b7d8384dd4`; CI must pass again on the final PR head before merge.

## Documentation

- [API and client contracts](docs/api.md)
- [Detailed GitHub CLI and API coverage matrix](docs/coverage.md)
- [HTTP adapter](docs/http.md)
- [MCP tool integration](docs/mcp.md)
- [Security responsibilities](docs/security.md)
