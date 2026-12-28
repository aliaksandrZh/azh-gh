import assert from "node:assert/strict";
import { createServer } from "node:http";
import {
  createGitHubClient,
  createGitHubGraphQLClient,
  createGitHubHttpHandler,
  createGitHubMcpTools,
  createGitHubRestClient,
  registerGitHubMcpTools,
  type GitHubClient,
  type GitHubClientOptions,
  type GitHubGraphQLRequest,
  type GitHubHttpHandlerOptions,
  type GitHubIssue,
  type GitHubMcpToolRegistrar,
  type GitHubMcpToolResult,
  type GitHubMcpToolsOptions,
  type GitHubRestRequest,
} from "@aliaksandrzh/azh-gh";

const upstreamRequests: Array<{ url: string; method: string }> = [];

const mockFetch: typeof fetch = async (input, init) => {
  const requestUrl = input instanceof Request
    ? input.url
    : input instanceof URL ? input.href : input;
  const requestMethod = input instanceof Request ? input.method : "GET";
  const url = new URL(requestUrl);
  const method = init?.method ?? requestMethod;
  upstreamRequests.push({ url: url.href, method });

  if (url.pathname === "/graphql") {
    return Response.json({
      data: { viewer: { login: "fixture-user" } },
    });
  }

  if (url.pathname === "/repos/fixture-owner/fixture-repo/issues/42") {
    return Response.json({
      number: 42,
      title: "Consumer fixture issue",
      state: "open",
      html_url: "https://github.com/fixture-owner/fixture-repo/issues/42",
    });
  }

  if (url.pathname === "/user") {
    return Response.json({ login: "fixture-user" });
  }

  return Response.json({ ok: true, method, path: url.pathname });
};

const clientOptions: GitHubClientOptions = {
  tokenProvider: ({ api }) => "fixture-token-" + api,
  fetch: mockFetch,
  retry: false,
};

const github: GitHubClient = createGitHubClient(clientOptions);
const issue: GitHubIssue = await github.issues.get({
  owner: "fixture-owner",
  repo: "fixture-repo",
  issueNumber: 42,
});
assert.equal(issue.number, 42);
assert.equal(issue.title, "Consumer fixture issue");


// The README quick-start flow is also executed against the installed package.
// This uses a fixture token and mocked Fetch; no GitHub credential is required.
const quickStartClient = createGitHubClient({
  token: "fixture-static-token",
  fetch: mockFetch,
  retry: false,
});
const quickStartIssue = await quickStartClient.issues.get({
  owner: "fixture-owner",
  repo: "fixture-repo",
  issueNumber: 42,
});
assert.equal(quickStartIssue.number, 42);

const restRequest: GitHubRestRequest = { path: "/user" };
const restResult = await github.rest.request<{ login: string }>(restRequest);
assert.equal(restResult.data?.login, "fixture-user");

const graphQLRequest: GitHubGraphQLRequest = {
  query: "query Viewer { viewer { login } }",
};
const graphQLResult = await github.graphql.request<{
  viewer: { login: string };
}>(graphQLRequest);
assert.equal(graphQLResult.data?.viewer.login, "fixture-user");

const standaloneRest = createGitHubRestClient(clientOptions);
const standaloneRestResult = await standaloneRest.request<{ login: string }>({
  path: "/user",
});
assert.equal(standaloneRestResult.data?.login, "fixture-user");

const standaloneGraphQL = createGitHubGraphQLClient(clientOptions);
const standaloneGraphQLResult = await standaloneGraphQL.request<{
  viewer: { login: string };
}>({
  query: "query Viewer { viewer { login } }",
});
assert.equal(standaloneGraphQLResult.data?.viewer.login, "fixture-user");

const mcpOptions: GitHubMcpToolsOptions = { github };
const mcpTools = createGitHubMcpTools(mcpOptions);
const mcpToolNames = new Set(mcpTools.list().map(tool => tool.name));
assert.ok(mcpToolNames.has("github_issue_get"));
assert.ok(mcpToolNames.has("github_rest_request"));
assert.ok(mcpToolNames.has("github_graphql_query"));

const mcpIssue: GitHubMcpToolResult = await mcpTools.call("github_issue_get", {
  owner: "fixture-owner",
  repo: "fixture-repo",
  issueNumber: 42,
});
assert.notEqual(mcpIssue.isError, true);
assert.equal(mcpIssue.structuredContent?.number, 42);

const mcpRest = await mcpTools.call("github_rest_request", {
  method: "GET",
  path: "/user",
});
assert.notEqual(mcpRest.isError, true);

const mcpGraphQL = await mcpTools.call("github_graphql_query", {
  query: "query Viewer { viewer { login } }",
});
assert.notEqual(mcpGraphQL.isError, true);

const registeredHandlers = new Map<
  string,
  (input: Record<string, unknown>, signal?: AbortSignal) => Promise<GitHubMcpToolResult>
>();
const registrar: GitHubMcpToolRegistrar = {
  registerTool(definition, handler) {
    registeredHandlers.set(definition.name, handler);
  },
};
const registeredTools = registerGitHubMcpTools(registrar, mcpOptions);
assert.equal(registeredHandlers.size, registeredTools.list().length);
const registeredIssueHandler = registeredHandlers.get("github_issue_get");
assert.ok(registeredIssueHandler);
const registeredIssue = await registeredIssueHandler({
  owner: "fixture-owner",
  repo: "fixture-repo",
  issueNumber: 42,
});
assert.equal(registeredIssue.structuredContent?.number, 42);

const httpOptions: GitHubHttpHandlerOptions = { github };
const server = createServer(createGitHubHttpHandler(httpOptions));
await new Promise<void>((resolve, reject) => {
  server.once("error", reject);
  server.listen(0, "127.0.0.1", resolve);
});

try {
  const address = server.address();
  assert.ok(address !== null && typeof address !== "string");
  const baseUrl = "http://127.0.0.1:" + address.port;

  const healthResponse = await fetch(baseUrl + "/v1/health");
  assert.equal(healthResponse.status, 200);
  assert.deepEqual(await healthResponse.json(), { status: "ok" });

  const operationResponse = await fetch(
    baseUrl + "/v1/operations/github_issue_get",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        owner: "fixture-owner",
        repo: "fixture-repo",
        issueNumber: 42,
      }),
    },
  );
  assert.equal(operationResponse.status, 200);
  const operationPayload = await operationResponse.json() as {
    data: { number: number };
  };
  assert.equal(operationPayload.data.number, 42);

  const httpRestResponse = await fetch(baseUrl + "/v1/github/rest/user");
  assert.equal(httpRestResponse.status, 200);
  const httpRestPayload = await httpRestResponse.json() as { login: string };
  assert.equal(httpRestPayload.login, "fixture-user");

  const httpGraphQLResponse = await fetch(baseUrl + "/v1/github/graphql", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      query: "query Viewer { viewer { login } }",
    }),
  });
  assert.equal(httpGraphQLResponse.status, 200);
  const httpGraphQLPayload = await httpGraphQLResponse.json() as {
    data: { viewer: { login: string } };
  };
  assert.equal(httpGraphQLPayload.data.viewer.login, "fixture-user");
} finally {
  await new Promise<void>((resolve, reject) => {
    server.close(error => error === undefined ? resolve() : reject(error));
  });
}

assert.ok(upstreamRequests.some(request => new URL(request.url).pathname === "/graphql"));
assert.ok(upstreamRequests.some(request => new URL(request.url).pathname === "/user"));
assert.ok(upstreamRequests.some(request =>
  new URL(request.url).pathname === "/repos/fixture-owner/fixture-repo/issues/42",
));
assert.ok(upstreamRequests.every(request => new URL(request.url).hostname === "api.github.com"));

console.log("Clean downstream-consumer fixture passed.");
