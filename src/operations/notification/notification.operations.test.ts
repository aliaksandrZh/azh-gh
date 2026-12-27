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

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub notification operations", () => {
  it("lists notifications for the user and a repository with filters", async () => {
    const calls: Array<{ path: string; method: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: "GET",
        query: url.search,
      });
      return Response.json([
        {
          id: "123",
          unread: true,
          reason: "mention",
          updated_at: "2026-12-27T00:00:00Z",
          subject: { title: "Issue", type: "Issue" },
          repository: { full_name: "octo-org/octo-repo" },
        },
      ]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const userThreads = await github.notifications.list({
      all: true,
      is_done: false,
      participating: true,
      since: "2026-12-01T00:00:00Z",
      per_page: 50,
      page: 2,
    });
    const repositoryThreads = await github.notifications.listForRepository({
      owner: "octo-org",
      repo: "octo-repo",
      all: true,
      before: "2026-12-27T00:00:00Z",
      per_page: 25,
      page: 3,
    });

    expect(userThreads[0]?.id).toBe("123");
    expect(repositoryThreads[0]?.reason).toBe("mention");
    expect(calls).toEqual([
      {
        path: "/api/v3/notifications",
        method: "GET",
        query: "?all=true&is_done=false&participating=true&since=2026-12-01T00%3A00%3A00Z&per_page=50&page=2",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/notifications",
        method: "GET",
        query: "?all=true&before=2026-12-27T00%3A00%3A00Z&per_page=25&page=3",
      },
    ]);
  });

  it("gets threads and marks notifications read, done, and read by repository", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const path = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      calls.push({
        path,
        method,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      if (method === "GET") {
        return Response.json({
          id: "123",
          unread: true,
          reason: "mention",
          updated_at: "2026-12-27T00:00:00Z",
          subject: { title: "Issue", type: "Issue" },
          repository: { full_name: "octo-org/octo-repo" },
        });
      }
      if (method === "PUT") return new Response(null, { status: 202 });
      if (method === "PATCH") return new Response(null, { status: 205 });
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });

    const thread = await github.notifications.getThread({ threadId: "123" });
    await github.notifications.markAllAsRead({
      last_read_at: "2026-12-27T00:00:00Z",
      read: true,
    });
    await github.notifications.markThreadAsRead({ threadId: "123" });
    await github.notifications.markThreadAsDone({ threadId: "123" });
    await github.notifications.markRepositoryAsRead({
      owner: "octo-org",
      repo: "octo-repo",
      last_read_at: "2026-12-26T00:00:00Z",
    });

    expect(thread.id).toBe("123");
    expect(calls).toEqual([
      {
        path: "/api/v3/notifications/threads/123",
        method: "GET",
      },
      {
        path: "/api/v3/notifications",
        method: "PUT",
        body: { last_read_at: "2026-12-27T00:00:00Z", read: true },
      },
      {
        path: "/api/v3/notifications/threads/123",
        method: "PATCH",
      },
      {
        path: "/api/v3/notifications/threads/123",
        method: "DELETE",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/notifications",
        method: "PUT",
        body: { last_read_at: "2026-12-26T00:00:00Z" },
      },
    ]);
    expect(fetch).toHaveBeenCalledTimes(5);
  });

  it("gets, sets, and deletes thread subscriptions", async () => {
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
        subscribed: true,
        ignored: method === "PUT",
        reason: "subscribed",
        created_at: "2026-12-27T00:00:00Z",
        url: "https://api.example.test/notifications/threads/123/subscription",
        thread_url: "https://api.example.test/notifications/threads/123",
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const before = await github.notifications.getThreadSubscription({ threadId: "123" });
    const updated = await github.notifications.setThreadSubscription({
      threadId: "123",
      ignored: true,
    });
    await github.notifications.deleteThreadSubscription({ threadId: "123" });

    expect(before).toMatchObject({ subscribed: true, ignored: false });
    expect(updated).toMatchObject({ subscribed: true, ignored: true });
    expect(calls).toEqual([
      {
        path: "/api/v3/notifications/threads/123/subscription",
        method: "GET",
      },
      {
        path: "/api/v3/notifications/threads/123/subscription",
        method: "PUT",
        body: { ignored: true },
      },
      {
        path: "/api/v3/notifications/threads/123/subscription",
        method: "DELETE",
      },
    ]);
  });

  it("registers exactly ten notification operations", () => {
    const github = createGitHubClient(options);
    const notifications = github.operations
      .list()
      .filter(operation => operation.domain === "notification");

    expect(notifications).toHaveLength(10);
    expect(new Set(notifications.map(operation => operation.name)).size).toBe(10);
  });
});
