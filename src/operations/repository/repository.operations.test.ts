import { afterEach, describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../../client/github-client.ts";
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

  it("gets and replaces branch protection for branch names containing slashes", async () => {
    const calls: Array<{ path: string; method?: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      if (init?.method === "DELETE") return new Response(null, { status: 204 });
      return Response.json({
        required_status_checks: { strict: true, contexts: ["ci"] },
        enforce_admins: { enabled: true },
      });
    });
    const github = createGitHubClient({ ...options, fetch });
    const branchIdentity = {
      owner: "octo-org",
      repo: "octo-repo",
      branch: "feature/one",
    };

    const protection = await github.repositories.getBranchProtection(branchIdentity);
    const updated = await github.repositories.updateBranchProtection({
      ...branchIdentity,
      protection: {
        required_status_checks: { strict: true, contexts: ["ci", "security"] },
        enforce_admins: true,
        required_pull_request_reviews: { required_approving_review_count: 2 },
      },
    });
    await github.repositories.deleteBranchProtection(branchIdentity);

    expect(protection).toMatchObject({
      required_status_checks: { strict: true, contexts: ["ci"] },
    });
    expect(updated).toMatchObject({
      required_status_checks: { strict: true, contexts: ["ci"] },
    });
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/branches/feature/one/protection",
        method: "GET",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/branches/feature/one/protection",
        method: "PUT",
        body: {
          required_status_checks: { strict: true, contexts: ["ci", "security"] },
          enforce_admins: true,
          required_pull_request_reviews: { required_approving_review_count: 2 },
        },
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/branches/feature/one/protection",
        method: "DELETE",
      },
    ]);
  });

  it("gets repository languages and lists contributors with pagination", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/languages")) {
        return Response.json({ TypeScript: 10000, JavaScript: 2500 });
      }
      expect(url.pathname).toBe("/api/v3/repos/octo-org/octo-repo/contributors");
      expect(url.searchParams.get("anon")).toBe("1");
      expect(url.searchParams.get("per_page")).toBe("25");
      return Response.json([{ login: "octocat", contributions: 50 }]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const languages = await github.repositories.getLanguages({
      owner: "octo-org",
      repo: "octo-repo",
    });
    const contributors = await github.repositories.listContributors({
      owner: "octo-org",
      repo: "octo-repo",
      anon: "1",
      per_page: 25,
    });

    expect(languages).toEqual({ TypeScript: 10000, JavaScript: 2500 });
    expect(contributors).toMatchObject([{ login: "octocat", contributions: 50 }]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("checks vulnerability and Dependabot security settings", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/vulnerability-alerts")) {
        if (url.pathname.includes("/repos/octo-org/enabled/")) return new Response(null, { status: 204 });
        return Response.json({ message: "Not Found" }, { status: 404 });
      }
      if (url.pathname.endsWith("/automated-security-fixes")) {
        if (url.pathname.includes("/repos/octo-org/enabled/")) {
          return Response.json({ enabled: true, paused: false });
        }
        return Response.json({ message: "Not Found" }, { status: 404 });
      }
      throw new Error(`Unexpected request path: ${url.pathname}`);
    });
    const github = createGitHubClient({ ...options, fetch });

    const enabledIdentity = {
      owner: "octo-org",
      repo: "enabled",
    };
    const disabledIdentity = {
      owner: "octo-org",
      repo: "disabled",
    };

    await expect(
      github.repositories.areVulnerabilityAlertsEnabled(enabledIdentity),
    ).resolves.toBe(true);
    await expect(
      github.repositories.areVulnerabilityAlertsEnabled(disabledIdentity),
    ).resolves.toBe(false);
    await expect(
      github.repositories.areAutomatedSecurityFixesEnabled(enabledIdentity),
    ).resolves.toBe(true);
    await expect(
      github.repositories.areAutomatedSecurityFixesEnabled(disabledIdentity),
    ).resolves.toBe(false);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("enables and disables vulnerability alerts and Dependabot security updates", async () => {
    const calls: Array<{ path: string; method?: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method,
      });
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = { owner: "octo-org", repo: "octo-repo" };

    await github.repositories.enableVulnerabilityAlerts(identity);
    await github.repositories.disableVulnerabilityAlerts(identity);
    await github.repositories.enableAutomatedSecurityFixes(identity);
    await github.repositories.disableAutomatedSecurityFixes(identity);

    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/vulnerability-alerts",
        method: "PUT",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/vulnerability-alerts",
        method: "DELETE",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/automated-security-fixes",
        method: "PUT",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/automated-security-fixes",
        method: "DELETE",
      },
    ]);
  });

  it("registers repository operations with stable unique names", () => {
    const github = createGitHubClient(options);
    const repositoryOperations = github.operations
      .list()
      .filter(operation => operation.domain === "repository");

    expect(repositoryOperations.length).toBe(46);
    expect(new Set(repositoryOperations.map(operation => operation.name)).size).toBe(
      repositoryOperations.length,
    );
    expect(repositoryOperations.every(operation => operation.name.startsWith("github_repository_"))).toBe(true);
    expect(github.operations.get("github_repository_update_branch_protection")?.access).toBe("write");
    expect(github.operations.get("github_repository_delete_branch_protection")?.access).toBe("destructive");
    expect(github.operations.get("github_repository_disable_vulnerability_alerts")?.access).toBe("destructive");
  });
  it("paginates authenticated repository results using Link headers", async () => {
    const urls: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      urls.push(url.pathname + url.search);
      if (url.searchParams.get("page") === "2") return Response.json([{ id: 2, name: "second", full_name: "octo-org/second", html_url: "https://example.test/octo-org/second" }]);
      return Response.json([{ id: 1, name: "first", full_name: "octo-org/first", html_url: "https://example.test/octo-org/first" }], {
        headers: { link: `<${url.origin}${url.pathname}?type=owner&per_page=1&page=2>; rel="next"` },
      });
    });
    const github = createGitHubClient({ ...options, fetch });
    const repositories = await github.repositories.listForAuthenticatedUser({ type: "owner", per_page: 1 });
    expect(repositories.map(repository => repository.full_name)).toEqual(["octo-org/first", "octo-org/second"]);
    expect(urls).toHaveLength(2);
    expect(urls[0]).toContain("type=owner");
    expect(urls[1]).toContain("page=2");
  });

  it("paginates repository tags and removes owner/repo from commit query parameters", async () => {
    const seen: Array<{ path: string; query: URLSearchParams }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      seen.push({ path: url.pathname, query: url.searchParams });
      if (url.pathname.endsWith("/tags")) {
        if (url.searchParams.get("page") === "2") return Response.json([{ name: "v2", commit: { sha: "tag-2" } }]);
        return Response.json([{ name: "v1", commit: { sha: "tag-1" } }], { headers: { link: `<${url.origin}${url.pathname}?page=2>; rel="next"` } });
      }
      if (url.pathname.endsWith("/commits")) return Response.json([{ sha: "commit-1", commit: { message: "first" } }]);
      throw new Error(`Unexpected request path: ${url.pathname}`);
    });
    const github = createGitHubClient({ ...options, fetch });
    const tags = await github.repositories.listTags({ owner: "octo-org", repo: "octo-repo" });
    const commits = await github.repositories.listCommits({ owner: "octo-org", repo: "octo-repo", sha: "main", path: "src/index.ts", author: "octocat" });
    expect(tags.map(tag => tag.name)).toEqual(["v1", "v2"]);
    expect(commits[0]?.sha).toBe("commit-1");
    const commitQuery = seen.find(entry => entry.path.endsWith("/commits"))?.query;
    expect(commitQuery?.get("owner")).toBeNull();
    expect(commitQuery?.get("repo")).toBeNull();
    expect(commitQuery?.get("sha")).toBe("main");
    expect(commitQuery?.get("path")).toBe("src/index.ts");
  });

  it("updates refs with refs/ prefixes without corrupting branch segments", async () => {
    const calls: Array<{ path: string; method?: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({ path: url.pathname, method: init?.method, ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }) });
      return Response.json({ ref: "refs/heads/feature/one", object: { sha: "new-sha", type: "commit", url: "https://api.example.test/git/commits/new-sha" } });
    });
    const github = createGitHubClient({ ...options, fetch });
    await github.repositories.updateRef({ owner: "octo-org", repo: "octo-repo", ref: "refs/heads/feature/one", sha: "new-sha", force: true });
    expect(calls[0]?.path).toBe("/api/v3/repos/octo-org/octo-repo/git/refs/heads/feature/one");
    expect(calls[0]?.body).toEqual({ sha: "new-sha", force: true });
  });

  it("does not mistake permission errors for disabled repository security features", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ message: "Resource not accessible by integration" }, { status: 403 }));
    const github = createGitHubClient({ ...options, fetch });
    await expect(github.repositories.areVulnerabilityAlertsEnabled({ owner: "octo-org", repo: "private-repo" })).rejects.toMatchObject({ status: 403 });
  });

  it("honors cancellation before starting a repository request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });
    const controller = new AbortController();
    controller.abort();
    await expect(github.repositories.get({ owner: "octo-org", repo: "octo-repo" }, controller.signal)).rejects.toMatchObject({ name: "GitHubAbortError" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("validates the authenticated repository page size before requesting GitHub", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.repositories.listForAuthenticatedUser({ per_page: 101 }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    expect(fetch).not.toHaveBeenCalled();
  });

});
