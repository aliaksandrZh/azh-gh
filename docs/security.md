# Security responsibilities

## Consumer-owned credentials

The consumer acquires, stores, rotates, and supplies GitHub credentials. `azh-gh` accepts a token value or token provider; it does not read `.env`, shell variables, `gh auth`, keychains, or files and does not persist credentials.

## Host isolation

A client is bound to the REST, GraphQL, and web URLs configured by the consumer. Generic REST calls accept a relative API path, not an arbitrary absolute URL. Caller input cannot override the Authorization, Host, User-Agent, or GitHub API-version headers.

## Redirects and downloads

The REST download method follows redirects manually. Each redirect must use HTTPS and an allowed hostname. Redirect count is bounded. GitHub credentials and caller headers are sent only to the initial configured GitHub API host; external storage requests contain neither Authorization nor the original caller headers.

The default download allowlist covers GitHub asset hosts and common Azure Blob/S3 storage suffixes. Enterprise consumers can provide an explicit `downloadHosts` list. An entry beginning with a dot represents a DNS suffix; other entries are exact hostnames.

## HTTP and MCP caller authorization

The HTTP handler and MCP tool dispatcher do not implement consumer identity or authorization. The consumer must authenticate callers and enforce its own policy before dispatching requests/tools. A package operation classified as `destructive` is a description, not an authorization decision.

## Secret operations

When secret-management operations are added, plaintext secret values must never be returned or logged. GitHub public-key encryption will happen in memory for the request only; persistent secret storage remains the consumer's responsibility.

## Logs and errors

Credentials must not be included in errors, logs, tool results, HTTP responses, or snapshots. Download URLs in diagnostics must omit query strings because signed URLs may contain temporary credentials.
