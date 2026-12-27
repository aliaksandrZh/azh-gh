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

  it("manages item archive state, position, custom fields, and repository links", async () => {
    const calls: Array<{
      operationName: string;
      variables: Record<string, unknown>;
    }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: Record<string, unknown>;
      };
      calls.push(payload);
      switch (payload.operationName) {
        case "UnarchiveProjectV2Item":
          return Response.json({
            data: { unarchiveProjectV2Item: { item: { id: "ITEM_1" } } },
          });
        case "UpdateProjectV2ItemPosition":
          return Response.json({
            data: { updateProjectV2ItemPosition: { items: { nodes: [{ id: "ITEM_1" }] } } },
          });
        case "CreateProjectV2Field":
          return Response.json({
            data: {
              createProjectV2Field: {
                projectV2Field: {
                  id: "FIELD_1",
                  name: "Priority",
                  dataType: "SINGLE_SELECT",
                },
              },
            },
          });
        case "DeleteProjectV2Field":
          return Response.json({
            data: { deleteProjectV2Field: { projectV2Field: { id: "FIELD_1" } } },
          });
        case "LinkProjectV2ToRepository":
          return Response.json({
            data: { linkProjectV2ToRepository: { repository: { id: "REPO_NODE" } } },
          });
        case "UnlinkProjectV2FromRepository":
          return Response.json({
            data: { unlinkProjectV2FromRepository: { repository: { id: "REPO_NODE" } } },
          });
        default:
          throw new Error(`Unexpected GraphQL operation: ${payload.operationName}`);
      }
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(
      github.projects.createField({
        projectId: "PROJECT_NODE",
        name: "Priority",
        dataType: "SINGLE_SELECT",
        singleSelectOptions: [],
      }),
    ).rejects.toThrow("SINGLE_SELECT project fields require at least one option");
    expect(fetch).not.toHaveBeenCalled();

    await expect(
      github.projects.unarchiveItem({
        projectId: "PROJECT_NODE",
        itemId: "ITEM_1",
      }),
    ).resolves.toBe(true);
    await expect(
      github.projects.updateItemPosition({
        projectId: "PROJECT_NODE",
        itemId: "ITEM_1",
      }),
    ).resolves.toBe(true);
    await expect(
      github.projects.updateItemPosition({
        projectId: "PROJECT_NODE",
        itemId: "ITEM_2",
        afterId: "ITEM_1",
      }),
    ).resolves.toBe(true);

    const field = await github.projects.createField({
      projectId: "PROJECT_NODE",
      name: "Priority",
      dataType: "SINGLE_SELECT",
      singleSelectOptions: [
        { name: "High", description: "High priority", color: "RED" },
        { name: "Low", description: "Low priority", color: "GREEN" },
      ],
    });
    await expect(
      github.projects.deleteField({ fieldId: "FIELD_1" }),
    ).resolves.toBe(true);
    await expect(
      github.projects.linkToRepository({
        projectId: "PROJECT_NODE",
        repositoryId: "REPO_NODE",
      }),
    ).resolves.toBe(true);
    await expect(
      github.projects.unlinkFromRepository({
        projectId: "PROJECT_NODE",
        repositoryId: "REPO_NODE",
      }),
    ).resolves.toBe(true);

    expect(field).toMatchObject({
      id: "FIELD_1",
      name: "Priority",
      dataType: "SINGLE_SELECT",
    });
    expect(calls.map(call => call.operationName)).toEqual([
      "UnarchiveProjectV2Item",
      "UpdateProjectV2ItemPosition",
      "UpdateProjectV2ItemPosition",
      "CreateProjectV2Field",
      "DeleteProjectV2Field",
      "LinkProjectV2ToRepository",
      "UnlinkProjectV2FromRepository",
    ]);
    expect(calls[0]?.variables).toEqual({
      projectId: "PROJECT_NODE",
      itemId: "ITEM_1",
    });
    expect(calls[1]?.variables).toEqual({
      projectId: "PROJECT_NODE",
      itemId: "ITEM_1",
      afterId: null,
    });
    expect(calls[2]?.variables).toEqual({
      projectId: "PROJECT_NODE",
      itemId: "ITEM_2",
      afterId: "ITEM_1",
    });
    expect(calls[3]?.variables).toEqual({
      projectId: "PROJECT_NODE",
      name: "Priority",
      dataType: "SINGLE_SELECT",
      singleSelectOptions: [
        { name: "High", description: "High priority", color: "RED" },
        { name: "Low", description: "Low priority", color: "GREEN" },
      ],
    });
    expect(github.operations.get("github_project_delete_field")?.access).toBe("destructive");
    expect(fetch).toHaveBeenCalledTimes(7);
  });

  it("copies projects, toggles template state, and updates custom fields", async () => {
    const calls: Array<{
      operationName: string;
      variables: Record<string, unknown>;
    }> = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = JSON.parse(String(init?.body)) as {
        operationName: string;
        variables: Record<string, unknown>;
      };
      calls.push(payload);
      switch (payload.operationName) {
        case "CopyProjectV2":
          return Response.json({
            data: {
              copyProjectV2: {
                projectV2: {
                  id: "PROJECT_COPY",
                  number: 2,
                  title: "Copied roadmap",
                  shortDescription: "Copied",
                  url: "https://example.test/projects/2",
                  closed: false,
                  public: false,
                },
              },
            },
          });
        case "MarkProjectV2AsTemplate":
          return Response.json({
            data: { markProjectV2AsTemplate: { projectV2: { id: "PROJECT_NODE" } } },
          });
        case "UnmarkProjectV2AsTemplate":
          return Response.json({
            data: { unmarkProjectV2AsTemplate: { projectV2: { id: "PROJECT_NODE" } } },
          });
        case "UpdateProjectV2Field":
          return Response.json({
            data: {
              updateProjectV2Field: {
                projectV2Field: { id: "FIELD_1", name: "Priority", dataType: "SINGLE_SELECT" },
              },
            },
          });
        default:
          throw new Error(`Unexpected GraphQL operation: ${payload.operationName}`);
      }
    });
    const github = createGitHubClient({ ...options, fetch });

    const copied = await github.projects.copy({
      projectId: "SOURCE_PROJECT",
      ownerId: "ORG_NODE",
      title: "Copied roadmap",
      includeDraftIssues: true,
    });
    await expect(
      github.projects.markAsTemplate({ projectId: "PROJECT_NODE" }),
    ).resolves.toBe(true);
    await expect(
      github.projects.unmarkAsTemplate({ projectId: "PROJECT_NODE" }),
    ).resolves.toBe(true);

    await expect(
      github.projects.updateField({ fieldId: "FIELD_1" }),
    ).rejects.toThrow("At least one project field property must be provided");
    const updatedField = await github.projects.updateField({
      fieldId: "FIELD_1",
      name: "Priority",
    });

    expect(copied).toMatchObject({
      id: "PROJECT_COPY",
      number: 2,
      title: "Copied roadmap",
    });
    expect(updatedField).toMatchObject({
      id: "FIELD_1",
      name: "Priority",
      dataType: "SINGLE_SELECT",
    });
    expect(calls.map(call => call.operationName)).toEqual([
      "CopyProjectV2",
      "MarkProjectV2AsTemplate",
      "UnmarkProjectV2AsTemplate",
      "UpdateProjectV2Field",
    ]);
    expect(calls[0]?.variables).toEqual({
      projectId: "SOURCE_PROJECT",
      ownerId: "ORG_NODE",
      title: "Copied roadmap",
      includeDraftIssues: true,
    });
    expect(calls[3]?.variables).toEqual({
      fieldId: "FIELD_1",
      name: "Priority",
      singleSelectOptions: null,
    });
    expect(fetch).toHaveBeenCalledTimes(4);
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
