# MCP tools

The package exposes a transport-independent MCP tool catalog and dispatcher. It does not start an MCP process, create a transport, bind a port, or depend on a particular version of the MCP TypeScript SDK.

This keeps the package usable by a consumer that already owns its MCP server and transport lifecycle.

## Create the tool catalog

```ts
import {
  createGitHubClient,
  createGitHubMcpTools,
} from "@aliaksandrzh/azh-gh";

const github = createGitHubClient({
  tokenProvider: async () => consumerTokenProvider.getToken(),
});

const githubTools = createGitHubMcpTools({ github });

const toolDefinitions = githubTools.list();
// Pass toolDefinitions to the consumer's MCP server's tools/list handler.

// In the consumer's tools/call handler:
const result = await githubTools.call(
  "github_issue_get",
  {
    owner: "octo-org",
    repo: "octo-repo",
    issueNumber: 123,
  },
);
```

The consumer maps its MCP SDK's `ListToolsRequestSchema` and `CallToolRequestSchema` (or equivalent API in its selected SDK version) to `list()` and `call()`. The package does not import SDK-specific handler types.

## Register with a consumer-owned server

For adapters that prefer registration callbacks, `registerGitHubMcpTools` accepts a registrar:

```ts
import {
  createGitHubClient,
  registerGitHubMcpTools,
} from "@aliaksandrzh/azh-gh";

const github = createGitHubClient({ tokenProvider });
const tools = registerGitHubMcpTools(
  {
    registerTool(definition, handler) {
      // Register definition and handler with the MCP server already owned
      // by the consumer. Adapt the callback signature to the SDK version.
      consumerMcpServer.registerTool(definition.name, {
        description: definition.description,
        inputSchema: definition.inputSchema,
        annotations: definition.annotations,
      }, args => handler(args));
    },
  },
  { github },
);
```

The registrar is a small adapter contract, not an MCP server implementation. The consumer still creates the SDK server, chooses stdio/HTTP/other transport, connects it, authorizes access, and shuts it down.

## Tool catalog

Every operation in `github.operations.list()` is exposed as an MCP tool with the same stable name and JSON input schema. The catalog also includes:

- `github_rest_request` — generic REST fallback against the configured host.
- `github_graphql_query` — generic GraphQL query/mutation fallback.

No adapter maintains a duplicate table of domain operations.

## Annotations

Operation tools expose read/write/destructive intent through MCP annotations:

- `read`: read-only hint and idempotent hint.
- `write`: not read-only.
- `destructive`: destructive hint.

The annotations are descriptive metadata. The consumer must still apply its own authorization policy before exposing write/destructive tools to an agent.

## Output behavior and limits

- JSON and text results are returned as readable text plus structured content.
- Binary downloads are returned as MCP embedded resources with Base64 blob content.
- Default JSON/text output maximum is 512 KiB.
- Default binary output maximum is 5 MiB.
- Configure `maxOutputBytes` and `maxBinaryBytes` when creating the catalog.
- Oversized content returns an error directing the consumer to use the HTTP API, which streams large/binary bodies.
- MCP output is read with a bounded reader; responses are cancelled when the limit is exceeded.

The REST download client still validates redirects and never forwards the GitHub token to external storage hosts.
