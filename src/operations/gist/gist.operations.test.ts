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

describe("GitHub gist operations", () => {
  it("lists gists for the authenticated user", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      expect(new URL(String(input)).pathname).toBe("/api/v3/gists");
      return Response.json([
        {
          id: "gist-1",
          description: "Notes",
          public: false,
          html_url: "https://example.test/gists/gist-1",
          files: {},
        },
      ]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const gists = await github.gists.list({ per_page: 10 });

    expect(gists[0]?.id).toBe("gist-1");
  });

  it("creates a gist containing files", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        description: "Example",
        public: false,
        files: { "note.md": { content: "# Note" } },
      });
      return Response.json({
        id: "gist-2",
        description: "Example",
        public: false,
        html_url: "https://example.test/gists/gist-2",
        files: {},
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const gist = await github.gists.create({
      description: "Example",
      public: false,
      files: { "note.md": { content: "# Note" } },
    });

    expect(gist.id).toBe("gist-2");
  });

  it("updates a gist and deletes a file with null content", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("PATCH");
      expect(JSON.parse(String(init?.body))).toEqual({
        description: "Updated",
        files: { "old.md": { content: null } },
      });
      return Response.json({
        id: "gist-3",
        description: "Updated",
        public: true,
        html_url: "https://example.test/gists/gist-3",
        files: {},
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const gist = await github.gists.update({
      gistId: "gist-3",
      description: "Updated",
      files: { "old.md": { content: null } },
    });

    expect(gist.description).toBe("Updated");
  });

  it("deletes a gist and classifies it as destructive", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("DELETE");
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.gists.delete({ gistId: "gist-4" });

    expect(github.operations.get("github_gist_delete")?.access).toBe("destructive");
  });

  it("lists, gets, creates, updates, and deletes gist comments", async () => {
    const calls: Array<{
      path: string;
      method?: string;
      query: string;
      body?: unknown;
    }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method,
        query: url.search,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      if (init?.method === "DELETE") return new Response(null, { status: 204 });
      const comment = {
        id: 501,
        body: "Updated comment",
        created_at: "2026-12-27T00:00:00Z",
        updated_at: "2026-12-27T01:00:00Z",
        url: "https://api.example.test/gists/gist-5/comments/501",
        html_url: "https://example.test/gists/gist-5#comment-501",
      };
      if (url.pathname === "/api/v3/gists/gist-5/comments" && init?.method !== "POST") {
        return Response.json([comment]);
      }
      return Response.json(comment, { status: init?.method === "POST" ? 201 : 200 });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = { gistId: "gist-5", commentId: 501 };

    const listed = await github.gists.listComments({
      gistId: identity.gistId,
      per_page: 25,
      page: 2,
    });
    const fetched = await github.gists.getComment(identity);
    const created = await github.gists.createComment({
      gistId: identity.gistId,
      body: "New comment",
    });
    const updated = await github.gists.updateComment({
      ...identity,
      body: "Updated comment",
    });
    await github.gists.deleteComment(identity);

    expect(listed).toMatchObject([{ id: 501, body: "Updated comment" }]);
    expect(fetched.id).toBe(501);
    expect(created.id).toBe(501);
    expect(updated.body).toBe("Updated comment");
    expect(calls).toEqual([
      {
        path: "/api/v3/gists/gist-5/comments",
        method: "GET",
        query: "?per_page=25&page=2",
      },
      {
        path: "/api/v3/gists/gist-5/comments/501",
        method: "GET",
        query: "",
      },
      {
        path: "/api/v3/gists/gist-5/comments",
        method: "POST",
        query: "",
        body: { body: "New comment" },
      },
      {
        path: "/api/v3/gists/gist-5/comments/501",
        method: "PATCH",
        query: "",
        body: { body: "Updated comment" },
      },
      {
        path: "/api/v3/gists/gist-5/comments/501",
        method: "DELETE",
        query: "",
      },
    ]);
    expect(github.operations.get("github_gist_delete_comment")?.access).toBe("destructive");
    expect(github.operations.get("github_gist_create_comment")?.access).toBe("write");
    expect(fetch).toHaveBeenCalledTimes(5);
  });

  it("lists, forks, reads revisions, and manages gist stars", async () => {
    const calls: Array<{ path: string; method?: string; query: string }> = [];
    let starChecks = 0;
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method,
        query: url.search,
      });

      if (
        url.pathname === "/api/v3/gists/gist-7/star" &&
        (init?.method ?? "GET") === "GET"
      ) {
        starChecks += 1;
        if (starChecks === 2) {
          return Response.json({ message: "Not Found" }, { status: 404 });
        }
        return new Response(null, { status: 204 });
      }
      if (url.pathname === "/api/v3/gists/gist-7/star") {
        return new Response(null, { status: 204 });
      }
      if (url.pathname === "/api/v3/gists/gist-7/forks" && init?.method === "POST") {
        return Response.json({
          id: "gist-fork",
          description: "Forked gist",
          public: true,
          html_url: "https://example.test/gists/gist-fork",
          files: {},
        }, { status: 201 });
      }
      if (url.pathname === "/api/v3/gists/gist-7/commits") {
        return Response.json([{ version: "commit-7" }]);
      }
      if (url.pathname === "/api/v3/gists/gist-7/commit-7") {
        return Response.json({
          id: "gist-7",
          description: "Revision",
          public: true,
          html_url: "https://example.test/gists/gist-7",
          files: {},
        });
      }
      return Response.json([{
        id: "gist-7",
        description: "Example",
        public: true,
        html_url: "https://example.test/gists/gist-7",
        files: {},
      }]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const publicGists = await github.gists.listPublic({ per_page: 50, page: 2 });
    const starredGists = await github.gists.listStarred({ since: "2026-12-01T00:00:00Z" });
    const userGists = await github.gists.listForUser({ username: "octocat", per_page: 25 });
    const forks = await github.gists.listForks({ gistId: "gist-7", page: 2 });
    const fork = await github.gists.fork({ gistId: "gist-7" });
    const commits = await github.gists.listCommits({ gistId: "gist-7", per_page: 10 });
    const revision = await github.gists.getRevision({ gistId: "gist-7", sha: "commit-7" });
    const starred = await github.gists.isStarred({ gistId: "gist-7" });
    const notStarred = await github.gists.isStarred({ gistId: "gist-7" });
    await github.gists.star({ gistId: "gist-7" });
    await github.gists.unstar({ gistId: "gist-7" });

    expect(publicGists[0]?.id).toBe("gist-7");
    expect(starredGists[0]?.id).toBe("gist-7");
    expect(userGists[0]?.id).toBe("gist-7");
    expect(forks[0]?.id).toBe("gist-7");
    expect(fork.id).toBe("gist-fork");
    expect(commits[0]?.version).toBe("commit-7");
    expect(revision.id).toBe("gist-7");
    expect(starred).toBe(true);
    expect(notStarred).toBe(false);
    expect(calls).toEqual([
      { path: "/api/v3/gists/public", method: undefined, query: "?per_page=50&page=2" },
      { path: "/api/v3/gists/starred", method: undefined, query: "?since=2026-12-01T00%3A00%3A00Z" },
      { path: "/api/v3/users/octocat/gists", method: undefined, query: "?per_page=25" },
      { path: "/api/v3/gists/gist-7/forks", method: undefined, query: "?page=2" },
      { path: "/api/v3/gists/gist-7/forks", method: "POST", query: "" },
      { path: "/api/v3/gists/gist-7/commits", method: undefined, query: "?per_page=10" },
      { path: "/api/v3/gists/gist-7/commit-7", method: undefined, query: "" },
      { path: "/api/v3/gists/gist-7/star", method: undefined, query: "" },
      { path: "/api/v3/gists/gist-7/star", method: undefined, query: "" },
      { path: "/api/v3/gists/gist-7/star", method: "PUT", query: "" },
      { path: "/api/v3/gists/gist-7/star", method: "DELETE", query: "" },
    ]);
    expect(github.operations.get("github_gist_fork")?.access).toBe("write");
    expect(github.operations.get("github_gist_star")?.access).toBe("write");
    expect(github.operations.get("github_gist_unstar")?.access).toBe("write");
    expect(fetch).toHaveBeenCalledTimes(11);
  });

  it("rejects empty gist input before making a request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.gists.create({ files: {} })).rejects.toThrow(
      "A gist must contain at least one file",
    );
    await expect(github.gists.get({ gistId: "" })).rejects.toBeInstanceOf(
      GitHubOperationInputError,
    );

    expect(fetch).not.toHaveBeenCalled();
  });
});
