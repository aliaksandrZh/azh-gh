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

describe("GitHub milestone operations", () => {
  it("lists milestones and filters by state", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v3/repos/octo-org/octo-repo/milestones");
      expect(url.searchParams.get("state")).toBe("open");
      return Response.json([
        {
          id: 1,
          number: 2,
          title: "v1.0",
          state: "open",
          html_url: "https://example.test/milestones/2",
        },
      ]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const milestones = await github.milestones.list({
      owner: "octo-org",
      repo: "octo-repo",
      state: "open",
    });

    expect(milestones[0]?.number).toBe(2);
  });

  it("creates and updates milestones", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({
          title: "v2.0",
          description: "Second release",
          due_on: "2027-01-01T00:00:00Z",
        });
        return Response.json({
          id: 2,
          number: 3,
          title: "v2.0",
          state: "open",
          description: "Second release",
          due_on: "2027-01-01T00:00:00Z",
          html_url: "https://example.test/milestones/3",
        });
      })
      .mockImplementationOnce(async (_input, init) => {
        expect(init?.method).toBe("PATCH");
        expect(JSON.parse(String(init?.body))).toEqual({
          state: "closed",
        });
        return Response.json({
          id: 2,
          number: 3,
          title: "v2.0",
          state: "closed",
          html_url: "https://example.test/milestones/3",
        });
      });
    const github = createGitHubClient({ ...options, fetch });

    const created = await github.milestones.create({
      owner: "octo-org",
      repo: "octo-repo",
      title: "v2.0",
      description: "Second release",
      due_on: "2027-01-01T00:00:00Z",
    });
    const updated = await github.milestones.update({
      owner: "octo-org",
      repo: "octo-repo",
      milestoneNumber: created.number,
      state: "closed",
    });

    expect(updated.state).toBe("closed");
  });

  it("deletes milestones and validates identifiers", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("DELETE");
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.milestones.delete({
      owner: "octo-org",
      repo: "octo-repo",
      milestoneNumber: 3,
    });
    await expect(
      github.milestones.get({
        owner: "octo-org",
        repo: "octo-repo",
        milestoneNumber: 0,
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    expect(github.operations.get("github_milestone_delete")?.access).toBe("destructive");
  });
});
