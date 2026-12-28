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

describe("GitHub authenticated user email operations", () => {
  it("lists all email addresses across pages and lists public email addresses", async () => {
    const calls: Array<{ path: string; query: string }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async input => {
        const url = new URL(String(input));
        calls.push({ path: url.pathname, query: url.search });
        return Response.json([
          {
            email: "private@example.test",
            primary: true,
            verified: true,
            visibility: "private",
          },
        ], {
          headers: {
            link: '<https://api.example.test/api/v3/user/emails?per_page=100&page=2>; rel="next"',
          },
        });
      })
      .mockImplementationOnce(async input => {
        const url = new URL(String(input));
        calls.push({ path: url.pathname, query: url.search });
        return Response.json([
          {
            email: "secondary@example.test",
            primary: false,
            verified: true,
            visibility: null,
          },
        ]);
      })
      .mockImplementationOnce(async input => {
        const url = new URL(String(input));
        calls.push({ path: url.pathname, query: url.search });
        return Response.json([
          {
            email: "public@example.test",
            primary: true,
            verified: true,
            visibility: "public",
          },
        ]);
      });
    const github = createGitHubClient({ ...options, fetch });

    const emails = await github.users.listEmails();
    const publicEmails = await github.users.listPublicEmails();

    expect(emails.map(email => email.email)).toEqual([
      "private@example.test",
      "secondary@example.test",
    ]);
    expect(publicEmails[0]?.visibility).toBe("public");
    expect(calls).toEqual([
      { path: "/api/v3/user/emails", query: "?per_page=100" },
      { path: "/api/v3/user/emails", query: "?per_page=100&page=2" },
      { path: "/api/v3/user/public_emails", query: "?per_page=100" },
    ]);
  });

  it("adds and deletes email addresses with the documented request bodies", async () => {
    const calls: Array<{ path: string; method: string; body: unknown }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const body = JSON.parse(String(init?.body));
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method ?? "GET",
        body,
      });
      if (init?.method === "DELETE") return new Response(null, { status: 204 });
      return Response.json([
        {
          email: "new@example.test",
          primary: false,
          verified: false,
          visibility: null,
        },
      ], { status: 201 });
    });
    const github = createGitHubClient({ ...options, fetch });
    const emails = ["new@example.test"];

    const added = await github.users.addEmails({ emails });
    await github.users.deleteEmails({ emails });

    expect(added[0]?.email).toBe("new@example.test");
    expect(calls).toEqual([
      {
        path: "/api/v3/user/emails",
        method: "POST",
        body: { emails },
      },
      {
        path: "/api/v3/user/emails",
        method: "DELETE",
        body: { emails },
      },
    ]);
    expect(github.operations.get("github_user_delete_emails")?.access).toBe("destructive");
  });

  it("sets primary email visibility", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe("/api/v3/user/email/visibility");
      expect(init?.method).toBe("PATCH");
      expect(JSON.parse(String(init?.body))).toEqual({ visibility: "private" });
      return Response.json([
        {
          email: "primary@example.test",
          primary: true,
          verified: true,
          visibility: "private",
        },
      ]);
    });
    const github = createGitHubClient({ ...options, fetch });

    const emails = await github.users.setEmailVisibility({ visibility: "private" });

    expect(emails[0]?.visibility).toBe("private");
  });

  it("rejects empty email lists and invalid visibility before requesting GitHub", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.users.addEmails({ emails: [] }))
      .rejects.toBeInstanceOf(GitHubOperationInputError);
    await expect(github.users.deleteEmails({ emails: [] }))
      .rejects.toBeInstanceOf(GitHubOperationInputError);
    await expect(github.users.setEmailVisibility({
      visibility: "hidden" as "public" | "private",
    })).rejects.toBeInstanceOf(GitHubOperationInputError);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("classifies email reads and writes", () => {
    const github = createGitHubClient(options);

    expect(github.operations.get("github_user_list_emails")?.access).toBe("read");
    expect(github.operations.get("github_user_add_emails")?.access).toBe("write");
    expect(github.operations.get("github_user_set_email_visibility")?.access).toBe("write");
  });
});
