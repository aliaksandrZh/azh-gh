import { afterEach, describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../../client/github.client.ts";

const options = {
  token: "consumer-token",
  endpoints: {
    restBaseUrl: "https://api.example.test/api/v3",
    graphqlUrl: "https://api.example.test/api/graphql",
    webBaseUrl: "https://example.test",
  },
  retry: false as const,
};

const codespace = {
  id: 1,
  name: "octo-repo-abc123",
  state: "Available",
  repository: {
    id: 123,
    name: "repo",
    full_name: "octo-org/repo",
    private: true,
    html_url: "https://example.test/octo-org/repo",
  },
  web_url: "https://octo-repo-abc123.github.dev",
};

afterEach(() => {
  vi.restoreAllMocks();


});

describe("GitHub Codespaces operations", () => {
  it("lists the authenticated user's codespaces and filters by repository", async () => {
    const paths: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      paths.push(url.pathname + url.search);
      return Response.json({ total_count: 1, codespaces: [codespace] });
    });
    const github = createGitHubClient({ ...options, fetch });

    const list = await github.codespaces.list({
      per_page: 20,
      page: 2,
      repository_id: 123,
    });
    const repositoryList = await github.codespaces.listForRepository({
      owner: "octo-org",
      repo: "repo",
      per_page: 10,
      page: 3,
    });

    expect(list.codespaces[0]?.name).toBe(codespace.name);
    expect(repositoryList.total_count).toBe(1);
    expect(paths).toEqual([
      "/api/v3/user/codespaces?per_page=20&page=2&repository_id=123",
      "/api/v3/repos/octo-org/repo/codespaces?per_page=10&page=3",
    ]);
  });

  it("creates codespaces by repository ID, repository path, and pull request", async () => {
    const calls: Array<{ path: string; method: string; body: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method ?? "GET",
        body: JSON.parse(String(init?.body)),
      });
      return Response.json(codespace, { status: 201 });
    });
    const github = createGitHubClient({ ...options, fetch });
    const createOptions = {
      ref: "feature/branch",
      geo: "EuropeWest" as const,
      machine: "standardLinux",
      devcontainerPath: ".devcontainer/devcontainer.json",
      displayName: "Feature workspace",
      idleTimeoutMinutes: 45,
      retentionPeriodMinutes: 1440,
      multiRepoPermissionsOptOut: true,
    };

    await github.codespaces.create({ repositoryId: 123, ...createOptions });
    await github.codespaces.createForRepository({
      owner: "octo-org",
      repo: "repo",
      ...createOptions,
    });
    await github.codespaces.createFromPullRequest({
      owner: "octo-org",
      repo: "repo",
      pullNumber: 17,
      ...createOptions,
    });

    const expectedBody = {
      ref: "feature/branch",
      geo: "EuropeWest",
      machine: "standardLinux",
      devcontainer_path: ".devcontainer/devcontainer.json",
      display_name: "Feature workspace",
      idle_timeout_minutes: 45,
      retention_period_minutes: 1440,
      multi_repo_permissions_opt_out: true,
    };
    expect(calls).toEqual([
      {
        path: "/api/v3/user/codespaces",
        method: "POST",
        body: { repository_id: 123, ...expectedBody },
      },
      {
        path: "/api/v3/repos/octo-org/repo/codespaces",
        method: "POST",
        body: expectedBody,
      },
      {
        path: "/api/v3/repos/octo-org/repo/pulls/17/codespaces",
        method: "POST",
        body: expectedBody,
      },
    ]);
  });

  it("gets and updates codespace metadata", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method ?? "GET",
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      return Response.json(codespace);
    });
    const github = createGitHubClient({ ...options, fetch });

    const current = await github.codespaces.get({ codespaceName: codespace.name });
    await github.codespaces.update({
      codespaceName: codespace.name,
      machine: "premiumLinux",
      displayName: "Updated workspace",
      recentFolders: ["/workspaces/repo", "/workspaces/other"],
    });

    expect(current).toMatchObject({ name: codespace.name, state: "Available" });
    expect(calls).toEqual([
      {
        path: "/api/v3/user/codespaces/octo-repo-abc123",
        method: "GET",
      },
      {
        path: "/api/v3/user/codespaces/octo-repo-abc123",
        method: "PATCH",
        body: {
          machine: "premiumLinux",
          display_name: "Updated workspace",
          recent_folders: ["/workspaces/repo", "/workspaces/other"],
        },
      },
    ]);
  });

  it("starts and stops a codespace and marks deletion destructive", async () => {
    const calls: Array<{ path: string; method: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method ?? "GET",
      });
      if (init?.method === "DELETE") return new Response(null, { status: 202 });
      return Response.json(codespace);
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.codespaces.start({ codespaceName: codespace.name });
    await github.codespaces.stop({ codespaceName: codespace.name });
    await github.codespaces.delete({ codespaceName: codespace.name });

    expect(calls).toEqual([
      { path: "/api/v3/user/codespaces/octo-repo-abc123/start", method: "POST" },
      { path: "/api/v3/user/codespaces/octo-repo-abc123/stop", method: "POST" },
      { path: "/api/v3/user/codespaces/octo-repo-abc123", method: "DELETE" },
    ]);
    expect(github.operations.get("github_codespace_delete")?.access).toBe("destructive");
  });

  it("lists repository and codespace machine types", async () => {
    const calls: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      calls.push(url.pathname + url.search);
      return Response.json({
        total_count: 1,
        machines: [{
          name: "standardLinux",
          display_name: "4 cores, 16 GB RAM",
          operating_system: "linux",
          storage_in_bytes: 64_000_000_000,
          memory_in_bytes: 16_000_000_000,
          cpus: 4,
        }],
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const repositoryMachines = await github.codespaces.listRepositoryMachines({
      owner: "octo-org",
      repo: "repo",
      location: "WestUs",
      clientIp: "192.0.2.1",
      ref: "main",
    });
    const codespaceMachines = await github.codespaces.listMachines({
      codespaceName: codespace.name,
    });

    expect(repositoryMachines.machines[0]?.name).toBe("standardLinux");
    expect(codespaceMachines.total_count).toBe(1);
    expect(calls).toEqual([
      "/api/v3/repos/octo-org/repo/codespaces/machines?location=WestUs&client_ip=192.0.2.1&ref=main",
      "/api/v3/user/codespaces/octo-repo-abc123/machines",
    ]);
  });

  it("lists devcontainers, gets defaults, and checks accepted permissions", async () => {
    const calls: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      calls.push(url.pathname + url.search);
      if (url.pathname.endsWith("/devcontainers")) {
        return Response.json({
          total_count: 1,
          devcontainers: [{ path: ".devcontainer/devcontainer.json", name: "default" }],
        });
      }
      if (url.pathname.endsWith("/permissions_check")) {
        return Response.json({ accepted: true });
      }
      return Response.json({
        defaults: { location: "EuropeWest", devcontainer_path: ".devcontainer/devcontainer.json" },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const configs = await github.codespaces.listDevcontainerConfigs({
      owner: "octo-org",
      repo: "repo",
      per_page: 25,
      page: 2,
    });
    const defaults = await github.codespaces.getDefaultAttributes({
      owner: "octo-org",
      repo: "repo",
      ref: "main",
    });
    const permissions = await github.codespaces.checkDevcontainerPermissions({
      owner: "octo-org",
      repo: "repo",
      ref: "heads/main",
      devcontainerPath: ".devcontainer/devcontainer.json",
    });

    expect(configs.devcontainers[0]?.path).toBe(".devcontainer/devcontainer.json");
    expect(defaults.defaults.location).toBe("EuropeWest");
    expect(permissions.accepted).toBe(true);
    expect(calls).toEqual([
      "/api/v3/repos/octo-org/repo/codespaces/devcontainers?per_page=25&page=2",
      "/api/v3/repos/octo-org/repo/codespaces/new?ref=main",
      "/api/v3/repos/octo-org/repo/codespaces/permissions_check?ref=heads%2Fmain&devcontainer_path=.devcontainer%2Fdevcontainer.json",
    ]);
  });

  it("exports codespaces, reads export status, and publishes unpublished codespaces", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const path = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      calls.push({
        path,
        method,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      if (path.endsWith("/publish")) {
        return Response.json({
          id: 456,
          name: "published",
          full_name: "octo-org/published",
          private: true,
          html_url: "https://example.test/octo-org/published",
        }, { status: 201 });
      }
      return Response.json({
        id: "latest",
        state: "succeeded",
        branch: "codespace-export",
        sha: "abc123",
        export_url: "https://api.example.test/export",
      }, { status: path.endsWith("/exports") ? 202 : 200 });
    });
    const github = createGitHubClient({ ...options, fetch });

    const exportResult = await github.codespaces.export({
      codespaceName: codespace.name,
    });
    const exportStatus = await github.codespaces.getExport({
      codespaceName: codespace.name,
      exportId: "latest",
    });
    const repository = await github.codespaces.publish({
      codespaceName: codespace.name,
      name: "published",
      private: true,
    });

    expect(exportResult.state).toBe("succeeded");
    expect(exportStatus.sha).toBe("abc123");
    expect(repository.full_name).toBe("octo-org/published");
    expect(calls).toEqual([
      {
        path: "/api/v3/user/codespaces/octo-repo-abc123/exports",
        method: "POST",
      },
      {
        path: "/api/v3/user/codespaces/octo-repo-abc123/exports/latest",
        method: "GET",
      },
      {
        path: "/api/v3/user/codespaces/octo-repo-abc123/publish",
        method: "POST",
        body: { name: "published", private: true },
      },
    ]);
  });

  it("registers the complete supported Codespaces operation set", async () => {
    const github = createGitHubClient({ ...options, fetch: vi.fn<typeof globalThis.fetch>() });
    expect(github.operations.list().filter(operation => operation.domain === "codespace"))
      .toHaveLength(25);
  });

  it("manages organization Codespaces access and member lifecycle", async () => {
    const calls: Array<{
      path: string;
      method: string;
      query: string;
      body?: unknown;
    }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      calls.push({
        path: url.pathname,
        method,
        query: url.search,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });

      if (method === "GET") {
        return Response.json({ total_count: 1, codespaces: [codespace] });
      }
      if (method === "POST" && url.pathname.endsWith("/stop")) {
        return Response.json(codespace);
      }
      if (method === "DELETE" && url.pathname.includes("/members/")) {
        return new Response(null, { status: 202 });
      }
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });

    const organizationCodespaces = await github.codespaces.listForOrganization({
      organization: "octo-org",
      per_page: 50,
      page: 2,
    });
    const memberCodespaces = await github.codespaces.listForOrganizationMember({
      organization: "octo-org",
      username: "octocat",
    });
    await github.codespaces.setOrganizationAccess({
      organization: "octo-org",
      visibility: "selected_members",
      selectedUsernames: ["octocat", "hubot"],
    });
    await github.codespaces.addOrganizationAccessUsers({
      organization: "octo-org",
      usernames: ["octocat"],
    });
    await github.codespaces.removeOrganizationAccessUsers({
      organization: "octo-org",
      usernames: ["hubot"],
    });
    const stopped = await github.codespaces.stopOrganizationMemberCodespace({
      organization: "octo-org",
      username: "octocat",
      codespaceName: codespace.name,
    });
    await github.codespaces.deleteOrganizationMemberCodespace({
      organization: "octo-org",
      username: "octocat",
      codespaceName: codespace.name,
    });

    expect(organizationCodespaces.codespaces[0]?.name).toBe(codespace.name);
    expect(memberCodespaces.total_count).toBe(1);
    expect(stopped.name).toBe(codespace.name);
    expect(calls).toEqual([
      {
        path: "/api/v3/orgs/octo-org/codespaces",
        method: "GET",
        query: "?per_page=50&page=2",
      },
      {
        path: "/api/v3/orgs/octo-org/members/octocat/codespaces",
        method: "GET",
        query: "",
      },
      {
        path: "/api/v3/orgs/octo-org/codespaces/access",
        method: "PUT",
        query: "",
        body: {
          visibility: "selected_members",
          selected_usernames: ["octocat", "hubot"],
        },
      },
      {
        path: "/api/v3/orgs/octo-org/codespaces/access/selected_users",
        method: "POST",
        query: "",
        body: { selected_usernames: ["octocat"] },
      },
      {
        path: "/api/v3/orgs/octo-org/codespaces/access/selected_users",
        method: "DELETE",
        query: "",
        body: { selected_usernames: ["hubot"] },
      },
      {
        path: "/api/v3/orgs/octo-org/members/octocat/codespaces/octo-repo-abc123/stop",
        method: "POST",
        query: "",
      },
      {
        path: "/api/v3/orgs/octo-org/members/octocat/codespaces/octo-repo-abc123",
        method: "DELETE",
        query: "",
      },
    ]);
    expect(github.operations.get("github_codespace_remove_organization_access_users")?.access)
      .toBe("destructive");
    expect(github.operations.get("github_codespace_delete_organization_member")?.access)
      .toBe("destructive");
  });

  it("requires selected usernames when organization Codespaces visibility is selected_members", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.codespaces.setOrganizationAccess({
      organization: "octo-org",
      visibility: "selected_members",
    })).rejects.toThrow("selectedUsernames is required");
    expect(fetch).not.toHaveBeenCalled();
  });
});
