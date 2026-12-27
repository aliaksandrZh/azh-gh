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

describe("GitHub issue operations", () => {
  it("gets an issue through the direct namespace and registry", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(String(input)).toBe(
        "https://api.example.test/api/v3/repos/octo-org/octo-repo/issues/42",
      );
      expect(init?.method).toBe("GET");
      return Response.json({
        id: 42,
        number: 42,
        title: "Test issue",
        state: "open",
        html_url: "https://example.test/octo-org/octo-repo/issues/42",
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const issue = await github.issues.get({
      owner: "octo-org",
      repo: "octo-repo",
      issueNumber: 42,
    });

    expect(issue.title).toBe("Test issue");
    expect(github.operations.get("github_issue_get")).toMatchObject({
      domain: "issue",
      action: "get",
      access: "read",
    });
  });

  it("lists issues with label filters encoded as a comma-separated query value", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v3/repos/octo-org/octo-repo/issues");
      expect(url.searchParams.get("state")).toBe("open");
      expect(url.searchParams.get("labels")).toBe("bug,triage");
      expect(url.searchParams.get("per_page")).toBe("50");
      return Response.json([
        {
          id: 1,
          number: 1,
          title: "One",
          state: "open",
          html_url: "https://example.test/issues/1",
        },
      ]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const issues = await github.issues.list({
      owner: "octo-org",
      repo: "octo-repo",
      state: "open",
      labels: ["bug", "triage"],
      per_page: 50,
    });

    expect(issues).toHaveLength(1);
    expect(issues[0]?.number).toBe(1);
  });

  it("creates an issue with labels and assignees", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        title: "New issue",
        body: "Issue body",
        assignees: ["octocat"],
        labels: ["bug"],
      });
      return Response.json({
        id: 2,
        number: 2,
        title: "New issue",
        state: "open",
        html_url: "https://example.test/issues/2",
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const issue = await github.issues.create({
      owner: "octo-org",
      repo: "octo-repo",
      title: "New issue",
      body: "Issue body",
      assignees: ["octocat"],
      labels: ["bug"],
    });

    expect(issue.number).toBe(2);
  });

  it("closes and reopens issues through state updates", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as { state: string };
      return Response.json({
        id: 3,
        number: 3,
        title: "State issue",
        state: body.state,
        html_url: "https://example.test/issues/3",
      });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = { owner: "octo-org", repo: "octo-repo", issueNumber: 3 };

    const closed = await github.issues.close(identity);
    const reopened = await github.issues.reopen(identity);

    expect(closed.state).toBe("closed");
    expect(reopened.state).toBe("open");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("uses PUT when replacing issue assignees", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("PUT");
      expect(JSON.parse(String(init?.body))).toEqual({ assignees: ["octocat"] });
      return Response.json({
        id: 4,
        number: 4,
        title: "Assigned issue",
        state: "open",
        html_url: "https://example.test/issues/4",
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.issues.setAssignees({
      owner: "octo-org",
      repo: "octo-repo",
      issueNumber: 4,
      assignees: ["octocat"],
    });
  });

  it("creates and deletes conversation comments", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({ body: "Comment body" });
        return Response.json({
          id: 90,
          body: "Comment body",
          html_url: "https://example.test/comments/90",
        });
      })
      .mockImplementationOnce(async (_input, init) => {
        expect(init?.method).toBe("DELETE");
        return new Response(null, { status: 204 });
      });
    const github = createGitHubClient({ ...options, fetch });
    const identity = { owner: "octo-org", repo: "octo-repo", issueNumber: 5 };

    const comment = await github.issues.createComment({
      ...identity,
      body: "Comment body",
    });
    await github.issues.deleteComment({
      ...identity,
      commentId: 90,
    });

    expect(comment.id).toBe(90);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("deletes an issue through its GraphQL node ID", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async () =>
        Response.json({
          id: 6,
          node_id: "ISSUE_NODE_6",
          number: 6,
          title: "Delete me",
          state: "open",
          html_url: "https://example.test/issues/6",
        }),
      )
      .mockImplementationOnce(async (_input, init) => {
        const payload = JSON.parse(String(init?.body)) as {
          query: string;
          operationName: string;
          variables: { issueId: string };
        };
        expect(payload.operationName).toBe("DeleteIssue");
        expect(payload.variables.issueId).toBe("ISSUE_NODE_6");
        expect(payload.query).toContain("deleteIssue");
        return Response.json({ data: { deleteIssue: { clientMutationId: null } } });
      });
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.issues.delete({
        owner: "octo-org",
        repo: "octo-repo",
        issueNumber: 6,
      }),
    ).resolves.toBeUndefined();

    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("validates issue input before making a request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.issues.get({
        owner: "octo-org",
        repo: "octo-repo",
        issueNumber: 0,
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("registers issue operations with correct destructive classifications", () => {
    const github = createGitHubClient(options);

    expect(github.operations.get("github_issue_delete")?.access).toBe("destructive");
    expect(github.operations.get("github_issue_delete_comment")?.access).toBe("destructive");
    expect(github.operations.get("github_issue_add_labels")?.access).toBe("write");
  });
});
