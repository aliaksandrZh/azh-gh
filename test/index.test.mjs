import { describe, expect, it } from "vitest";

describe("package root export", () => {
  it("can be imported through the package name from the built output", async () => {
    const entry = await import("@aliaksandrzh/azh-gh");

    expect(entry).toBeDefined();
    expect(typeof entry).toBe("object");
    expect(typeof entry.createGitHubRestClient).toBe("function");
    expect(typeof entry.createGitHubGraphQLClient).toBe("function");
    expect(typeof entry.GitHubApiValidationError).toBe("function");
    expect(typeof entry.GitHubGraphQLError).toBe("function");
    expect(typeof entry.GitHubRateLimitError).toBe("function");
  });
});
