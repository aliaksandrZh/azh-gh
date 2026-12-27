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

  it("searches repositories with GitHub search parameters", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v3/search/repositories");
      expect(url.searchParams.get("q")).toBe("org:octo-org language:typescript");
      expect(url.searchParams.get("sort")).toBe("stars");
      expect(url.searchParams.get("per_page")).toBe("25");
      return Response.json({
        total_count: 1,
        incomplete_results: false,
        items: [{ id: 12, full_name: "octo-org/octo-repo" }],
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.repositories.search({
      query: "org:octo-org language:typescript",
      sort: "stars",
      per_page: 25,
    });

    expect(result).toMatchObject({
      total_count: 1,
      items: [{ full_name: "octo-org/octo-repo" }],
    });
  });

  it("archives and unarchives repositories with the archived property", async () => {
    const bodies: unknown[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("PATCH");
      bodies.push(JSON.parse(String(init?.body)));
      return Response.json({
        id: 12,
        name: "octo-repo",
        full_name: "octo-org/octo-repo",
        private: false,
        archived: bodies.length === 1,
        html_url: "https://example.test/octo-org/octo-repo",
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.repositories.archive({ owner: "octo-org", repo: "octo-repo" });
    await github.repositories.unarchive({ owner: "octo-org", repo: "octo-repo" });

    expect(bodies).toEqual([{ archived: true }, { archived: false }]);
  });

  it("requires a branch and syncs a fork through merge-upstream", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(String(input)).toBe(
        "https://api.example.test/api/v3/repos/octo-org/fork/merge-upstream",
      );
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({ branch: "main" });
      return Response.json({
        message: "Successfully fetched and fast-forwarded from upstream",
        merge_type: "fast-forward",
        base_branch: "octo-org:main",
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.repositories.syncFork({
      owner: "octo-org",
      repo: "fork",
      branch: "main",
    });

    expect(result).toMatchObject({ merge_type: "fast-forward" });
    await expect(
      github.repositories.syncFork({
        owner: "octo-org",
        repo: "fork",
      } as never),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("supports repository refs with slash-separated names", async () => {
    const requests: Array<{ url: string; method: string | undefined; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      requests.push({
        url: String(input),
        method: init?.method,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      if (init?.method === "DELETE") return new Response(null, { status: 204 });
      return Response.json({ ref: "refs/heads/feature/one", object: { sha: "new-sha" } });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.repositories.createRef({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "refs/heads/feature/one",
      sha: "old-sha",
    });
    await github.repositories.updateRef({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "heads/feature/one",
      sha: "new-sha",
      force: true,
    });
    await github.repositories.deleteRef({
      owner: "octo-org",
      repo: "octo-repo",
      ref: "heads/feature/one",
    });

    expect(requests).toEqual([
      {
        url: "https://api.example.test/api/v3/repos/octo-org/octo-repo/git/refs",
        method: "POST",
        body: { ref: "refs/heads/feature/one", sha: "old-sha" },
      },
      {
        url: "https://api.example.test/api/v3/repos/octo-org/octo-repo/git/refs/heads/feature/one",
        method: "PATCH",
        body: { sha: "new-sha", force: true },
      },
      {
        url: "https://api.example.test/api/v3/repos/octo-org/octo-repo/git/refs/heads/feature/one",
        method: "DELETE",
      },
    ]);
  });

  it("adds a repository collaborator with the requested permission", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(String(input)).toBe(
        "https://api.example.test/api/v3/repos/octo-org/octo-repo/collaborators/octocat",
      );
      expect(init?.method).toBe("PUT");
      expect(JSON.parse(String(init?.body))).toEqual({ permission: "maintain" });
      return Response.json({ id: 7, state: "pending" }, { status: 201 });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.repositories.addCollaborator({
      owner: "octo-org",
      repo: "octo-repo",
      username: "octocat",
      permission: "maintain",
    });

    expect(result).toMatchObject({ state: "pending" });
  });

  it("adds and removes deploy keys and autolinks", async () => {
    const calls: Array<{ path: string; method?: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      if (init?.method === "DELETE") return new Response(null, { status: 204 });
      return Response.json({ id: calls.length });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.repositories.addDeployKey({
      owner: "octo-org",
      repo: "octo-repo",
      title: "build server",
      key: "ssh-ed25519 AAAA",
      read_only: true,
    });
    await github.repositories.deleteDeployKey({
      owner: "octo-org",
      repo: "octo-repo",
      keyId: 3,
    });
    await github.repositories.createAutolink({
      owner: "octo-org",
      repo: "octo-repo",
      key_prefix: "TICKET-",
      url_template: "https://tickets.example.test/TICKET?query=<num>",
      is_alphanumeric: false,
    });
    await github.repositories.deleteAutolink({
      owner: "octo-org",
      repo: "octo-repo",
      autolinkId: 4,
    });

    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/keys",
        method: "POST",
        body: { title: "build server", key: "ssh-ed25519 AAAA", read_only: true },
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/keys/3",
        method: "DELETE",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/autolinks",
        method: "POST",
        body: {
          key_prefix: "TICKET-",
          url_template: "https://tickets.example.test/TICKET?query=<num>",
          is_alphanumeric: false,
        },
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/autolinks/4",
        method: "DELETE",
      },
    ]);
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
