import type {
  GitHubGraphQLClient,
  GitHubRestClient,
} from "../client/github-api-types.ts";
import type { GitHubJsonSchema } from "./json-schema.ts";

export type GitHubOperationAccess = "read" | "write" | "destructive";

export interface GitHubOperationClient {
  readonly rest: GitHubRestClient;
  readonly graphql: GitHubGraphQLClient;
}

export interface GitHubOperationContext {
  readonly github: GitHubOperationClient;
  readonly signal?: AbortSignal;
}

export interface GitHubOperationDescriptor {
  /** Stable machine-readable operation identifier. */
  readonly name: string;
  /** Domain namespace, for example "repository" or "pull-request". */
  readonly domain: string;
  /** Action within the domain, for example "list" or "delete". */
  readonly action: string;
  readonly description: string;
  readonly access: GitHubOperationAccess;
  readonly inputSchema: GitHubJsonSchema;
  readonly outputSchema?: GitHubJsonSchema;
}

export interface GitHubOperationDefinition<
  TInput extends object = Record<string, unknown>,
  TOutput = unknown,
> extends GitHubOperationDescriptor {
  readonly execute: (
    input: TInput,
    context: GitHubOperationContext,
  ) => TOutput | Promise<TOutput>;
}
