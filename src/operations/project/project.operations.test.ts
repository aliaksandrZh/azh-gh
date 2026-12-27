import { afterEach, describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../../client/github.client.ts";
import { GitHubGraphQLExecutionError } from "../../client/github-errors.ts";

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

describe("GitHub Projects V2 operations", () => {
  it("lists projects for an organization through cursor pagination", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: { owner: string; after: string | null };
      };
      expect(payload.operationName).toBe("OrganizationProjects");
      expect(payload.variables.owner).toBe("octo-org");
      return Response.json({
        data: {
          organization: {
            projectsV2: {
              nodes: [
                {
                  id: "PROJECT_1",
                  number: 1,
                  title: "Roadmap",
                  shortDescription: "Team roadmap",
                  url: "https://example.test/orgs/octo-org/projects/1",
                  closed: false,
                  public: false,
                },
              ],
              pageInfo: { endCursor: null, hasNextPage: false },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const projects = await github.projects.list({ owner: "octo-org" });

    expect(projects).toHaveLength(1);
    expect(projects[0]?.title).toBe("Roadmap");
  });

  it("creates a project after resolving the organization node ID", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        expect(JSON.parse(String(init?.body)).operationName).toBe("OrganizationNodeId");
        return Response.json({ data: { organization: { id: "ORG_NODE" } } });
      })
      .mockImplementationOnce(async (_input, init) => {
        const payload = JSON.parse(String(init?.body)) as {
          operationName: string;
          variables: { ownerId: string; title: string; shortDescription: string };
        };
        expect(payload.operationName).toBe("CreateProjectV2");
        expect(payload.variables).toEqual({
          ownerId: "ORG_NODE",
          title: "Roadmap",
          shortDescription: "Team roadmap",
        });
        return Response.json({
          data: {
            createProjectV2: {
              projectV2: {
                id: "PROJECT_2",
                number: 2,
                title: "Roadmap",
                shortDescription: "Team roadmap",
                url: "https://example.test/projects/2",
                closed: false,
                public: false,
              },
            },
          },
        });
      });
    const github = createGitHubClient({ ...options, fetch });

    const project = await github.projects.create({
      owner: "octo-org",
      title: "Roadmap",
      shortDescription: "Team roadmap",
    });

    expect(project.id).toBe("PROJECT_2");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("adds an issue to a project", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: { projectId: string; contentId: string };
      };
      expect(payload.operationName).toBe("AddProjectV2Item");
      expect(payload.variables).toEqual({
        projectId: "PROJECT_NODE",
        contentId: "ISSUE_NODE",
      });
      return Response.json({
        data: { addProjectV2ItemById: { item: { id: "PROJECT_ITEM" } } },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const itemId = await github.projects.addItem({
      projectId: "PROJECT_NODE",
      contentId: "ISSUE_NODE",
    });

    expect(itemId).toBe("PROJECT_ITEM");
  });

  it("updates a project item field value", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: { value: { singleSelectOptionId: string } };
      };
      expect(payload.operationName).toBe("UpdateProjectV2ItemFieldValue");
      expect(payload.variables.value).toEqual({
        singleSelectOptionId: "OPTION_DONE",
      });
      return Response.json({
        data: {
          updateProjectV2ItemFieldValue: {
            projectV2Item: { id: "PROJECT_ITEM" },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.projects.updateItemField({
        projectId: "PROJECT_NODE",
        itemId: "PROJECT_ITEM",
        fieldId: "STATUS_FIELD",
        value: { singleSelectOptionId: "OPTION_DONE" },
      }),
    ).resolves.toBe(true);
  });

  it("rejects multiple field values and preserves GraphQL errors", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: null,
        errors: [{ message: "Field is not editable" }],
      }),
    );
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.projects.updateItemField({
        projectId: "PROJECT_NODE",
        itemId: "PROJECT_ITEM",
        fieldId: "STATUS_FIELD",
        value: { text: "Done", number: 2 },
      }),
    ).rejects.toThrow("exactly one value property");

    await expect(
      github.projects.delete({ projectId: "PROJECT_NODE" }),
    ).rejects.toBeInstanceOf(GitHubGraphQLExecutionError);
  });

  it("registers destructive project operations", () => {
    const github = createGitHubClient(options);

    expect(github.operations.get("github_project_delete")?.access).toBe("destructive");
    expect(github.operations.get("github_project_delete_item")?.access).toBe("destructive");
    expect(github.operations.get("github_project_update_item_field")?.access).toBe("write");
  });
});
