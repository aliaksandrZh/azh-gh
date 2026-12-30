# @aliaksandrzh/azh-gh

A Node.js TypeScript client for GitHub REST and GraphQL APIs, with typed domain operations and optional HTTP and MCP adapters.

- Node.js 26 or newer.
- ESM package with TypeScript declarations.
- 216 typed operations across 11 domains; generic REST and GraphQL remain available for other public endpoints.
- The consumer supplies credentials, Fetch implementation, caller authorization, and server/transport lifecycle.

This package is an API library, not a replacement for the `gh` CLI. It does not provide local Git commands, interactive authentication, shell completion, or private CLI services. See [the exact coverage matrix](docs/coverage.md) before assuming an operation is implemented.

## Install from GitHub Packages

The package is published to `https://npm.pkg.github.com`. Configure the npm scope in the user's npm configuration (for example `~/.npmrc`), not in a project file committed to source control:

```ini
@aliaksandrzh:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

Set `NODE_AUTH_TOKEN` in the shell or secret manager. For local installation, use a GitHub **classic personal access token** with `read:packages` and access to this package. Do not paste the token into `.npmrc`, commit it, or print it in logs.

Then install using npm or pnpm:

```sh
npm install @aliaksandrzh/azh-gh
# or
pnpm add @aliaksandrzh/azh-gh
```

The package requires Node.js `>=26`. GitHub's [npm registry documentation](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-npm-registry) describes authentication and scope configuration.

## Quick start

Inject a token from the application's own secret/credential system. This example reads an environment variable supplied by the runtime; the library itself does not read it:

```ts
import { createGitHubClient } from "@aliaksandrzh/azh-gh";

const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error("GITHUB_TOKEN is required");

const github = createGitHubClient({ token });

const issue = await github.issues.get({
  owner: "octo-org",
  repo: "octo-repo",
  issueNumber: 42,
});

console.log(issue.title);
```

For dynamic credentials or refresh, provide `tokenProvider` instead:

```ts
import { createGitHubClient, type GitHubTokenProvider } from "@aliaksandrzh/azh-gh";

const tokenProvider: GitHubTokenProvider = ({ api, signal }) => {
  if (signal?.aborted) throw new Error("Credential request was cancelled");
  const token = api === "rest"
    ? process.env.GITHUB_REST_TOKEN ?? process.env.GITHUB_TOKEN
    : process.env.GITHUB_GRAPHQL_TOKEN ?? process.env.GITHUB_TOKEN;
  if (!token) throw new Error("A GitHub token is required");
  return token;
};

const github = createGitHubClient({ tokenProvider });
```

Exactly one credential source (`token` or `tokenProvider`) is required. The package does not cache, refresh, discover, or persist tokens.

## Typed client

`createGitHubClient` exposes the following typed namespaces on one configured client:

| Namespace | API area | Typed operations |
|---|---|---:|
| `repositories` | Repositories, branches, refs, contents, collaborators, deploy keys, branch protection | 46 |
| `issues` | Issues, comments, label/assignee assignment, reactions, sub-issues, dependencies, issue types | 39 |
| `pullRequests` | Pull request lifecycle, files, commits, checks/status, reviews and auto-merge | 26 |
| `reviews` | Inline comments, review threads, reactions and dismissal | 13 |
| `search` | Repository, code, issue, pull request, commit and user search | 6 |
| `actions` | Workflows, runs, jobs, attempts, approvals, deployments and artifacts | 28 |
| `discussions` | Discussions, categories, comments, answers and reactions | 15 |
| `projects` | Projects V2, fields, items and repository links | 23 |
| `labels` | Repository label resources | 5 |
| `checks` | Check runs, suites, annotations and preferences | 12 |
| `commitStatuses` | Legacy commit status lookup and creation | 3 |

The exact operations, methods, endpoint/query/mutation mapping, permission notes, and remaining gaps are maintained in [docs/coverage.md](docs/coverage.md). Domain-specific TypeScript examples are in [docs/api.md](docs/api.md).

## REST, GraphQL and adapters

The composed client also exposes:

- `github.rest`: `request`, `requestRaw`, `upload`, `download`, `downloadUrl`, and bounded `paginate`.
- `github.graphql`: `request` and bounded cursor `paginate`.
- `github.operations`: inspect and invoke the canonical typed operation registry.
- `createGitHubHttpHandler`: a Node.js HTTP request listener exposing typed operations, generic REST/GraphQL routes, and a generated OpenAPI 3.1 document.
- `createGitHubMcpTools` / `registerGitHubMcpTools`: a transport-independent MCP tool catalog and dispatcher.
- `startGitHubMcpStdioServer`: a transport-only MCP stdio server wiring the tool catalog to stdin/stdout (newline-delimited JSON-RPC 2.0, no MCP SDK).
- the `azh-gh-mcp` bin: a ready-to-run stdio server reading the GitHub token from `GITHUB_TOKEN` or the file named by `GITHUB_TOKEN_FILE`.

The HTTP and MCP adapters use the same operation registry as the typed client. The HTTP adapter does not start a server; the MCP adapters do not select transports other than stdio. See [HTTP integration](docs/http.md), [MCP integration](docs/mcp.md), and the [complete MCP tool catalog](docs/mcp-tools.md).

## Configuration and defaults

Without `endpoints`, the client uses the GitHub.com REST, GraphQL, web, and upload endpoints. GitHub Enterprise Server requires explicit REST, GraphQL, and web endpoints; the upload endpoint is optional and defaults to the REST base URL.

| Option | Default |
|---|---|
| `apiVersion` | `2022-11-28` |
| `userAgent` | `azh-gh` |
| `timeoutMs` | `30_000` per request |
| `retry.maxRetries` | `2` |
| `retry.baseDelayMs` | `250` |
| `retry.maxDelayMs` | `5_000` |
| REST/GraphQL page bound | 10 pages / 1,000 items |
| HTTP base path | `/v1` |
| HTTP request body | 10 MiB |
| MCP JSON/text output | 512 KiB |
| MCP binary output | 5 MiB |

Retries are restricted to safe reads: REST `GET`/`HEAD` and explicitly recognized read-only GraphQL queries. Mutations and ambiguous GraphQL documents are not automatically replayed. Set `retry: false` to disable retries.

## Security and ownership boundaries

The application embedding this package owns token issuance, refresh, storage, and permission selection; authentication and authorization of its callers; HTTP server creation and MCP server shutdown (the `azh-gh-mcp` bin supplies only the stdio transport); secret storage; and operational limits.

REST paths are constrained to the configured API host. Protected headers cannot be overridden. External download redirects require HTTPS and an allowlisted hostname; GitHub credentials and caller headers are not forwarded to external storage hosts. Error objects are normalized to reduce credential and signed-URL leakage.

Operation access annotations (`read`, `write`, `destructive`) describe impact; they are not an authorization system. Generic REST and GraphQL calls can reach APIs that have no typed operation and may perform writes or deletes.

Read [the security guide](docs/security.md) before exposing the client to another service or agent.

## Publish a release

Maintainers publish a package version by pushing a tag named `v<package.json version>` (for example `v0.0.1`), or by manually dispatching the Publish workflow with the exact `package.json` version. The workflow validates the version, runs the full CI checks and clean consumer fixture, then publishes to GitHub Packages using the repository `GITHUB_TOKEN` and `packages: write`. No PAT or committed `.npmrc` is used for publishing. See [the release guide](docs/releasing.md).

## Limitations

Typed coverage is deliberately incomplete. Some domains are generic-only and additional gaps are tracked by the rebuild roadmap. GitHub.com and GitHub Enterprise support depends on the APIs and capabilities available on the configured host and the permissions of the supplied credential. The package does not claim complete REST/GraphQL or `gh` CLI parity. Classic Projects and local CLI behavior are excluded.

## Documentation

- [Public API reference](docs/api.md)
- [Exact typed and generic coverage matrix](docs/coverage.md)
- [Security and deployment guide](docs/security.md)
- [Maintainer release guide](docs/releasing.md)
- [HTTP adapter reference](docs/http.md)
- [MCP integration guide](docs/mcp.md)
- [MCP tool catalog and argument index](docs/mcp-tools.md)
