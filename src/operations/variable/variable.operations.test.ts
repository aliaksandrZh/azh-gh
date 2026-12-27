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

describe("GitHub Actions variable operations", () => {
  it("lists variables at repository, organization, and environment scopes", async () => {
    const paths: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      paths.push(new URL(String(input)).pathname);
      return Response.json({
        total_count: 0,
        variables: [],
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.variables.list({
      scope: "repository",
      owner: "octo-org",
      repo: "octo-repo",
    });
    await github.variables.list({
      scope: "organization",
      owner: "octo-org",
    });
    await github.variables.list({
      scope: "environment",
      owner: "octo-org",
      repo: "octo-repo",
      environment: "production",
    });

    expect(paths).toEqual([
      "/api/v3/repos/octo-org/octo-repo/actions/variables",
      "/api/v3/orgs/octo-org/actions/variables",
      "/api/v3/repos/octo-org/octo-repo/environments/production/variables",
    ]);
  });

  it("gets and updates an existing repository variable", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async input => {
        expect(new URL(String(input)).pathname).toBe(
          "/api/v3/repos/octo-org/octo-repo/actions/variables/DEPLOY_ENV",
        );
        return Response.json({ name: "DEPLOY_ENV", value: "staging" });
      })
      .mockImplementationOnce(async input => {
        expect(new URL(String(input)).pathname).toBe(
          "/api/v3/repos/octo-org/octo-repo/actions/variables/DEPLOY_ENV",
        );
        return Response.json({ name: "DEPLOY_ENV", value: "staging" });
      })
      .mockImplementationOnce(async (_input, init) => {
        expect(init?.method).toBe("PATCH");
        expect(JSON.parse(String(init?.body))).toEqual({
          name: "DEPLOY_ENV",
          value: "production",
        });
        return Response.json({ name: "DEPLOY_ENV", value: "production" });
      });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      scope: "repository" as const,
      owner: "octo-org",
      repo: "octo-repo",
      name: "DEPLOY_ENV",
    };

    const variable = await github.variables.get(identity);
    await github.variables.set({ ...identity, value: "production" });

    expect(variable.value).toBe("staging");
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("creates a variable when the requested variable does not exist", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async () => new Response(
        JSON.stringify({ message: "Not Found" }),
        { status: 404, headers: { "content-type": "application/json" } },
      ))
      .mockImplementationOnce(async (_input, init) => {
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({
          name: "DEPLOY_ENV",
          value: "production",
        });
        return Response.json({ name: "DEPLOY_ENV", value: "production" });
      });
    const github = createGitHubClient({ ...options, fetch });

    await github.variables.set({
      scope: "repository",
      owner: "octo-org",
      repo: "octo-repo",
      name: "DEPLOY_ENV",
      value: "production",
    });

    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("deletes an environment variable", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("DELETE");
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.variables.delete({
      scope: "environment",
      owner: "octo-org",
      repo: "octo-repo",
      environment: "production",
      name: "DEPLOY_ENV",
    });

    expect(github.operations.get("github_variable_delete")?.access).toBe("destructive");
  });

  it("rejects incomplete scope parameters before calling GitHub", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.variables.list({
        scope: "environment",
        owner: "octo-org",
        repo: "octo-repo",
      }),
    ).rejects.toBeInstanceOf(Error);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("validates the variable name", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.variables.get({
        scope: "repository",
        owner: "octo-org",
        repo: "octo-repo",
        name: "",
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    expect(fetch).not.toHaveBeenCalled();
  });
});
