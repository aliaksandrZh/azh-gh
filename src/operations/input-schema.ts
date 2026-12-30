import type { GitHubJsonSchema } from "./json-schema.ts";

export function stringProperty(
  description: string,
  minLength = 1,
): GitHubJsonSchema {
  return {
    type: "string",
    description,
    minLength,
  };
}

export function integerProperty(
  description: string,
  minimum = 1,
): GitHubJsonSchema {
  return {
    type: "integer",
    description,
    minimum,
  };
}

export function booleanProperty(description: string): GitHubJsonSchema {
  return { type: "boolean", description };
}

export function stringArrayProperty(description: string): GitHubJsonSchema {
  return {
    type: "array",
    description,
    items: { type: "string", minLength: 1 },
  };
}

export function objectArrayProperty(
  description: string,
  items: GitHubJsonSchema,
): GitHubJsonSchema {
  return {
    type: "array",
    description,
    items,
  };
}

export function objectInput(
  properties: Readonly<Record<string, GitHubJsonSchema>>,
  required: readonly string[],
): GitHubJsonSchema {
  return {
    type: "object",
    properties,
    required,
    additionalProperties: false,
  };
}

export const ownerRepoProperties = {
  owner: stringProperty("GitHub repository owner or organization name."),
  repo: stringProperty("GitHub repository name."),
} satisfies Readonly<Record<string, GitHubJsonSchema>>;

export const ownerRepoRequired = ["owner", "repo"] as const;
