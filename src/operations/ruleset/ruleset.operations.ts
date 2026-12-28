import { GitHubConfigurationError } from "../../client/github-errors.ts";
import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import type { GitHubJsonSchema } from "../json-schema.ts";
import {
  booleanProperty,
  integerProperty,
  objectInput,
  stringProperty,
} from "../input-schema.ts";
import type { GitHubApiRecord, GitHubRuleset } from "../github-domain-types.ts";

export type GitHubRulesetScope = "repository" | "organization";

type RulesetTarget = {
  readonly scope: GitHubRulesetScope;
  readonly owner: string;
  readonly repo?: string;
};

type RulesetListInput = RulesetTarget & {
  readonly includes_parents?: boolean;
  readonly per_page?: number;
  readonly page?: number;
};

type RulesetIdentity = RulesetTarget & {
  readonly rulesetId: number;
  readonly includes_parents?: boolean;
};

type RulesetCreateInput = RulesetTarget & {
  readonly ruleset: GitHubApiRecord;
};

type RulesetUpdateInput = RulesetIdentity & {
  readonly ruleset: GitHubApiRecord;
};

export interface GitHubRulesetsApi {
  list(input: RulesetListInput, signal?: AbortSignal): Promise<readonly GitHubRuleset[]>;
  get(input: RulesetIdentity, signal?: AbortSignal): Promise<GitHubRuleset>;
  create(input: RulesetCreateInput, signal?: AbortSignal): Promise<GitHubRuleset>;
  update(input: RulesetUpdateInput, signal?: AbortSignal): Promise<GitHubRuleset>;
  delete(input: RulesetIdentity, signal?: AbortSignal): Promise<void>;
}

function rulesetCollectionPath(input: RulesetTarget): string {
  const owner = encodeURIComponent(input.owner);

  if (input.scope === "organization") {
    if (input.repo !== undefined) {
      throw new GitHubConfigurationError("Organization rulesets do not accept a repository name");
    }
    return `/orgs/${owner}/rulesets`;
  }

  if (typeof input.repo !== "string" || input.repo === "") {
    throw new GitHubConfigurationError("Repository rulesets require a repository name");
  }

  return `/repos/${owner}/${encodeURIComponent(input.repo)}/rulesets`;
}

const rulesetTargetProperties: Readonly<Record<string, GitHubJsonSchema>> = {
  scope: {
    type: "string",
    enum: ["repository", "organization"],
    description: "Whether the ruleset belongs to a repository or an organization.",
  },
  owner: stringProperty("Repository owner or organization login."),
  repo: stringProperty("Required for repository scope; not accepted for organization scope."),
};

const rulesetTargetRequired = ["scope", "owner"] as const;

const rulesetProperties = {
  ruleset: {
    type: "object" as const,
    description: "GitHub ruleset payload. Use GitHub's documented fields for name, target, enforcement, bypass_actors, conditions, and rules.",
    additionalProperties: true,
  },
};

const rulesetOperations = [
  {
    name: "github_ruleset_list",
    domain: "ruleset",
    action: "list",
    description: "List rulesets for a repository or organization.",
    access: "read",
    inputSchema: objectInput(
      {
        ...rulesetTargetProperties,
        includes_parents: booleanProperty("For repository scope, include rulesets inherited from the parent organization."),
        per_page: integerProperty("Number of rulesets per page.", 1),
        page: integerProperty("Page number.", 1),
      },
      rulesetTargetRequired,
    ),
    execute: async (
      input: RulesetListInput,
      { github, signal },
    ): Promise<readonly GitHubRuleset[]> => {
      const response = await github.rest.request<readonly GitHubRuleset[]>({
        path: rulesetCollectionPath(input),
        query: {
          ...(input.scope === "repository" && input.includes_parents !== undefined
            ? { includes_parents: input.includes_parents }
            : {}),
          ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
          ...(input.page === undefined ? {} : { page: input.page }),
        },
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_ruleset_get",
    domain: "ruleset",
    action: "get",
    description: "Get a repository or organization ruleset by ID.",
    access: "read",
    inputSchema: objectInput(
      {
        ...rulesetTargetProperties,
        rulesetId: integerProperty("Ruleset ID."),
        includes_parents: booleanProperty("For repository scope, include inherited ruleset details."),
      },
      [...rulesetTargetRequired, "rulesetId"],
    ),
    execute: async (
      input: RulesetIdentity,
      { github, signal },
    ): Promise<GitHubRuleset> => {
      const response = await github.rest.request<GitHubRuleset>({
        path: `${rulesetCollectionPath(input)}/${input.rulesetId}`,
        query: input.scope === "repository" && input.includes_parents !== undefined
          ? { includes_parents: input.includes_parents }
          : undefined,
        signal,
      });
      return response.data as GitHubRuleset;
    },
  },
  {
    name: "github_ruleset_create",
    domain: "ruleset",
    action: "create",
    description: "Create a repository or organization ruleset.",
    access: "write",
    inputSchema: objectInput(
      {
        ...rulesetTargetProperties,
        ...rulesetProperties,
      },
      [...rulesetTargetRequired, "ruleset"],
    ),
    execute: async (
      input: RulesetCreateInput,
      { github, signal },
    ): Promise<GitHubRuleset> => {
      const response = await github.rest.request<GitHubRuleset>({
        method: "POST",
        path: rulesetCollectionPath(input),
        body: input.ruleset,
        signal,
      });
      return response.data as GitHubRuleset;
    },
  },
  {
    name: "github_ruleset_update",
    domain: "ruleset",
    action: "update",
    description: "Replace a repository or organization ruleset.",
    access: "write",
    inputSchema: objectInput(
      {
        ...rulesetTargetProperties,
        rulesetId: integerProperty("Ruleset ID."),
        ...rulesetProperties,
      },
      [...rulesetTargetRequired, "rulesetId", "ruleset"],
    ),
    execute: async (
      input: RulesetUpdateInput,
      { github, signal },
    ): Promise<GitHubRuleset> => {
      const response = await github.rest.request<GitHubRuleset>({
        method: "PUT",
        path: `${rulesetCollectionPath(input)}/${input.rulesetId}`,
        body: input.ruleset,
        signal,
      });
      return response.data as GitHubRuleset;
    },
  },
  {
    name: "github_ruleset_delete",
    domain: "ruleset",
    action: "delete",
    description: "Delete a repository or organization ruleset.",
    access: "destructive",
    inputSchema: objectInput(
      {
        ...rulesetTargetProperties,
        rulesetId: integerProperty("Ruleset ID."),
      },
      [...rulesetTargetRequired, "rulesetId"],
    ),
    execute: async (
      input: RulesetIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${rulesetCollectionPath(input)}/${input.rulesetId}`,
        signal,
      });
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerRulesetOperations(
  registry: GitHubOperationRegistry,
): GitHubRulesetsApi {
  registry.registerMany(rulesetOperations);

  const invoke = <TOutput>(
    name: string,
    input: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(name, input, signal);

  return {
    list: (input, signal) =>
      invoke("github_ruleset_list", input, signal),
    get: (input, signal) =>
      invoke("github_ruleset_get", input, signal),
    create: (input, signal) =>
      invoke("github_ruleset_create", input, signal),
    update: (input, signal) =>
      invoke("github_ruleset_update", input, signal),
    delete: (input, signal) =>
      invoke("github_ruleset_delete", input, signal),
  };
}
