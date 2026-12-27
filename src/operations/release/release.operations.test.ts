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

describe("GitHub release operations", () => {
  it("lists releases and gets a release by tag", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async input => {
        expect(new URL(String(input)).pathname).toBe(
          "/api/v3/repos/octo-org/octo-repo/releases",
        );
        return Response.json([
          {
            id: 501,
            tag_name: "v1.0.0",
            name: "Version 1",
            draft: false,
            prerelease: false,
            html_url: "https://example.test/releases/501",
            upload_url: "https://uploads.example.test/releases/501/assets",
          },
        ]);
      })
      .mockImplementationOnce(async input => {
        expect(new URL(String(input)).pathname).toBe(
          "/api/v3/repos/octo-org/octo-repo/releases/tags/v1.0.0",
        );
        return Response.json({
          id: 501,
          tag_name: "v1.0.0",
          name: "Version 1",
          draft: false,
          prerelease: false,
          html_url: "https://example.test/releases/501",
          upload_url: "https://uploads.example.test/releases/501/assets",
        });
      });
    const github = createGitHubClient({ ...options, fetch });

    const releases = await github.releases.list({
      owner: "octo-org",
      repo: "octo-repo",
    });
    const release = await github.releases.getByTag({
      owner: "octo-org",
      repo: "octo-repo",
      tag: "v1.0.0",
    });

    expect(releases[0]?.id).toBe(501);
    expect(release.tag_name).toBe("v1.0.0");
  });

  it("creates a release with its publication options", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        tag_name: "v2.0.0",
        target_commitish: "main",
        name: "Version 2",
        body: "Release notes",
        draft: true,
        prerelease: false,
        generate_release_notes: true,
      });
      return Response.json({
        id: 502,
        tag_name: "v2.0.0",
        name: "Version 2",
        draft: true,
        prerelease: false,
        html_url: "https://example.test/releases/502",
        upload_url: "https://uploads.example.test/releases/502/assets",
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const release = await github.releases.create({
      owner: "octo-org",
      repo: "octo-repo",
      tag_name: "v2.0.0",
      target_commitish: "main",
      name: "Version 2",
      body: "Release notes",
      draft: true,
      prerelease: false,
      generate_release_notes: true,
    });

    expect(release.draft).toBe(true);
  });

  it("updates and deletes a release", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        expect(init?.method).toBe("PATCH");
        expect(JSON.parse(String(init?.body))).toEqual({
          name: "Corrected title",
          make_latest: "true",
        });
        return Response.json({
          id: 503,
          tag_name: "v3",
          name: "Corrected title",
          draft: false,
          prerelease: false,
          html_url: "https://example.test/releases/503",
          upload_url: "https://uploads.example.test/releases/503/assets",
        });
      })
      .mockImplementationOnce(async (_input, init) => {
        expect(init?.method).toBe("DELETE");
        return new Response(null, { status: 204 });
      });
    const github = createGitHubClient({ ...options, fetch });

    const release = await github.releases.update({
      owner: "octo-org",
      repo: "octo-repo",
      releaseId: 503,
      name: "Corrected title",
      make_latest: "true",
    });
    await github.releases.delete({
      owner: "octo-org",
      repo: "octo-repo",
      releaseId: 503,
    });

    expect(release.name).toBe("Corrected title");
    expect(github.operations.get("github_release_delete")?.access).toBe("destructive");
  });

  it("lists release assets and downloads one using safe redirects", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async input => {
        expect(new URL(String(input)).pathname).toBe(
          "/api/v3/repos/octo-org/octo-repo/releases/504/assets",
        );
        return Response.json([
          {
            id: 604,
            name: "app.zip",
            size: 10,
            content_type: "application/zip",
            browser_download_url: "https://example.test/app.zip",
          },
        ]);
      })
      .mockImplementationOnce(async (_input, init) => {
        expect(new Headers(init?.headers).get("accept")).toBe("application/octet-stream");
        expect(new Headers(init?.headers).get("authorization")).toBe("Bearer consumer-token");
        return new Response(null, {
          status: 302,
          headers: {
            location: "https://objects.githubusercontent.com/release/app.zip?sig=secret",
          },
        });
      })
      .mockImplementationOnce(async (_input, init) => {
        expect(new Headers(init?.headers).get("authorization")).toBeNull();
        return new Response("binary-asset");
      });
    const github = createGitHubClient({ ...options, fetch });
    const identity = {
      owner: "octo-org",
      repo: "octo-repo",
      releaseId: 504,
    };

    const assets = await github.releases.listAssets(identity);
    const download = await github.releases.downloadAsset({
      ...identity,
      assetId: 604,
    });

    expect(assets[0]?.name).toBe("app.zip");
    await expect(download.text()).resolves.toBe("binary-asset");
  });

  it("validates release identifiers before requesting GitHub", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.releases.get({
        owner: "octo-org",
        repo: "octo-repo",
        releaseId: 0,
      }),
    ).rejects.toBeInstanceOf(GitHubOperationInputError);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("uploads a release asset as binary to the configured upload endpoint", async () => {
    const bytes = new Uint8Array([0, 1, 2, 255]);
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.origin).toBe("https://uploads.example.test");
      expect(url.pathname).toBe(
        "/api/uploads/repos/octo-org/octo-repo/releases/504/assets",
      );
      expect(url.search).toBe("?name=app.zip&label=Release%20archive");
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer consumer-token");
      expect(new Headers(init?.headers).get("content-type")).toBe("application/zip");
      const received = new Uint8Array(await new Response(init?.body).arrayBuffer());
      expect([...received]).toEqual([...bytes]);
      return Response.json({
        id: 605,
        name: "app.zip",
        size: bytes.length,
        content_type: "application/zip",
        browser_download_url: "https://example.test/app.zip",
      }, { status: 201 });
    });
    const github = createGitHubClient({
      ...options,
      endpoints: {
        ...options.endpoints,
        uploadBaseUrl: "https://uploads.example.test/api/uploads",
      },
      fetch,
    });

    const asset = await github.releases.uploadAsset({
      owner: "octo-org",
      repo: "octo-repo",
      releaseId: 504,
      name: "app.zip",
      label: "Release archive",
      content_type: "application/zip",
      content_base64: "AAEC/w==",
    });

    expect(asset).toMatchObject({
      id: 605,
      name: "app.zip",
      size: 4,
      content_type: "application/zip",
    });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("rejects malformed or empty Base64 before uploading", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.releases.uploadAsset({
      owner: "octo-org",
      repo: "octo-repo",
      releaseId: 504,
      name: "empty.bin",
      content_type: "application/octet-stream",
      content_base64: "",
    })).rejects.toThrow("content_base64 must contain non-empty canonical Base64 data");

    await expect(github.releases.uploadAsset({
      owner: "octo-org",
      repo: "octo-repo",
      releaseId: 504,
      name: "bad.bin",
      content_type: "application/octet-stream",
      content_base64: "%%%=",
    })).rejects.toThrow("content_base64 must contain non-empty canonical Base64 data");

    expect(fetch).not.toHaveBeenCalled();
  });

});
