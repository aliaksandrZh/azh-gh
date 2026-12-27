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

  it("registers organization writes and read operations correctly", () => {
    const github = createGitHubClient(options);

    expect(github.operations.get("github_organization_list")?.access).toBe("read");
    expect(github.operations.get("github_organization_add_team_member")?.access).toBe("write");
  });
});
