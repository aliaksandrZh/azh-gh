import { describe, expect, it } from "vitest";

describe("package root export", () => {
  it("can be imported through the package name from the built output", async () => {
    const entry = await import("@aliaksandrzh/azh-gh");

    expect(entry).toBeDefined();
    expect(typeof entry).toBe("object");
    expect(typeof entry.createGitHubClient).toBe("function");
    expect(typeof entry.createGitHubRestClient).toBe("function");
    expect(typeof entry.createGitHubGraphQLClient).toBe("function");
    expect(typeof entry.createGitHubMcpTools).toBe("function");
    expect(typeof entry.registerGitHubMcpTools).toBe("function");
    expect(typeof entry.startGitHubMcpStdioServer).toBe("function");
    expect(typeof entry.runGitHubMcpStdioBin).toBe("function");
    expect(typeof entry.resolveGitHubToken).toBe("function");
    expect(typeof entry.GitHubApiValidationError).toBe("function");
    expect(typeof entry.GitHubGraphQLError).toBe("function");
    expect(typeof entry.GitHubRateLimitError).toBe("function");
    expect(typeof entry.GitHubOperationRegistry).toBe("function");
    expect(typeof entry.GitHubOperationInputError).toBe("function");
    expect(typeof entry.GitHubOperationNotFoundError).toBe("function");
    expect(typeof entry.GitHubOperationAlreadyRegisteredError).toBe("function");
    expect(typeof entry.GitHubOperationDefinitionError).toBe("function");
    expect(typeof entry.validateGitHubJsonSchema).toBe("function");
    expect(typeof entry.GitHubJsonSchemaDefinitionError).toBe("function");

    const github = entry.createGitHubClient({ token: "package-test-token" });
    expect(typeof github.issues.get).toBe("function");
    expect(typeof github.pullRequests.get).toBe("function");
    expect(typeof github.reviews.listPullRequestComments).toBe("function");
    expect(typeof github.repositories.get).toBe("function");
    expect(typeof github.search.repositories).toBe("function");
    expect(typeof github.discussions.list).toBe("function");
    expect(typeof github.projects.list).toBe("function");
    expect(typeof github.labels.list).toBe("function");
    expect(typeof github.actions.listWorkflows).toBe("function");
    expect(typeof github.actions.watchRun).toBe("function");
    expect(typeof entry.registerLabelOperations).toBe("function");
    expect(typeof entry.registerProjectOperations).toBe("function");
    expect(typeof entry.GitHubProjectGraphQLError).toBe("function");
    expect(typeof entry.registerDiscussionOperations).toBe("function");
    expect(typeof entry.GitHubDiscussionGraphQLError).toBe("function");
    expect(typeof entry.registerSearchOperations).toBe("function");
    expect(typeof entry.registerActionsOperations).toBe("function");
    expect(github.operations.list().filter(operation => operation.domain === "issue")).toHaveLength(39);
    expect(github.operations.list().filter(operation => operation.domain === "pull-request")).toHaveLength(26);
    expect(github.operations.list().filter(operation => operation.domain === "review")).toHaveLength(13);
    expect(github.operations.list().filter(operation => operation.domain === "repository")).toHaveLength(46);
    expect(github.operations.list().filter(operation => operation.domain === "search")).toHaveLength(6);
    expect(github.operations.list().filter(operation => operation.domain === "discussion")).toHaveLength(15);
    expect(github.operations.list().filter(operation => operation.domain === "project")).toHaveLength(23);
    expect(github.operations.list().filter(operation => operation.domain === "label")).toHaveLength(5);
    expect(github.operations.list().filter(operation => operation.domain === "actions")).toHaveLength(28);
  });
});
