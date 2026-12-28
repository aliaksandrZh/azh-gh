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

describe("GitHub SSH and GPG key operations", () => {
  it("adds and lists SSH public keys", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({
          title: "Workstation",
          key: "ssh-ed25519 AAAA test",
        });
        return Response.json({
          id: 21,
          title: "Workstation",
          key: "ssh-ed25519 AAAA test",
          created_at: "2026-01-01T00:00:00Z",
          url: "https://api.example.test/user/keys/21",
        });
      })
      .mockImplementationOnce(async input => {
        expect(new URL(String(input)).pathname).toBe("/api/v3/user/keys");
        return Response.json([
          {
            id: 21,
            title: "Workstation",
            key: "ssh-ed25519 AAAA test",
            created_at: "2026-01-01T00:00:00Z",
            url: "https://api.example.test/user/keys/21",
          },
        ]);
      });
    const github = createGitHubClient({ ...options, fetch });

    const added = await github.sshKeys.add({
      title: "Workstation",
      key: "ssh-ed25519 AAAA test",
    });
    const keys = await github.sshKeys.list();

    expect(added.id).toBe(21);
    expect(keys[0]?.id).toBe(21);
  });

  it("deletes an SSH key using its numeric identifier", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe("/api/v3/user/keys/21");
      expect(init?.method).toBe("DELETE");
      return new Response(null, { status: 204 });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.sshKeys.delete({ keyId: 21 });

    expect(github.operations.get("github_ssh_key_delete")?.access).toBe("destructive");
  });

  it("adds and deletes GPG public keys", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        expect(JSON.parse(String(init?.body))).toEqual({
          armored_public_key: "-----BEGIN PGP PUBLIC KEY BLOCK-----",
        });
        return Response.json({
          id: 31,
          key_id: "ABCD1234",
          raw_key: "-----BEGIN PGP PUBLIC KEY BLOCK-----",
          emails: [],
          subkeys: [],
        });
      })
      .mockImplementationOnce(async (input, init) => {
        expect(new URL(String(input)).pathname).toBe("/api/v3/user/gpg_keys/31");
        expect(init?.method).toBe("DELETE");
        return new Response(null, { status: 204 });
      });
    const github = createGitHubClient({ ...options, fetch });

    const added = await github.gpgKeys.add({
      armoredPublicKey: "-----BEGIN PGP PUBLIC KEY BLOCK-----",
    });
    await github.gpgKeys.delete({ keyId: added.id });

    expect(added.key_id).toBe("ABCD1234");
  });

  it("validates key identifiers before making requests", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.sshKeys.delete({ keyId: 0 })).rejects.toBeInstanceOf(
      GitHubOperationInputError,
    );
    await expect(github.gpgKeys.delete({ keyId: -1 })).rejects.toBeInstanceOf(
      GitHubOperationInputError,
    );

    expect(fetch).not.toHaveBeenCalled();
  });
});
