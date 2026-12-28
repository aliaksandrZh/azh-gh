import { GitHubConfigurationError } from "../../client/github-errors.ts";
import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  integerProperty,
  objectInput,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubOrganization,
  GitHubOrganizationInvitation,
  GitHubOrganizationMembership,
  GitHubRepository,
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

type OrganizationRepositoryListInput = OrganizationIdentity & PaginationInput & {
  readonly type?: "all" | "public" | "private" | "forks" | "sources" | "member";
  readonly sort?: "created" | "updated" | "pushed" | "full_name";
  readonly direction?: "asc" | "desc";
};

type OrganizationInvitationIdentity = OrganizationIdentity & {
  readonly invitationId: number;
};

type OrganizationInvitationCreateInput = OrganizationIdentity & {
  readonly invitee_id?: number;
  readonly email?: string;
  readonly role?: "admin" | "direct_member" | "billing_manager" | "hiring_manager";
  readonly team_ids?: readonly number[];
};

type OrganizationMemberIdentity = OrganizationIdentity & {
  readonly username: string;
};

type OrganizationMembershipUpdateInput = OrganizationMemberIdentity & {
  readonly role: "admin" | "member";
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
  listRepositories(input: OrganizationRepositoryListInput, signal?: AbortSignal): Promise<readonly GitHubRepository[]>;
  listInvitations(input: OrganizationIdentity & PaginationInput, signal?: AbortSignal): Promise<readonly GitHubOrganizationInvitation[]>;
  createInvitation(input: OrganizationInvitationCreateInput, signal?: AbortSignal): Promise<GitHubOrganizationInvitation>;
  cancelInvitation(input: OrganizationInvitationIdentity, signal?: AbortSignal): Promise<void>;
  getMembership(input: OrganizationMemberIdentity, signal?: AbortSignal): Promise<GitHubOrganizationMembership>;
  setMembership(input: OrganizationMembershipUpdateInput, signal?: AbortSignal): Promise<GitHubOrganizationMembership>;
  removeMembership(input: OrganizationMemberIdentity, signal?: AbortSignal): Promise<void>;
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
  {
    name: "github_organization_list_repositories",
    domain: "organization",
    action: "list-repositories",
    description: "List repositories owned by an organization with type, sort, and pagination filters.",
    access: "read",
    inputSchema: objectInput(
      {
        organization: stringProperty("Organization login."),
        type: { type: "string", enum: ["all", "public", "private", "forks", "sources", "member"] },
        sort: { type: "string", enum: ["created", "updated", "pushed", "full_name"] },
        direction: { type: "string", enum: ["asc", "desc"] },
        per_page: integerProperty("Number of repositories per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["organization"],
    ),
    execute: async (
      input: OrganizationRepositoryListInput,
      { github, signal },
    ): Promise<readonly GitHubRepository[]> => {
      const response = await github.rest.request<readonly GitHubRepository[]>({
        path: `/orgs/${encodeURIComponent(input.organization)}/repos`,
        query: {
          ...(input.type === undefined ? {} : { type: input.type }),
          ...(input.sort === undefined ? {} : { sort: input.sort }),
          ...(input.direction === undefined ? {} : { direction: input.direction }),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_organization_list_invitations",
    domain: "organization",
    action: "list-invitations",
    description: "List pending invitations to join an organization.",
    access: "read",
    inputSchema: objectInput(
      {
        organization: stringProperty("Organization login."),
        per_page: integerProperty("Number of invitations per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      ["organization"],
    ),
    execute: async (
      input: OrganizationIdentity & PaginationInput,
      { github, signal },
    ): Promise<readonly GitHubOrganizationInvitation[]> => {
      const response = await github.rest.request<readonly GitHubOrganizationInvitation[]>({
        path: `/orgs/${encodeURIComponent(input.organization)}/invitations`,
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
    name: "github_organization_create_invitation",
    domain: "organization",
    action: "create-invitation",
    description: "Invite a GitHub user by user ID or email, optionally assigning teams.",
    access: "write",
    inputSchema: objectInput(
      {
        organization: stringProperty("Organization login."),
        invitee_id: integerProperty("GitHub user ID of the invitee."),
        email: stringProperty("Email address of the invitee."),
        role: {
          type: "string",
          enum: ["admin", "direct_member", "billing_manager", "hiring_manager"],
        },
        team_ids: {
          type: "array",
          items: { type: "integer", minimum: 1 },
          description: "Numeric team IDs to add the invitee to after accepting.",
        },
      },
      ["organization"],
    ),
    execute: async (
      input: OrganizationInvitationCreateInput,
      { github, signal },
    ): Promise<GitHubOrganizationInvitation> => {
      if ((input.invitee_id === undefined) === (input.email === undefined)) {
        throw new GitHubConfigurationError("Provide exactly one of invitee_id or email");
      }
      const response = await github.rest.request<GitHubOrganizationInvitation>({
        method: "POST",
        path: `/orgs/${encodeURIComponent(input.organization)}/invitations`,
        body: {
          ...(input.invitee_id === undefined ? {} : { invitee_id: input.invitee_id }),
          ...(input.email === undefined ? {} : { email: input.email }),
          ...(input.role === undefined ? {} : { role: input.role }),
          ...(input.team_ids === undefined ? {} : { team_ids: input.team_ids }),
        },
        signal,
      });
      return response.data as GitHubOrganizationInvitation;
    },
  },
  {
    name: "github_organization_cancel_invitation",
    domain: "organization",
    action: "cancel-invitation",
    description: "Cancel a pending organization invitation.",
    access: "destructive",
    inputSchema: objectInput(
      {
        organization: stringProperty("Organization login."),
        invitationId: integerProperty("Invitation ID."),
      },
      ["organization", "invitationId"],
    ),
    execute: async (
      input: OrganizationInvitationIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `/orgs/${encodeURIComponent(input.organization)}/invitations/${input.invitationId}`,
        signal,
      });
    },
  },
  {
    name: "github_organization_get_membership",
    domain: "organization",
    action: "get-membership",
    description: "Get a user's membership state and role in an organization.",
    access: "read",
    inputSchema: objectInput(
      {
        organization: stringProperty("Organization login."),
        username: stringProperty("GitHub username."),
      },
      ["organization", "username"],
    ),
    execute: async (
      input: OrganizationMemberIdentity,
      { github, signal },
    ): Promise<GitHubOrganizationMembership> => {
      const response = await github.rest.request<GitHubOrganizationMembership>({
        path: `/orgs/${encodeURIComponent(input.organization)}/memberships/${encodeURIComponent(input.username)}`,
        signal,
      });
      return response.data as GitHubOrganizationMembership;
    },
  },
  {
    name: "github_organization_set_membership",
    domain: "organization",
    action: "set-membership",
    description: "Set a user's organization membership role to member or admin.",
    access: "write",
    inputSchema: objectInput(
      {
        organization: stringProperty("Organization login."),
        username: stringProperty("GitHub username."),
        role: { type: "string", enum: ["admin", "member"] },
      },
      ["organization", "username", "role"],
    ),
    execute: async (
      input: OrganizationMembershipUpdateInput,
      { github, signal },
    ): Promise<GitHubOrganizationMembership> => {
      const response = await github.rest.request<GitHubOrganizationMembership>({
        method: "PUT",
        path: `/orgs/${encodeURIComponent(input.organization)}/memberships/${encodeURIComponent(input.username)}`,
        body: { role: input.role },
        signal,
      });
      return response.data as GitHubOrganizationMembership;
    },
  },
  {
    name: "github_organization_remove_membership",
    domain: "organization",
    action: "remove-membership",
    description: "Remove a user's organization membership.",
    access: "destructive",
    inputSchema: objectInput(
      {
        organization: stringProperty("Organization login."),
        username: stringProperty("GitHub username."),
      },
      ["organization", "username"],
    ),
    execute: async (
      input: OrganizationMemberIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `/orgs/${encodeURIComponent(input.organization)}/memberships/${encodeURIComponent(input.username)}`,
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
    listRepositories: (input, signal) =>
      invoke("github_organization_list_repositories", input, signal),
    listInvitations: (input, signal) =>
      invoke("github_organization_list_invitations", input, signal),
    createInvitation: (input, signal) =>
      invoke("github_organization_create_invitation", input, signal),
    cancelInvitation: (input, signal) =>
      invoke("github_organization_cancel_invitation", input, signal),
    getMembership: (input, signal) =>
      invoke("github_organization_get_membership", input, signal),
    setMembership: (input, signal) =>
      invoke("github_organization_set_membership", input, signal),
    removeMembership: (input, signal) =>
      invoke("github_organization_remove_membership", input, signal),
  };
}
