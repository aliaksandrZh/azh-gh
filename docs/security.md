# Security and deployment guide

This package is a GitHub API client. It is not a credential manager, authorization gateway, HTTP server, MCP SDK, or secret store. The only MCP server surface it ships is a transport-only stdio adapter (see [HTTP and MCP lifecycle](#http-and-mcp-lifecycle)); it is never an authorization gateway. The application embedding it remains the security boundary for its users and agents.

## Credential ownership

Supply exactly one of `token` or `tokenProvider` in `GitHubClientOptions`.

`token` is a static credential supplied by the consumer. `tokenProvider` is called when a REST or GraphQL request needs a credential and receives:

- `api`: `"rest"` or `"graphql"`;
- `host`: the configured endpoint host, including a non-default port;
- `signal`: the request's optional abort signal.

The library does not read `process.env`, `.env`, the `gh` authentication store, local configuration files, keychains, or credential stores. It does not cache, refresh, or persist provider results. A token provider can integrate with an application vault, workload identity, GitHub App installation-token service, or another credential system. The application owns provider retries, refresh policy, secret access, and audit logging.

The one exception is the `azh-gh-mcp` bin module: as an executable entrypoint it reads `GITHUB_TOKEN`/`GITHUB_TOKEN_FILE` from the caller's environment and a pointed-to token file. The client library itself never reads credentials.

Never log a token, authorization header, credential-provider return value, or full signed URL. Use short-lived, least-privilege credentials appropriate to the operation. GitHub will enforce the actual permission; registry access labels do not grant it.

## Package installation credentials

For local installation from GitHub Packages, use a GitHub classic personal access token with `read:packages` and access to the package. Put the scope/registry and environment-token reference in the user's npm configuration, for example `~/.npmrc`:

```ini
@aliaksandrzh:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

Set `NODE_AUTH_TOKEN` outside the repository. Do not commit a token-bearing `.npmrc`, plaintext secrets, generated credentials, or credential-provider output.

In a GitHub Actions workflow, prefer the workflow's `GITHUB_TOKEN` for packages associated with the workflow repository when the package access settings permit that repository. Expose it to the package manager only in the step that needs registry access, and grant the workflow the minimum `packages: read` or `packages: write` permission it requires.

## Endpoint and request isolation

GitHub.com defaults are used when `endpoints` is omitted. For GitHub Enterprise Server, explicitly configure the REST base URL, GraphQL URL, and web base URL. Configure an upload base URL when the host uses a distinct upload endpoint.

Configured endpoints must be absolute HTTPS URLs without embedded username/password, query, or fragment. HTTP is accepted only for loopback hosts to support local tests. The client normalizes trailing slashes.

REST request paths are API-relative and are joined to the configured REST base path. Absolute URLs, traversal segments, encoded separators, and control characters are rejected. The client controls authentication, host, user-agent, and GitHub API-version headers. Callers cannot override protected headers.

The HTTP adapter additionally restricts REST proxy paths and applies a request-header allowlist. It does not turn the generic REST route into an arbitrary URL proxy.

## Redirects and downloads

External download hosts are controlled by `downloadHosts`. An exact entry allows one hostname; a value prefixed with a dot allows that DNS suffix. Defaults include `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, `.blob.core.windows.net`, and `.s3.amazonaws.com`.

External redirects must use HTTPS and pass the hostname allowlist at every redirect hop. The client does not forward the GitHub credential or caller-supplied headers to an external storage host. `downloadUrl` is intended for signed URLs obtained from a trusted GitHub API response and performs the external request without GitHub credentials.

Treat signed download URLs as secrets: query strings may contain temporary bearer-like signatures. Do not log them or retain them longer than needed. Do not add broad host suffixes unless they are controlled and required by the deployment.

## Retries, cancellation and resource limits

The default retry policy is bounded to two retries, with a 250 ms base delay, a 5,000 ms maximum delay and configured retryable HTTP statuses. REST retries only `GET` and `HEAD`; GraphQL retries only an explicitly recognized read-only query. Mutations, other REST methods, and ambiguous GraphQL documents are not retried automatically. GitHub primary and secondary rate-limit responses receive special delay handling. Set `retry: false` or supply a partial policy to change this behavior.

A request's timeout budget includes credential resolution, HTTP attempts, and retry delay. A caller's `AbortSignal` is propagated through those phases. Always pass a signal for work that should stop when a user disconnects or a job is cancelled.

REST and GraphQL pagination default to at most 10 pages and 1,000 items. Inspect `hasMore`, `truncated`, `nextUrl`/`nextCursor`, and GraphQL `errors`; a bounded or partial collection is not necessarily complete.

The HTTP adapter defaults to a 10 MiB request-body limit and streams raw/binary upstream response bodies. The MCP adapter defaults to 512 KiB for JSON/text and 5 MiB for binary resource content. MCP is not a bulk-download transport: use HTTP when a response needs streaming.

## Error and log handling

The client exposes typed errors for configuration, credential, abort, timeout, transport, HTTP, validation, rate-limit, GraphQL, response parsing, pagination, and redirect failures. HTTP and GraphQL error normalization redacts configured credentials, sensitive request headers/variables, and signed URL query strings where applicable.

Treat error metadata as operational data, not a reason to log full requests. Request IDs and rate-limit metadata can help correlate with GitHub without recording credentials. Avoid serializing raw upstream payloads or caller input indiscriminately.

## Caller authorization

The registry's `read`, `write`, and `destructive` classifications are descriptive metadata. MCP annotations and HTTP operation names do not enforce user-level authorization. Before exposing this package to an HTTP caller, agent, or automation:

1. authenticate the caller in the host application;
2. authorize the caller against the specific operation and resource;
3. apply any organization/repository allowlist or tenant boundary;
4. supply a credential with only the required GitHub permissions;
5. set rate, concurrency, and request-size limits appropriate to the caller.

Do not expose generic REST or GraphQL endpoints to an untrusted caller without an explicit policy. They can address any API-relative endpoint supported by the configured host, including mutations and destructive operations.

## HTTP and MCP lifecycle

`createGitHubHttpHandler` creates a Node.js request listener only. The consumer creates the server/socket, binds it to an intended interface, configures TLS or a trusted reverse proxy, handles authentication/authorization, and closes it.

`createGitHubMcpTools` creates a catalog and dispatcher; `registerGitHubMcpTools` adapts that catalog to a supplied registrar. The consumer selects and connects the MCP SDK/transport, authenticates the client, authorizes tools, handles server lifecycle, and implements shutdown. The package intentionally has no dependency on a specific MCP SDK transport.

For stdio, the package additionally ships a transport-only server: `startGitHubMcpStdioServer` speaks JSON-RPC 2.0 over supplied or default streams, and the `azh-gh-mcp` bin runs it over stdin/stdout with credentials resolved from the caller's environment. The stdio transport carries no authentication beyond what the caller wires into the client, so the caller remains responsible for deciding which processes may reach that stdin/stdout pair, and for authorizing the tools the catalog exposes.

For TCP, bind to a private interface where possible and put authentication and TLS at the server or trusted proxy. For Unix sockets, set filesystem permissions to restrict access. Never assume a loopback listener or a tool annotation is an access-control policy.

## GitHub.com and Enterprise differences

The client accepts explicit GitHub Enterprise endpoints but does not maintain a per-GHES-version capability matrix. A REST route, GraphQL field/mutation, permission, preview, or feature may differ by GitHub host/version/plan. The generic clients pass through public API operations supported by the configured host; typed methods may still receive a GitHub 404, 403, or GraphQL error when that host does not implement the capability or the token lacks permission.

Check the target host's API documentation and test the exact operation/credential combination. Do not infer universal Enterprise support from successful GitHub.com tests.
