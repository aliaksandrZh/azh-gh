import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GitHubAbortError,
  GitHubConfigurationError,
} from "../../client/github-errors.ts";
import { createGitHubClient } from "../../client/github-client.ts";
import { GitHubOperationInputError } from "../operation-errors.ts";
import { GitHubProjectGraphQLError } from "./project.operations.ts";

const options = {
  token: "consumer-token",
  endpoints: {
    restBaseUrl: "https://api.example.test/api/v3",
    graphqlUrl: "https://api.example.test/api/graphql",
    webBaseUrl: "https://example.test",
  },
  retry: false as const,
};

const project = {
  id: "PROJECT_NODE",
  number: 12,
  title: "Roadmap",
  shortDescription: "Quarterly roadmap",
  readme: null,
  url: "https://github.com/orgs/octo-org/projects/12",
  closed: false,
  public: false,
};

const issueItem = {
  id: "ITEM_NODE",
  type: "ISSUE",
  isArchived: false,
  content: {
    __typename: "Issue",
    id: "ISSUE_NODE",
    number: 42,
    title: "Track the work",
    url: "https://github.com/octo-org/repo/issues/42",
  },
};

function requestPayload(init: RequestInit | undefined): {
  readonly operationName: string;
  readonly query: string;
  readonly variables: Record<string, unknown>;
} {
  return JSON.parse(String(init?.body)) as {
    operationName: string;
    query: string;
    variables: Record<string, unknown>;
  };
}

function fieldResponse(field: Record<string, unknown> = {
  __typename: "ProjectV2Field",
  id: "FIELD_NODE",
  name: "Priority",
  dataType: "TEXT",
}) {
  return { data: { createProjectV2Field: { projectV2Field: field } } };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GitHub Projects V2 operations", () => {
  it("lists organization projects using bounded cursor pagination and returns pagination metadata", async () => {
    const cursors: (string | null)[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(String(input)).toBe("https://api.example.test/api/graphql");
      expect(init?.method).toBe("POST");
      const payload = requestPayload(init);
      expect(payload.operationName).toBe("OwnerProjects");
      expect(payload.variables.isOrganization).toBe(true);
      expect(payload.variables.isUser).toBe(false);
      cursors.push(payload.variables.after as string | null);
      const firstPage = cursors.length === 1;
      return Response.json({
        data: {
          organization: {
            projectsV2: {
              nodes: [{
                ...project,
                id: firstPage ? "PROJECT_1" : "PROJECT_2",
                number: firstPage ? 1 : 2,
                title: firstPage ? "First" : "Second",
              }],
              pageInfo: {
                endCursor: firstPage ? "PROJECT_CURSOR" : null,
                hasNextPage: firstPage,
              },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.projects.list({ owner: "octo-org" });

    expect(cursors).toEqual([null, "PROJECT_CURSOR"]);
    expect(result.items.map(item => item.number)).toEqual([1, 2]);
    expect(result.pages).toBe(2);
    expect(result.hasMore).toBe(false);
    expect(result.truncated).toBe(false);
    expect(result.nextCursor).toBeNull();
    expect(result.errors).toEqual([]);
  });

  it("supports user-owned project listing and lookup", async () => {
    const payloads: ReturnType<typeof requestPayload>[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      payloads.push(payload);
      if (payload.operationName === "OwnerProjects") {
        return Response.json({
          data: {
            user: {
              projectsV2: {
                nodes: [project],
                pageInfo: { endCursor: null, hasNextPage: false },
              },
            },
          },
        });
      }
      return Response.json({
        data: { user: { projectV2: project } },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.projects.list({
      owner: "octocat",
      ownerType: "user",
    })).resolves.toMatchObject({ items: [{ id: "PROJECT_NODE" }] });
    await expect(github.projects.get({
      owner: "octocat",
      ownerType: "user",
      number: 12,
    })).resolves.toMatchObject({ id: "PROJECT_NODE", number: 12 });

    expect(payloads[0]?.variables).toMatchObject({
      owner: "octocat",
      isOrganization: false,
      isUser: true,
    });
    expect(payloads[1]?.variables).toMatchObject({
      owner: "octocat",
      number: 12,
      isOrganization: false,
      isUser: true,
    });
    expect(payloads[1]?.query).toContain("user(login: $owner)");
  });

  it("creates a user project using the supported create input and applies description separately", async () => {
    const payloads: ReturnType<typeof requestPayload>[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async (_input, init) => {
        const payload = requestPayload(init);
        payloads.push(payload);
        expect(payload.operationName).toBe("OwnerNodeId");
        return Response.json({ data: { user: { id: "USER_NODE" } } });
      })
      .mockImplementationOnce(async (_input, init) => {
        const payload = requestPayload(init);
        payloads.push(payload);
        expect(payload.operationName).toBe("CreateProjectV2");
        return Response.json({
          data: { createProjectV2: { projectV2: { ...project, shortDescription: null } } },
        });
      })
      .mockImplementationOnce(async (_input, init) => {
        const payload = requestPayload(init);
        payloads.push(payload);
        expect(payload.operationName).toBe("UpdateProjectV2");
        return Response.json({
          data: {
            updateProjectV2: {
              projectV2: { ...project, shortDescription: "Personal roadmap" },
            },
          },
        });
      });
    const github = createGitHubClient({ ...options, fetch });

    const created = await github.projects.create({
      owner: "octocat",
      ownerType: "user",
      title: "Roadmap",
      shortDescription: "Personal roadmap",
    });

    expect(created.shortDescription).toBe("Personal roadmap");
    expect(payloads.map(payload => payload.operationName)).toEqual([
      "OwnerNodeId",
      "CreateProjectV2",
      "UpdateProjectV2",
    ]);
    expect(payloads[0]?.variables).toEqual({
      owner: "octocat",
      isOrganization: false,
      isUser: true,
    });
    expect(payloads[1]?.variables).toEqual({
      ownerId: "USER_NODE",
      title: "Roadmap",
    });
    expect(payloads[1]?.query).not.toContain("$shortDescription");
    expect(payloads[2]?.variables).toEqual({
      projectId: "PROJECT_NODE",
      shortDescription: "Personal roadmap",
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("updates project fields while preserving explicit false values and supports close", async () => {
    const payloads: ReturnType<typeof requestPayload>[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      payloads.push(payload);
      return Response.json({
        data: {
          updateProjectV2: {
            projectV2: { ...project, public: false, closed: true },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const updated = await github.projects.update({
      projectId: "PROJECT_NODE",
      public: false,
      closed: true,
    });
    const closed = await github.projects.close({ projectId: "PROJECT_NODE" });

    expect(updated).toMatchObject({ public: false, closed: true });
    expect(closed).toBe(true);
    expect(payloads[0]?.variables).toEqual({
      projectId: "PROJECT_NODE",
      public: false,
      closed: true,
    });
    expect(payloads[1]?.operationName).toBe("CloseProjectV2");
    expect(payloads[1]?.variables).toEqual({ projectId: "PROJECT_NODE" });
    expect(payloads[1]?.query).toContain("closed: true");
  });

  it("rejects an empty project update before making a GraphQL request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.projects.update({
      projectId: "PROJECT_NODE",
    })).rejects.toBeInstanceOf(GitHubConfigurationError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("lists project fields with all Projects V2 field configuration fragments", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      expect(payload.operationName).toBe("ProjectFields");
      expect(payload.variables).toEqual({
        projectId: "PROJECT_NODE",
        after: null,
      });
      expect(payload.query).toContain("ProjectV2SingleSelectField");
      expect(payload.query).toContain("ProjectV2MultiSelectField");
      expect(payload.query).toContain("multiSelectOptions");
      expect(payload.query).toContain("ProjectV2IterationField");
      return Response.json({
        data: {
          node: {
            fields: {
              nodes: [
                { __typename: "ProjectV2Field", id: "TEXT_FIELD", name: "Summary", dataType: "TEXT" },
                {
                  __typename: "ProjectV2MultiSelectField",
                  id: "MULTI_FIELD",
                  name: "Areas",
                  multiSelectOptions: [{ id: "OPTION", name: "API", description: "", color: "BLUE" }],
                },
              ],
              pageInfo: { endCursor: null, hasNextPage: false },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.projects.listFields({ projectId: "PROJECT_NODE" });

    expect(result.items).toMatchObject([
      { __typename: "ProjectV2Field", dataType: "TEXT" },
      { __typename: "ProjectV2MultiSelectField", multiSelectOptions: [{ id: "OPTION" }] },
    ]);
    expect(result.pages).toBe(1);
  });

  it("creates single-select, multi-select, and iteration fields with the correct configuration inputs", async () => {
    const payloads: ReturnType<typeof requestPayload>[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      payloads.push(payload);
      const field = payload.variables.dataType === "MULTI_SELECT"
        ? {
            __typename: "ProjectV2MultiSelectField",
            id: "FIELD_MULTI",
            name: "Areas",
            multiSelectOptions: [{ id: "OPTION", name: "API", description: "", color: "BLUE" }],
          }
        : payload.variables.dataType === "ITERATION"
          ? {
              __typename: "ProjectV2IterationField",
              id: "FIELD_ITERATION",
              name: "Iteration",
              configuration: { startDate: "2026-01-01", duration: 14, iterations: [] },
            }
          : {
              __typename: "ProjectV2SingleSelectField",
              id: "FIELD_SINGLE",
              name: "Priority",
              options: [{ id: "OPTION", name: "High", description: "", color: "RED" }],
            };
      return Response.json({
        data: { createProjectV2Field: { projectV2Field: field } },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.projects.createField({
      projectId: "PROJECT_NODE",
      name: "Priority",
      dataType: "SINGLE_SELECT",
      singleSelectOptions: [{ name: "High", description: "", color: "RED" }],
    });
    await github.projects.createField({
      projectId: "PROJECT_NODE",
      name: "Areas",
      dataType: "MULTI_SELECT",
      multiSelectOptions: [{ name: "API", description: "", color: "BLUE" }],
    });
    await github.projects.createField({
      projectId: "PROJECT_NODE",
      name: "Iteration",
      dataType: "ITERATION",
      iterationConfiguration: {
        startDate: "2026-01-01",
        duration: 14,
        iterations: [{
          title: "Sprint 1",
          startDate: "2026-01-01",
          duration: 14,
        }],
      },
    });

    expect(payloads.map(payload => payload.variables.dataType)).toEqual([
      "SINGLE_SELECT",
      "MULTI_SELECT",
      "ITERATION",
    ]);
    expect(payloads[0]?.variables.singleSelectOptions).toEqual([
      { name: "High", description: "", color: "RED" },
    ]);
    expect(payloads[1]?.variables.multiSelectOptions).toEqual([
      { name: "API", description: "", color: "BLUE" },
    ]);
    expect(payloads[2]?.variables.iterationConfiguration).toMatchObject({
      startDate: "2026-01-01",
      duration: 14,
      iterations: [{ title: "Sprint 1", duration: 14 }],
    });
    expect(payloads[1]?.query).toContain("$multiSelectOptions: [ProjectV2MultiSelectFieldOptionInput!]");
  });

  it("validates field configuration requirements before fetching", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.projects.createField({
      projectId: "PROJECT_NODE",
      name: "Areas",
      dataType: "MULTI_SELECT",
      multiSelectOptions: [],
    })).rejects.toBeInstanceOf(GitHubConfigurationError);
    await expect(github.projects.createField({
      projectId: "PROJECT_NODE",
      name: "Iteration",
      dataType: "ITERATION",
    } as never)).rejects.toBeInstanceOf(GitHubConfigurationError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("updates field options while preserving option IDs and rejects ambiguous updates", async () => {
    const payloads: ReturnType<typeof requestPayload>[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      payloads.push(payload);
      return Response.json({
        data: {
          updateProjectV2Field: {
            projectV2Field: {
              __typename: "ProjectV2MultiSelectField",
              id: "FIELD_NODE",
              name: "Areas",
              multiSelectOptions: [{ id: "EXISTING_OPTION", name: "API", description: "", color: "BLUE" }],
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await github.projects.updateField({
      fieldId: "FIELD_NODE",
      multiSelectOptions: [{
        id: "EXISTING_OPTION",
        name: "API",
        description: "",
        color: "BLUE",
      }],
    });
    await expect(github.projects.updateField({
      fieldId: "FIELD_NODE",
    })).rejects.toBeInstanceOf(GitHubConfigurationError);
    await expect(github.projects.updateField({
      fieldId: "FIELD_NODE",
      singleSelectOptions: [{ name: "High", description: "", color: "RED" }],
      multiSelectOptions: [{ name: "API", description: "", color: "BLUE" }],
    })).rejects.toBeInstanceOf(GitHubConfigurationError);

    expect(payloads[0]?.variables.multiSelectOptions).toEqual([{
      id: "EXISTING_OPTION",
      name: "API",
      description: "",
      color: "BLUE",
    }]);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("lists project items with cursor pagination and returns item content types", async () => {
    const cursors: (string | null)[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      expect(payload.operationName).toBe("ProjectItems");
      cursors.push(payload.variables.after as string | null);
      const firstPage = cursors.length === 1;
      return Response.json({
        data: {
          node: {
            items: {
              nodes: [{
                ...issueItem,
                id: firstPage ? "ITEM_1" : "ITEM_2",
              }],
              pageInfo: {
                endCursor: firstPage ? "ITEM_CURSOR" : null,
                hasNextPage: firstPage,
              },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.projects.listItems({ projectId: "PROJECT_NODE" });

    expect(cursors).toEqual([null, "ITEM_CURSOR"]);
    expect(result.items.map(item => item.id)).toEqual(["ITEM_1", "ITEM_2"]);
    expect(result.items[0]?.content?.__typename).toBe("Issue");
    expect(result.pages).toBe(2);
  });

  it("adds a project item and returns the mapped item, not just its ID", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      expect(payload.operationName).toBe("AddProjectV2Item");
      expect(payload.variables).toEqual({
        projectId: "PROJECT_NODE",
        contentId: "ISSUE_NODE",
      });
      expect(payload.query).toContain("content { __typename");
      return Response.json({
        data: { addProjectV2ItemById: { item: issueItem } },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.projects.addItem({
      projectId: "PROJECT_NODE",
      contentId: "ISSUE_NODE",
    })).resolves.toMatchObject({
      id: "ITEM_NODE",
      content: { __typename: "Issue", number: 42 },
    });
  });

  it("updates an item multi-select field value and requires exactly one supported value", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      expect(payload.operationName).toBe("UpdateProjectV2ItemFieldValue");
      expect(payload.variables).toEqual({
        projectId: "PROJECT_NODE",
        itemId: "ITEM_NODE",
        fieldId: "MULTI_FIELD",
        value: { multiSelectOptionIds: ["OPTION_1", "OPTION_2"] },
      });
      return Response.json({
        data: { updateProjectV2ItemFieldValue: { projectV2Item: { id: "ITEM_NODE" } } },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.projects.updateItemField({
      projectId: "PROJECT_NODE",
      itemId: "ITEM_NODE",
      fieldId: "MULTI_FIELD",
      value: { multiSelectOptionIds: ["OPTION_1", "OPTION_2"] },
    })).resolves.toBe(true);
    await expect(github.projects.updateItemField({
      projectId: "PROJECT_NODE",
      itemId: "ITEM_NODE",
      fieldId: "MULTI_FIELD",
      value: { text: "Text", number: 3 },
    })).rejects.toBeInstanceOf(GitHubConfigurationError);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("updates item position and archives, restores, and deletes project items", async () => {
    const payloads: ReturnType<typeof requestPayload>[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      payloads.push(payload);
      switch (payload.operationName) {
        case "UpdateProjectV2ItemPosition":
          return Response.json({ data: { updateProjectV2ItemPosition: { items: { nodes: [{ id: "ITEM_NODE" }] } } } });
        case "ArchiveProjectV2Item":
          return Response.json({ data: { archiveProjectV2Item: { item: { id: "ITEM_NODE" } } } });
        case "UnarchiveProjectV2Item":
          return Response.json({ data: { unarchiveProjectV2Item: { item: { id: "ITEM_NODE" } } } });
        default:
          return Response.json({ data: { deleteProjectV2Item: { deletedItemId: "ITEM_NODE" } } });
      }
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.projects.updateItemPosition({
      projectId: "PROJECT_NODE",
      itemId: "ITEM_NODE",
      afterId: "OTHER_ITEM",
    })).resolves.toBe(true);
    await expect(github.projects.archiveItem({
      projectId: "PROJECT_NODE",
      itemId: "ITEM_NODE",
    })).resolves.toBe(true);
    await expect(github.projects.unarchiveItem({
      projectId: "PROJECT_NODE",
      itemId: "ITEM_NODE",
    })).resolves.toBe(true);
    await expect(github.projects.deleteItem({
      projectId: "PROJECT_NODE",
      itemId: "ITEM_NODE",
    })).resolves.toBe(true);

    expect(payloads.map(payload => payload.operationName)).toEqual([
      "UpdateProjectV2ItemPosition",
      "ArchiveProjectV2Item",
      "UnarchiveProjectV2Item",
      "DeleteProjectV2Item",
    ]);
    expect(payloads[0]?.variables.afterId).toBe("OTHER_ITEM");
  });

  it("creates draft issues, links repositories, copies projects, and toggles template state", async () => {
    const payloads: ReturnType<typeof requestPayload>[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      payloads.push(payload);
      switch (payload.operationName) {
        case "AddProjectV2DraftIssue":
          return Response.json({
            data: {
              addProjectV2DraftIssue: {
                projectItem: {
                  id: "DRAFT_ITEM",
                  type: "DRAFT_ISSUE",
                  content: { __typename: "DraftIssue", id: "DRAFT_CONTENT", title: "Draft", body: "" },
                },
              },
            },
          });
        case "LinkProjectV2ToRepository":
          return Response.json({ data: { linkProjectV2ToRepository: { repository: { id: "REPOSITORY_NODE" } } } });
        case "UnlinkProjectV2FromRepository":
          return Response.json({ data: { unlinkProjectV2FromRepository: { repository: { id: "REPOSITORY_NODE" } } } });
        case "CopyProjectV2":
          return Response.json({ data: { copyProjectV2: { projectV2: { ...project, id: "COPY_NODE" } } } });
        case "MarkProjectV2AsTemplate":
          return Response.json({ data: { markProjectV2AsTemplate: { projectV2: { id: "PROJECT_NODE" } } } });
        default:
          return Response.json({ data: { unmarkProjectV2AsTemplate: { projectV2: { id: "PROJECT_NODE" } } } });
      }
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.projects.createDraftIssue({
      projectId: "PROJECT_NODE",
      title: "Draft",
    })).resolves.toMatchObject({ id: "DRAFT_ITEM", type: "DRAFT_ISSUE" });
    await expect(github.projects.linkToRepository({
      projectId: "PROJECT_NODE",
      repositoryId: "REPOSITORY_NODE",
    })).resolves.toBe(true);
    await expect(github.projects.unlinkFromRepository({
      projectId: "PROJECT_NODE",
      repositoryId: "REPOSITORY_NODE",
    })).resolves.toBe(true);
    await expect(github.projects.copy({
      projectId: "PROJECT_NODE",
      ownerId: "OWNER_NODE",
      title: "Copied",
      includeDraftIssues: true,
    })).resolves.toMatchObject({ id: "COPY_NODE" });
    await expect(github.projects.markAsTemplate({
      projectId: "PROJECT_NODE",
    })).resolves.toBe(true);
    await expect(github.projects.unmarkAsTemplate({
      projectId: "PROJECT_NODE",
    })).resolves.toBe(true);

    expect(payloads.map(payload => payload.operationName)).toEqual([
      "AddProjectV2DraftIssue",
      "LinkProjectV2ToRepository",
      "UnlinkProjectV2FromRepository",
      "CopyProjectV2",
      "MarkProjectV2AsTemplate",
      "UnmarkProjectV2AsTemplate",
    ]);
    expect(payloads[3]?.variables.includeDraftIssues).toBe(true);
  });

  it("deletes projects and project fields with destructive registry metadata", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      const payload = requestPayload(init);
      if (payload.operationName === "DeleteProjectV2") {
        return Response.json({ data: { deleteProjectV2: { projectV2: { id: "PROJECT_NODE" } } } });
      }
      return Response.json({
        data: { deleteProjectV2Field: { projectV2Field: { __typename: "ProjectV2Field" } } },
      });
    });
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.projects.delete({ projectId: "PROJECT_NODE" })).resolves.toBe(true);
    await expect(github.projects.deleteField({ fieldId: "FIELD_NODE" })).resolves.toBe(true);
    expect(github.operations.get("github_project_delete")?.access).toBe("destructive");
    expect(github.operations.get("github_project_delete_field")?.access).toBe("destructive");
    expect(github.operations.get("github_project_delete_item")?.access).toBe("destructive");
  });

  it("preserves GraphQL mutation errors with partial data", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: { updateProjectV2: { projectV2: null } },
        errors: [{
          message: "Project title is not valid",
          path: ["updateProjectV2"],
        }],
      }),
    );
    const github = createGitHubClient({ ...options, fetch });

    const error = await github.projects.update({
      projectId: "PROJECT_NODE",
      title: "",
    }).catch(value => value);

    expect(error).toBeInstanceOf(GitHubProjectGraphQLError);
    expect(error.errors).toMatchObject([{
      message: "Project title is not valid",
      path: ["updateProjectV2"],
    }]);
    expect(error.data).toMatchObject({
      updateProjectV2: { projectV2: null },
    });
  });

  it("preserves GraphQL partial errors in paginated project results", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({
        data: {
          organization: {
            projectsV2: {
              nodes: [project],
              pageInfo: { endCursor: null, hasNextPage: false },
            },
          },
        },
        errors: [{ message: "Some project fields were unavailable" }],
      }),
    );
    const github = createGitHubClient({ ...options, fetch });

    const result = await github.projects.list({ owner: "octo-org" });

    expect(result.items).toHaveLength(1);
    expect(result.errors).toMatchObject([
      { message: "Some project fields were unavailable" },
    ]);
  });

  it("validates operation inputs before making GraphQL requests", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const github = createGitHubClient({ ...options, fetch });

    await expect(github.projects.get({
      owner: "octo-org",
      number: 0,
    })).rejects.toBeInstanceOf(GitHubOperationInputError);
    await expect(github.projects.addItem({
      projectId: "PROJECT_NODE",
      contentId: "ISSUE_NODE",
      extra: true,
    } as never)).rejects.toBeInstanceOf(GitHubOperationInputError);
    await expect(github.operations.invoke("github_project_create_field", {
      projectId: "PROJECT_NODE",
      name: "Areas",
      dataType: "MULTI_SELECT",
      multiSelectOptions: [],
    })).rejects.toBeInstanceOf(GitHubOperationInputError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("propagates AbortSignal and rejects a request cancelled before it starts", async () => {
    const seenSignals: AbortSignal[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      if (init?.signal instanceof AbortSignal) seenSignals.push(init.signal);
      return Response.json({
        data: {
          organization: {
            projectsV2: {
              nodes: [],
              pageInfo: { endCursor: null, hasNextPage: false },
            },
          },
        },
      });
    });
    const github = createGitHubClient({ ...options, fetch });
    const controller = new AbortController();

    await github.projects.list({ owner: "octo-org" }, controller.signal);
    expect(seenSignals).toHaveLength(1);
    controller.abort();
    expect(seenSignals[0]?.aborted).toBe(true);

    const alreadyAborted = new AbortController();
    alreadyAborted.abort();
    await expect(github.projects.list(
      { owner: "octo-org" },
      alreadyAborted.signal,
    )).rejects.toBeInstanceOf(GitHubAbortError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("registers exactly 23 typed project operations with accurate access metadata", () => {
    const github = createGitHubClient(options);
    const operations = github.operations
      .list()
      .filter(operation => operation.domain === "project");

    expect(operations.map(operation => operation.name)).toEqual([
      "github_project_list",
      "github_project_get",
      "github_project_create",
      "github_project_copy",
      "github_project_update",
      "github_project_close",
      "github_project_delete",
      "github_project_list_fields",
      "github_project_create_field",
      "github_project_update_field",
      "github_project_delete_field",
      "github_project_list_items",
      "github_project_add_item",
      "github_project_update_item_field",
      "github_project_update_item_position",
      "github_project_archive_item",
      "github_project_unarchive_item",
      "github_project_delete_item",
      "github_project_create_draft_issue",
      "github_project_link_repository",
      "github_project_unlink_repository",
      "github_project_mark_as_template",
      "github_project_unmark_as_template",
    ]);
    expect(operations.every(operation => operation.description.length > 0)).toBe(true);
    expect(operations.filter(operation => operation.access === "destructive").map(operation => operation.name))
      .toEqual([
        "github_project_delete",
        "github_project_delete_field",
        "github_project_delete_item",
      ]);
  });
});
