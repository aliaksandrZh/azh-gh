import type {
  GitHubGraphQLErrorDetail,
  GitHubGraphQLPageInfo,
  GitHubPaginationResult,
} from "../../client/github-api-types.ts";
import {
  GitHubConfigurationError,
} from "../../client/github-errors.ts";
import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  booleanProperty,
  integerProperty,
  objectInput,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubProjectCopyInput,
  GitHubProjectCreateInput,
  GitHubProjectDraftIssueCreateInput,
  GitHubProjectFieldCreateInput,
  GitHubProjectFieldIdentity,
  GitHubProjectFieldUpdateInput,
  GitHubProjectIdentity,
  GitHubProjectItemAddInput,
  GitHubProjectItemFieldUpdateInput,
  GitHubProjectItemIdentity,
  GitHubProjectItemPositionInput,
  GitHubProjectNodeIdentity,
  GitHubProjectOwnerInput,
  GitHubProjectRepositoryInput,
  GitHubProjectUpdateInput,
  GitHubProjectV2,
  GitHubProjectV2FieldConfiguration,
  GitHubProjectV2Item,
  GitHubProjectV2IterationFieldConfigurationInput,
  GitHubProjectV2SingleSelectFieldOptionInput,
  GitHubProjectV2Field,
  GitHubProjectV2SingleSelectField,
  GitHubProjectV2MultiSelectField,
  GitHubProjectV2IterationField,
  GitHubProjectV2Iteration,
  GitHubProjectOwnerType,
  GitHubProjectsPaginationResult,
} from "./project.types.ts";

export class GitHubProjectGraphQLError extends Error {
  readonly data: unknown;
  readonly errors: readonly GitHubGraphQLErrorDetail[];

  constructor(data: unknown, errors: readonly GitHubGraphQLErrorDetail[]) {
    super(
      errors.map(error => error.message).join("; ") ||
        "GitHub Projects GraphQL operation failed",
    );
    this.name = "GitHubProjectGraphQLError";
    this.data = data;
    this.errors = Object.freeze([...errors]);
  }
}

export interface GitHubProjectsApi {
  list(
    input: GitHubProjectOwnerInput,
    signal?: AbortSignal,
  ): Promise<GitHubProjectsPaginationResult<GitHubProjectV2>>;
  get(
    input: GitHubProjectIdentity,
    signal?: AbortSignal,
  ): Promise<GitHubProjectV2>;
  create(
    input: GitHubProjectCreateInput,
    signal?: AbortSignal,
  ): Promise<GitHubProjectV2>;
  copy(
    input: GitHubProjectCopyInput,
    signal?: AbortSignal,
  ): Promise<GitHubProjectV2>;
  update(
    input: GitHubProjectUpdateInput,
    signal?: AbortSignal,
  ): Promise<GitHubProjectV2>;
  close(
    input: GitHubProjectNodeIdentity,
    signal?: AbortSignal,
  ): Promise<boolean>;
  delete(
    input: GitHubProjectNodeIdentity,
    signal?: AbortSignal,
  ): Promise<boolean>;
  listFields(
    input: GitHubProjectNodeIdentity,
    signal?: AbortSignal,
  ): Promise<GitHubProjectsPaginationResult<GitHubProjectV2FieldConfiguration>>;
  createField(
    input: GitHubProjectFieldCreateInput,
    signal?: AbortSignal,
  ): Promise<GitHubProjectV2FieldConfiguration>;
  updateField(
    input: GitHubProjectFieldUpdateInput,
    signal?: AbortSignal,
  ): Promise<GitHubProjectV2FieldConfiguration>;
  deleteField(
    input: GitHubProjectFieldIdentity,
    signal?: AbortSignal,
  ): Promise<boolean>;
  listItems(
    input: GitHubProjectNodeIdentity,
    signal?: AbortSignal,
  ): Promise<GitHubProjectsPaginationResult<GitHubProjectV2Item>>;
  addItem(
    input: GitHubProjectItemAddInput,
    signal?: AbortSignal,
  ): Promise<GitHubProjectV2Item>;
  updateItemField(
    input: GitHubProjectItemFieldUpdateInput,
    signal?: AbortSignal,
  ): Promise<boolean>;
  updateItemPosition(
    input: GitHubProjectItemPositionInput,
    signal?: AbortSignal,
  ): Promise<boolean>;
  archiveItem(
    input: GitHubProjectItemIdentity,
    signal?: AbortSignal,
  ): Promise<boolean>;
  unarchiveItem(
    input: GitHubProjectItemIdentity,
    signal?: AbortSignal,
  ): Promise<boolean>;
  deleteItem(
    input: GitHubProjectItemIdentity,
    signal?: AbortSignal,
  ): Promise<boolean>;
  createDraftIssue(
    input: GitHubProjectDraftIssueCreateInput,
    signal?: AbortSignal,
  ): Promise<GitHubProjectV2Item>;
  linkToRepository(
    input: GitHubProjectRepositoryInput,
    signal?: AbortSignal,
  ): Promise<boolean>;
  unlinkFromRepository(
    input: GitHubProjectRepositoryInput,
    signal?: AbortSignal,
  ): Promise<boolean>;
  markAsTemplate(
    input: GitHubProjectNodeIdentity,
    signal?: AbortSignal,
  ): Promise<boolean>;
  unmarkAsTemplate(
    input: GitHubProjectNodeIdentity,
    signal?: AbortSignal,
  ): Promise<boolean>;
}

interface ProjectConnection<TItem> {
  readonly nodes: readonly TItem[];
  readonly pageInfo: GitHubGraphQLPageInfo;
}

interface ProjectOwnerListResponse {
  readonly organization?: {
    readonly projectsV2?: ProjectConnection<GitHubProjectV2> | null;
  } | null;
  readonly user?: {
    readonly projectsV2?: ProjectConnection<GitHubProjectV2> | null;
  } | null;
}

interface ProjectOwnerGetResponse {
  readonly organization?: {
    readonly projectV2?: GitHubProjectV2 | null;
  } | null;
  readonly user?: {
    readonly projectV2?: GitHubProjectV2 | null;
  } | null;
}

interface ProjectFieldsResponse {
  readonly node?: {
    readonly fields?: ProjectConnection<GitHubProjectV2FieldConfiguration> | null;
  } | null;
}

interface ProjectItemsResponse {
  readonly node?: {
    readonly items?: ProjectConnection<GitHubProjectV2Item> | null;
  } | null;
}

const PROJECT_FIELDS =
  "id number title shortDescription readme url closed public";
const PROJECT_FIELD_DETAILS = [
  "... on ProjectV2Field { __typename id name dataType }",
  "... on ProjectV2SingleSelectField { __typename id name options { id name description color } }",
  "... on ProjectV2MultiSelectField { __typename id name multiSelectOptions { id name description color } }",
  "... on ProjectV2IterationField { __typename id name configuration { startDate duration iterations { id title startDate duration } } }",
].join(" ");
const PROJECT_ITEM_CONTENT_FIELDS = [
  "... on Issue { id number title url }",
  "... on PullRequest { id number title url }",
  "... on DraftIssue { id title body }",
].join(" ");

const PROJECT_OWNER_TYPE_VALUES = ["organization", "user"] satisfies readonly GitHubProjectOwnerType[];
const PROJECT_FIELD_DATA_TYPES = [
  "TEXT",
  "NUMBER",
  "DATE",
  "SINGLE_SELECT",
  "MULTI_SELECT",
  "ITERATION",
] as const;
const PROJECT_FIELD_OPTION_COLORS = [
  "GRAY",
  "BLUE",
  "GREEN",
  "YELLOW",
  "ORANGE",
  "RED",
  "PINK",
  "PURPLE",
] as const;

const projectOptionSchema = objectInput(
  {
    id: stringProperty("Existing option ID to preserve its identity."),
    name: stringProperty("Option name."),
    description: stringProperty("Option description."),
    color: {
      type: "string",
      enum: PROJECT_FIELD_OPTION_COLORS,
      description: "Option display color.",
    },
  },
  ["name", "description", "color"],
);

const projectIterationSchema = objectInput(
  {
    id: stringProperty("Existing iteration ID to preserve its identity."),
    title: stringProperty("Iteration title."),
    startDate: stringProperty("Iteration start date in ISO 8601 date format."),
    duration: integerProperty("Iteration duration in days.", 1),
  },
  ["title", "startDate", "duration"],
);

const projectIterationConfigurationSchema = objectInput(
  {
    startDate: stringProperty("Start date for the first iteration."),
    duration: integerProperty("Duration of each iteration in days.", 1),
    iterations: {
      type: "array",
      description: "Zero or more explicit iterations in the schedule.",
      items: projectIterationSchema,
    },
  },
  ["startDate", "duration", "iterations"],
);

const projectOwnerSchema = objectInput(
  {
    owner: stringProperty("Organization login or GitHub username."),
    ownerType: {
      type: "string",
      description: "Project owner type; defaults to organization.",
      enum: PROJECT_OWNER_TYPE_VALUES,
    },
  },
  ["owner"],
);
const projectIdentitySchema = objectInput(
  {
    owner: stringProperty("Organization login or GitHub username."),
    ownerType: {
      type: "string",
      description: "Project owner type; defaults to organization.",
      enum: PROJECT_OWNER_TYPE_VALUES,
    },
    number: integerProperty("Project number.", 1),
  },
  ["owner", "number"],
);
const projectNodeSchema = objectInput(
  { projectId: stringProperty("Project GraphQL node ID.") },
  ["projectId"],
);
const projectItemSchema = objectInput(
  {
    projectId: stringProperty("Project GraphQL node ID."),
    itemId: stringProperty("Project item GraphQL node ID."),
  },
  ["projectId", "itemId"],
);
const projectFieldIdentitySchema = objectInput(
  { fieldId: stringProperty("Project field GraphQL node ID.") },
  ["fieldId"],
);
const projectValueSchema = objectInput(
  {
    date: stringProperty("ISO 8601 date field value."),
    iterationId: stringProperty("Iteration ID."),
    multiSelectOptionIds: {
      type: "array",
      minItems: 1,
      description: "IDs of selected multi-select options.",
      items: stringProperty("Multi-select option ID."),
    },
    number: { type: "number", description: "Numeric field value." },
    singleSelectOptionId: stringProperty("Selected single-select option ID."),
    text: { type: "string", description: "Text field value." },
  },
  [],
);

function assertGraphQLResponse<TData>(
  data: TData | null,
  errors: readonly GitHubGraphQLErrorDetail[],
  fallbackMessage: string,
): TData {
  if (errors.length > 0) throw new GitHubProjectGraphQLError(data, errors);
  if (data === null) {
    throw new GitHubProjectGraphQLError(null, [{ message: fallbackMessage }]);
  }
  return data;
}

function requireGraphQLValue<TValue>(
  value: TValue | null | undefined,
  data: unknown,
  message: string,
): TValue {
  if (value === null || value === undefined) {
    throw new GitHubProjectGraphQLError(data, [{ message }]);
  }
  return value;
}

function getOwnerType(input: GitHubProjectOwnerInput): GitHubProjectOwnerType {
  return input.ownerType ?? "organization";
}

function getOwnerProjectsConnection(
  data: ProjectOwnerListResponse,
  ownerType: GitHubProjectOwnerType,
): ProjectConnection<GitHubProjectV2> | null | undefined {
  return ownerType === "user"
    ? data.user?.projectsV2
    : data.organization?.projectsV2;
}

async function paginateProjectConnection<TResponse, TItem>(
  github: {
    readonly graphql: {
      paginate<TData, TNode>(
        input: {
          readonly query: string;
          readonly operationName: string;
          readonly variables: Readonly<Record<string, unknown>>;
          readonly signal?: AbortSignal;
        },
        options: {
          readonly maxPages: number;
          readonly maxItems: number;
          readonly getItems: (data: TData) => readonly TNode[];
          readonly getPageInfo: (data: TData) => GitHubGraphQLPageInfo;
          readonly withCursor: (
            variables: Readonly<Record<string, unknown>>,
            cursor: string,
          ) => Readonly<Record<string, unknown>>;
        },
      ): Promise<GitHubPaginationResult<TNode>>;
    };
  },
  request: {
    readonly query: string;
    readonly operationName: string;
    readonly variables: Readonly<Record<string, unknown>>;
    readonly signal?: AbortSignal;
  },
  getConnection: (data: TResponse) => ProjectConnection<TItem> | null | undefined,
): Promise<GitHubProjectsPaginationResult<TItem>> {
  let connectionMissing = false;
  const emptyPageInfo: GitHubGraphQLPageInfo = {
    endCursor: null,
    hasNextPage: false,
  };
  const result = await github.graphql.paginate<TResponse, TItem>(
    request,
    {
      maxPages: 10,
      maxItems: 1_000,
      getItems: data => {
        const connection = getConnection(data);
        if (connection === null || connection === undefined) {
          connectionMissing = true;
          return [];
        }
        return connection.nodes;
      },
      getPageInfo: data => {
        const connection = getConnection(data);
        if (connection === null || connection === undefined) {
          connectionMissing = true;
          return emptyPageInfo;
        }
        return connection.pageInfo;
      },
      withCursor: (variables, cursor) => ({ ...variables, after: cursor }),
    },
  );
  if (connectionMissing && result.errors.length === 0) {
    throw new GitHubProjectGraphQLError(null, [
      { message: "GitHub did not return the requested Projects V2 connection" },
    ]);
  }
  return result;
}

async function updateProject(
  input: GitHubProjectUpdateInput,
  github: {
    readonly graphql: {
      request<TData>(request: {
        readonly query: string;
        readonly operationName: string;
        readonly variables: Readonly<Record<string, unknown>>;
        readonly signal?: AbortSignal;
      }): Promise<{ readonly data: TData | null; readonly errors: readonly GitHubGraphQLErrorDetail[] }>;
    };
  },
  signal?: AbortSignal,
): Promise<GitHubProjectV2> {
  const fields: Record<string, unknown> = {};
  for (const key of ["title", "shortDescription", "readme", "public", "closed"] as const) {
    const value = input[key];
    if (value !== undefined) fields[key] = value;
  }
  if (Object.keys(fields).length === 0) {
    throw new GitHubConfigurationError("At least one project property must be provided for update");
  }
  const response = await github.graphql.request<{
    readonly updateProjectV2?: { readonly projectV2?: GitHubProjectV2 | null } | null;
  }>({
    query:
      "mutation UpdateProjectV2($projectId: ID!, $title: String, $shortDescription: String, $readme: String, $public: Boolean, $closed: Boolean) { updateProjectV2(input: { projectId: $projectId, title: $title, shortDescription: $shortDescription, readme: $readme, public: $public, closed: $closed }) { projectV2 { " +
      PROJECT_FIELDS +
      " } } }",
    operationName: "UpdateProjectV2",
    variables: { projectId: input.projectId, ...fields },
    signal,
  });
  const data = assertGraphQLResponse(
    response.data,
    response.errors,
    "GitHub did not return the updated project",
  );
  return requireGraphQLValue(
    data.updateProjectV2?.projectV2,
    data,
    "GitHub did not return the updated project",
  );
}

function validateProjectFieldConfiguration(
  input: Pick<
    GitHubProjectFieldCreateInput,
    "dataType" | "singleSelectOptions" | "multiSelectOptions" | "iterationConfiguration"
  >,
): void {
  if (
    input.dataType === "SINGLE_SELECT" &&
    (input.singleSelectOptions?.length ?? 0) === 0
  ) {
    throw new GitHubConfigurationError("SINGLE_SELECT project fields require at least one option");
  }
  if (
    input.dataType === "MULTI_SELECT" &&
    (input.multiSelectOptions?.length ?? 0) === 0
  ) {
    throw new GitHubConfigurationError("MULTI_SELECT project fields require at least one option");
  }
  if (
    input.dataType === "ITERATION" &&
    input.iterationConfiguration === undefined
  ) {
    throw new GitHubConfigurationError("ITERATION project fields require an iteration configuration");
  }
  if (input.dataType !== "SINGLE_SELECT" && input.singleSelectOptions !== undefined) {
    throw new GitHubConfigurationError("singleSelectOptions can only be used with SINGLE_SELECT fields");
  }
  if (input.dataType !== "MULTI_SELECT" && input.multiSelectOptions !== undefined) {
    throw new GitHubConfigurationError("multiSelectOptions can only be used with MULTI_SELECT fields");
  }
  if (input.dataType !== "ITERATION" && input.iterationConfiguration !== undefined) {
    throw new GitHubConfigurationError("iterationConfiguration can only be used with ITERATION fields");
  }
}

function validateProjectFieldUpdate(
  input: GitHubProjectFieldUpdateInput,
): void {
  const optionsCount = Number(input.singleSelectOptions !== undefined) +
    Number(input.multiSelectOptions !== undefined) +
    Number(input.iterationConfiguration !== undefined);
  if (input.name === undefined && optionsCount === 0) {
    throw new GitHubConfigurationError("At least one project field property must be provided");
  }
  if (optionsCount > 1) {
    throw new GitHubConfigurationError("Only one field configuration can be updated at a time");
  }
}

const projectOperations = [
  {
    name: "github_project_list",
    domain: "project",
    action: "list",
    description: "List organization or user Projects V2 using cursor pagination.",
    access: "read",
    inputSchema: projectOwnerSchema,
    execute: (
      input: GitHubProjectOwnerInput,
      { github, signal },
    ): Promise<GitHubProjectsPaginationResult<GitHubProjectV2>> => {
      const ownerType = getOwnerType(input);
      return paginateProjectConnection<ProjectOwnerListResponse, GitHubProjectV2>(
        github,
        {
          query:
            "query OwnerProjects($owner: String!, $isOrganization: Boolean!, $isUser: Boolean!, $after: String) { organization(login: $owner) @include(if: $isOrganization) { projectsV2(first: 100, after: $after) { nodes { " +
            PROJECT_FIELDS +
            " } pageInfo { endCursor hasNextPage } } } user(login: $owner) @include(if: $isUser) { projectsV2(first: 100, after: $after) { nodes { " +
            PROJECT_FIELDS +
            " } pageInfo { endCursor hasNextPage } } } }",
          operationName: "OwnerProjects",
          variables: {
            owner: input.owner,
            isOrganization: ownerType === "organization",
            isUser: ownerType === "user",
            after: null,
          },
          signal,
        },
        data => getOwnerProjectsConnection(data, ownerType),
      );
    },
  },
  {
    name: "github_project_get",
    domain: "project",
    action: "get",
    description: "Get an organization or user Projects V2 project by owner and project number.",
    access: "read",
    inputSchema: projectIdentitySchema,
    execute: async (
      input: GitHubProjectIdentity,
      { github, signal },
    ): Promise<GitHubProjectV2> => {
      const ownerType = getOwnerType(input);
      const response = await github.graphql.request<ProjectOwnerGetResponse>({
        query:
          "query OwnerProject($owner: String!, $number: Int!, $isOrganization: Boolean!, $isUser: Boolean!) { organization(login: $owner) @include(if: $isOrganization) { projectV2(number: $number) { " +
          PROJECT_FIELDS +
          " } } user(login: $owner) @include(if: $isUser) { projectV2(number: $number) { " +
          PROJECT_FIELDS +
          " } } }",
        operationName: "OwnerProject",
        variables: {
          owner: input.owner,
          number: input.number,
          isOrganization: ownerType === "organization",
          isUser: ownerType === "user",
        },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not return the requested project",
      );
      const project = ownerType === "user"
        ? data.user?.projectV2
        : data.organization?.projectV2;
      return requireGraphQLValue(project, data, "Project was not found");
    },
  },
  {
    name: "github_project_create",
    domain: "project",
    action: "create",
    description: "Create a Projects V2 project for an organization or user.",
    access: "write",
    inputSchema: objectInput(
      {
        owner: stringProperty("Organization login or GitHub username."),
        ownerType: {
          type: "string",
          description: "Project owner type; defaults to organization.",
          enum: PROJECT_OWNER_TYPE_VALUES,
        },
        title: stringProperty("Project title."),
        shortDescription: stringProperty("Optional short project description.", 0),
      },
      ["owner", "title"],
    ),
    execute: async (
      input: GitHubProjectCreateInput,
      { github, signal },
    ): Promise<GitHubProjectV2> => {
      const ownerType = getOwnerType(input);
      const ownerResponse = await github.graphql.request<{
        readonly organization?: { readonly id?: string | null } | null;
        readonly user?: { readonly id?: string | null } | null;
      }>({
        query:
          "query OwnerNodeId($owner: String!, $isOrganization: Boolean!, $isUser: Boolean!) { organization(login: $owner) @include(if: $isOrganization) { id } user(login: $owner) @include(if: $isUser) { id } }",
        operationName: "OwnerNodeId",
        variables: {
          owner: input.owner,
          isOrganization: ownerType === "organization",
          isUser: ownerType === "user",
        },
        signal,
      });
      const ownerData = assertGraphQLResponse(
        ownerResponse.data,
        ownerResponse.errors,
        "Could not resolve the project owner",
      );
      const ownerId = ownerType === "user"
        ? ownerData.user?.id
        : ownerData.organization?.id;
      if (typeof ownerId !== "string" || ownerId.length === 0) {
        throw new GitHubProjectGraphQLError(ownerData, [
          { message: "Organization or user was not found" },
        ]);
      }

      const response = await github.graphql.request<{
        readonly createProjectV2?: { readonly projectV2?: GitHubProjectV2 | null } | null;
      }>({
        query:
          "mutation CreateProjectV2($ownerId: ID!, $title: String!) { createProjectV2(input: { ownerId: $ownerId, title: $title }) { projectV2 { " +
          PROJECT_FIELDS +
          " } } }",
        operationName: "CreateProjectV2",
        variables: { ownerId, title: input.title },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not return the created project",
      );
      const project = requireGraphQLValue(
        data.createProjectV2?.projectV2,
        data,
        "GitHub did not return the created project",
      );
      if (input.shortDescription === undefined) return project;

      return updateProject(
        { projectId: project.id, shortDescription: input.shortDescription },
        github,
        signal,
      );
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
        includeDraftIssues: booleanProperty("Include draft issue items in the copied project."),
      },
      ["projectId", "ownerId", "title"],
    ),
    execute: async (
      input: GitHubProjectCopyInput,
      { github, signal },
    ): Promise<GitHubProjectV2> => {
      const response = await github.graphql.request<{
        readonly copyProjectV2?: { readonly projectV2?: GitHubProjectV2 | null } | null;
      }>({
        query:
          "mutation CopyProjectV2($projectId: ID!, $ownerId: ID!, $title: String!, $includeDraftIssues: Boolean) { copyProjectV2(input: { projectId: $projectId, ownerId: $ownerId, title: $title, includeDraftIssues: $includeDraftIssues }) { projectV2 { " +
          PROJECT_FIELDS +
          " } } }",
        operationName: "CopyProjectV2",
        variables: {
          projectId: input.projectId,
          ownerId: input.ownerId,
          title: input.title,
          includeDraftIssues: input.includeDraftIssues ?? null,
        },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not return the copied project",
      );
      return requireGraphQLValue(
        data.copyProjectV2?.projectV2,
        data,
        "GitHub did not return the copied project",
      );
    },
  },
  {
    name: "github_project_update",
    domain: "project",
    action: "update",
    description: "Update a Projects V2 title, description, README, visibility, or closed state.",
    access: "write",
    inputSchema: objectInput(
      {
        projectId: stringProperty("Project GraphQL node ID."),
        title: stringProperty("Replacement title."),
        shortDescription: stringProperty("Replacement short description.", 0),
        readme: stringProperty("Replacement project README.", 0),
        public: { type: "boolean", description: "Whether the project is public." },
        closed: { type: "boolean", description: "Whether the project is closed." },
      },
      ["projectId"],
    ),
    execute: (
      input: GitHubProjectUpdateInput,
      { github, signal },
    ): Promise<GitHubProjectV2> => updateProject(input, github, signal),
  },
  {
    name: "github_project_close",
    domain: "project",
    action: "close",
    description: "Close a Projects V2 project.",
    access: "write",
    inputSchema: projectNodeSchema,
    execute: async (
      input: GitHubProjectNodeIdentity,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly updateProjectV2?: { readonly projectV2?: { readonly id: string } | null } | null;
      }>({
        query:
          "mutation CloseProjectV2($projectId: ID!) { updateProjectV2(input: { projectId: $projectId, closed: true }) { projectV2 { id } } }",
        operationName: "CloseProjectV2",
        variables: { projectId: input.projectId },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not confirm project closure",
      );
      requireGraphQLValue(
        data.updateProjectV2?.projectV2?.id,
        data,
        "GitHub did not confirm project closure",
      );
      return true;
    },
  },
  {
    name: "github_project_delete",
    domain: "project",
    action: "delete",
    description: "Permanently delete a Projects V2 project.",
    access: "destructive",
    inputSchema: projectNodeSchema,
    execute: async (
      input: GitHubProjectNodeIdentity,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly deleteProjectV2?: { readonly projectV2?: { readonly id: string } | null } | null;
      }>({
        query:
          "mutation DeleteProjectV2($projectId: ID!) { deleteProjectV2(input: { projectId: $projectId }) { projectV2 { id } } }",
        operationName: "DeleteProjectV2",
        variables: { projectId: input.projectId },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not confirm project deletion",
      );
      requireGraphQLValue(
        data.deleteProjectV2?.projectV2?.id,
        data,
        "GitHub did not confirm project deletion",
      );
      return true;
    },
  },
  {
    name: "github_project_list_fields",
    domain: "project",
    action: "list-fields",
    description: "List built-in and custom fields configured on a Projects V2 project.",
    access: "read",
    inputSchema: projectNodeSchema,
    execute: (
      input: GitHubProjectNodeIdentity,
      { github, signal },
    ): Promise<GitHubProjectsPaginationResult<GitHubProjectV2FieldConfiguration>> =>
      paginateProjectConnection<ProjectFieldsResponse, GitHubProjectV2FieldConfiguration>(
        github,
        {
          query:
            "query ProjectFields($projectId: ID!, $after: String) { node(id: $projectId) { ... on ProjectV2 { fields(first: 100, after: $after) { nodes { " +
            PROJECT_FIELD_DETAILS +
            " } pageInfo { endCursor hasNextPage } } } } }",
          operationName: "ProjectFields",
          variables: { projectId: input.projectId, after: null },
          signal,
        },
        data => data.node?.fields,
      ),
  },
  {
    name: "github_project_create_field",
    domain: "project",
    action: "create-field",
    description: "Create a custom text, number, date, single-select, multi-select, or iteration field.",
    access: "write",
    inputSchema: objectInput(
      {
        projectId: stringProperty("Project GraphQL node ID."),
        name: stringProperty("Field name."),
        dataType: { type: "string", enum: PROJECT_FIELD_DATA_TYPES },
        singleSelectOptions: {
          type: "array",
          description: "Required for SINGLE_SELECT fields.",
          minItems: 1,
          items: projectOptionSchema,
        },
        multiSelectOptions: {
          type: "array",
          description: "Required for MULTI_SELECT fields.",
          minItems: 1,
          items: projectOptionSchema,
        },
        iterationConfiguration: projectIterationConfigurationSchema,
      },
      ["projectId", "name", "dataType"],
    ),
    execute: async (
      input: GitHubProjectFieldCreateInput,
      { github, signal },
    ): Promise<GitHubProjectV2FieldConfiguration> => {
      validateProjectFieldConfiguration(input);
      const response = await github.graphql.request<{
        readonly createProjectV2Field?: {
          readonly projectV2Field?: GitHubProjectV2FieldConfiguration | null;
        } | null;
      }>({
        query:
          "mutation CreateProjectV2Field($projectId: ID!, $name: String!, $dataType: ProjectV2CustomFieldType!, $singleSelectOptions: [ProjectV2SingleSelectFieldOptionInput!], $multiSelectOptions: [ProjectV2MultiSelectFieldOptionInput!], $iterationConfiguration: ProjectV2IterationFieldConfigurationInput) { createProjectV2Field(input: { projectId: $projectId, name: $name, dataType: $dataType, singleSelectOptions: $singleSelectOptions, multiSelectOptions: $multiSelectOptions, iterationConfiguration: $iterationConfiguration }) { projectV2Field { " +
          PROJECT_FIELD_DETAILS +
          " } } }",
        operationName: "CreateProjectV2Field",
        variables: {
          projectId: input.projectId,
          name: input.name,
          dataType: input.dataType,
          singleSelectOptions: input.singleSelectOptions ?? null,
          multiSelectOptions: input.multiSelectOptions ?? null,
          iterationConfiguration: input.iterationConfiguration ?? null,
        },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not return the created project field",
      );
      return requireGraphQLValue(
        data.createProjectV2Field?.projectV2Field,
        data,
        "GitHub did not return the created project field",
      );
    },
  },
  {
    name: "github_project_update_field",
    domain: "project",
    action: "update-field",
    description: "Update a project field name, select options, or iteration configuration.",
    access: "write",
    inputSchema: objectInput(
      {
        fieldId: stringProperty("Project field GraphQL node ID."),
        name: stringProperty("Replacement field name."),
        singleSelectOptions: {
          type: "array",
          description: "Replacement single-select options.",
          minItems: 1,
          items: projectOptionSchema,
        },
        multiSelectOptions: {
          type: "array",
          description: "Replacement multi-select options.",
          minItems: 1,
          items: projectOptionSchema,
        },
        iterationConfiguration: projectIterationConfigurationSchema,
      },
      ["fieldId"],
    ),
    execute: async (
      input: GitHubProjectFieldUpdateInput,
      { github, signal },
    ): Promise<GitHubProjectV2FieldConfiguration> => {
      validateProjectFieldUpdate(input);
      const response = await github.graphql.request<{
        readonly updateProjectV2Field?: {
          readonly projectV2Field?: GitHubProjectV2FieldConfiguration | null;
        } | null;
      }>({
        query:
          "mutation UpdateProjectV2Field($fieldId: ID!, $name: String, $singleSelectOptions: [ProjectV2SingleSelectFieldOptionInput!], $multiSelectOptions: [ProjectV2MultiSelectFieldOptionInput!], $iterationConfiguration: ProjectV2IterationFieldConfigurationInput) { updateProjectV2Field(input: { fieldId: $fieldId, name: $name, singleSelectOptions: $singleSelectOptions, multiSelectOptions: $multiSelectOptions, iterationConfiguration: $iterationConfiguration }) { projectV2Field { " +
          PROJECT_FIELD_DETAILS +
          " } } }",
        operationName: "UpdateProjectV2Field",
        variables: {
          fieldId: input.fieldId,
          name: input.name ?? null,
          singleSelectOptions: input.singleSelectOptions ?? null,
          multiSelectOptions: input.multiSelectOptions ?? null,
          iterationConfiguration: input.iterationConfiguration ?? null,
        },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not return the updated project field",
      );
      return requireGraphQLValue(
        data.updateProjectV2Field?.projectV2Field,
        data,
        "GitHub did not return the updated project field",
      );
    },
  },
  {
    name: "github_project_delete_field",
    domain: "project",
    action: "delete-field",
    description: "Delete a custom field from a Projects V2 project.",
    access: "destructive",
    inputSchema: projectFieldIdentitySchema,
    execute: async (
      input: GitHubProjectFieldIdentity,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly deleteProjectV2Field?: { readonly projectV2Field?: { readonly __typename: string } | null } | null;
      }>({
        query:
          "mutation DeleteProjectV2Field($fieldId: ID!) { deleteProjectV2Field(input: { fieldId: $fieldId }) { projectV2Field { __typename } } }",
        operationName: "DeleteProjectV2Field",
        variables: { fieldId: input.fieldId },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not confirm project field deletion",
      );
      requireGraphQLValue(
        data.deleteProjectV2Field?.projectV2Field,
        data,
        "GitHub did not confirm project field deletion",
      );
      return true;
    },
  },
  {
    name: "github_project_list_items",
    domain: "project",
    action: "list-items",
    description: "List issues, pull requests, and draft issues included in a Projects V2 project.",
    access: "read",
    inputSchema: projectNodeSchema,
    execute: (
      input: GitHubProjectNodeIdentity,
      { github, signal },
    ): Promise<GitHubProjectsPaginationResult<GitHubProjectV2Item>> =>
      paginateProjectConnection<ProjectItemsResponse, GitHubProjectV2Item>(
        github,
        {
          query:
            "query ProjectItems($projectId: ID!, $after: String) { node(id: $projectId) { ... on ProjectV2 { items(first: 100, after: $after) { nodes { id type isArchived content { __typename " +
            PROJECT_ITEM_CONTENT_FIELDS +
            " } } pageInfo { endCursor hasNextPage } } } } }",
          operationName: "ProjectItems",
          variables: { projectId: input.projectId, after: null },
          signal,
        },
        data => data.node?.items,
      ),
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
      input: GitHubProjectItemAddInput,
      { github, signal },
    ): Promise<GitHubProjectV2Item> => {
      const response = await github.graphql.request<{
        readonly addProjectV2ItemById?: { readonly item?: GitHubProjectV2Item | null } | null;
      }>({
        query:
          "mutation AddProjectV2Item($projectId: ID!, $contentId: ID!) { addProjectV2ItemById(input: { projectId: $projectId, contentId: $contentId }) { item { id type isArchived content { __typename " +
          PROJECT_ITEM_CONTENT_FIELDS +
          " } } } }",
        operationName: "AddProjectV2Item",
        variables: { projectId: input.projectId, contentId: input.contentId },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not return the added project item",
      );
      return requireGraphQLValue(
        data.addProjectV2ItemById?.item,
        data,
        "GitHub did not return the added project item",
      );
    },
  },
  {
    name: "github_project_update_item_field",
    domain: "project",
    action: "update-item-field",
    description: "Set exactly one supported text, number, date, select, or iteration field value.",
    access: "write",
    inputSchema: objectInput(
      {
        projectId: stringProperty("Project GraphQL node ID."),
        itemId: stringProperty("Project item node ID."),
        fieldId: stringProperty("Project field node ID."),
        value: projectValueSchema,
      },
      ["projectId", "itemId", "fieldId", "value"],
    ),
    execute: async (
      input: GitHubProjectItemFieldUpdateInput,
      { github, signal },
    ): Promise<boolean> => {
      const value = input.value;
      if (
        value === null ||
        typeof value !== "object" ||
        Array.isArray(value)
      ) {
        throw new GitHubConfigurationError("Project field value must be an object");
      }
      const keys = Object.keys(value);
      if (keys.length !== 1) {
        throw new GitHubConfigurationError("Project field value must contain exactly one value property");
      }
      const response = await github.graphql.request<{
        readonly updateProjectV2ItemFieldValue?: {
          readonly projectV2Item?: { readonly id: string } | null;
        } | null;
      }>({
        query:
          "mutation UpdateProjectV2ItemFieldValue($projectId: ID!, $itemId: ID!, $fieldId: ID!, $value: ProjectV2FieldValue!) { updateProjectV2ItemFieldValue(input: { projectId: $projectId, itemId: $itemId, fieldId: $fieldId, value: $value }) { projectV2Item { id } } }",
        operationName: "UpdateProjectV2ItemFieldValue",
        variables: {
          projectId: input.projectId,
          itemId: input.itemId,
          fieldId: input.fieldId,
          value,
        },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not confirm the project item field update",
      );
      requireGraphQLValue(
        data.updateProjectV2ItemFieldValue?.projectV2Item?.id,
        data,
        "GitHub did not confirm the project item field update",
      );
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
        afterId: stringProperty("Optional item ID to move this item after."),
      },
      ["projectId", "itemId"],
    ),
    execute: async (
      input: GitHubProjectItemPositionInput,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly updateProjectV2ItemPosition?: {
          readonly items?: { readonly nodes: readonly { readonly id: string }[] } | null;
        } | null;
      }>({
        query:
          "mutation UpdateProjectV2ItemPosition($projectId: ID!, $itemId: ID!, $afterId: ID) { updateProjectV2ItemPosition(input: { projectId: $projectId, itemId: $itemId, afterId: $afterId }) { items { nodes { id } } } }",
        operationName: "UpdateProjectV2ItemPosition",
        variables: {
          projectId: input.projectId,
          itemId: input.itemId,
          afterId: input.afterId ?? null,
        },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not confirm project item repositioning",
      );
      requireGraphQLValue(
        data.updateProjectV2ItemPosition?.items,
        data,
        "GitHub did not confirm project item repositioning",
      );
      return true;
    },
  },
  {
    name: "github_project_archive_item",
    domain: "project",
    action: "archive-item",
    description: "Archive an item in a Projects V2 project.",
    access: "write",
    inputSchema: projectItemSchema,
    execute: async (
      input: GitHubProjectItemIdentity,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly archiveProjectV2Item?: { readonly item?: { readonly id: string } | null } | null;
      }>({
        query:
          "mutation ArchiveProjectV2Item($projectId: ID!, $itemId: ID!) { archiveProjectV2Item(input: { projectId: $projectId, itemId: $itemId }) { item { id } } }",
        operationName: "ArchiveProjectV2Item",
        variables: { projectId: input.projectId, itemId: input.itemId },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not confirm project item archive",
      );
      requireGraphQLValue(
        data.archiveProjectV2Item?.item?.id,
        data,
        "GitHub did not confirm project item archive",
      );
      return true;
    },
  },
  {
    name: "github_project_unarchive_item",
    domain: "project",
    action: "unarchive-item",
    description: "Unarchive an item in a Projects V2 project.",
    access: "write",
    inputSchema: projectItemSchema,
    execute: async (
      input: GitHubProjectItemIdentity,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly unarchiveProjectV2Item?: { readonly item?: { readonly id: string } | null } | null;
      }>({
        query:
          "mutation UnarchiveProjectV2Item($projectId: ID!, $itemId: ID!) { unarchiveProjectV2Item(input: { projectId: $projectId, itemId: $itemId }) { item { id } } }",
        operationName: "UnarchiveProjectV2Item",
        variables: { projectId: input.projectId, itemId: input.itemId },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not confirm project item unarchive",
      );
      requireGraphQLValue(
        data.unarchiveProjectV2Item?.item?.id,
        data,
        "GitHub did not confirm project item unarchive",
      );
      return true;
    },
  },
  {
    name: "github_project_delete_item",
    domain: "project",
    action: "delete-item",
    description: "Permanently remove an item from a Projects V2 project.",
    access: "destructive",
    inputSchema: projectItemSchema,
    execute: async (
      input: GitHubProjectItemIdentity,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly deleteProjectV2Item?: { readonly deletedItemId?: string | null } | null;
      }>({
        query:
          "mutation DeleteProjectV2Item($projectId: ID!, $itemId: ID!) { deleteProjectV2Item(input: { projectId: $projectId, itemId: $itemId }) { deletedItemId } }",
        operationName: "DeleteProjectV2Item",
        variables: { projectId: input.projectId, itemId: input.itemId },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not confirm project item deletion",
      );
      requireGraphQLValue(
        data.deleteProjectV2Item?.deletedItemId,
        data,
        "GitHub did not confirm project item deletion",
      );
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
      input: GitHubProjectDraftIssueCreateInput,
      { github, signal },
    ): Promise<GitHubProjectV2Item> => {
      const response = await github.graphql.request<{
        readonly addProjectV2DraftIssue?: { readonly projectItem?: GitHubProjectV2Item | null } | null;
      }>({
        query:
          "mutation AddProjectV2DraftIssue($projectId: ID!, $title: String!, $body: String) { addProjectV2DraftIssue(input: { projectId: $projectId, title: $title, body: $body }) { projectItem { id type isArchived content { __typename " +
          PROJECT_ITEM_CONTENT_FIELDS +
          " } } } }",
        operationName: "AddProjectV2DraftIssue",
        variables: {
          projectId: input.projectId,
          title: input.title,
          ...(input.body === undefined ? {} : { body: input.body }),
        },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not return the created draft issue item",
      );
      return requireGraphQLValue(
        data.addProjectV2DraftIssue?.projectItem,
        data,
        "GitHub did not return the created draft issue item",
      );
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
      input: GitHubProjectRepositoryInput,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly linkProjectV2ToRepository?: {
          readonly repository?: { readonly id: string } | null;
        } | null;
      }>({
        query:
          "mutation LinkProjectV2ToRepository($projectId: ID!, $repositoryId: ID!) { linkProjectV2ToRepository(input: { projectId: $projectId, repositoryId: $repositoryId }) { repository { id } } }",
        operationName: "LinkProjectV2ToRepository",
        variables: { projectId: input.projectId, repositoryId: input.repositoryId },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not confirm the repository link",
      );
      requireGraphQLValue(
        data.linkProjectV2ToRepository?.repository?.id,
        data,
        "GitHub did not confirm the repository link",
      );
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
      input: GitHubProjectRepositoryInput,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly unlinkProjectV2FromRepository?: {
          readonly repository?: { readonly id: string } | null;
        } | null;
      }>({
        query:
          "mutation UnlinkProjectV2FromRepository($projectId: ID!, $repositoryId: ID!) { unlinkProjectV2FromRepository(input: { projectId: $projectId, repositoryId: $repositoryId }) { repository { id } } }",
        operationName: "UnlinkProjectV2FromRepository",
        variables: { projectId: input.projectId, repositoryId: input.repositoryId },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not confirm the repository unlink",
      );
      requireGraphQLValue(
        data.unlinkProjectV2FromRepository?.repository?.id,
        data,
        "GitHub did not confirm the repository unlink",
      );
      return true;
    },
  },
  {
    name: "github_project_mark_as_template",
    domain: "project",
    action: "mark-as-template",
    description: "Mark an organization-owned Projects V2 project as a template.",
    access: "write",
    inputSchema: projectNodeSchema,
    execute: async (
      input: GitHubProjectNodeIdentity,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly markProjectV2AsTemplate?: { readonly projectV2?: { readonly id: string } | null } | null;
      }>({
        query:
          "mutation MarkProjectV2AsTemplate($projectId: ID!) { markProjectV2AsTemplate(input: { projectId: $projectId }) { projectV2 { id } } }",
        operationName: "MarkProjectV2AsTemplate",
        variables: { projectId: input.projectId },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not confirm project template state",
      );
      requireGraphQLValue(
        data.markProjectV2AsTemplate?.projectV2?.id,
        data,
        "GitHub did not confirm project template state",
      );
      return true;
    },
  },
  {
    name: "github_project_unmark_as_template",
    domain: "project",
    action: "unmark-as-template",
    description: "Remove template status from an organization-owned Projects V2 project.",
    access: "write",
    inputSchema: projectNodeSchema,
    execute: async (
      input: GitHubProjectNodeIdentity,
      { github, signal },
    ): Promise<boolean> => {
      const response = await github.graphql.request<{
        readonly unmarkProjectV2AsTemplate?: { readonly projectV2?: { readonly id: string } | null } | null;
      }>({
        query:
          "mutation UnmarkProjectV2AsTemplate($projectId: ID!) { unmarkProjectV2AsTemplate(input: { projectId: $projectId }) { projectV2 { id } } }",
        operationName: "UnmarkProjectV2AsTemplate",
        variables: { projectId: input.projectId },
        signal,
      });
      const data = assertGraphQLResponse(
        response.data,
        response.errors,
        "GitHub did not confirm project template removal",
      );
      requireGraphQLValue(
        data.unmarkProjectV2AsTemplate?.projectV2?.id,
        data,
        "GitHub did not confirm project template removal",
      );
      return true;
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerProjectOperations(
  registry: GitHubOperationRegistry,
): GitHubProjectsApi {
  registry.registerMany(projectOperations);
  const invoke = <TOutput>(
    name: string,
    input: object,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    list: (input, signal) => invoke("github_project_list", input, signal),
    get: (input, signal) => invoke("github_project_get", input, signal),
    create: (input, signal) => invoke("github_project_create", input, signal),
    copy: (input, signal) => invoke("github_project_copy", input, signal),
    update: (input, signal) => invoke("github_project_update", input, signal),
    close: (input, signal) => invoke("github_project_close", input, signal),
    delete: (input, signal) => invoke("github_project_delete", input, signal),
    listFields: (input, signal) => invoke("github_project_list_fields", input, signal),
    createField: (input, signal) => invoke("github_project_create_field", input, signal),
    updateField: (input, signal) => invoke("github_project_update_field", input, signal),
    deleteField: (input, signal) => invoke("github_project_delete_field", input, signal),
    listItems: (input, signal) => invoke("github_project_list_items", input, signal),
    addItem: (input, signal) => invoke("github_project_add_item", input, signal),
    updateItemField: (input, signal) => invoke("github_project_update_item_field", input, signal),
    updateItemPosition: (input, signal) => invoke("github_project_update_item_position", input, signal),
    archiveItem: (input, signal) => invoke("github_project_archive_item", input, signal),
    unarchiveItem: (input, signal) => invoke("github_project_unarchive_item", input, signal),
    deleteItem: (input, signal) => invoke("github_project_delete_item", input, signal),
    createDraftIssue: (input, signal) => invoke("github_project_create_draft_issue", input, signal),
    linkToRepository: (input, signal) => invoke("github_project_link_repository", input, signal),
    unlinkFromRepository: (input, signal) => invoke("github_project_unlink_repository", input, signal),
    markAsTemplate: (input, signal) => invoke("github_project_mark_as_template", input, signal),
    unmarkAsTemplate: (input, signal) => invoke("github_project_unmark_as_template", input, signal),
  };
}
