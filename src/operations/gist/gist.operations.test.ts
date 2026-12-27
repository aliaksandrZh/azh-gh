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
