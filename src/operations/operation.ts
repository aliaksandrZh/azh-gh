import type { GitHubGraphQLClient, GitHubRestClient } from "../client/github-api-types.ts";
import type { GitHubSecretEncryptionProvider } from "../client/github-client-options.ts";
import type { GitHubJsonSchema } from "./json-schema.ts";

export type GitHubOperationAccess = "read" | "write" | "destructive";

export interface GitHubOperationClient {
  readonly rest: GitHubRestClient;
  readonly graphql: GitHubGraphQLClient;
  readonly secretEncryptionProvider?: GitHubSecretEncryptionProvider;
}

export interface GitHubOperationContext {
  readonly github: GitHubOperationClient;
  readonly signal?: AbortSignal;
}

export interface GitHubOperationDescriptor {
  readonly name: string;
  readonly domain: string;
  readonly action: string;
  readonly description: string;
  readonly access: GitHubOperationAccess;
  readonly inputSchema: GitHubJsonSchema;
  readonly outputSchema?: GitHubJsonSchema;
}

export interface GitHubOperationDefinition<
  TInput extends Record<string, unknown> = Record<string, unknown>,
  TOutput = unknown,
> extends GitHubOperationDescriptor {
  readonly execute: (
    input: TInput,
    context: GitHubOperationContext,
  ) => TOutput | Promise<TOutput>;
}
