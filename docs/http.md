# HTTP adapter

The HTTP adapter returns a Node.js `RequestListener`. It does not create, listen on, or close a server. The consumer owns the HTTP server and may bind it to a TCP address or a Unix domain socket.

## Basic usage

```ts
import { createServer } from "node:http";
import {
  createGitHubClient,
  createGitHubHttpHandler,
} from "@aliaksandrzh/azh-gh";

const github = createGitHubClient({
  tokenProvider: async () => consumerTokenProvider.getToken(),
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
| GET | `/v1/operations` | Full registry operation catalog |
| GET | `/v1/operations/{name}` | One operation descriptor and input schema |
| POST | `/v1/operations/{name}` | Execute a registry operation |
| GET/HEAD/POST/PUT/PATCH/DELETE | `/v1/github/rest/{path}` | Generic GitHub REST API |
| POST | `/v1/github/graphql` | Generic GraphQL query or mutation |

The operation route uses the exact operation name exposed by `github.operations.list()` and the MCP tool catalog. It accepts a JSON object matching the operation input schema and returns `{ data }` for JSON results. Binary/download operations stream the upstream response directly.

## Generic REST

The route forwards the method, relative path, query parameters, supported request headers, and body to the configured REST client.

Caller headers are allowlisted. Authentication, Host, User-Agent, and GitHub API-version headers are controlled by the client and cannot be overridden by the request. The client remains bound to the host configured by the consumer; callers cannot supply an upstream absolute URL.

The adapter preserves upstream status and forwards a documented allowlist of response headers, including Content-Type, ETag, Link, GitHub request ID, and rate-limit metadata. Non-JSON and binary bodies are streamed.

## GraphQL

`POST /v1/github/graphql` accepts:

```json
{
  "query": "query Viewer { viewer { login } }",
  "operationName": "Viewer",
  "variables": {}
}
```

The response includes `data` and, when present, GraphQL `errors`. A partial GraphQL result is not discarded.

## Errors and limits

- Invalid JSON and schema input: HTTP 400.
- Unknown route or operation: HTTP 404.
- Unsupported method: HTTP 405.
- Request body exceeding `maxBodyBytes`: HTTP 413.
- GitHub timeout: HTTP 504.
- Upstream GitHub HTTP errors preserve their status when available.
- GraphQL execution errors use HTTP 502 and preserve safe GraphQL error details.
- A disconnected caller aborts the upstream request where possible.

Default maximum request body size is 10 MiB. Configure this limit according to the consumer's use cases. The handler never exposes consumer credentials in responses.

## Security boundary

This adapter does not provide application authentication or authorization. The consumer must protect the handler before exposing it to callers or agents. For a Unix socket, the consumer controls filesystem permissions; for TCP, the consumer controls the listen address, firewall, TLS/reverse proxy, and caller authentication.
