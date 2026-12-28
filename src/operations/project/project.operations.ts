import { GitHubGraphQLExecutionError } from "../../client/github-errors.ts";
import type { GitHubGraphQLPageInfo } from "../../client/github-api-types.ts";
import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubApiRecord,
  GitHubProjectV2,
  GitHubProjectV2Field,
  GitHubProjectV2Item,
} from "../github-domain-types.ts";

type ProjectOwnerInput = { readonly owner: string };
type ProjectIdentity = { readonly projectId: string };
type ProjectNumberInput = ProjectOwnerInput & { readonly number: number };
type ProjectCreateInput = ProjectOwnerInput & { readonly title: string; readonly shortDescription?: string };
type ProjectUpdateInput = ProjectIdentity & {
  readonly title?: string;
  readonly shortDescription?: string;
  readonly public?: boolean;
  readonly closed?: boolean;
};
type ProjectItemIdentity = ProjectIdentity & { readonly itemId: string };
type ProjectItemAddInput = ProjectIdentity & { readonly contentId: string };
type ProjectFieldValueInput = ProjectItemIdentity & {
  readonly fieldId: string;
  readonly value: {
    readonly text?: string;
    readonly number?: number;
    readonly date?: string;
    readonly singleSelectOptionId?: string;
    readonly iterationId?: string;
  };
};
type ProjectDraftIssueInput = ProjectIdentity & {
  readonly title: string;
  readonly body: string;
};
type ProjectFieldIdentity = { readonly fieldId: string };
type ProjectFieldOption = {
  readonly name: string;
  readonly description: string;
  readonly color: "GRAY" | "BLUE" | "GREEN" | "YELLOW" | "ORANGE" | "RED" | "PINK" | "PURPLE";
};
type ProjectFieldCreateInput = ProjectIdentity & {
  readonly name: string;
  readonly dataType: "TEXT" | "NUMBER" | "DATE" | "SINGLE_SELECT";
  readonly singleSelectOptions?: readonly ProjectFieldOption[];
};
type ProjectRepositoryInput = ProjectIdentity & {
  readonly repositoryId: string;
};
type ProjectItemPositionInput = ProjectItemIdentity & {
  readonly afterId?: string;
};
type ProjectCopyInput = {
  readonly projectId: string;
  readonly ownerId: string;
  readonly title: string;
  readonly includeDraftIssues?: boolean;
};
type ProjectFieldUpdateInput = {
  readonly fieldId: string;
  readonly name?: string;
  readonly singleSelectOptions?: readonly ProjectFieldOption[];
};


type ProjectConnection<T> = {
  readonly nodes: readonly T[];
  readonly pageInfo: GitHubGraphQLPageInfo;
};

type ProjectListResponse = {
  readonly organization: {
    readonly projectsV2: ProjectConnection<GitHubProjectV2>;
  } | null;
};

type ProjectFieldsResponse = {
  readonly node: {
    readonly fields: ProjectConnection<GitHubProjectV2Field>;
  } | null;
};

type ProjectItemsResponse = {
  readonly node: {
    readonly items: ProjectConnection<GitHubProjectV2Item>;
  } | null;
};

export interface GitHubProjectsApi {
  list(input: ProjectOwnerInput, signal?: AbortSignal): Promise<readonly GitHubProjectV2[]>;
  get(input: ProjectNumberInput, signal?: AbortSignal): Promise<GitHubProjectV2>;
  create(input: ProjectCreateInput, signal?: AbortSignal): Promise<GitHubProjectV2>;
  update(input: ProjectUpdateInput, signal?: AbortSignal): Promise<GitHubProjectV2>;
  delete(input: ProjectIdentity, signal?: AbortSignal): Promise<boolean>;
  listFields(input: ProjectIdentity, signal?: AbortSignal): Promise<readonly GitHubProjectV2Field[]>;
  listItems(input: ProjectIdentity, signal?: AbortSignal): Promise<readonly GitHubProjectV2Item[]>;
  addItem(input: ProjectItemAddInput, signal?: AbortSignal): Promise<string>;
  deleteItem(input: ProjectItemIdentity, signal?: AbortSignal): Promise<boolean>;
  archiveItem(input: ProjectItemIdentity, signal?: AbortSignal): Promise<boolean>;
  updateItemField(input: ProjectFieldValueInput, signal?: AbortSignal): Promise<boolean>;
  createDraftIssue(input: ProjectDraftIssueInput, signal?: AbortSignal): Promise<string>;
  unarchiveItem(input: ProjectItemIdentity, signal?: AbortSignal): Promise<boolean>;
  updateItemPosition(input: ProjectItemPositionInput, signal?: AbortSignal): Promise<boolean>;
  createField(input: ProjectFieldCreateInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
  deleteField(input: ProjectFieldIdentity, signal?: AbortSignal): Promise<boolean>;
  linkToRepository(input: ProjectRepositoryInput, signal?: AbortSignal): Promise<boolean>;
  unlinkFromRepository(input: ProjectRepositoryInput, signal?: AbortSignal): Promise<boolean>;
  copy(input: ProjectCopyInput, signal?: AbortSignal): Promise<GitHubProjectV2>;
  markAsTemplate(input: ProjectIdentity, signal?: AbortSignal): Promise<boolean>;
  unmarkAsTemplate(input: ProjectIdentity, signal?: AbortSignal): Promise<boolean>;
  updateField(input: ProjectFieldUpdateInput, signal?: AbortSignal): Promise<GitHubApiRecord>;
}

const projectOperations = [
  {
    name: "github_project_list",
    domain: "project",
    action: "list",
    description: "List Projects V2 for an organization with cursor pagination.",
    access: "read",
    inputSchema: objectInput(
      { owner: stringProperty("Organization login.") },
      ["owner"],
    ),
    execute: async (
      input: ProjectOwnerInput,
      { github, signal },
    ): Promise<readonly GitHubProjectV2[]> => {
      const result = await github.graphql.paginate<ProjectListResponse, GitHubProjectV2>(
        {
          query: "query OrganizationProjects($owner: String!, $after: String) { organization(login: $owner) { projectsV2(first: 100, after: $after) { nodes { id number title shortDescription url closed public } pageInfo { endCursor hasNextPage } } } }",
          operationName: "OrganizationProjects",
          variables: { owner: input.owner, after: null },
          signal,
        },
        {
          maxPages: 10,
          maxItems: 1_000,
          getItems: data => {
            if (data.organization === null) throw new Error("Organization was not found");
            return data.organization.projectsV2.nodes;
          },
          getPageInfo: data => {
            if (data.organization === null) throw new Error("Organization was not found");
            return data.organization.projectsV2.pageInfo;
          },
          withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
        },
      );
      return result.items;
    },
  },
  {
    name: "github_project_get",
    domain: "project",
    action: "get",
    description: "Get an organization Projects V2 project by its project number.",
    access: "read",
    inputSchema: objectInput(
      {
        owner: stringProperty("Organization login."),
        number: integerProperty("Project number."),
      },
      ["owner", "number"],
    ),
    execute: async (
      input: ProjectNumberInput,
      { github, signal },
    ): Promise<GitHubProjectV2> => {
      const response = await github.graphql.request<{
        readonly organization?: { readonly projectV2?: GitHubProjectV2 | null } | null;
      }>({
        query: "query OrganizationProject($owner: String!, $number: Int!) { organization(login: $owner) { projectV2(number: $number) { id number title shortDescription url closed public } } }",
        operationName: "OrganizationProject",
        variables: { owner: input.owner, number: input.number },
        signal,
      });
      if (response.errors.length > 0 || response.data?.organization?.projectV2 == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "Project was not found" }],
        );
      }
      return response.data.organization.projectV2;
    },
  },
  {
    name: "github_project_create",
    domain: "project",
    action: "create",
    description: "Create a Projects V2 project in an organization.",
    access: "write",
    inputSchema: objectInput(
      {
        owner: stringProperty("Organization login."),
        title: stringProperty("Project title."),
        shortDescription: stringProperty("Short project description.", 0),
      },
      ["owner", "title"],
    ),
    execute: async (
      input: ProjectCreateInput,
      { github, signal },
    ): Promise<GitHubProjectV2> => {
      const owner = await github.graphql.request<{
        readonly organization?: { readonly id?: string } | null;
      }>({
        query: "query OrganizationNodeId($owner: String!) { organization(login: $owner) { id } }",
        operationName: "OrganizationNodeId",
        variables: { owner: input.owner },
        signal,
      });
      if (owner.errors.length > 0 || !owner.data?.organization?.id) {
        throw new GitHubGraphQLExecutionError(
          owner.data,
          owner.errors.length > 0 ? owner.errors : [{ message: "Organization was not found" }],
        );
      }
      const response = await github.graphql.request<{
        readonly createProjectV2?: { readonly projectV2?: GitHubProjectV2 | null } | null;
      }>({
        query: "mutation CreateProjectV2($ownerId: ID!, $title: String!, $shortDescription: String) { createProjectV2(input: { ownerId: $ownerId, title: $title, shortDescription: $shortDescription }) { projectV2 { id number title shortDescription url closed public } } }",
        operationName: "CreateProjectV2",
        variables: {
          ownerId: owner.data.organization.id,
          title: input.title,
          ...(input.shortDescription === undefined ? {} : { shortDescription: input.shortDescription }),
        },
        signal,
      });
      if (response.errors.length > 0 || response.data?.createProjectV2?.projectV2 == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not return the created project" }],
        );
      }
      return response.data.createProjectV2.projectV2;
    },
  },
  {
    name: "github_project_update",
    domain: "project",
    action: "update",
    description: "Update project title, description, visibility, or closed state.",
    access: "write",
    inputSchema: objectInput(
      {
        projectId: stringProperty("Project GraphQL node ID."),
        title: stringProperty("Replacement title."),
        shortDescription: stringProperty("Replacement short description.", 0),
        public: { type: "boolean" },
        closed: { type: "boolean" },
      },
      ["projectId"],
    ),
    execute: async (
      input: ProjectUpdateInput,
      { github, signal },
    ): Promise<GitHubProjectV2> => {
      const fields: Record<string, unknown> = {};
      for (const key of ["title", "shortDescription", "public", "closed"] as const) {
        const value = input[key];
        if (value !== undefined) fields[key] = value;
      }
      if (Object.keys(fields).length === 0) throw new Error("At least one project field must be provided");
      const response = await github.graphql.request<{
        readonly updateProjectV2?: { readonly projectV2?: GitHubProjectV2 | null } | null;
      }>({
        query: "mutation UpdateProjectV2($projectId: ID!, $title: String, $shortDescription: String, $public: Boolean, $closed: Boolean) { updateProjectV2(input: { projectId: $projectId, title: $title, shortDescription: $shortDescription, public: $public, closed: $closed }) { projectV2 { id number title shortDescription url closed public } } }",
        operationName: "UpdateProjectV2",
        variables: { projectId: input.projectId, ...fields },
        signal,
      });
      if (response.errors.length > 0 || response.data?.updateProjectV2?.projectV2 == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not return the updated project" }],
        );
      }
      return response.data.updateProjectV2.projectV2;
    },
  },
  {
    name: "github_project_delete",
    domain: "project",
    action: "delete",
    description: "Permanently delete a Projects V2 project.",
    access: "destructive",
    inputSchema: objectInput(
      { projectId: stringProperty("Project GraphQL node ID.") },
      ["projectId"],
    ),
    execute: async (
      input: ProjectIdentity,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly deleteProjectV2?: { readonly projectV2?: { readonly id: string } | null } | null;
      }>({
        query: "mutation DeleteProjectV2($projectId: ID!) { deleteProjectV2(input: { projectId: $projectId }) { projectV2 { id } } }",
        operationName: "DeleteProjectV2",
        variables: { projectId: input.projectId },
        signal,
      });
      if (response.errors.length > 0 || response.data?.deleteProjectV2?.projectV2 == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not confirm project deletion" }],
        );
      }
      return true;
    },
  },
  {
    name: "github_project_list_fields",
    domain: "project",
    action: "list-fields",
    description: "List fields configured on a Projects V2 project.",
    access: "read",
    inputSchema: objectInput(
      { projectId: stringProperty("Project GraphQL node ID.") },
      ["projectId"],
    ),
    execute: async (
      input: ProjectIdentity,
      { github, signal },
    ): Promise<readonly GitHubProjectV2Field[]> => {
      const result = await github.graphql.paginate<ProjectFieldsResponse, GitHubProjectV2Field>(
        {
          query: "query ProjectFields($projectId: ID!, $after: String) { node(id: $projectId) { ... on ProjectV2 { fields(first: 100, after: $after) { nodes { ... on ProjectV2Field { id name dataType } ... on ProjectV2SingleSelectField { id name } ... on ProjectV2IterationField { id name } } pageInfo { endCursor hasNextPage } } } } }",
          operationName: "ProjectFields",
          variables: { projectId: input.projectId, after: null },
          signal,
        },
        {
          maxPages: 10,
          maxItems: 1_000,
          getItems: data => {
            if (data.node === null) throw new Error("Project was not found");
            return data.node.fields.nodes;
          },
          getPageInfo: data => {
            if (data.node === null) throw new Error("Project was not found");
            return data.node.fields.pageInfo;
          },
          withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
        },
      );
      return result.items;
    },
  },
  {
    name: "github_project_list_items",
    domain: "project",
    action: "list-items",
    description: "List issues, pull requests, and draft issues included in a Projects V2 project.",
    access: "read",
    inputSchema: objectInput(
      { projectId: stringProperty("Project GraphQL node ID.") },
      ["projectId"],
    ),
    execute: async (
      input: ProjectIdentity,
      { github, signal },
    ): Promise<readonly GitHubProjectV2Item[]> => {
      const result = await github.graphql.paginate<ProjectItemsResponse, GitHubProjectV2Item>(
        {
          query: "query ProjectItems($projectId: ID!, $after: String) { node(id: $projectId) { ... on ProjectV2 { items(first: 100, after: $after) { nodes { id type content { __typename ... on Issue { id number title url } ... on PullRequest { id number title url } ... on DraftIssue { id title body } } } pageInfo { endCursor hasNextPage } } } } }",
          operationName: "ProjectItems",
          variables: { projectId: input.projectId, after: null },
          signal,
        },
        {
          maxPages: 10,
          maxItems: 1_000,
          getItems: data => {
            if (data.node === null) throw new Error("Project was not found");
            return data.node.items.nodes;
          },
          getPageInfo: data => {
            if (data.node === null) throw new Error("Project was not found");
            return data.node.items.pageInfo;
          },
          withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
        },
      );
      return result.items;
    },
  },
  {
    name: "github_project_add_item",
    domain: "project",
    action: "add-item",
    description: "Add an issue or pull request to a Projects V2 project by content node ID.",
    access: "write",
    inputSchema: objectInput(
      {
        projectId: stringProperty("Project GraphQL node ID."),
        contentId: stringProperty("Issue or pull request node ID."),
      },
      ["projectId", "contentId"],
    ),
    execute: async (
      input: ProjectItemAddInput,
      { github, signal },
    ): Promise<string> => {
      const response = await github.graphql.request<{
        readonly addProjectV2ItemById?: { readonly item?: { readonly id: string } | null } | null;
      }>({
        query: "mutation AddProjectV2Item($projectId: ID!, $contentId: ID!) { addProjectV2ItemById(input: { projectId: $projectId, contentId: $contentId }) { item { id } } }",
        operationName: "AddProjectV2Item",
        variables: { projectId: input.projectId, contentId: input.contentId },
        signal,
      });
      if (response.errors.length > 0 || !response.data?.addProjectV2ItemById?.item?.id) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not return the new project item" }],
        );
      }
      return response.data.addProjectV2ItemById.item.id;
    },
  },
  {
    name: "github_project_delete_item",
    domain: "project",
    action: "delete-item",
    description: "Remove an item from a Projects V2 project.",
    access: "destructive",
    inputSchema: objectInput(
      {
        projectId: stringProperty("Project GraphQL node ID."),
        itemId: stringProperty("Project item node ID."),
      },
      ["projectId", "itemId"],
    ),
    execute: async (
      input: ProjectItemIdentity,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly deleteProjectV2Item?: { readonly deletedItemId?: string | null } | null;
      }>({
        query: "mutation DeleteProjectV2Item($projectId: ID!, $itemId: ID!) { deleteProjectV2Item(input: { projectId: $projectId, itemId: $itemId }) { deletedItemId } }",
        operationName: "DeleteProjectV2Item",
        variables: { projectId: input.projectId, itemId: input.itemId },
        signal,
      });
      if (response.errors.length > 0 || !response.data?.deleteProjectV2Item?.deletedItemId) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not confirm project item deletion" }],
        );
      }
      return true;
    },
  },
  {
    name: "github_project_archive_item",
    domain: "project",
    action: "archive-item",
    description: "Archive an item in a Projects V2 project.",
    access: "write",
    inputSchema: objectInput(
      {
        projectId: stringProperty("Project GraphQL node ID."),
        itemId: stringProperty("Project item node ID."),
      },
      ["projectId", "itemId"],
    ),
    execute: async (
      input: ProjectItemIdentity,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly archiveProjectV2Item?: { readonly item?: { readonly id: string } | null } | null;
      }>({
        query: "mutation ArchiveProjectV2Item($projectId: ID!, $itemId: ID!) { archiveProjectV2Item(input: { projectId: $projectId, itemId: $itemId }) { item { id } } }",
        operationName: "ArchiveProjectV2Item",
        variables: { projectId: input.projectId, itemId: input.itemId },
        signal,
      });
      if (response.errors.length > 0 || !response.data?.archiveProjectV2Item?.item?.id) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not confirm item archive" }],
        );
      }
      return true;
    },
  },
  {
    name: "github_project_update_item_field",
    domain: "project",
    action: "update-item-field",
    description: "Set a Projects V2 item field value.",
    access: "write",
    inputSchema: objectInput(
      {
        projectId: stringProperty("Project GraphQL node ID."),
        itemId: stringProperty("Project item node ID."),
        fieldId: stringProperty("Project field node ID."),
        value: { type: "object", description: "Exactly one supported field value: text, number, date, singleSelectOptionId, or iterationId." },
      },
      ["projectId", "itemId", "fieldId", "value"],
    ),
    execute: async (
      input: ProjectFieldValueInput,
      { github, signal },
    ): Promise<boolean> => {
      const valueKeys = Object.keys(input.value);
      if (valueKeys.length !== 1) {
        throw new Error("Project field value must contain exactly one value property");
      }
      const response = await github.graphql.request<{
        readonly updateProjectV2ItemFieldValue?: { readonly projectV2Item?: { readonly id: string } | null } | null;
      }>({
        query: "mutation UpdateProjectV2ItemFieldValue($projectId: ID!, $itemId: ID!, $fieldId: ID!, $value: ProjectV2FieldValue!) { updateProjectV2ItemFieldValue(input: { projectId: $projectId, itemId: $itemId, fieldId: $fieldId, value: $value }) { projectV2Item { id } } }",
        operationName: "UpdateProjectV2ItemFieldValue",
        variables: {
          projectId: input.projectId,
          itemId: input.itemId,
          fieldId: input.fieldId,
          value: input.value,
        },
        signal,
      });
      if (response.errors.length > 0 || !response.data?.updateProjectV2ItemFieldValue?.projectV2Item?.id) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not confirm the project field update" }],
        );
      }
      return true;
    },
  },
  {
    name: "github_project_create_draft_issue",
    domain: "project",
    action: "create-draft-issue",
    description: "Create a draft issue directly inside a Projects V2 project.",
    access: "write",
    inputSchema: objectInput(
      {
        projectId: stringProperty("Project GraphQL node ID."),
        title: stringProperty("Draft issue title."),
        body: stringProperty("Draft issue Markdown body.", 0),
      },
      ["projectId", "title"],
    ),
    execute: async (
      input: ProjectDraftIssueInput,
      { github, signal },
    ): Promise<string> => {
      const response = await github.graphql.request<{
        readonly addProjectV2DraftIssue?: { readonly projectItem?: { readonly id: string } | null } | null;
      }>({
        query: "mutation AddProjectV2DraftIssue($projectId: ID!, $title: String!, $body: String) { addProjectV2DraftIssue(input: { projectId: $projectId, title: $title, body: $body }) { projectItem { id } } }",
        operationName: "AddProjectV2DraftIssue",
        variables: {
          projectId: input.projectId,
          title: input.title,
          ...(input.body === undefined ? {} : { body: input.body }),
        },
        signal,
      });
      if (response.errors.length > 0 || !response.data?.addProjectV2DraftIssue?.projectItem?.id) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not return the created draft issue item" }],
        );
      }
      return response.data.addProjectV2DraftIssue.projectItem.id;
    },
  },
  {
    name: "github_project_unarchive_item",
    domain: "project",
    action: "unarchive-item",
    description: "Unarchive an item in a Projects V2 project.",
    access: "write",
    inputSchema: objectInput(
      {
        projectId: stringProperty("Project GraphQL node ID."),
        itemId: stringProperty("Project item node ID."),
      },
      ["projectId", "itemId"],
    ),
    execute: async (
      input: ProjectItemIdentity,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly unarchiveProjectV2Item?: { readonly item?: { readonly id: string } | null } | null;
      }>({
        query: "mutation UnarchiveProjectV2Item($projectId: ID!, $itemId: ID!) { unarchiveProjectV2Item(input: { projectId: $projectId, itemId: $itemId }) { item { id } } }",
        operationName: "UnarchiveProjectV2Item",
        variables: { projectId: input.projectId, itemId: input.itemId },
        signal,
      });
      if (response.errors.length > 0 || !response.data?.unarchiveProjectV2Item?.item?.id) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not confirm item unarchive" }],
        );
      }
      return true;
    },
  },
  {
    name: "github_project_update_item_position",
    domain: "project",
    action: "update-item-position",
    description: "Move a Projects V2 item after another item, or to the top when afterId is omitted.",
    access: "write",
    inputSchema: objectInput(
      {
        projectId: stringProperty("Project GraphQL node ID."),
        itemId: stringProperty("Project item node ID."),
        afterId: stringProperty("Optional item ID to move this item after; omit to move it to the top."),
      },
      ["projectId", "itemId"],
    ),
    execute: async (
      input: ProjectItemPositionInput,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly updateProjectV2ItemPosition?: { readonly items?: { readonly nodes: readonly { readonly id: string }[] } | null } | null;
      }>({
        query: "mutation UpdateProjectV2ItemPosition($projectId: ID!, $itemId: ID!, $afterId: ID) { updateProjectV2ItemPosition(input: { projectId: $projectId, itemId: $itemId, afterId: $afterId }) { items { nodes { id } } } }",
        operationName: "UpdateProjectV2ItemPosition",
        variables: {
          projectId: input.projectId,
          itemId: input.itemId,
          afterId: input.afterId ?? null,
        },
        signal,
      });
      if (response.errors.length > 0 || response.data?.updateProjectV2ItemPosition?.items == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not confirm project item repositioning" }],
        );
      }
      return true;
    },
  },
  {
    name: "github_project_create_field",
    domain: "project",
    action: "create-field",
    description: "Create a custom Projects V2 field, optionally with single-select options.",
    access: "write",
    inputSchema: objectInput(
      {
        projectId: stringProperty("Project GraphQL node ID."),
        name: stringProperty("Field name."),
        dataType: { type: "string", enum: ["TEXT", "NUMBER", "DATE", "SINGLE_SELECT"] },
        singleSelectOptions: {
          type: "array",
          description: "Required for SINGLE_SELECT fields; each option needs a name, description, and color.",
          items: {
            type: "object",
            properties: {
              name: stringProperty("Option name."),
              description: stringProperty("Option description."),
              color: { type: "string", enum: ["GRAY", "BLUE", "GREEN", "YELLOW", "ORANGE", "RED", "PINK", "PURPLE"] },
            },
            required: ["name", "description", "color"],
            additionalProperties: false,
          },
        },
      },
      ["projectId", "name", "dataType"],
    ),
    execute: async (
      input: ProjectFieldCreateInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      if (input.dataType === "SINGLE_SELECT" && (input.singleSelectOptions?.length ?? 0) === 0) {
        throw new Error("SINGLE_SELECT project fields require at least one option");
      }
      if (input.dataType !== "SINGLE_SELECT" && input.singleSelectOptions !== undefined) {
        throw new Error("singleSelectOptions can only be used with SINGLE_SELECT project fields");
      }
      const response = await github.graphql.request<{
        readonly createProjectV2Field?: { readonly projectV2Field?: GitHubApiRecord | null } | null;
      }>({
        query: `mutation CreateProjectV2Field(
          $projectId: ID!,
          $name: String!,
          $dataType: ProjectV2CustomFieldType!,
          $singleSelectOptions: [ProjectV2SingleSelectFieldOptionInput!]
        ) {
          createProjectV2Field(input: {
            projectId: $projectId,
            name: $name,
            dataType: $dataType,
            singleSelectOptions: $singleSelectOptions
          }) {
            projectV2Field {
              ... on ProjectV2Field { id name dataType }
              ... on ProjectV2SingleSelectField { id name dataType options { id name color description } }
            }
          }
        }`,
        operationName: "CreateProjectV2Field",
        variables: {
          projectId: input.projectId,
          name: input.name,
          dataType: input.dataType,
          singleSelectOptions: input.singleSelectOptions ?? null,
        },
        signal,
      });
      const field = response.data?.createProjectV2Field?.projectV2Field;
      if (response.errors.length > 0 || field == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not return the created project field" }],
        );
      }
      return field;
    },
  },
  {
    name: "github_project_delete_field",
    domain: "project",
    action: "delete-field",
    description: "Delete a custom field from a Projects V2 project.",
    access: "destructive",
    inputSchema: objectInput(
      { fieldId: stringProperty("Project field GraphQL node ID.") },
      ["fieldId"],
    ),
    execute: async (
      input: ProjectFieldIdentity,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly deleteProjectV2Field?: { readonly projectV2Field?: { readonly id: string } | null } | null;
      }>({
        query: "mutation DeleteProjectV2Field($fieldId: ID!) { deleteProjectV2Field(input: { fieldId: $fieldId }) { projectV2Field { id } } }",
        operationName: "DeleteProjectV2Field",
        variables: { fieldId: input.fieldId },
        signal,
      });
      if (response.errors.length > 0 || !response.data?.deleteProjectV2Field?.projectV2Field?.id) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not confirm project field deletion" }],
        );
      }
      return true;
    },
  },
  {
    name: "github_project_link_repository",
    domain: "project",
    action: "link-repository",
    description: "Link a repository to a Projects V2 project.",
    access: "write",
    inputSchema: objectInput(
      {
        projectId: stringProperty("Project GraphQL node ID."),
        repositoryId: stringProperty("Repository GraphQL node ID."),
      },
      ["projectId", "repositoryId"],
    ),
    execute: async (
      input: ProjectRepositoryInput,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly linkProjectV2ToRepository?: { readonly repository?: { readonly id: string } | null } | null;
      }>({
        query: "mutation LinkProjectV2ToRepository($projectId: ID!, $repositoryId: ID!) { linkProjectV2ToRepository(input: { projectId: $projectId, repositoryId: $repositoryId }) { repository { id } } }",
        operationName: "LinkProjectV2ToRepository",
        variables: { projectId: input.projectId, repositoryId: input.repositoryId },
        signal,
      });
      if (response.errors.length > 0 || !response.data?.linkProjectV2ToRepository?.repository?.id) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not confirm repository link" }],
        );
      }
      return true;
    },
  },
  {
    name: "github_project_unlink_repository",
    domain: "project",
    action: "unlink-repository",
    description: "Unlink a repository from a Projects V2 project.",
    access: "write",
    inputSchema: objectInput(
      {
        projectId: stringProperty("Project GraphQL node ID."),
        repositoryId: stringProperty("Repository GraphQL node ID."),
      },
      ["projectId", "repositoryId"],
    ),
    execute: async (
      input: ProjectRepositoryInput,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly unlinkProjectV2FromRepository?: { readonly repository?: { readonly id: string } | null } | null;
      }>({
        query: "mutation UnlinkProjectV2FromRepository($projectId: ID!, $repositoryId: ID!) { unlinkProjectV2FromRepository(input: { projectId: $projectId, repositoryId: $repositoryId }) { repository { id } } }",
        operationName: "UnlinkProjectV2FromRepository",
        variables: { projectId: input.projectId, repositoryId: input.repositoryId },
        signal,
      });
      if (response.errors.length > 0 || !response.data?.unlinkProjectV2FromRepository?.repository?.id) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not confirm repository unlink" }],
        );
      }
      return true;
    },
  },
  {
    name: "github_project_copy",
    domain: "project",
    action: "copy",
    description: "Copy a Projects V2 project to an organization or user owner.",
    access: "write",
    inputSchema: objectInput(
      {
        projectId: stringProperty("Source project GraphQL node ID."),
        ownerId: stringProperty("GraphQL node ID of the new project owner."),
        title: stringProperty("Title for the copied project."),
        includeDraftIssues: { type: "boolean", description: "Include draft issue items in the copied project." },
      },
      ["projectId", "ownerId", "title"],
    ),
    execute: async (
      input: ProjectCopyInput,
      { github, signal },
    ): Promise<GitHubProjectV2> => {
      const response = await github.graphql.request<{
        readonly copyProjectV2?: { readonly projectV2?: GitHubProjectV2 | null } | null;
      }>({
        query: `mutation CopyProjectV2(
          $projectId: ID!,
          $ownerId: ID!,
          $title: String!,
          $includeDraftIssues: Boolean
        ) {
          copyProjectV2(input: {
            projectId: $projectId,
            ownerId: $ownerId,
            title: $title,
            includeDraftIssues: $includeDraftIssues
          }) {
            projectV2 { id number title shortDescription url closed public }
          }
        }`,
        operationName: "CopyProjectV2",
        variables: {
          projectId: input.projectId,
          ownerId: input.ownerId,
          title: input.title,
          includeDraftIssues: input.includeDraftIssues ?? null,
        },
        signal,
      });
      const project = response.data?.copyProjectV2?.projectV2;
      if (response.errors.length > 0 || project == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not return the copied project" }],
        );
      }
      return project;
    },
  },
  {
    name: "github_project_mark_as_template",
    domain: "project",
    action: "mark-as-template",
    description: "Mark an organization-owned Projects V2 project as a template.",
    access: "write",
    inputSchema: objectInput(
      { projectId: stringProperty("Project GraphQL node ID.") },
      ["projectId"],
    ),
    execute: async (
      input: ProjectIdentity,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly markProjectV2AsTemplate?: { readonly projectV2?: { readonly id: string } | null } | null;
      }>({
        query: "mutation MarkProjectV2AsTemplate($projectId: ID!) { markProjectV2AsTemplate(input: { projectId: $projectId }) { projectV2 { id } } }",
        operationName: "MarkProjectV2AsTemplate",
        variables: { projectId: input.projectId },
        signal,
      });
      if (response.errors.length > 0 || !response.data?.markProjectV2AsTemplate?.projectV2?.id) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not confirm project template state" }],
        );
      }
      return true;
    },
  },
  {
    name: "github_project_unmark_as_template",
    domain: "project",
    action: "unmark-as-template",
    description: "Remove template status from a Projects V2 project.",
    access: "write",
    inputSchema: objectInput(
      { projectId: stringProperty("Project GraphQL node ID.") },
      ["projectId"],
    ),
    execute: async (
      input: ProjectIdentity,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly unmarkProjectV2AsTemplate?: { readonly projectV2?: { readonly id: string } | null } | null;
      }>({
        query: "mutation UnmarkProjectV2AsTemplate($projectId: ID!) { unmarkProjectV2AsTemplate(input: { projectId: $projectId }) { projectV2 { id } } }",
        operationName: "UnmarkProjectV2AsTemplate",
        variables: { projectId: input.projectId },
        signal,
      });
      if (response.errors.length > 0 || !response.data?.unmarkProjectV2AsTemplate?.projectV2?.id) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not confirm project template removal" }],
        );
      }
      return true;
    },
  },
  {
    name: "github_project_update_field",
    domain: "project",
    action: "update-field",
    description: "Update a Projects V2 custom field name or its single-select options.",
    access: "write",
    inputSchema: objectInput(
      {
        fieldId: stringProperty("Project field GraphQL node ID."),
        name: stringProperty("Replacement field name."),
        singleSelectOptions: {
          type: "array",
          description: "Replacement single-select options; supplying this replaces the existing options.",
          items: {
            type: "object",
            properties: {
              name: stringProperty("Option name."),
              description: stringProperty("Option description."),
              color: { type: "string", enum: ["GRAY", "BLUE", "GREEN", "YELLOW", "ORANGE", "RED", "PINK", "PURPLE"] },
            },
            required: ["name", "description", "color"],
            additionalProperties: false,
          },
        },
      },
      ["fieldId"],
    ),
    execute: async (
      input: ProjectFieldUpdateInput,
      { github, signal },
    ): Promise<GitHubApiRecord> => {
      if (input.name === undefined && input.singleSelectOptions === undefined) {
        throw new Error("At least one project field property must be provided");
      }
      const response = await github.graphql.request<{
        readonly updateProjectV2Field?: { readonly projectV2Field?: GitHubApiRecord | null } | null;
      }>({
        query: `mutation UpdateProjectV2Field(
          $fieldId: ID!,
          $name: String,
          $singleSelectOptions: [ProjectV2SingleSelectFieldOptionInput!]
        ) {
          updateProjectV2Field(input: {
            fieldId: $fieldId,
            name: $name,
            singleSelectOptions: $singleSelectOptions
          }) {
            projectV2Field {
              ... on ProjectV2Field { id name dataType }
              ... on ProjectV2SingleSelectField { id name dataType options { id name color description } }
            }
          }
        }`,
        operationName: "UpdateProjectV2Field",
        variables: {
          fieldId: input.fieldId,
          name: input.name ?? null,
          singleSelectOptions: input.singleSelectOptions ?? null,
        },
        signal,
      });
      const field = response.data?.updateProjectV2Field?.projectV2Field;
      if (response.errors.length > 0 || field == null) {
        throw new GitHubGraphQLExecutionError(
          response.data,
          response.errors.length > 0 ? response.errors : [{ message: "GitHub did not return the updated project field" }],
        );
      }
      return field;
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerProjectOperations(
  registry: GitHubOperationRegistry,
): GitHubProjectsApi {
  registry.registerMany(projectOperations);
  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    list: (input, signal) =>
      invoke("github_project_list", input, signal),
    get: (input, signal) =>
      invoke("github_project_get", input, signal),
    create: (input, signal) =>
      invoke("github_project_create", input, signal),
    update: (input, signal) =>
      invoke("github_project_update", input, signal),
    delete: (input, signal) =>
      invoke("github_project_delete", input, signal),
    listFields: (input, signal) =>
      invoke("github_project_list_fields", input, signal),
    listItems: (input, signal) =>
      invoke("github_project_list_items", input, signal),
    addItem: (input, signal) =>
      invoke("github_project_add_item", input, signal),
    deleteItem: (input, signal) =>
      invoke("github_project_delete_item", input, signal),
    archiveItem: (input, signal) =>
      invoke("github_project_archive_item", input, signal),
    updateItemField: (input, signal) =>
      invoke("github_project_update_item_field", input, signal),
    createDraftIssue: (input, signal) =>
      invoke("github_project_create_draft_issue", input, signal),
    unarchiveItem: (input, signal) =>
      invoke("github_project_unarchive_item", input, signal),
    updateItemPosition: (input, signal) =>
      invoke("github_project_update_item_position", input, signal),
    createField: (input, signal) =>
      invoke("github_project_create_field", input, signal),
    deleteField: (input, signal) =>
      invoke("github_project_delete_field", input, signal),
    linkToRepository: (input, signal) =>
      invoke("github_project_link_repository", input, signal),
    unlinkFromRepository: (input, signal) =>
      invoke("github_project_unlink_repository", input, signal),
    copy: (input, signal) =>
      invoke("github_project_copy", input, signal),
    markAsTemplate: (input, signal) =>
      invoke("github_project_mark_as_template", input, signal),
    unmarkAsTemplate: (input, signal) =>
      invoke("github_project_unmark_as_template", input, signal),
    updateField: (input, signal) =>
      invoke("github_project_update_field", input, signal),
  };
}
