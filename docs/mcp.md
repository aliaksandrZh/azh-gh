# MCP tools

The package exposes a transport-independent MCP tool catalog and dispatcher. It does not start an MCP process, create or connect a transport, bind a port, or depend on a particular MCP SDK version. The consumer owns the MCP server, transport, caller authentication and authorization, and lifecycle.

## Create and dispatch tools

```ts
import { createGitHubClient, createGitHubMcpTools } from "@aliaksandrzh/azh-gh";

const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error("GITHUB_TOKEN is required");
const github = createGitHubClient({ token });
const tools = createGitHubMcpTools({ github });

// Map tools.list() to the selected SDK's tools/list response.
// In the consumer's tools/call handler:
const result = await tools.call("github_issue_get", {
  owner: "octo-org",
  repo: "octo-repo",
  issueNumber: 123,
});
```

The consumer adapts its chosen SDK's list/call request handlers to `list()` and `call()`. The package does not import MCP SDK types.

## Registrar integration

```ts
import { createGitHubClient, registerGitHubMcpTools } from "@aliaksandrzh/azh-gh";

const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error("GITHUB_TOKEN is required");
const github = createGitHubClient({ token });

// Minimal registrar bridge. An MCP SDK adapter can call this same
// registerTool callback when it registers definitions with its server.
const handlers = new Map<string, (
  input: Record<string, unknown>,
  signal?: AbortSignal,
) => Promise<unknown>>();
const tools = registerGitHubMcpTools({
  registerTool(definition, handler) {
    handlers.set(definition.name, handler);
  },
}, { github });
```

The registrar is an integration contract only. The consumer creates the server, selects and connects stdio/HTTP/another transport, applies authorization, and shuts it down.

## Catalog and access annotations

The complete tool catalog, including descriptions and required/optional arguments for every registered tool, is documented in [MCP tool catalog](./mcp-tools.md). The exact JSON input schema for each tool is available from `tools.list()`. Every descriptor in `github.operations.list()` becomes a tool with the same stable name, description, and JSON input schema. The catalog also contains:

- `github_rest_request`: generic REST fallback against the configured host.
- `github_graphql_query`: generic GraphQL query/mutation fallback.

Typed tools map registry access metadata to MCP annotations: `read` is read-only and idempotent; `write` is not read-only; `destructive` sets the destructive hint. Generic REST and GraphQL tools are marked as potentially mutating/open-world. Annotations describe intent and are not authorization controls. The consumer must authorize callers before exposing tools.

## Results and limits

JSON and text results are returned as text content and structured content. Bounded binary results are returned as embedded resources with Base64 blob content.

- JSON/text default maximum: 512 KiB (`maxOutputBytes`).
- Binary default maximum: 5 MiB (`maxBinaryBytes`).
- Both limits must be positive safe integers.
- An oversized JSON/text value returned directly by a typed operation is replaced by a structured truncation summary. An oversized Fetch `Response` body is cancelled and returned as a tool error directing the caller to the HTTP adapter for streaming.
- Cancellation signals are passed to registry handlers and REST/GraphQL requests; response-body reads also stop on cancellation.

Tool failures are normalized to avoid exposing raw exception messages, credentials, or request details. Input validation errors and unknown tools are reported as MCP tool errors. The shared REST client continues to enforce configured download-host restrictions and does not forward GitHub credentials to external storage hosts.


## Exact catalog and invocation contract

The current client registers 216 typed tools. The adapter adds two generic tools, `github_rest_request` and `github_graphql_query`, for 218 total entries. See the [complete tool catalog](mcp-tools.md) for each tool's name and required/optional argument index. Each runtime descriptor from `tools.list()` contains the exact JSON Schema, including nested object properties and constraints.

Typed operation access metadata is translated as follows:

| Registry access | MCP annotations |
|---|---|
| `read` | `readOnlyHint: true`, `idempotentHint: true` |
| `write` | `readOnlyHint: false` |
| `destructive` | `destructiveHint: true` |

Typed operation descriptors set `openWorldHint: false`. Generic REST and GraphQL are open-world and potentially mutating. The generic REST tool accepts `GET`, `HEAD`, `POST`, `PUT`, `PATCH`, and `DELETE`; it requires a slash-prefixed API-relative `path`, accepts an optional query object and string-valued headers, and accepts a JSON-object or text body. A GET/HEAD body and protected-header overrides are rejected. The generic GraphQL tool accepts any non-empty query/mutation document plus optional `operationName` and object `variables`.

The exact operation input schema is the source of truth. Catalog tables are a navigation aid and do not imply that generic-only or planned roadmap domains have typed tools. Access hints do not authorize a caller.

See [the security guide](security.md) before registering these tools for an agent or remote caller.
