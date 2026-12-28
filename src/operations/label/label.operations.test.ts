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

describe("GitHub repository label operations", () => {
  it("lists labels", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async input => {
      expect(new URL(String(input)).pathname).toBe(
        "/api/v3/repos/octo-org/octo-repo/labels",
      );
      return Response.json([
        {
          id: 1,
          node_id: "LABEL_NODE",
          name: "bug",
          color: "ff0000",
          default: false,
        },
      ]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const labels = await github.labels.list({
      owner: "octo-org",
      repo: "octo-repo",
    });

    expect(labels[0]?.name).toBe("bug");
  });

  it("creates and updates labels", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({
          name: "bug",
          color: "ff0000",
          description: "Defect",
        });
        return Response.json({
          id: 1,
          node_id: "LABEL_NODE",
          name: "bug",
          color: "ff0000",
          description: "Defect",
          default: false,
        });
      })
      .mockImplementationOnce(async (_input, init) => {
        expect(init?.method).toBe("PATCH");
        expect(JSON.parse(String(init?.body))).toEqual({
          new_name: "defect",
          color: "00ff00",
        });
        return Response.json({
          id: 1,
          node_id: "LABEL_NODE",
          name: "defect",
          color: "00ff00",
          default: false,
        });
      });
    const github = createGitHubClient({ ...options, fetch });

    const created = await github.labels.create({
      owner: "octo-org",
      repo: "octo-repo",
      name: "bug",
      color: "ff0000",
      description: "Defect",
    });
    const updated = await github.labels.update({
      owner: "octo-org",
      repo: "octo-repo",
      name: "bug",
      newName: "defect",
      color: "00ff00",
    });

    expect(created.name).toBe("bug");
    expect(updated.name).toBe("defect");
  });

  it("deletes a label and classifies it as destructive", async () => {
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

    expect(github.operations.get("github_label_delete")?.access).toBe("destructive");
  });

  it("validates label names before making requests", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.labels.get({
        owner: "octo-org",
        repo: "octo-repo",
        name: "",
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    expect(fetch).not.toHaveBeenCalled();
  });
});
