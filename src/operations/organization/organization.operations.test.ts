import { afterEach, describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../../client/github.client.ts";
import { GitHubConfigurationError } from "../../client/github-errors.ts";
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

describe("GitHub user operations", () => {
  it("gets the authenticated user", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      expect(new URL(String(input)).pathname).toBe("/api/v3/user");
      return Response.json({
        id: 1,
        login: "octocat",
        type: "User",
        html_url: "https://example.test/octocat",
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const user = await github.users.getCurrent();

    expect(user.login).toBe("octocat");
  });

  it("gets a user by login", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      expect(new URL(String(input)).pathname).toBe("/api/v3/users/octocat");
      return Response.json({
        id: 1,
        login: "octocat",
        type: "User",
        html_url: "https://example.test/octocat",
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const user = await github.users.get({ username: "octocat" });

    expect(user.login).toBe("octocat");
  });
});

describe("GitHub organization operations", () => {
  it("lists organizations and teams with pagination", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async input => {
        const url = new URL(String(input));
        expect(url.pathname).toBe("/api/v3/user/orgs");
        expect(url.searchParams.get("per_page")).toBe("20");
        return Response.json([
          {
            id: 1,
            login: "octo-org",
            html_url: "https://example.test/octo-org",
          },
        ]);
      })
      .mockImplementationOnce(async input => {
        const url = new URL(String(input));
        expect(url.pathname).toBe("/api/v3/orgs/octo-org/teams");
        expect(url.searchParams.get("page")).toBe("2");
        return Response.json([
          {
            id: 4,
            node_id: "TEAM_NODE",
            name: "Platform",
            slug: "platform",
            privacy: "closed",
            html_url: "https://example.test/orgs/octo-org/teams/platform",
          },
        ]);
      });
    const github = createGitHubClient({ ...options, fetch });

    const organizations = await github.organizations.list({ per_page: 20 });
    const teams = await github.organizations.listTeams({
      organization: "octo-org",
      page: 2,
    });

    expect(organizations[0]?.login).toBe("octo-org");
    expect(teams[0]?.slug).toBe("platform");
  });

  it("adds and removes a team member", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (input, init) => {
        expect(new URL(String(input)).pathname).toBe(
          "/api/v3/orgs/octo-org/teams/platform/memberships/octocat",
        );
        expect(init?.method).toBe("PUT");
        return Response.json({ state: "active", role: "member" });
      })
      .mockImplementationOnce(async (input, init) => {
        expect(new URL(String(input)).pathname).toBe(
          "/api/v3/orgs/octo-org/teams/platform/memberships/octocat",
        );
        expect(init?.method).toBe("DELETE");
        return new Response(null, { status: 204 });
      });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      organization: "octo-org",
      teamSlug: "platform",
      username: "octocat",
    };

    const membership = await github.organizations.addTeamMember(identity);
    await github.organizations.removeTeamMember(identity);

    expect(membership.state).toBe("active");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("validates organization and team identifiers before requesting GitHub", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.organizations.getTeam({
        organization: "octo-org",
        teamSlug: "",
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("lists organization repositories and pending invitations", async () => {
    const calls: Array<{ path: string; method: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method ?? "GET",
        query: url.search,
      });
      if (url.pathname.endsWith("/repos")) {
        return Response.json([
          {
            id: 1,
            name: "service",
            full_name: "octo-org/service",
            private: true,
            html_url: "https://example.test/octo-org/service",
          },
        ]);
      }
      return Response.json([
        {
          id: 71,
          role: "direct_member",
          email: "member@example.test",
          login: "octocat",
        },
      ]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const repositories = await github.organizations.listRepositories({
      organization: "octo-org",
      type: "private",
      sort: "updated",
      direction: "desc",
      per_page: 50,
      page: 2,
    });
    const invitations = await github.organizations.listInvitations({
      organization: "octo-org",
      per_page: 25,
      page: 3,
    });

    expect(repositories[0]?.full_name).toBe("octo-org/service");
    expect(invitations[0]?.id).toBe(71);
    expect(calls).toEqual([
      {
        path: "/api/v3/orgs/octo-org/repos",
        method: "GET",
        query: "?type=private&sort=updated&direction=desc&per_page=50&page=2",
      },
      {
        path: "/api/v3/orgs/octo-org/invitations",
        method: "GET",
        query: "?per_page=25&page=3",
      },
    ]);
  });

  it("creates and cancels organization invitations", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const path = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      calls.push({
        path,
        method,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      if (method === "DELETE") return new Response(null, { status: 204 });
      return Response.json({
        id: 72,
        role: "direct_member",
        login: "octocat",
        email: null,
      }, { status: 201 });
    });
    const github = createGitHubClient({ ...options, fetch });

    const invitation = await github.organizations.createInvitation({
      organization: "octo-org",
      invitee_id: 123,
      role: "direct_member",
      team_ids: [8, 9],
    });
    await github.organizations.cancelInvitation({
      organization: "octo-org",
      invitationId: 72,
    });

    expect(invitation.id).toBe(72);
    expect(calls).toEqual([
      {
        path: "/api/v3/orgs/octo-org/invitations",
        method: "POST",
        body: { invitee_id: 123, role: "direct_member", team_ids: [8, 9] },
      },
      {
        path: "/api/v3/orgs/octo-org/invitations/72",
        method: "DELETE",
      },
    ]);
    expect(github.operations.get("github_organization_create_invitation")?.access).toBe("write");
    expect(github.operations.get("github_organization_cancel_invitation")?.access).toBe("destructive");
  });

  it("gets, changes, and removes organization membership", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const path = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      calls.push({
        path,
        method,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      if (method === "DELETE") return new Response(null, { status: 204 });
      const role = method === "PUT" ? "admin" : "member";
      return Response.json({
        state: "active",
        role,
        url: "https://api.example.test/orgs/octo-org/memberships/octocat",
      });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = { organization: "octo-org", username: "octocat" };

    const membership = await github.organizations.getMembership(identity);
    const updated = await github.organizations.setMembership({
      ...identity,
      role: "admin",
    });
    await github.organizations.removeMembership(identity);

    expect(membership.role).toBe("member");
    expect(updated.role).toBe("admin");
    expect(calls).toEqual([
      {
        path: "/api/v3/orgs/octo-org/memberships/octocat",
        method: "GET",
      },
      {
        path: "/api/v3/orgs/octo-org/memberships/octocat",
        method: "PUT",
        body: { role: "admin" },
      },
      {
        path: "/api/v3/orgs/octo-org/memberships/octocat",
        method: "DELETE",
      },
    ]);
    expect(github.operations.get("github_organization_remove_membership")?.access).toBe("destructive");
  });

  it("rejects organization invitations without exactly one invitee identifier", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.organizations.createInvitation({ organization: "octo-org" }),
    ).rejects.toBeInstanceOf(GitHubConfigurationError);
    await expect(
      github.organizations.createInvitation({
        organization: "octo-org",
        invitee_id: 123,
        email: "octocat@example.test",
      }),
    ).rejects.toBeInstanceOf(GitHubConfigurationError);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("registers organization writes and read operations correctly", () => {
    const github = createGitHubClient(options);

    expect(github.operations.get("github_organization_list")?.access).toBe("read");
    expect(github.operations.get("github_organization_add_team_member")?.access).toBe("write");
    expect(github.operations.get("github_organization_set_membership")?.access).toBe("write");
    expect(github.operations.get("github_organization_remove_membership")?.access).toBe("destructive");
  });
});
