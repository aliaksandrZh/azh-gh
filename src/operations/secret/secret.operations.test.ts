import { afterEach, describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../../client/github.client.ts";
import { GitHubConfigurationError } from "../../client/github-errors.ts";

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

describe("GitHub Actions secret operations", () => {
  it("lists and gets metadata without returning any secret value", async () => {
    const calls: Array<{ path: string; method: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      calls.push({
        path: url.pathname,
        method: init?.method ?? "GET",
        query: url.search,
      });
      if (url.pathname.endsWith("/TOKEN")) {
        return Response.json({
          name: "TOKEN",
          created_at: "2026-12-27T00:00:00Z",
          updated_at: "2026-12-27T01:00:00Z",
        });
      }
      return Response.json({
        total_count: 1,
        secrets: [{
          name: "TOKEN",
          created_at: "2026-12-27T00:00:00Z",
          updated_at: "2026-12-27T01:00:00Z",
        }],
      });
    });
    const github = createGitHubClient({ ...options, fetch });
    const target = { scope: "repository" as const, owner: "octo-org", repo: "octo-repo" };

    const listed = await github.secrets.list({ ...target, per_page: 50, page: 2 });
    const secret = await github.secrets.get({ ...target, secretName: "TOKEN" });

    expect(listed).toMatchObject({
      total_count: 1,
      secrets: [{ name: "TOKEN" }],
    });
    expect(secret).toMatchObject({ name: "TOKEN" });
    expect("value" in secret).toBe(false);
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/secrets",
        method: "GET",
        query: "?per_page=50&page=2",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/secrets/TOKEN",
        method: "GET",
        query: "",
      },
    ]);
  });

  it("encrypts repository secrets before sending them to GitHub", async () => {
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    const secretValue = "plain-text-secret-do-not-send";
    const seal = vi.fn(async (publicKey: string, plaintext: string) => {
      expect(publicKey).toBe("PUBLIC_KEY_BASE64");
      expect(plaintext).toBe(secretValue);
      return "ZW5jcnlwdGVkLWJ5dGVz";
    });
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      calls.push({
        path: url.pathname,
        method,
        ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      });
      if (url.pathname.endsWith("/public-key")) {
        return Response.json({ key_id: "key-123", key: "PUBLIC_KEY_BASE64" });
      }
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({
      ...options,
      fetch,
      secretEncryptionProvider: { seal },
    });
    const target = { scope: "repository" as const, owner: "octo-org", repo: "octo-repo" };

    const publicKey = await github.secrets.getPublicKey(target);
    await github.secrets.set({
      ...target,
      secretName: "TOKEN",
      value: secretValue,
    });

    expect(publicKey).toEqual({ key_id: "key-123", key: "PUBLIC_KEY_BASE64" });
    expect(seal).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/secrets/public-key",
        method: "GET",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/secrets/public-key",
        method: "GET",
      },
      {
        path: "/api/v3/repos/octo-org/octo-repo/actions/secrets/TOKEN",
        method: "PUT",
        body: {
          encrypted_value: "ZW5jcnlwdGVkLWJ5dGVz",
          key_id: "key-123",
        },
      },
    ]);
    expect(JSON.stringify(calls)).not.toContain(secretValue);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("applies organization secret visibility and selected repository policy", async () => {
    const bodies: unknown[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/public-key")) {
        return Response.json({ key_id: "org-key", key: "ORG_PUBLIC_KEY" });
      }
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({
      ...options,
      fetch,
      secretEncryptionProvider: {
        seal: async () => "Y2lwaGVydGV4dA==",
      },
    });

    await github.secrets.set({
      scope: "organization",
      organization: "octo-org",
      secretName: "DEPLOY_TOKEN",
      value: "private-value",
      visibility: "selected",
      selected_repository_ids: [101, 202],
    });

    expect(bodies).toEqual([{
      encrypted_value: "Y2lwaGVydGV4dA==",
      key_id: "org-key",
      visibility: "selected",
      selected_repository_ids: [101, 202],
    }]);
    expect(JSON.stringify(bodies)).not.toContain("private-value");
  });

  it("supports environment secret paths and URL-encodes environment names", async () => {
    const calls: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      calls.push(url.pathname);
      return Response.json({ key_id: "env-key", key: "ENV_PUBLIC_KEY" });
    });
    const github = createGitHubClient({ ...options, fetch });

    const publicKey = await github.secrets.getPublicKey({
      scope: "environment",
      repositoryId: 123,
      environment: "production/east",
    });

    expect(publicKey.key_id).toBe("env-key");
    expect(calls).toEqual([
      "/api/v3/repositories/123/environments/production%2Feast/secrets/public-key",
    ]);
  });

  it("requires a sealed-box provider before making any secret request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.secrets.set({
        scope: "repository",
        owner: "octo-org",
        repo: "octo-repo",
        secretName: "TOKEN",
        value: "do-not-send",
      }),
    ).rejects.toBeInstanceOf(GitHubConfigurationError);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects invalid ciphertext before making a secret write", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ key_id: "key-1", key: "PUBLIC_KEY" }),
    );
    const github = createGitHubClient({
      ...options,
      fetch,
      secretEncryptionProvider: {
        seal: () => "not base64 ciphertext",
      },
    });

    await expect(
      github.secrets.set({
        scope: "repository",
        owner: "octo-org",
        repo: "octo-repo",
        secretName: "TOKEN",
        value: "never-sent",
      }),
    ).rejects.toThrow("must return non-empty standard Base64 sealed-box ciphertext");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("deletes secrets as a destructive operation", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe(
        "/api/v3/orgs/octo-org/actions/secrets/OLD_TOKEN",
      );
      expect(init?.method).toBe("DELETE");
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.secrets.delete({
      scope: "organization",
      organization: "octo-org",
      secretName: "OLD_TOKEN",
    });

    expect(github.operations.get("github_secret_delete")?.access).toBe("destructive");
    expect(github.operations.get("github_secret_set")?.access).toBe("write");
  });

  it("lists and manages the selected repositories for an organization secret", async () => {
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
      if (method === "GET") {
        return Response.json({
          total_count: 1,
          repositories: [{
            id: 101,
            name: "deploy",
            full_name: "octo-org/deploy",
            private: true,
            html_url: "https://example.test/octo-org/deploy",
          }],
        });
      }
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      scope: "organization" as const,
      organization: "octo-org",
      secretName: "DEPLOY_TOKEN",
    };

    const selected = await github.secrets.listSelectedRepositories({
      ...identity,
      per_page: 50,
      page: 2,
    });
    await github.secrets.setSelectedRepositories({
      ...identity,
      repositoryIds: [101, 202],
    });
    await github.secrets.addSelectedRepository({
      ...identity,
      repositoryId: 303,
    });
    await github.secrets.removeSelectedRepository({
      ...identity,
      repositoryId: 404,
    });

    expect(selected).toMatchObject({
      total_count: 1,
      repositories: [{ id: 101, full_name: "octo-org/deploy" }],
    });
    expect(calls).toEqual([
      {
        path: "/api/v3/orgs/octo-org/actions/secrets/DEPLOY_TOKEN/repositories",
        method: "GET",
        query: "?per_page=50&page=2",
      },
      {
        path: "/api/v3/orgs/octo-org/actions/secrets/DEPLOY_TOKEN/repositories",
        method: "PUT",
        query: "",
        body: { selected_repository_ids: [101, 202] },
      },
      {
        path: "/api/v3/orgs/octo-org/actions/secrets/DEPLOY_TOKEN/repositories/303",
        method: "PUT",
        query: "",
      },
      {
        path: "/api/v3/orgs/octo-org/actions/secrets/DEPLOY_TOKEN/repositories/404",
        method: "DELETE",
        query: "",
      },
    ]);
    expect(github.operations.get("github_secret_remove_selected_repository")?.access)
      .toBe("destructive");
  });
});
