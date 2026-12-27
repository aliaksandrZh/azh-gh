import { afterEach, describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../../client/github.client.ts";
import { GitHubOperationInputError } from "../operation-errors.ts";

const options = {
  token: "consumer-token",
  endpoints: {
    restBaseUrl: "https://api.example.test/api/v3",
    graphqlUrl: "https://api.example.test/api/graphql",
    webBaseUrl: "https://example.test",
  },
  retry: false as const,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub repository operations", () => {
  it("gets a repository through the direct namespace and operation registry", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(String(input)).toBe(
        "https://api.example.test/api/v3/repos/octo-org/octo-repo",
      );
      expect(init?.method).toBe("GET");
      return Response.json({
        id: 12,
        name: "octo-repo",
        full_name: "octo-org/octo-repo",
        private: false,
        html_url: "https://example.test/octo-org/octo-repo",
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const repository = await github.repositories.get({
      owner: "octo-org",
      repo: "octo-repo",
    });

    expect(repository).toMatchObject({
      id: 12,
      full_name: "octo-org/octo-repo",
    });
    expect(github.operations.get("github_repository_get")).toMatchObject({
      domain: "repository",
      action: "get",
      access: "read",
    });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("creates repositories in the requested organization", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(String(input)).toBe("https://api.example.test/api/v3/orgs/octo-org/repos");
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        description: "Test repository",
        name: "new-repo",
      });
      return Response.json({
        id: 13,
        name: "new-repo",
        full_name: "octo-org/new-repo",
        private: true,
        html_url: "https://example.test/octo-org/new-repo",
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const repository = await github.repositories.create({
      organization: "octo-org",
      name: "new-repo",
      body: { description: "Test repository" },
    });

    expect(repository.full_name).toBe("octo-org/new-repo");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("lists branches with the requested filters", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v3/repos/octo-org/octo-repo/branches");
      expect(url.searchParams.get("protected")).toBe("true");
      expect(url.searchParams.get("per_page")).toBe("50");
      expect(init?.method).toBe("GET");
      return Response.json([
        {
          name: "main",
          commit: { sha: "abc123" },
          protected: true,
        },
      ]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const branches = await github.repositories.listBranches({
      owner: "octo-org",
      repo: "octo-repo",
      protected: true,
      per_page: 50,
    });

    expect(branches).toHaveLength(1);
    expect(branches[0]?.name).toBe("main");
  });

  it("Base64-encodes UTF-8 repository file content for the contents API", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as { content: string; message: string };
      expect(body.content).toBe(Buffer.from("Hello, мир", "utf8").toString("base64"));
      expect(body.message).toBe("Add file");
      return Response.json({ content: { path: "docs/readme.md" }, commit: { sha: "commit-sha" } });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.repositories.createOrUpdateFile({
      owner: "octo-org",
      repo: "octo-repo",
      path: "docs/readme.md",
      content: "Hello, мир",
      message: "Add file",
    });

    expect(result.commit).toMatchObject({ sha: "commit-sha" });
  });

  it("deletes a repository and classifies the operation as destructive", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("DELETE");
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.repositories.delete({ owner: "octo-org", repo: "old-repo" }),
    ).resolves.toBeUndefined();

    expect(github.operations.get("github_repository_delete")?.access).toBe("destructive");
  });

  it("validates operation inputs before making an upstream request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.repositories.get({ owner: "octo-org", repo: "" }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects content paths with traversal segments", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.repositories.getContent({
        owner: "octo-org",
        repo: "octo-repo",
        path: "../secret",
      }),
    ).rejects.toThrow("Repository content path must be a relative path");

    expect(fetch).not.toHaveBeenCalled();
  });

  it("registers repository operations with stable unique names", () => {
    const github = createGitHubClient(options);
    const repositoryOperations = github.operations
      .list()
      .filter(operation => operation.domain === "repository");

    expect(repositoryOperations.length).toBeGreaterThan(10);
    expect(new Set(repositoryOperations.map(operation => operation.name)).size).toBe(
      repositoryOperations.length,
    );
    expect(repositoryOperations.every(operation => operation.name.startsWith("github_repository_"))).toBe(true);
  });
});
