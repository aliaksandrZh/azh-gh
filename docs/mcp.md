# MCP tools

The package exposes a transport-independent MCP tool catalog and dispatcher. It does not start an MCP process, create or connect a transport, bind a port, or depend on a particular MCP SDK version. The consumer owns the MCP server, transport, caller authentication and authorization, and lifecycle.

## Create and dispatch tools

```ts
import { createGitHubClient, createGitHubMcpTools } from "@aliaksandrzh/azh-gh";

const github = createGitHubClient({
  tokenProvider: async ({ api, host, signal }) =>
    consumerTokenProvider.getToken({ api, host, signal }),
});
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

const github = createGitHubClient({ tokenProvider });
const tools = registerGitHubMcpTools({
  registerTool(definition, handler) {
    consumerMcpServer.registerTool(definition.name, {
      description: definition.description,
      inputSchema: definition.inputSchema,
      annotations: definition.annotations,
    }, args => handler(args));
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
- A response exceeding its applicable limit is cancelled and returned as a tool error directing the caller to the HTTP adapter for streaming.
- Cancellation signals are passed to registry handlers and REST/GraphQL requests; response-body reads also stop on cancellation.

Tool failures are normalized to avoid exposing raw exception messages, credentials, or request details. Input validation errors and unknown tools are reported as MCP tool errors. The shared REST client continues to enforce configured download-host restrictions and does not forward GitHub credentials to external storage hosts.
