import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubOrganization,
  GitHubTeam,
  GitHubUser,
} from "../github-domain-types.ts";

type OrganizationIdentity = { readonly organization: string };
type TeamIdentity = OrganizationIdentity & { readonly teamSlug: string };
type MemberIdentity = TeamIdentity & { readonly username: string };

type PaginationInput = {
  readonly per_page?: number;
  readonly page?: number;
};

type Membership = {
  readonly state: string;
  readonly role?: string;
  readonly url?: string;
};

export interface GitHubOrganizationsApi {
  list(input?: PaginationInput, signal?: AbortSignal): Promise<readonly GitHubOrganization[]>;
  get(input: OrganizationIdentity, signal?: AbortSignal): Promise<GitHubOrganization>;
  listMembers(input: OrganizationIdentity & PaginationInput, signal?: AbortSignal): Promise<readonly GitHubUser[]>;
  listTeams(input: OrganizationIdentity & PaginationInput, signal?: AbortSignal): Promise<readonly GitHubTeam[]>;
  getTeam(input: TeamIdentity, signal?: AbortSignal): Promise<GitHubTeam>;
  listTeamMembers(input: TeamIdentity & PaginationInput, signal?: AbortSignal): Promise<readonly GitHubUser[]>;
  listTeamRepositories(input: TeamIdentity & PaginationInput, signal?: AbortSignal): Promise<readonly Record<string, unknown>[]>;
  getTeamMembership(input: MemberIdentity, signal?: AbortSignal): Promise<Membership>;
  addTeamMember(input: MemberIdentity, signal?: AbortSignal): Promise<Membership>;
  removeTeamMember(input: MemberIdentity, signal?: AbortSignal): Promise<void>;
}

const organizationOperations = [
  {
    name: "github_organization_list",
    domain: "organization",
    action: "list",
    description: "List organizations available to the authenticated user.",
    access: "read",
    inputSchema: objectInput(
      {
        per_page: integerProperty("Number of organizations per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      [],
    ),
    execute: async (
      input: PaginationInput,
      { github, signal },
    ): Promise<readonly GitHubOrganization[]> => {
      const response = await github.rest.request<readonly GitHubOrganization[]>({
        path: "/user/orgs",
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_organization_get",
    domain: "organization",
    action: "get",
    description: "Get organization profile and public metadata.",
    access: "read",
    inputSchema: objectInput(
      { organization: stringProperty("Organization login.") },
      ["organization"],
    ),
    execute: async (
      input: OrganizationIdentity,
      { github, signal },
    ): Promise<GitHubOrganization> => {
      const response = await github.rest.request<GitHubOrganization>({
        path: `/orgs/${encodeURIComponent(input.organization)}`,
        signal,
      });
      return response.data as GitHubOrganization;
    },
  },
  {
    name: "github_organization_list_members",
    domain: "organization",
    action: "list-members",
    description: "List organization members visible to the authenticated credential.",
    access: "read",
    inputSchema: objectInput(
      {
        organization: stringProperty("Organization login."),
        per_page: integerProperty("Number of members per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["organization"],
    ),
    execute: async (
      input: OrganizationIdentity & PaginationInput,
      { github, signal },
    ): Promise<readonly GitHubUser[]> => {
      const response = await github.rest.request<readonly GitHubUser[]>({
        path: `/orgs/${encodeURIComponent(input.organization)}/members`,
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_organization_list_teams",
    domain: "organization",
    action: "list-teams",
    description: "List teams for an organization.",
    access: "read",
    inputSchema: objectInput(
      {
        organization: stringProperty("Organization login."),
        per_page: integerProperty("Number of teams per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["organization"],
    ),
    execute: async (
      input: OrganizationIdentity & PaginationInput,
      { github, signal },
    ): Promise<readonly GitHubTeam[]> => {
      const response = await github.rest.request<readonly GitHubTeam[]>({
        path: `/orgs/${encodeURIComponent(input.organization)}/teams`,
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_organization_get_team",
    domain: "organization",
    action: "get-team",
    description: "Get a team by organization login and team slug.",
    access: "read",
    inputSchema: objectInput(
      {
        organization: stringProperty("Organization login."),
        teamSlug: stringProperty("Team slug."),
      },
      ["organization", "teamSlug"],
    ),
    execute: async (
      input: TeamIdentity,
      { github, signal },
    ): Promise<GitHubTeam> => {
      const response = await github.rest.request<GitHubTeam>({
        path: `/orgs/${encodeURIComponent(input.organization)}/teams/${encodeURIComponent(input.teamSlug)}`,
        signal,
      });
      return response.data as GitHubTeam;
    },
  },
  {
    name: "github_organization_list_team_members",
    domain: "organization",
    action: "list-team-members",
    description: "List members of an organization team.",
    access: "read",
    inputSchema: objectInput(
      {
        organization: stringProperty("Organization login."),
        teamSlug: stringProperty("Team slug."),
        per_page: integerProperty("Number of members per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["organization", "teamSlug"],
    ),
    execute: async (
      input: TeamIdentity & PaginationInput,
      { github, signal },
    ): Promise<readonly GitHubUser[]> => {
      const response = await github.rest.request<readonly GitHubUser[]>({
        path: `/orgs/${encodeURIComponent(input.organization)}/teams/${encodeURIComponent(input.teamSlug)}/members`,
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_organization_list_team_repositories",
    domain: "organization",
    action: "list-team-repositories",
    description: "List repositories accessible to an organization team.",
    access: "read",
    inputSchema: objectInput(
      {
        organization: stringProperty("Organization login."),
        teamSlug: stringProperty("Team slug."),
        per_page: integerProperty("Number of repositories per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["organization", "teamSlug"],
    ),
    execute: async (
      input: TeamIdentity & PaginationInput,
      { github, signal },
    ): Promise<readonly Record<string, unknown>[]> => {
      const response = await github.rest.request<readonly Record<string, unknown>[]>({
        path: `/orgs/${encodeURIComponent(input.organization)}/teams/${encodeURIComponent(input.teamSlug)}/repos`,
        query: {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_organization_get_team_membership",
    domain: "organization",
    action: "get-team-membership",
    description: "Get a user's membership state and role in an organization team.",
    access: "read",
    inputSchema: objectInput(
      {
        organization: stringProperty("Organization login."),
        teamSlug: stringProperty("Team slug."),
        username: stringProperty("GitHub username."),
      },
      ["organization", "teamSlug", "username"],
    ),
    execute: async (
      input: MemberIdentity,
      { github, signal },
    ): Promise<Membership> => {
      const response = await github.rest.request<Membership>({
        path: `/orgs/${encodeURIComponent(input.organization)}/teams/${encodeURIComponent(input.teamSlug)}/memberships/${encodeURIComponent(input.username)}`,
        signal,
      });
      return response.data as Membership;
    },
  },
  {
    name: "github_organization_add_team_member",
    domain: "organization",
    action: "add-team-member",
    description: "Add or update a user's team membership.",
    access: "write",
    inputSchema: objectInput(
      {
        organization: stringProperty("Organization login."),
        teamSlug: stringProperty("Team slug."),
        username: stringProperty("GitHub username."),
      },
      ["organization", "teamSlug", "username"],
    ),
    execute: async (
      input: MemberIdentity,
      { github, signal },
    ): Promise<Membership> => {
      const response = await github.rest.request<Membership>({
        method: "PUT",
        path: `/orgs/${encodeURIComponent(input.organization)}/teams/${encodeURIComponent(input.teamSlug)}/memberships/${encodeURIComponent(input.username)}`,
        signal,
      });
      return response.data as Membership;
    },
  },
  {
    name: "github_organization_remove_team_member",
    domain: "organization",
    action: "remove-team-member",
    description: "Remove a user from an organization team.",
    access: "write",
    inputSchema: objectInput(
      {
        organization: stringProperty("Organization login."),
        teamSlug: stringProperty("Team slug."),
        username: stringProperty("GitHub username."),
      },
      ["organization", "teamSlug", "username"],
    ),
    execute: async (
      input: MemberIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `/orgs/${encodeURIComponent(input.organization)}/teams/${encodeURIComponent(input.teamSlug)}/memberships/${encodeURIComponent(input.username)}`,
        signal,
      });
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerOrganizationOperations(
  registry: GitHubOperationRegistry,
): GitHubOrganizationsApi {
  registry.registerMany(organizationOperations);
  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown> = {},
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    list: (input = {}, signal) =>
      invoke("github_organization_list", input, signal),
    get: (input, signal) =>
      invoke("github_organization_get", input, signal),
    listMembers: (input, signal) =>
      invoke("github_organization_list_members", input, signal),
    listTeams: (input, signal) =>
      invoke("github_organization_list_teams", input, signal),
    getTeam: (input, signal) =>
      invoke("github_organization_get_team", input, signal),
    listTeamMembers: (input, signal) =>
      invoke("github_organization_list_team_members", input, signal),
    listTeamRepositories: (input, signal) =>
      invoke("github_organization_list_team_repositories", input, signal),
    getTeamMembership: (input, signal) =>
      invoke("github_organization_get_team_membership", input, signal),
    addTeamMember: (input, signal) =>
      invoke("github_organization_add_team_member", input, signal),
    removeTeamMember: (input, signal) =>
      invoke("github_organization_remove_team_member", input, signal),
  };
}
