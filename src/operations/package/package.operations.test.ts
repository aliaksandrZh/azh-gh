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

const packageInfo = {
  id: 101,
  name: "@scope/demo",
  package_type: "npm",
  owner: { login: "octo-org" },
  repository: { full_name: "octo-org/demo" },
  version_count: 2,
  visibility: "private",
  url: "https://api.example.test/packages/npm/%40scope%2Fdemo",
  created_at: "2026-12-27T00:00:00Z",
  updated_at: "2026-12-27T01:00:00Z",
  html_url: "https://example.test/packages/101",
};

const packageVersion = {
  id: 202,
  name: "1.2.3",
  url: "https://api.example.test/packages/101/versions/202",
  package_html_url: "https://example.test/packages/101",
  html_url: "https://example.test/packages/101?version=1.2.3",
  created_at: "2026-12-27T00:00:00Z",
  updated_at: "2026-12-27T01:00:00Z",
  description: "Release 1.2.3",
  metadata: { package_type: "npm" },
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub organization Packages operations", () => {
  it("lists packages with type, visibility, and pagination filters", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v3/orgs/octo-org/packages");
      expect(url.search).toBe("?package_type=npm&visibility=private&per_page=50&page=2");
      return Response.json([packageInfo]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const packages = await github.packages.organization.list({
      organization: "octo-org",
      packageType: "npm",
      visibility: "private",
      per_page: 50,
      page: 2,
    });

    expect(packages[0]?.name).toBe("@scope/demo");
  });

  it("gets package metadata using one encoded path segment for scoped package names", async () => {
    const paths: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      paths.push(new URL(String(input)).pathname);
      return Response.json(packageInfo);
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.packages.organization.get({
      organization: "octo-org",
      packageType: "npm",
      packageName: "@scope/demo",
    });

    expect(result.id).toBe(101);
    expect(paths).toEqual([
      "/api/v3/orgs/octo-org/packages/npm/%40scope%2Fdemo",
    ]);
  });

  it("deletes and restores organization packages", async () => {
    const calls: Array<{ path: string; method: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method ?? "GET",
        query: url.search,
      });
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      organization: "octo-org",
      packageType: "container" as const,
      packageName: "images/api",
    };

    await github.packages.organization.delete(identity);
    await github.packages.organization.restore({
      ...identity,
      token: "package-restore-token",
    });

    expect(calls).toEqual([
      {
        path: "/api/v3/orgs/octo-org/packages/container/images%2Fapi",
        method: "DELETE",
        query: "",
      },
      {
        path: "/api/v3/orgs/octo-org/packages/container/images%2Fapi/restore",
        method: "POST",
        query: "?token=package-restore-token",
      },
    ]);
  });

  it("lists, gets, deletes, and restores organization package versions", async () => {
    const calls: Array<{ path: string; method: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      calls.push({ path: url.pathname, method, query: url.search });
      if (method === "DELETE" || method === "POST") {
        return new Response(null, { status: 204 });
      }
      if (url.pathname.endsWith("/versions")) return Response.json([packageVersion]);
      if (url.pathname.endsWith("/versions/202")) return Response.json(packageVersion);
      throw new Error(`Unexpected Packages path: ${url.pathname}`);
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      organization: "octo-org",
      packageType: "npm" as const,
      packageName: "@scope/demo",
    };

    const versions = await github.packages.organization.listVersions({
      ...identity,
      state: "deleted",
      per_page: 30,
      page: 2,
    });
    const version = await github.packages.organization.getVersion({
      ...identity,
      versionId: 202,
    });
    await github.packages.organization.deleteVersion({
      ...identity,
      versionId: 202,
    });
    await github.packages.organization.restoreVersion({
      ...identity,
      versionId: 202,
    });

    expect(versions[0]?.id).toBe(202);
    expect(version.name).toBe("1.2.3");
    expect(calls).toEqual([
      {
        path: "/api/v3/orgs/octo-org/packages/npm/%40scope%2Fdemo/versions",
        method: "GET",
        query: "?state=deleted&per_page=30&page=2",
      },
      {
        path: "/api/v3/orgs/octo-org/packages/npm/%40scope%2Fdemo/versions/202",
        method: "GET",
        query: "",
      },
      {
        path: "/api/v3/orgs/octo-org/packages/npm/%40scope%2Fdemo/versions/202",
        method: "DELETE",
        query: "",
      },
      {
        path: "/api/v3/orgs/octo-org/packages/npm/%40scope%2Fdemo/versions/202/restore",
        method: "POST",
        query: "",
      },
    ]);
  });

  it("lists packages with Docker migration conflicts", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      expect(new URL(String(input)).pathname).toBe("/api/v3/orgs/octo-org/docker/conflicts");
      return Response.json([packageInfo]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const conflicts = await github.packages.organization.listDockerMigrationConflicts({
      organization: "octo-org",
    });

    expect(conflicts[0]?.id).toBe(101);
  });
});

describe("GitHub authenticated-user Packages operations", () => {
  it("lists packages without an owner path parameter and lists Docker migration conflicts", async () => {
    const calls: Array<{ path: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      calls.push({ path: url.pathname, query: url.search });
      return Response.json([packageInfo]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const packages = await github.packages.authenticatedUser.list({
      packageType: "maven",
      visibility: "public",
      per_page: 20,
    });
    const conflicts = await github.packages.authenticatedUser.listDockerMigrationConflicts({});

    expect(packages[0]?.package_type).toBe("npm");
    expect(conflicts[0]?.id).toBe(101);
    expect(calls).toEqual([
      {
        path: "/api/v3/user/packages",
        query: "?package_type=maven&visibility=public&per_page=20",
      },
      {
        path: "/api/v3/user/docker/conflicts",
        query: "",
      },
    ]);
  });

  it("supports package get, delete, restore, and version lifecycle for the authenticated user", async () => {
    const calls: Array<{ path: string; method: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      calls.push({ path: url.pathname, method, query: url.search });
      if (method === "DELETE" || method === "POST") return new Response(null, { status: 204 });
      if (url.pathname.endsWith("/versions")) return Response.json([packageVersion]);
      if (url.pathname.endsWith("/versions/202")) return Response.json(packageVersion);
      return Response.json(packageInfo);
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      packageType: "container" as const,
      packageName: "api/image",
    };

    const packageValue = await github.packages.authenticatedUser.get(identity);
    await github.packages.authenticatedUser.delete(identity);
    await github.packages.authenticatedUser.restore(identity);
    const versions = await github.packages.authenticatedUser.listVersions(identity);
    const version = await github.packages.authenticatedUser.getVersion({
      ...identity,
      versionId: 202,
    });
    await github.packages.authenticatedUser.deleteVersion({
      ...identity,
      versionId: 202,
    });
    await github.packages.authenticatedUser.restoreVersion({
      ...identity,
      versionId: 202,
    });

    expect(packageValue.id).toBe(101);
    expect(versions[0]?.id).toBe(202);
    expect(version.id).toBe(202);
    expect(calls.map(call => call.path)).toEqual([
      "/api/v3/user/packages/container/api%2Fimage",
      "/api/v3/user/packages/container/api%2Fimage",
      "/api/v3/user/packages/container/api%2Fimage/restore",
      "/api/v3/user/packages/container/api%2Fimage/versions",
      "/api/v3/user/packages/container/api%2Fimage/versions/202",
      "/api/v3/user/packages/container/api%2Fimage/versions/202",
      "/api/v3/user/packages/container/api%2Fimage/versions/202/restore",
    ]);
    expect(calls.map(call => call.method)).toEqual([
      "GET", "DELETE", "POST", "GET", "GET", "DELETE", "POST",
    ]);
  });
});

describe("GitHub user Packages operations", () => {
  it("uses the requested username for package and package-version operations", async () => {
    const calls: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const pathname = new URL(String(input)).pathname;
      calls.push(pathname);
      return pathname.endsWith("/packages") || pathname.endsWith("/docker/conflicts")
        ? Response.json([packageInfo])
        : Response.json(packageInfo);
    });
    const github = createGitHubClient({ ...options, fetch });

    const packages = await github.packages.user.list({
      username: "octocat",
      packageType: "npm",
      per_page: 25,
      page: 3,
    });
    const packageValue = await github.packages.user.get({
      username: "octocat",
      packageType: "npm",
      packageName: "scope/demo",
    });
    const conflicts = await github.packages.user.listDockerMigrationConflicts({
      username: "octocat",
    });

    expect(packages[0]?.id).toBe(101);
    expect(packageValue.name).toBe("@scope/demo");
    expect(conflicts[0]?.id).toBe(101);
    expect(calls).toEqual([
      "/api/v3/users/octocat/packages",
      "/api/v3/users/octocat/packages/npm/scope%2Fdemo",
      "/api/v3/users/octocat/docker/conflicts",
    ]);
  });

  it("supports package and version delete/restore for a user namespace", async () => {
    const calls: Array<{ path: string; method: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method ?? "GET",
        query: url.search,
      });
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      username: "octocat",
      packageType: "rubygems" as const,
      packageName: "octo-name",
    };

    await github.packages.user.delete(identity);
    await github.packages.user.restore({
      ...identity,
      token: "restore-token",
    });
    await github.packages.user.deleteVersion({
      ...identity,
      versionId: 303,
    });
    await github.packages.user.restoreVersion({
      ...identity,
      versionId: 303,
    });

    expect(calls).toEqual([
      {
        path: "/api/v3/users/octocat/packages/rubygems/octo-name",
        method: "DELETE",
        query: "",
      },
      {
        path: "/api/v3/users/octocat/packages/rubygems/octo-name/restore",
        method: "POST",
        query: "?token=restore-token",
      },
      {
        path: "/api/v3/users/octocat/packages/rubygems/octo-name/versions/303",
        method: "DELETE",
        query: "",
      },
      {
        path: "/api/v3/users/octocat/packages/rubygems/octo-name/versions/303/restore",
        method: "POST",
        query: "",
      },
    ]);
  });

  it("registers 27 package operations and marks destructive mutations", () => {
    const github = createGitHubClient(options);
    const operations = github.operations.list()
      .filter(operation => operation.domain === "package");

    expect(operations).toHaveLength(27);
    expect(new Set(operations.map(operation => operation.name)).size).toBe(27);
    expect(operations.every(operation => /^[a-z][a-z0-9-]*$/.test(operation.action))).toBe(true);
    expect(operations.find(operation =>
      operation.name === "github_package_authenticated_user_list",
    )?.action).toBe("authenticated-user-list");
    expect(github.operations.get("github_package_organization_delete")?.access)
      .toBe("destructive");
    expect(github.operations.get("github_package_user_delete_version")?.access)
      .toBe("destructive");
    expect(github.operations.get("github_package_authenticated_user_restore")?.access)
      .toBe("write");
  });
});
