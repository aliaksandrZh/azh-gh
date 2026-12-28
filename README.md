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
- `retry`: defaults to two retries, a 250 ms base delay, a 5,000 ms maximum delay, and status codes 408, 429, 500, 502, 503, and 504. Set it to `false` to disable retries. Retry execution and safe-method rules are implemented by the transport-policy layer.
- `downloadHosts`: exact hostnames or DNS suffixes (prefixed with `.`) allowed for external download redirects. Defaults include `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, `.blob.core.windows.net`, and `.s3.amazonaws.com`.

The public request, response, pagination, REST client, and GraphQL client contracts are exported from the package root. The REST and GraphQL transports, followed by the composed `createGitHubClient` factory, are delivered in the subsequent implementation blocks; this package version does not yet expose a client factory.

## Security boundary

This package never reads machine credentials, stores tokens, or persists consumer configuration. A token provider should retrieve credentials from the consumer's own system and should not log or persist values on behalf of this package. External download hosts are configuration, not a way to send GitHub credentials to arbitrary destinations.
