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

const webhook = {
  id: 12,
  name: "web",
  active: true,
  events: ["push", "pull_request"],
  config: {
    url: "https://hooks.example.test/github",
    content_type: "json",
  },
  type: "Repository",
  url: "https://api.example.test/hooks/12",
  ping_url: "https://api.example.test/hooks/12/pings",
  deliveries_url: "https://api.example.test/hooks/12/deliveries",
  created_at: "2026-12-27T00:00:00Z",
  updated_at: "2026-12-27T01:00:00Z",
};

const delivery = {
  id: 99,
  guid: "delivery-guid",
  delivered_at: "2026-12-27T02:00:00Z",
  redelivery: false,
  duration: 0.25,
  status: "OK",
  status_code: 200,
  event: "push",
  repository_id: 123,
  request: {
    headers: { "X-GitHub-Event": "push" },
    payload: { ref: "refs/heads/main" },
  },
  response: {
    headers: { "content-type": "text/plain" },
    payload: "accepted",
  },
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub repository webhook operations", () => {
  it("lists, creates, gets, updates, and deletes repository webhooks", async () => {
    const calls: Array<{ path: string; method: string; query: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      calls.push({
        path: url.pathname,
        method,
        query: url.search,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      if (method === "DELETE") return new Response(null, { status: 204 });
      if (method === "GET" && url.pathname.endsWith("/hooks")) {
        return Response.json([webhook]);
      }
      return Response.json(webhook, { status: method === "POST" ? 201 : 200 });
    });
    const github = createGitHubClient({ ...options, fetch });
    const target = { owner: "octo-org", repo: "octo-repo" };

    const listed = await github.webhooks.repository.list({
      ...target,
      per_page: 50,
      page: 2,
    });
    const created = await github.webhooks.repository.create({
      ...target,
      config: {
        url: "https://hooks.example.test/github",
        content_type: "json",
        secret: "signing-secret",
      },
      events: ["push", "pull_request"],
      active: true,
    });
    const fetched = await github.webhooks.repository.get({ ...target, hookId: 12 });
    await github.webhooks.repository.update({
      ...target,
      hookId: 12,
      add_events: ["issues"],
      remove_events: ["push"],
      active: false,
      config: {
        url: "https://hooks.example.test/updated",
        secret: "signing-secret",
      },
    });
    await github.webhooks.repository.delete({ ...target, hookId: 12 });

    expect(listed[0]?.id).toBe(12);
    expect(created.name).toBe("web");
    expect(fetched.events).toContain("pull_request");
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/hooks",
        method: "GET",
        query: "?per_page=50&page=2",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/hooks",
        method: "POST",
        query: "",
        body: {
          name: "web",
          config: {
            url: "https://hooks.example.test/github",
            content_type: "json",
            secret: "signing-secret",
          },
          events: ["push", "pull_request"],
          active: true,
        },
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/hooks/12",
        method: "GET",
        query: "",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/hooks/12",
        method: "PATCH",
        query: "",
        body: {
          config: {
            url: "https://hooks.example.test/updated",
            secret: "signing-secret",
          },
          active: false,
          add_events: ["issues"],
          remove_events: ["push"],
        },
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/hooks/12",
        method: "DELETE",
        query: "",
      },
    ]);
    expect(JSON.stringify(calls)).toContain("signing-secret");
    expect(JSON.stringify(created)).not.toContain("signing-secret");
  });

  it("gets and partially updates repository webhook configuration", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method ?? "GET",
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      return Response.json({
        url: "https://hooks.example.test/github",
        content_type: "json",
        insecure_ssl: "0",
        secret: "********",
      });
    });
    const github = createGitHubClient({ ...options, fetch });
    const target = { owner: "octo-org", repo: "octo-repo", hookId: 12 };

    const current = await github.webhooks.repository.getConfig(target);
    const updated = await github.webhooks.repository.updateConfig({
      ...target,
      config: {
        url: "https://hooks.example.test/rotated",
        secret: "replacement-secret",
      },
    });

    expect(current.secret).toBe("********");
    expect(updated.url).toBe("https://hooks.example.test/github");
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/hooks/12/config",
        method: "GET",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/hooks/12/config",
        method: "PATCH",
        body: {
          url: "https://hooks.example.test/rotated",
          secret: "replacement-secret",
        },
      },
    ]);
  });

  it("lists, gets, redelivers, and pings repository webhook deliveries", async () => {
    const calls: Array<{ path: string; method: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      calls.push({ path: url.pathname, method, query: url.search });
      if (method === "GET" && url.pathname.endsWith("/deliveries")) {
        return Response.json([delivery]);
      }
      if (method === "GET") return Response.json(delivery);
      return new Response(null, { status: method === "POST" && url.pathname.endsWith("/attempts") ? 202 : 204 });
    });
    const github = createGitHubClient({ ...options, fetch });
    const target = { owner: "octo-org", repo: "octo-repo", hookId: 12 };

    const deliveries = await github.webhooks.repository.listDeliveries({
      ...target,
      per_page: 50,
      cursor: "next-cursor",
      status: "failure",
    });
    const fetched = await github.webhooks.repository.getDelivery({
      ...target,
      deliveryId: 99,
    });
    await github.webhooks.repository.redeliverDelivery({
      ...target,
      deliveryId: 99,
    });
    await github.webhooks.repository.ping(target);
    await github.webhooks.repository.testPush(target);

    expect(deliveries[0]?.guid).toBe("delivery-guid");
    expect(fetched.request?.payload).toEqual({ ref: "refs/heads/main" });
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/hooks/12/deliveries",
        method: "GET",
        query: "?per_page=50&cursor=next-cursor&status=failure",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/hooks/12/deliveries/99",
        method: "GET",
        query: "",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/hooks/12/deliveries/99/attempts",
        method: "POST",
        query: "",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/hooks/12/pings",
        method: "POST",
        query: "",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/hooks/12/tests",
        method: "POST",
        query: "",
      },
    ]);
  });
});

describe("GitHub organization webhook operations", () => {
  const organizationWebhook = {
    ...webhook,
    type: "Organization",
    config: {
      ...webhook.config,
      url: "https://hooks.example.test/org",
    },
  };

  it("lists, creates, gets, updates, and deletes organization webhooks", async () => {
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
      if (method === "GET" && path.endsWith("/hooks")) {
        return Response.json([organizationWebhook]);
      }
      return Response.json(organizationWebhook, { status: method === "POST" ? 201 : 200 });
    });
    const github = createGitHubClient({ ...options, fetch });
    const target = { organization: "octo-org" };

    const listed = await github.webhooks.organization.list(target);
    const created = await github.webhooks.organization.create({
      ...target,
      config: {
        url: "https://hooks.example.test/org",
        content_type: "json",
        secret: "org-signing-secret",
        username: "webhook-user",
        password: "webhook-password",
      },
      events: ["issues", "pull_request"],
    });
    const fetched = await github.webhooks.organization.get({ ...target, hookId: 12 });
    await github.webhooks.organization.update({
      ...target,
      hookId: 12,
      events: ["issues", "pull_request", "push"],
      active: true,
      config: {
        url: "https://hooks.example.test/org-updated",
        secret: "org-signing-secret",
      },
    });
    await github.webhooks.organization.delete({ ...target, hookId: 12 });

    expect(listed[0]?.type).toBe("Organization");
    expect(created.config.url).toContain("/org");
    expect(fetched.id).toBe(12);
    expect(calls).toEqual([
      {
        path: "/api/v3/orgs/octo-org/hooks",
        method: "GET",
      },
      {
        path: "/api/v3/orgs/octo-org/hooks",
        method: "POST",
        body: {
          name: "web",
          config: {
            url: "https://hooks.example.test/org",
            content_type: "json",
            secret: "org-signing-secret",
            username: "webhook-user",
            password: "webhook-password",
          },
          events: ["issues", "pull_request"],
        },
      },
      {
        path: "/api/v3/orgs/octo-org/hooks/12",
        method: "GET",
      },
      {
        path: "/api/v3/orgs/octo-org/hooks/12",
        method: "PATCH",
        body: {
          config: {
            url: "https://hooks.example.test/org-updated",
            secret: "org-signing-secret",
          },
          events: ["issues", "pull_request", "push"],
          active: true,
        },
      },
      {
        path: "/api/v3/orgs/octo-org/hooks/12",
        method: "DELETE",
      },
    ]);
    expect(JSON.stringify(created)).not.toContain("org-signing-secret");
    expect(JSON.stringify(created)).not.toContain("webhook-password");
  });

  it("gets and updates organization webhook configuration", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method ?? "GET",
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      return Response.json({ url: "https://hooks.example.test/org", secret: "********" });
    });
    const github = createGitHubClient({ ...options, fetch });
    const target = { organization: "octo-org", hookId: 12 };

    const config = await github.webhooks.organization.getConfig(target);
    await github.webhooks.organization.updateConfig({
      ...target,
      config: {
        url: "https://hooks.example.test/org-v2",
        secret: "new-org-secret",
      },
    });

    expect(config.secret).toBe("********");
    expect(calls).toEqual([
      {
        path: "/api/v3/orgs/octo-org/hooks/12/config",
        method: "GET",
      },
      {
        path: "/api/v3/orgs/octo-org/hooks/12/config",
        method: "PATCH",
        body: {
          url: "https://hooks.example.test/org-v2",
          secret: "new-org-secret",
        },
      },
    ]);
  });

  it("lists, gets, redelivers, and pings organization webhook deliveries", async () => {
    const calls: Array<{ path: string; method: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      calls.push({ path: url.pathname, method, query: url.search });
      if (method === "GET" && url.pathname.endsWith("/deliveries")) {
        return Response.json([delivery]);
      }
      if (method === "GET") return Response.json(delivery);
      return new Response(null, { status: method === "POST" && url.pathname.endsWith("/attempts") ? 202 : 204 });
    });
    const github = createGitHubClient({ ...options, fetch });
    const target = { organization: "octo-org", hookId: 12 };

    const deliveries = await github.webhooks.organization.listDeliveries({
      ...target,
      per_page: 25,
      cursor: "older",
    });
    const fetched = await github.webhooks.organization.getDelivery({
      ...target,
      deliveryId: 99,
    });
    await github.webhooks.organization.redeliverDelivery({
      ...target,
      deliveryId: 99,
    });
    await github.webhooks.organization.ping(target);

    expect(deliveries[0]?.id).toBe(99);
    expect(fetched.response?.payload).toBe("accepted");
    expect(calls).toEqual([
      {
        path: "/api/v3/orgs/octo-org/hooks/12/deliveries",
        method: "GET",
        query: "?per_page=25&cursor=older",
      },
      {
        path: "/api/v3/orgs/octo-org/hooks/12/deliveries/99",
        method: "GET",
        query: "",
      },
      {
        path: "/api/v3/orgs/octo-org/hooks/12/deliveries/99/attempts",
        method: "POST",
        query: "",
      },
      {
        path: "/api/v3/orgs/octo-org/hooks/12/pings",
        method: "POST",
        query: "",
      },
    ]);
  });

  it("registers both webhook scopes and classifies destructive actions", () => {
    const github = createGitHubClient(options);
    const webhooks = github.operations.list().filter(operation => operation.domain === "webhook");

    expect(webhooks).toHaveLength(23);
    expect(new Set(webhooks.map(operation => operation.name)).size).toBe(23);
    expect(github.operations.get("github_webhook_repository_delete")?.access).toBe("destructive");
    expect(github.operations.get("github_webhook_organization_delete")?.access).toBe("destructive");
    expect(github.operations.get("github_webhook_repository_ping")?.access).toBe("write");
    expect(github.operations.get("github_webhook_repository_test_push")?.access).toBe("write");
  });
});
