# HTTP adapter

The HTTP adapter exports `createGitHubHttpHandler`, which returns a Node.js `RequestListener` backed by the configured `GitHubClient`. It does not create, listen on, or close an HTTP server. The consumer owns the HTTP server and may bind it to a TCP address or a Unix domain socket.

## Basic usage

```ts
import { createServer } from "node:http";
import {
  createGitHubClient,
  createGitHubHttpHandler,
} from "@aliaksandrzh/azh-gh";

const github = createGitHubClient({
  tokenProvider: async ({ api, host, signal }) =>
    consumerTokenProvider.getToken({ api, host, signal }),
});

const handler = createGitHubHttpHandler({
  github,
  basePath: "/v1",
  maxBodyBytes: 10 * 1024 * 1024,
});

const server = createServer(handler);

// TCP
server.listen(3000, "127.0.0.1");

// Or, instead, a Unix domain socket:
// server.listen("/run/consumer/github.sock");
```

The example shows one binding choice at a time. Server lifecycle and socket permissions remain the consumer's responsibility.

## Routes

| Method | Route | Description |
|---|---|---|
| GET | `/v1/health` | Handler liveness |
| GET | `/v1/operations` | Full canonical operation catalog |
| GET | `/v1/operations/{name}` | One operation descriptor and input schema |
| POST | `/v1/operations/{name}` | Execute a registry operation |
| GET/HEAD/POST/PUT/PATCH/DELETE | `/v1/github/rest/{path}` | Generic GitHub REST API |
| POST | `/v1/github/graphql` | Generic GraphQL query or mutation |

The operation route uses the exact operation name exposed by `github.operations.list()`. It accepts a JSON object matching the operation input schema. JSON results are returned as `{ "data": ... }`; when a registered operation returns a Fetch `Response`, its status, allowlisted headers, and body are forwarded without buffering.


## Available typed operation endpoints

Every operation registered by the composed client is exposed through the same parameterized HTTP routes. The operation name is the exact \`name\` from the registry descriptor; the adapter does not create a separate URL shape for each GitHub API method.

| Method | URL | Purpose |
|---|---|---|
| GET | \`/v1/operations\` | List all registered operations and their descriptors |
| GET | \`/v1/operations/{name}\` | Retrieve one operation descriptor, including its input schema |
| POST | \`/v1/operations/{name}\` | Execute that operation with a JSON input object |

For example, the typed operation \`github_issue_get\` is available at:

\`\`\`http
GET /v1/operations/github_issue_get
POST /v1/operations/github_issue_get
Content-Type: application/json

{
  "owner": "octo-org",
  "repo": "octo-repo",
  "issueNumber": 42
}
\`\`\`

The catalog response contains the operation \`name\`, \`domain\`, \`action\`, \`description\`, \`access\`, and \`inputSchema\` (and \`outputSchema\` when defined). Use that schema as the source of truth for the POST body. An unknown operation name returns 404; invalid input returns 400.

The complete list of currently registered operation names, grouped by domain and annotated with their access classification and API coverage, is in the [GitHub API coverage reference](coverage.md). At this revision it describes 216 typed operations across 11 domains. That reference also distinguishes implemented typed methods from generic-only API access and excluded coverage.

## Generic endpoint examples

The generic REST route is a proxy for any safe API-relative GitHub REST path accepted by the configured REST client; it is not restricted to the typed operations listed in the coverage reference. For example:

\`\`\`http
GET /v1/github/rest/repos/octo-org/octo-repo/issues?state=open&per_page=100
POST /v1/github/rest/repos/octo-org/octo-repo/issues
Content-Type: application/json

{
  "title": "Track the migration"
}
\`\`\`

The generic GraphQL endpoint accepts arbitrary GraphQL queries and mutations supported by the configured GitHub GraphQL client:

\`\`\`http
POST /v1/github/graphql
Content-Type: application/json

{
  "query": "query Viewer { viewer { login } }",
  "operationName": "Viewer",
  "variables": {}
}
\`\`\`

These generic routes do not have a finite package-defined endpoint list: the REST path is supplied by the caller, while the GraphQL document selects the requested operation.

## Generic REST

The route forwards the method, relative path, query parameters, supported request headers, and body to the configured REST client.

The caller cannot provide an absolute upstream URL or override the configured host. REST path segments are validated to reject traversal, encoded separators, and control characters. Caller headers are allowlisted: `Accept`, `Content-Type`, `If-Match`, `If-Modified-Since`, `If-None-Match`, and `Range`. Authentication, `Host`, `User-Agent`, and the GitHub API-version header remain controlled by the client.

The adapter preserves upstream status and forwards a response-header allowlist, including `Content-Type`, `Content-Length`, `Content-Range`, `ETag`, `Link`, GitHub request ID, rate-limit metadata, and `Retry-After`. It does not forward cookies or arbitrary upstream headers. Non-JSON, binary, and streaming bodies are piped to the caller.

## GraphQL

`POST /v1/github/graphql` accepts:

```json
{
  "query": "query Viewer { viewer { login } }",
  "operationName": "Viewer",
  "variables": {}
}
```

The response preserves `data` and any GraphQL `errors`. A successful GraphQL result uses HTTP 200; a result containing GraphQL execution errors uses HTTP 502, including when partial data is present.

## Errors and limits

| Condition | HTTP status | Error code |
|---|---:|---|
| Invalid URL, JSON, GraphQL input, REST path, or operation input | 400 | `invalid_*` / `invalid_operation_input` |
| Unknown route or operation | 404 | `not_found` / `operation_not_found` |
| Unsupported method for a known route | 405 | `method_not_allowed` |
| Request body exceeds `maxBodyBytes` | 413 | `body_too_large` |
| GitHub upstream rate limit | Upstream status | `github_rate_limited` |
| GitHub upstream HTTP error | Upstream status | `github_upstream_error` |
| GitHub timeout | 504 | `github_timeout` |
| Aborted upstream request | 499 | `request_aborted` |
| GitHub transport, credentials, or invalid upstream response failure | 502 | `github_upstream_failure` |
| Unexpected adapter error | 500 | `internal_error` |

The default maximum request body size is 10 MiB. `maxBodyBytes` must be a positive safe integer. Input and upstream error responses do not include arbitrary exception messages, configured credentials, or caller-supplied authorization headers.

## Cancellation and security boundary

The adapter propagates a disconnected or aborted caller to the shared REST/GraphQL client and to operation handlers through the registry context signal. When a caller disconnects while a response is streaming, the upstream response stream is destroyed so its body can be cancelled.

The adapter does not provide application authentication or authorization. The consumer must protect the handler before exposing it to callers or agents and must authorize each caller for the operations they can invoke. The operation access classification is descriptive metadata; it is not an authorization decision.

For a Unix socket, the consumer controls filesystem permissions. For TCP, the consumer controls the listen address, firewall, TLS/reverse proxy, authentication, and authorization policy.
