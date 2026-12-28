import { afterEach, describe, expect, it, vi } from "vitest";
import { GitHubAbortError, GitHubHttpError } from "../../client/github-errors.ts";
import { createGitHubClient } from "../../client/github-client.ts";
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

function label(name: string) {
  return {
    id: 1,
    node_id: "LABEL_NODE",
    url: `https://api.example.test/repos/octo-org/octo-repo/labels/${encodeURIComponent(name)}`,
    name,
    description: "A test label",
    color: "ff0000",
    default: false,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub repository label operations", () => {
  it("lists labels across REST Link pagination", async () => {
    const requestedUrls: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      requestedUrls.push(url.toString());
      if (url.searchParams.get("page") === "2") {
        return Response.json([label("enhancement")]);
      }
      return Response.json([label("bug")], {
        headers: {
          link: `<https://api.example.test/api/v3/repos/octo-org/octo-repo/labels?per_page=100&page=2>; rel="next"`,
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const labels = await github.labels.list({
      owner: "octo-org",
      repo: "octo-repo",
    });

    expect(labels.map(item => item.name)).toEqual(["bug", "enhancement"]);
    expect(requestedUrls).toHaveLength(2);
    expect(new URL(requestedUrls[0]!).searchParams.get("per_page")).toBe("100");
    expect(new URL(requestedUrls[1]!).searchParams.get("page")).toBe("2");
    expect(github.operations.get("github_label_list")).toMatchObject({
      domain: "label",
      action: "list",
      access: "read",
    });
  });

  it("passes explicit page and per-page values to the first request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v3/repos/octo-org/octo-repo/labels");
      expect(url.searchParams.get("page")).toBe("3");
      expect(url.searchParams.get("per_page")).toBe("25");
      return Response.json([label("bug")]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const labels = await github.labels.list({
      owner: "octo-org",
      repo: "octo-repo",
      page: 3,
      per_page: 25,
    });

    expect(labels).toHaveLength(1);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("gets labels using a safely encoded current name", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      expect(new URL(String(input)).pathname).toBe(
        "/api/v3/repos/octo-org/octo-repo/labels/bug%20report",
      );
      return Response.json(label("bug report"));
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.labels.get({
      owner: "octo-org",
      repo: "octo-repo",
      name: "bug report",
    });

    expect(result.name).toBe("bug report");
  });

  it("creates labels with the documented request body", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        name: "bug",
        color: "ff0000",
        description: "Defect",
      });
      return Response.json(label("bug"), { status: 201 });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.labels.create({
      owner: "octo-org",
      repo: "octo-repo",
      name: "bug",
      color: "ff0000",
      description: "Defect",
    });

    expect(result).toMatchObject({ name: "bug", color: "ff0000" });
  });

  it("renames a label using its old name in the path and new_name in the body", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe(
        "/api/v3/repos/octo-org/octo-repo/labels/bug%20report",
      );
      expect(init?.method).toBe("PATCH");
      expect(JSON.parse(String(init?.body))).toEqual({
        new_name: "feature/bug",
        color: "00ff00",
        description: "Updated",
      });
      return Response.json(label("feature/bug"));
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.labels.update({
      owner: "octo-org",
      repo: "octo-repo",
      name: "bug report",
      newName: "feature/bug",
      color: "00ff00",
      description: "Updated",
    });

    expect(result.name).toBe("feature/bug");
  });

  it("rejects empty updates and invalid label names, colors, and descriptions before making requests", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.labels.get({ owner: "octo-org", repo: "octo-repo", name: "   " }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);
    await expect(
      github.labels.create({
        owner: "octo-org",
        repo: "octo-repo",
        name: "bug",
        color: "#ff0000",
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);
    await expect(
      github.labels.create({
        owner: "octo-org",
        repo: "octo-repo",
        name: "bug",
        color: "ff0000",
        description: "x".repeat(101),
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);
    await expect(
      github.labels.update({
        owner: "octo-org",
        repo: "octo-repo",
        name: "bug",
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("deletes labels and marks the operation destructive", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("DELETE");
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.labels.delete({
      owner: "octo-org",
      repo: "octo-repo",
      name: "obsolete",
    });

    expect(github.operations.get("github_label_delete")).toMatchObject({
      domain: "label",
      action: "delete",
      access: "destructive",
    });
  });

  it("preserves permission errors from GitHub", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ message: "Resource not accessible by integration" }, { status: 403 }),
    );
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.labels.list({ owner: "octo-org", repo: "octo-repo" }),
    ).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      github.labels.get({ owner: "octo-org", repo: "octo-repo", name: "bug" }),
    ).rejects.toBeInstanceOf(GitHubHttpError);
  });

  it("honors an already-aborted signal without making a request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });
    const controller = new AbortController();
    controller.abort();

    await expect(
      github.labels.list(
        { owner: "octo-org", repo: "octo-repo" },
        controller.signal,
      ),
    ).rejects.toBeInstanceOf(GitHubAbortError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("registers exactly five labels operations in the canonical registry", () => {
    const github = createGitHubClient(options);
    const operations = github.operations.list().filter(operation => operation.domain === "label");

    expect(operations.map(operation => operation.name).sort()).toEqual([
      "github_label_create",
      "github_label_delete",
      "github_label_get",
      "github_label_list",
      "github_label_update",
    ]);
    expect(operations.find(operation => operation.name === "github_label_list")?.access).toBe("read");
    expect(operations.find(operation => operation.name === "github_label_create")?.access).toBe("write");
    expect(operations.find(operation => operation.name === "github_label_update")?.access).toBe("write");
    expect(operations.find(operation => operation.name === "github_label_delete")?.access).toBe("destructive");
  });
});
