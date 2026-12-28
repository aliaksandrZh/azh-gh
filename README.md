# @aliaksandrzh/azh-gh

A TypeScript package for building applications against the GitHub REST and GraphQL APIs.

The package consumer owns credentials, token refresh, caller authorization, and Fetch transport injection. The package does not discover credentials or read environment variables, `.env` files, `gh auth`, local configuration files, keychains, or credential stores.

## Client configuration contract

The public `GitHubClientOptions` type accepts exactly one credential source:

- `token`: a static token supplied by the consumer.
- `tokenProvider`: a synchronous or asynchronous function called when a REST or GraphQL request needs a token.

```ts
import type {
  GitHubClientOptions,
  GitHubTokenProvider,
} from "@aliaksandrzh/azh-gh";

const tokenProvider: GitHubTokenProvider = async ({
  api,
  host,
  signal,
}) => {
  // Obtain or refresh a token using the consumer's own credential system.
  // api is "rest" or "graphql"; host includes a non-default port if configured.
  return consumerTokenService.getToken({ api, host, signal });
};

const options: GitHubClientOptions = {
  tokenProvider,
  apiVersion: "2022-11-28",
  userAgent: "my-application",
  timeoutMs: 30_000,
  retry: {
    maxRetries: 2,
    baseDelayMs: 250,
    maxDelayMs: 5_000,
    retryableStatusCodes: [408, 429, 500, 502, 503, 504],
  },
};
```

A static token can be supplied instead:

```ts
const options: GitHubClientOptions = {
  token: consumerSuppliedToken,
};
```

The two credential properties are mutually exclusive. Missing or conflicting credential sources, invalid tokens, unsupported options, and invalid endpoint/retry values are rejected during configuration normalization with `GitHubConfigurationError`. A token provider that throws or returns an invalid token produces `GitHubCredentialError`.

The token provider receives the API kind, the configured API host, and the request's optional `AbortSignal`. It is called for each request that needs credentials; token values are not cached or persisted by this package. The consumer remains responsible for ensuring the supplied credential has the permissions required by the requested GitHub API operation.

## GitHub.com and GitHub Enterprise endpoints

Omitting `endpoints` selects the GitHub.com defaults:

| Setting | Default |
| --- | --- |
| REST | `https://api.github.com` |
| GraphQL | `https://api.github.com/graphql` |
| Web | `https://github.com` |
| Upload | `https://uploads.github.com` |

A GitHub Enterprise host must configure all three primary endpoints explicitly:

```ts
const options: GitHubClientOptions = {
  tokenProvider,
  endpoints: {
    restBaseUrl: "https://github.example.com/api/v3",
    graphqlUrl: "https://github.example.com/api/graphql",
    webBaseUrl: "https://github.example.com",
    // Optional. Defaults to restBaseUrl for Enterprise.
    uploadBaseUrl: "https://github.example.com/api/v3",
  },
};
```

Endpoints must be absolute HTTPS URLs without embedded credentials, query strings, or fragments. HTTP is accepted only for loopback hosts (localhost, 127.0.0.1, and ::1), to support local test servers. Trailing path slashes are normalized.

## Transport options

- `fetch`: a consumer-supplied Fetch-compatible implementation; defaults to `globalThis.fetch`.
- `apiVersion`: defaults to `2022-11-28`.
- `userAgent`: defaults to `azh-gh`.
- `timeoutMs`: defaults to `30_000` and must be a positive 32-bit integer.
- `retry`: defaults to two retries, a 250 ms base delay, a 5,000 ms maximum delay, and status codes 408, 429, 500, 502, 503, and 504. Set it to `false` to disable retries. REST retries only `GET` and `HEAD`; GraphQL retries only one explicitly declared read-only `query` operation. Mutations, other REST methods, and ambiguous GraphQL documents are never replayed automatically. Retries are bounded by `maxRetries`; ordinary failures use capped exponential backoff. Primary rate limits wait until their reset time, while secondary rate limits honor `Retry-After` or wait at least one minute when GitHub identifies the secondary limit.
- `downloadHosts`: exact hostnames or DNS suffixes (prefixed with `.`) allowed for external download redirects. Defaults include `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, `.blob.core.windows.net`, and `.s3.amazonaws.com`.

The public request, response, pagination, REST client, GraphQL client, and composed client factory contracts are exported from the package root.

## Security boundary

This package never reads machine credentials, stores tokens, or persists consumer configuration. A token provider should retrieve credentials from the consumer's own system and should not log or persist values on behalf of this package. External download hosts are configuration, not a way to send GitHub credentials to arbitrary destinations.


## REST client

Create a standalone REST client with the consumer-supplied configuration:

```ts
import { createGitHubRestClient } from "@aliaksandrzh/azh-gh";

const rest = createGitHubRestClient({
  tokenProvider: async ({ api, host, signal }) =>
    tokenService.getToken({ api, host, signal }),
});

const repository = await rest.request<{ id: number; full_name: string }>({
  path: "/repos/octo-org/octo-repo",
});

const issues = await rest.paginate<{ number: number }>({
  path: "/repos/octo-org/octo-repo/issues",
  query: { state: "open", per_page: 100 },
});
```

All request paths are relative to the configured REST base path and must start with `/`. The client rejects absolute URLs, path traversal, and attempts to override authentication or host-managed headers. Query records support primitive values and arrays; object/array request bodies are JSON-serialized, while binary, FormData, URLSearchParams, and stream bodies are passed through to Fetch.

- `request` parses JSON responses and returns status, headers, request ID, rate-limit metadata, and typed data.
- `requestRaw` returns the unconsumed Fetch `Response` for text, binary, and streaming responses.
- `upload` sends binary content to the configured upload endpoint and includes the consumer credential only for that configured endpoint.
- `download` follows a bounded number of redirects. GitHub API redirects remain inside the configured REST path; external redirects require HTTPS and an allowlisted hostname. GitHub credentials and caller headers are not forwarded to external hosts.
- `downloadUrl` fetches signed external URLs without GitHub credentials and validates every redirect against the same HTTPS host allowlist.
- `paginate` follows the GitHub `Link` header's `rel="next"` URL, bounded by 10 pages and 1,000 items by default. Set `maxPages`, `maxItems`, and `getItems` for endpoint-specific results. The returned `nextUrl` is the next page URL when GitHub supplies one; `truncated` indicates that a configured bound stopped traversal.

All network calls use the injected Fetch implementation, consumer token source, and request `AbortSignal`. A single timeout budget covers credential resolution, network attempts, and retry backoff. Caller cancellation is propagated through the same phases. The caller owns consumption of a raw REST response body after `requestRaw` returns.

Errors expose request IDs and rate-limit metadata when GitHub supplies them. HTTP messages, validation details, GraphQL error messages/extensions, and transport URLs are normalized to prevent configured credentials, sensitive request header/variable values, and signed URL query strings from leaking through errors.

## Operation registry

The operation registry is the canonical execution and metadata layer for direct operations and future adapters. It is intentionally independent of the composed client factory: provide the REST and GraphQL clients already configured by the consumer.

```ts
import {
  GitHubOperationRegistry,
  type GitHubOperationDefinition,
} from "@aliaksandrzh/azh-gh";

interface RepositoryInput {
  readonly owner: string;
  readonly repo: string;
}

const operations = new GitHubOperationRegistry({
  github: { rest, graphql },
});

const getRepository: GitHubOperationDefinition<
  RepositoryInput,
  { id: number; full_name: string }
> = {
  name: "github_repository_get",
  domain: "repository",
  action: "get",
  description: "Get a repository by owner and name.",
  access: "read",
  inputSchema: {
    type: "object",
    properties: {
      owner: { type: "string", minLength: 1 },
      repo: { type: "string", minLength: 1 },
    },
    required: ["owner", "repo"],
    additionalProperties: false,
  },
  execute: async (input, context) => {
    const response = await context.github.rest.request<{ id: number; full_name: string }>({
      path: `/repos/${input.owner}/${input.repo}`,
      signal: context.signal,
    });
    if (response.data === undefined) throw new Error("GitHub returned no repository data");
    return response.data;
  },
};

operations.register(getRepository);

const descriptors = operations.list();
const repository = await operations.invoke<{ id: number; full_name: string }>(
  "github_repository_get",
  { owner: "octo-org", repo: "octo-repo" },
);
```

Definitions contain a stable `name`, `domain`, `action`, `description`, access classification (`read`, `write`, or `destructive`), an object `inputSchema`, an optional `outputSchema`, and an `execute` handler. `registerMany` composes definitions from separate domain modules atomically. Duplicate names and invalid definitions are rejected with typed errors.

`list()` and `get()` return frozen descriptor snapshots. Nested schemas are cloned when registered and deeply frozen; executable handlers remain private to the registry and are never included in descriptor metadata. Access classifications are metadata for consumers and adapters; the registry does not decide whether a caller is authorized to perform an operation.

Before a handler runs, `invoke()` clones and validates a plain JSON object against its input schema. Unsupported JavaScript values such as `undefined`, non-finite numbers, `BigInt`, functions, symbols, dates, accessors, sparse arrays, and cyclic references are rejected. Invalid input, unknown operations, duplicate operations, and invalid definitions have distinct error classes. Both synchronous and asynchronous handlers are supported; the invocation API always returns a promise.

The supported JSON Schema subset is `type` (including type unions), `enum`, `properties`, `required`, `additionalProperties`, `items`, `nullable`, `minLength`, `maxLength`, `minimum`, `maximum`, `minItems`, and `maxItems`. This is not a full JSON Schema implementation; unsupported keywords and malformed schema definitions are rejected during registration. An optional output schema is retained as immutable metadata and is not currently used to validate handler results.


## Composed GitHub client

Use `createGitHubClient` to construct both API clients and the shared operation registry from one validated configuration:

```ts
import { createGitHubClient } from "@aliaksandrzh/azh-gh";

const github = createGitHubClient({
  tokenProvider: ({ api, host, signal }) =>
    tokenService.getToken({ api, host, signal }),
});

const repository = await github.rest.request({
  path: "/repos/octo-org/octo-repo",
});

const viewer = await github.graphql.request({
  query: "query Viewer { viewer { login } }",
});

// Typed issue operations are available on the composed client.
const issue = await github.issues.get({
  owner: "octo-org",
  repo: "octo-repo",
  issueNumber: 42,
});

// Normalized, read-only endpoint strings:
console.log(github.endpoints.restBaseUrl);
```

The factory validates the configuration once and shares the normalized configuration, Fetch implementation, and credential source between REST and GraphQL. The returned `operations` registry is the canonical registry used by subsequent domain modules and adapters. The `endpoints` snapshot contains normalized REST, GraphQL, web, and upload endpoint strings. The factory does not discover credentials, retain token state, or start HTTP/MCP servers.


## Checks API

The composed client exposes typed check-run and check-suite operations through `github.checks`:

```ts
import { createGitHubClient } from "@aliaksandrzh/azh-gh";

const github = createGitHubClient({
  tokenProvider: ({ api, host, signal }) =>
    tokenService.getToken({ api, host, signal }),
});

const runs = await github.checks.runs.listForRef({
  owner: "octo-org",
  repo: "octo-repo",
  ref: "main",
  per_page: 100,
});

const run = await github.checks.runs.create({
  owner: "octo-org",
  repo: "octo-repo",
  name: "unit tests",
  head_sha: "0123456789abcdef0123456789abcdef01234567",
  status: "in_progress",
});

await github.checks.runs.update({
  owner: "octo-org",
  repo: "octo-repo",
  checkRunId: run.id,
  status: "completed",
  conclusion: "success",
  completed_at: new Date().toISOString(),
});
```

Reads require access to the repository; GitHub App tokens need the `Checks: read` permission. Checks API writes are restricted by GitHub to GitHub Apps with the repository `Checks: write` permission. OAuth Apps and authenticated user tokens cannot create or update check runs or suites. The consumer must supply the appropriate credential and remains responsible for authorization.


## Legacy Commit Statuses API

Commit statuses are the legacy context-based status API and remain separate from GitHub Checks. The composed client exposes combined status lookup, individual status history, and status creation:

```ts
import { createGitHubClient } from "@aliaksandrzh/azh-gh";

const github = createGitHubClient({
  tokenProvider: ({ api, host, signal }) =>
    tokenService.getToken({ api, host, signal }),
});

const combined = await github.commitStatuses.getCombined({
  owner: "octo-org",
  repo: "octo-repo",
  ref: "main",
  per_page: 100,
});

const history = await github.commitStatuses.list({
  owner: "octo-org",
  repo: "octo-repo",
  ref: combined.sha,
  per_page: 50,
  page: 1,
});

const status = await github.commitStatuses.create({
  owner: "octo-org",
  repo: "octo-repo",
  ref: combined.sha,
  state: "success",
  context: "continuous-integration",
  description: "Build passed",
  target_url: "https://ci.example.test/runs/123",
});
```

Reads require repository pull access; public repository statuses can be read anonymously. Fine-grained personal access tokens and GitHub App tokens require the repository `Commit statuses: read` permission. Creating statuses requires push access and `Commit statuses: write`. OAuth Apps can request the `repo:status` scope for targeted status access. Use `github.checks` for check runs and suites; it is a separate API.

## GitHub Actions API

The `github.actions` namespace covers workflow dispatch and configuration, workflow runs and jobs, run attempts, review approvals, pending deployments, artifacts, and run/job logs:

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
  per_page: 20,
});

const run = await github.actions.watchRun({
  owner: "octo-org",
  repo: "octo-repo",
  runId: runs.workflow_runs[0]!.id,
});
```

Read operations require repository access and fine-grained GitHub App/PAT credentials need `Actions: read`. Workflow/run/job writes require `Actions: write`. Reviewing pending deployments requires required-reviewer access and `Deployments: write`; GitHub requires a comment. Artifact and log downloads return a raw `Response`; consume or cancel its body. The shared download client does not forward GitHub credentials to external storage hosts. Actions secrets and variables are exposed separately.

## HTTP adapter

Create a consumer-mounted Node.js HTTP request listener with `createGitHubHttpHandler`. The consumer owns the HTTP server, listener address, authentication, and authorization. The running adapter exposes its generated OpenAPI 3.1 contract at `/v1/openapi.json`; the contract includes a request schema for every registered typed operation. See [the HTTP adapter guide](docs/http.md) for routes, contract discovery, limits, and error responses.

## MCP tools

The package exposes `createGitHubMcpTools` and `registerGitHubMcpTools` for a transport-independent MCP tool catalog and dispatcher. Every registered operation is exposed with its canonical name, description, JSON input schema, and access annotations, alongside generic REST and GraphQL tools. The consumer owns the MCP SDK server, transport, caller authentication/authorization, and lifecycle. See [the MCP integration guide](docs/mcp.md) for examples, result limits, cancellation, and embedded binary resources.
