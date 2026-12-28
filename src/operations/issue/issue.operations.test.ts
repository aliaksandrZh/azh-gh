import { afterEach, describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../../client/github-client.ts";
import { GitHubOperationInputError } from "../operation-errors.ts";
import { GitHubAbortError, GitHubHttpError } from "../../client/github-errors.ts";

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

  it("follows issue pagination and preserves pull-request markers", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        Response.json(
          [{ id: 1, number: 1, title: "Issue", state: "open", html_url: "https://example.test/1" }],
          {
            headers: {
              link: '<https://api.example.test/api/v3/repos/octo-org/octo-repo/issues?page=2>; rel="next"',
            },
          },
        ),
      )
      .mockResolvedValueOnce(
        Response.json([
          {
            id: 2,
            number: 2,
            title: "Pull request",
            state: "open",
            html_url: "https://example.test/2",
            pull_request: { url: "https://api.example.test/repos/octo-org/octo-repo/pulls/2" },
          },
        ]),
      );
    const github = createGitHubClient({ ...options, fetch });

    const issues = await github.issues.list({
      owner: "octo-org",
      repo: "octo-repo",
    });

    expect(issues).toHaveLength(2);
    expect(issues[1]?.pull_request).toEqual({
      url: "https://api.example.test/repos/octo-org/octo-repo/pulls/2",
    });
    expect(fetch).toHaveBeenCalledTimes(2);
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

  it("lists issue labels and repository-assignable users", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json([{ id: 1, name: "bug" }]))
      .mockResolvedValueOnce(Response.json([{ id: 2, login: "octocat" }]));
    const github = createGitHubClient({ ...options, fetch });

    const labels = await github.issues.listLabels({
      owner: "octo-org",
      repo: "octo-repo",
      issueNumber: 8,
    });
    const assignees = await github.issues.listAvailableAssignees({
      owner: "octo-org",
      repo: "octo-repo",
    });

    expect(labels).toEqual([{ id: 1, name: "bug" }]);
    expect(assignees).toEqual([{ id: 2, login: "octocat" }]);
    expect(String(fetch.mock.calls[0]?.[0])).toContain("/issues/8/labels");
    expect(String(fetch.mock.calls[1]?.[0])).toContain("/repos/octo-org/octo-repo/assignees");
  });

  it("adds and removes assignees using the documented methods", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({ assignees: ["octocat"] });
        return Response.json({
          id: 4,
          number: 4,
          title: "Assigned issue",
          state: "open",
          html_url: "https://example.test/issues/4",
        });
      })
      .mockImplementationOnce(async (_input, init) => {
        expect(init?.method).toBe("DELETE");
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
    const input = {
      owner: "octo-org",
      repo: "octo-repo",
      issueNumber: 4,
      assignees: ["octocat"],
    };

    await github.issues.addAssignees(input);
    await github.issues.removeAssignees(input);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("removes one label or all labels with their dedicated endpoints", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json([{ id: 1, name: "bug" }]))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const github = createGitHubClient({ ...options, fetch });
    const identity = { owner: "octo-org", repo: "octo-repo", issueNumber: 8 };

    const labels = await github.issues.removeLabel({
      ...identity,
      name: "bug :bug:",
    });
    await github.issues.removeAllLabels(identity);

    expect(labels).toEqual([{ id: 1, name: "bug" }]);
    expect(String(fetch.mock.calls[0]?.[0])).toContain("/issues/8/labels/bug%20%3Abug%3A");
    expect(fetch.mock.calls[0]?.[1]?.method).toBe("DELETE");
    expect(String(fetch.mock.calls[1]?.[0])).toContain("/issues/8/labels");
    expect(fetch.mock.calls[1]?.[1]?.method).toBe("DELETE");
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

  it("preserves upstream permission errors", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json(
        { message: "Resource not accessible by integration" },
        { status: 403, statusText: "Forbidden" },
      ),
    );
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.issues.get({ owner: "octo-org", repo: "octo-repo", issueNumber: 42 })).rejects.toMatchObject({
      constructor: GitHubHttpError,
      status: 403,
    });
  });

  it("propagates cancellation before issuing a request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });
    const controller = new AbortController();
    controller.abort();

    await expect(github.issues.get({ owner: "octo-org", repo: "octo-repo", issueNumber: 42 }, controller.signal)).rejects.toBeInstanceOf(
      GitHubAbortError,
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("transfers an issue to a new repository owner", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(String(input)).toBe(
        "https://api.example.test/api/v3/repos/octo-org/octo-repo/issues/42/transfer",
      );
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        new_owner: "new-org",
        new_repository_name: "new-repo",
      });
      return new Response(null, { status: 202 });
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.issues.transfer({
        owner: "octo-org",
        repo: "octo-repo",
        issueNumber: 42,
        new_owner: "new-org",
        new_repository_name: "new-repo",
      }),
    ).resolves.toBeUndefined();
  });

  it("pins and unpins issues through GraphQL node IDs", async () => {
    const operations: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/issues/43")) {
        return Response.json({ node_id: "ISSUE_NODE_43" });
      }

      const payload = JSON.parse(String(init?.body)) as {
        query: string;
        variables: { issueId: string };
      };
      operations.push(payload.query);
      expect(payload.variables.issueId).toBe("ISSUE_NODE_43");
      const isUnpin = payload.query.includes("unpinIssue");
      return Response.json({
        data: {
          [isUnpin ? "unpinIssue" : "pinIssue"]: {
            issue: { id: "ISSUE_NODE_43", isPinned: !isUnpin },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = { owner: "octo-org", repo: "octo-repo", issueNumber: 43 };

    const pinned = await github.issues.pin(identity);
    const unpinned = await github.issues.unpin(identity);

    expect(pinned).toMatchObject({ pinIssue: { issue: { isPinned: true } } });
    expect(unpinned).toMatchObject({ unpinIssue: { issue: { isPinned: false } } });
    expect(operations).toHaveLength(2);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("deletes an issue reaction using the issue-scoped endpoint", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(String(input)).toBe(
        "https://api.example.test/api/v3/repos/octo-org/octo-repo/issues/44/reactions/99",
      );
      expect(init?.method).toBe("DELETE");
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.issues.deleteReaction({
      owner: "octo-org",
      repo: "octo-repo",
      issueNumber: 44,
      reactionId: 99,
    });
  });

  it("gets the parent issue and lists sub-issues", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/issues/21/parent")) {
        return Response.json({ id: 20, number: 20, title: "Parent", state: "open" });
      }
      expect(url.pathname).toBe(
        "/api/v3/repos/octo-org/octo-repo/issues/20/sub_issues",
      );
      expect(url.searchParams.get("per_page")).toBe("50");
      return Response.json([
        { id: 21, number: 21, title: "Child A", state: "open" },
        { id: 22, number: 22, title: "Child B", state: "open" },
      ]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const parent = await github.issues.getParentIssue({
      owner: "octo-org",
      repo: "octo-repo",
      issueNumber: 21,
    });
    const children = await github.issues.listSubIssues({
      owner: "octo-org",
      repo: "octo-repo",
      issueNumber: 20,
      per_page: 50,
    });

    expect(parent.number).toBe(20);
    expect(children.map(issue => issue.number)).toEqual([21, 22]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("adds, removes, and reprioritizes sub-issues", async () => {
    const calls: Array<{ path: string; method?: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      return Response.json({ id: 20, number: 20, title: "Parent", state: "open" });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      issueNumber: 20,
    };

    await github.issues.addSubIssue({
      ...identity,
      sub_issue_id: 21,
      replace_parent: true,
    });
    await github.issues.removeSubIssue({
      ...identity,
      sub_issue_id: 21,
    });
    await github.issues.reprioritizeSubIssue({
      ...identity,
      sub_issue_id: 22,
      after_id: 21,
    });

    await expect(
      github.issues.reprioritizeSubIssue({
        ...identity,
        sub_issue_id: 22,
      }),
    ).rejects.toThrow("Exactly one of after_id or before_id must be provided");

    await expect(
      github.issues.reprioritizeSubIssue({
        ...identity,
        sub_issue_id: 22,
        after_id: 21,
        before_id: 23,
      }),
    ).rejects.toThrow("Exactly one of after_id or before_id must be provided");

    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/issues/20/sub_issues",
        method: "POST",
        body: { sub_issue_id: 21, replace_parent: true },
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/issues/20/sub_issue",
        method: "DELETE",
        body: { sub_issue_id: 21 },
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/issues/20/sub_issues/priority",
        method: "PATCH",
        body: { sub_issue_id: 22, after_id: 21 },
      },
    ]);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("lists and updates issue dependencies", async () => {
    const calls: Array<{ path: string; method?: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      if (init?.method === "GET") {
        return Response.json([{ id: 3, number: 3, title: "Blocking issue", state: "open" }]);
      }
      return Response.json({ id: 4, number: 4, title: "Current issue", state: "open" });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      issueNumber: 4,
    };

    const blockedBy = await github.issues.listBlockedBy(identity);
    const blocking = await github.issues.listBlocking(identity);
    await github.issues.addBlockedBy({ ...identity, issue_id: 3 });
    await github.issues.removeBlockedBy({ ...identity, issue_id: 3 });

    expect(blockedBy[0]?.number).toBe(3);
    expect(blocking[0]?.number).toBe(3);
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/issues/4/dependencies/blocked_by",
        method: "GET",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/issues/4/dependencies/blocking",
        method: "GET",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/issues/4/dependencies/blocked_by",
        method: "POST",
        body: { issue_id: 3 },
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/issues/4/dependencies/blocked_by/3",
        method: "DELETE",
      },
    ]);
  });

  it("lists repository and authenticated-user issue types", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const path = new URL(String(input)).pathname;
      if (path === "/api/v3/repos/octo-org/octo-repo/issue-types") {
        return Response.json([{ id: 410, node_id: "IT_410", name: "Task", is_enabled: true }]);
      }
      expect(path).toBe("/api/v3/user/issue-types");
      return Response.json([{ id: 411, node_id: "IT_411", name: "Bug", is_enabled: true }]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const repositoryTypes = await github.issues.listIssueTypesForRepository({
      owner: "octo-org",
      repo: "octo-repo",
    });
    const availableTypes = await github.issues.listAvailableIssueTypes();

    expect(repositoryTypes).toMatchObject([{ id: 410, node_id: "IT_410", name: "Task" }]);
    expect(availableTypes).toMatchObject([{ id: 411, node_id: "IT_411", name: "Bug" }]);
  });

  it("sets and clears an issue type with GraphQL node IDs", async () => {
    const calls: Array<{ operationName: string; variables: Record<string, unknown> }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/issues/30")) {
        return Response.json({ node_id: "ISSUE_NODE_30", number: 30 });
      }
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: Record<string, unknown>;
      };
      calls.push(payload);
      return Response.json({
        data: {
          updateIssueIssueType: {
            issue: {
              id: "ISSUE_NODE_30",
              issueType: payload.variables.issueTypeId === null
                ? null
                : { id: payload.variables.issueTypeId, name: "Task" },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      issueNumber: 30,
    };

    const assigned = await github.issues.setIssueType({
      ...identity,
      issueTypeNodeId: "ISSUE_TYPE_NODE",
    });
    const cleared = await github.issues.setIssueType({
      ...identity,
      issueTypeNodeId: null,
    });

    expect(assigned).toMatchObject({
      id: "ISSUE_NODE_30",
      issueType: { id: "ISSUE_TYPE_NODE" },
    });
    expect(cleared).toMatchObject({
      id: "ISSUE_NODE_30",
      issueType: null,
    });
    expect(calls.map(call => call.variables)).toEqual([
      { issueId: "ISSUE_NODE_30", issueTypeId: "ISSUE_TYPE_NODE" },
      { issueId: "ISSUE_NODE_30", issueTypeId: null },
    ]);
  });

  it("registers issue operations with correct destructive classifications", () => {
    const github = createGitHubClient(options);
    const issueOperations = github.operations.list().filter(operation => operation.domain === "issue");

    expect(issueOperations).toHaveLength(39);
    expect(github.operations.get("github_issue_delete")?.access).toBe("destructive");
    expect(github.operations.get("github_issue_delete_comment")?.access).toBe("destructive");
    expect(github.operations.get("github_issue_add_labels")?.access).toBe("write");
    expect(github.operations.get("github_issue_pin")?.access).toBe("write");
    expect(github.operations.get("github_issue_remove_sub_issue")?.access).toBe("write");
    expect(github.operations.get("github_issue_list_blocked_by")?.access).toBe("read");
    expect(github.operations.get("github_issue_set_issue_type")?.access).toBe("write");
  });
});
