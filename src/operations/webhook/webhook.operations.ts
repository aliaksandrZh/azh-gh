import type { GitHubQuery } from "../../client/github-api-types.ts";
import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  booleanProperty,
  integerProperty,
  objectInput,
  ownerRepoProperties,
  stringArrayProperty,
  stringProperty,
} from "../input-schema.ts";
import type {
  GitHubWebhook,
  GitHubWebhookConfig,
  GitHubWebhookDelivery,
} from "../github-domain-types.ts";

export interface GitHubRepositoryWebhookTarget {
  readonly owner: string;
  readonly repo: string;
}

export interface GitHubOrganizationWebhookTarget {
  readonly organization: string;
}

export interface GitHubWebhookConfigInput {
  readonly url?: string;
  readonly content_type?: "json" | "form";
  readonly secret?: string;
  readonly insecure_ssl?: "0" | "1";
}

export interface GitHubOrganizationWebhookConfigInput extends GitHubWebhookConfigInput {
  readonly username?: string;
  readonly password?: string;
}

export interface GitHubRepositoryWebhookUpdateInput {
  readonly config?: GitHubWebhookConfigInput;
  readonly events?: readonly string[];
  readonly add_events?: readonly string[];
  readonly remove_events?: readonly string[];
  readonly active?: boolean;
}

export interface GitHubOrganizationWebhookUpdateInput {
  readonly config?: GitHubOrganizationWebhookConfigInput;
  readonly events?: readonly string[];
  readonly active?: boolean;
}

export interface GitHubWebhookDeliveryListOptions {
  readonly per_page?: number;
  readonly cursor?: string;
  readonly status?: "success" | "failure";
}

export interface GitHubWebhookScopeApi<
  TTarget,
  TConfig extends GitHubWebhookConfigInput,
  TUpdate,
> {
  list(
    input: TTarget & { readonly per_page?: number; readonly page?: number },
    signal?: AbortSignal,
  ): Promise<readonly GitHubWebhook[]>;
  create(
    input: TTarget & {
      readonly config: TConfig & { readonly url: string };
      readonly events?: readonly string[];
      readonly active?: boolean;
    },
    signal?: AbortSignal,
  ): Promise<GitHubWebhook>;
  get(
    input: TTarget & { readonly hookId: number },
    signal?: AbortSignal,
  ): Promise<GitHubWebhook>;
  update(
    input: TTarget & { readonly hookId: number } & TUpdate,
    signal?: AbortSignal,
  ): Promise<GitHubWebhook>;
  delete(
    input: TTarget & { readonly hookId: number },
    signal?: AbortSignal,
  ): Promise<void>;
  getConfig(
    input: TTarget & { readonly hookId: number },
    signal?: AbortSignal,
  ): Promise<GitHubWebhookConfig>;
  updateConfig(
    input: TTarget & {
      readonly hookId: number;
      readonly config: TConfig;
    },
    signal?: AbortSignal,
  ): Promise<GitHubWebhookConfig>;
  listDeliveries(
    input: TTarget & { readonly hookId: number } & GitHubWebhookDeliveryListOptions,
    signal?: AbortSignal,
  ): Promise<readonly GitHubWebhookDelivery[]>;
  getDelivery(
    input: TTarget & { readonly hookId: number; readonly deliveryId: number },
    signal?: AbortSignal,
  ): Promise<GitHubWebhookDelivery>;
  redeliverDelivery(
    input: TTarget & { readonly hookId: number; readonly deliveryId: number },
    signal?: AbortSignal,
  ): Promise<void>;
  ping(
    input: TTarget & { readonly hookId: number },
    signal?: AbortSignal,
  ): Promise<void>;
}

export interface GitHubRepositoryWebhooksApi extends GitHubWebhookScopeApi<
  GitHubRepositoryWebhookTarget,
  GitHubWebhookConfigInput,
  GitHubRepositoryWebhookUpdateInput
> {
  testPush(
    input: GitHubRepositoryWebhookTarget & { readonly hookId: number },
    signal?: AbortSignal,
  ): Promise<void>;
}

export interface GitHubWebhooksApi {
  readonly repository: GitHubRepositoryWebhooksApi;
  readonly organization: GitHubWebhookScopeApi<
    GitHubOrganizationWebhookTarget,
    GitHubOrganizationWebhookConfigInput,
    GitHubOrganizationWebhookUpdateInput
  >;
}

type WebhookScope = "repository" | "organization";
type WebhookInput = Record<string, unknown>;

function requiredString(input: WebhookInput, key: string): string {
  const value = input[key];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Webhook operation requires ${key}`);
  }
  return value;
}

function requiredInteger(input: WebhookInput, key: string): number {
  const value = input[key];
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new Error(`Webhook operation requires a positive integer ${key}`);
  }
  return value;
}

function collectionPath(scope: WebhookScope, input: WebhookInput): string {
  if (scope === "repository") {
    return `/repos/${encodeURIComponent(requiredString(input, "owner"))}/${encodeURIComponent(requiredString(input, "repo"))}/hooks`;
  }
  return `/orgs/${encodeURIComponent(requiredString(input, "organization"))}/hooks`;
}

function webhookPath(scope: WebhookScope, input: WebhookInput): string {
  return `${collectionPath(scope, input)}/${requiredInteger(input, "hookId")}`;
}

function deliveryPath(scope: WebhookScope, input: WebhookInput): string {
  return `${webhookPath(scope, input)}/deliveries/${requiredInteger(input, "deliveryId")}`;
}

function targetSchema(scope: WebhookScope): ReturnType<typeof objectInput>["properties"] {
  return scope === "repository"
    ? ownerRepoProperties
    : { organization: stringProperty("Organization login.") };
}

function targetRequired(scope: WebhookScope): readonly string[] {
  return scope === "repository" ? ["owner", "repo"] : ["organization"];
}

function webhookConfigSchema(scope: WebhookScope, requireUrl: boolean) {
  const properties = {
    url: stringProperty("Webhook endpoint URL."),
    content_type: {
      type: "string" as const,
      enum: ["json", "form"],
      description: "Payload serialization format.",
    },
    secret: stringProperty("Webhook HMAC signing secret."),
    insecure_ssl: {
      type: "string" as const,
      enum: ["0", "1"],
      description: "Use 0 to verify TLS certificates; 1 disables verification and is not recommended.",
    },
    ...(scope === "organization"
      ? {
          username: stringProperty("Optional basic-auth username for the webhook endpoint."),
          password: stringProperty("Optional basic-auth password for the webhook endpoint."),
        }
      : {}),
  };
  return {
    type: "object" as const,
    properties,
    required: requireUrl ? ["url"] : [],
    additionalProperties: false,
  };
}

function createScopeOperations(scope: WebhookScope): readonly GitHubOperationDefinition<never, unknown>[] {
  const prefix = `github_webhook_${scope}`;
  const targetProperties = targetSchema(scope);
  const targetRequiredFields = targetRequired(scope);
  const identityProperties = {
    ...targetProperties,
    hookId: integerProperty("Webhook ID."),
  };
  const identityRequired = [...targetRequiredFields, "hookId"];
  const configSchema = webhookConfigSchema(scope, true);
  const partialConfigSchema = webhookConfigSchema(scope, false);
  const commonUpdateProperties = {
    config: partialConfigSchema,
    events: stringArrayProperty("Replace the webhook event subscription list."),
    active: booleanProperty("Enable or disable webhook deliveries."),
  };
  const updateProperties = scope === "repository"
    ? {
        ...commonUpdateProperties,
        add_events: stringArrayProperty("Add events to the existing subscription list."),
        remove_events: stringArrayProperty("Remove events from the existing subscription list."),
      }
    : commonUpdateProperties;

  return [
    {
      name: `${prefix}_list`,
      domain: "webhook",
      action: `${scope}-list`,
      description: `List webhooks configured for a ${scope}.`,
      access: "read",
      inputSchema: objectInput(
        {
          ...targetProperties,
          per_page: { type: "integer", minimum: 1, maximum: 100 },
          page: integerProperty("Page number.", 1),
        },
        targetRequiredFields,
      ),
      execute: async (
        input: WebhookInput,
        { github, signal },
      ): Promise<readonly GitHubWebhook[]> => {
        const response = await github.rest.request<readonly GitHubWebhook[]>({
          path: collectionPath(scope, input),
          query: {
            ...(input.per_page === undefined ? {} : { per_page: input.per_page as number }),
            ...(input.page === undefined ? {} : { page: input.page as number }),
          },
          signal,
        });
        return response.data ?? [];
      },
    },
    {
      name: `${prefix}_create`,
      domain: "webhook",
      action: `${scope}-create`,
      description: `Create a webhook for a ${scope}. The webhook signing secret is sent only in the request body.`,
      access: "write",
      inputSchema: objectInput(
        {
          ...targetProperties,
          config: configSchema,
          events: stringArrayProperty("Events that trigger deliveries. Defaults to push when omitted."),
          active: booleanProperty("Whether deliveries are enabled. Defaults to true when omitted."),
        },
        [...targetRequiredFields, "config"],
      ),
      execute: async (
        input: WebhookInput,
        { github, signal },
      ): Promise<GitHubWebhook> => {
        const response = await github.rest.request<GitHubWebhook>({
          method: "POST",
          path: collectionPath(scope, input),
          body: {
            name: "web",
            config: input.config,
            ...(input.events === undefined ? {} : { events: input.events }),
            ...(input.active === undefined ? {} : { active: input.active }),
          },
          signal,
        });
        return response.data as GitHubWebhook;
      },
    },
    {
      name: `${prefix}_get`,
      domain: "webhook",
      action: `${scope}-get`,
      description: `Get a webhook configured for a ${scope}.`,
      access: "read",
      inputSchema: objectInput(identityProperties, identityRequired),
      execute: async (
        input: WebhookInput,
        { github, signal },
      ): Promise<GitHubWebhook> => {
        const response = await github.rest.request<GitHubWebhook>({
          path: webhookPath(scope, input),
          signal,
        });
        return response.data as GitHubWebhook;
      },
    },
    {
      name: `${prefix}_update`,
      domain: "webhook",
      action: `${scope}-update`,
      description: scope === "repository"
        ? "Update repository webhook configuration and event subscriptions. Omitting a previously configured signing secret removes it; pass the existing or a replacement secret to retain signing."
        : "Update organization webhook configuration and event subscriptions. Omitting a previously configured signing secret removes it; pass the existing or a replacement secret to retain signing.",
      access: "write",
      inputSchema: objectInput(
        {
          ...identityProperties,
          ...updateProperties,
        },
        identityRequired,
      ),
      execute: async (
        input: WebhookInput,
        { github, signal },
      ): Promise<GitHubWebhook> => {
        const response = await github.rest.request<GitHubWebhook>({
          method: "PATCH",
          path: webhookPath(scope, input),
          body: {
            ...(input.config === undefined ? {} : { config: input.config }),
            ...(input.events === undefined ? {} : { events: input.events }),
            ...(input.active === undefined ? {} : { active: input.active }),
            ...(scope === "repository" && input.add_events !== undefined
              ? { add_events: input.add_events }
              : {}),
            ...(scope === "repository" && input.remove_events !== undefined
              ? { remove_events: input.remove_events }
              : {}),
          },
          signal,
        });
        return response.data as GitHubWebhook;
      },
    },
    {
      name: `${prefix}_delete`,
      domain: "webhook",
      action: `${scope}-delete`,
      description: `Delete a webhook configured for a ${scope}.`,
      access: "destructive",
      inputSchema: objectInput(identityProperties, identityRequired),
      execute: async (
        input: WebhookInput,
        { github, signal },
      ): Promise<void> => {
        await github.rest.request({
          method: "DELETE",
          path: webhookPath(scope, input),
          signal,
        });
      },
    },
    {
      name: `${prefix}_get_config`,
      domain: "webhook",
      action: `${scope}-get-config`,
      description: `Get a webhook's delivery configuration for a ${scope}. GitHub masks stored signing secrets in responses.`,
      access: "read",
      inputSchema: objectInput(identityProperties, identityRequired),
      execute: async (
        input: WebhookInput,
        { github, signal },
      ): Promise<GitHubWebhookConfig> => {
        const response = await github.rest.request<GitHubWebhookConfig>({
          path: `${webhookPath(scope, input)}/config`,
          signal,
        });
        return response.data as GitHubWebhookConfig;
      },
    },
    {
      name: `${prefix}_update_config`,
      domain: "webhook",
      action: `${scope}-update-config`,
      description: `Partially update a webhook's delivery configuration for a ${scope}. Secret values are write-only and masked in responses.`,
      access: "write",
      inputSchema: objectInput(
        {
          ...identityProperties,
          config: partialConfigSchema,
        },
        [...identityRequired, "config"],
      ),
      execute: async (
        input: WebhookInput,
        { github, signal },
      ): Promise<GitHubWebhookConfig> => {
        const response = await github.rest.request<GitHubWebhookConfig>({
          method: "PATCH",
          path: `${webhookPath(scope, input)}/config`,
          body: input.config as Record<string, unknown>,
          signal,
        });
        return response.data as GitHubWebhookConfig;
      },
    },
    {
      name: `${prefix}_list_deliveries`,
      domain: "webhook",
      action: `${scope}-list-deliveries`,
      description: `List recent deliveries for a ${scope} webhook. Delivery pagination uses the cursor returned in the Link response header.`,
      access: "read",
      inputSchema: objectInput(
        {
          ...identityProperties,
          per_page: { type: "integer", minimum: 1, maximum: 100 },
          cursor: stringProperty("Cursor from the Link response header for the next delivery page."),
          status: {
            type: "string",
            enum: ["success", "failure"],
            description: "Filter by delivery status code class.",
          },
        },
        identityRequired,
      ),
      execute: async (
        input: WebhookInput,
        { github, signal },
      ): Promise<readonly GitHubWebhookDelivery[]> => {
        const query: GitHubQuery = {
          ...(input.per_page === undefined ? {} : { per_page: input.per_page as number }),
          ...(input.cursor === undefined ? {} : { cursor: input.cursor as string }),
          ...(input.status === undefined ? {} : { status: input.status as "success" | "failure" }),
        };
        const response = await github.rest.request<readonly GitHubWebhookDelivery[]>({
          path: `${webhookPath(scope, input)}/deliveries`,
          query,
          signal,
        });
        return response.data ?? [];
      },
    },
    {
      name: `${prefix}_get_delivery`,
      domain: "webhook",
      action: `${scope}-get-delivery`,
      description: `Get one delivery attempt for a ${scope} webhook, including the recorded request and response payloads.`,
      access: "read",
      inputSchema: objectInput(
        {
          ...identityProperties,
          deliveryId: integerProperty("Webhook delivery ID."),
        },
        [...identityRequired, "deliveryId"],
      ),
      execute: async (
        input: WebhookInput,
        { github, signal },
      ): Promise<GitHubWebhookDelivery> => {
        const response = await github.rest.request<GitHubWebhookDelivery>({
          path: deliveryPath(scope, input),
          signal,
        });
        return response.data as GitHubWebhookDelivery;
      },
    },
    {
      name: `${prefix}_redeliver_delivery`,
      domain: "webhook",
      action: `${scope}-redeliver-delivery`,
      description: `Request redelivery of a previous webhook delivery for a ${scope}. GitHub accepts deliveries from the previous three days.`,
      access: "write",
      inputSchema: objectInput(
        {
          ...identityProperties,
          deliveryId: integerProperty("Webhook delivery ID."),
        },
        [...identityRequired, "deliveryId"],
      ),
      execute: async (
        input: WebhookInput,
        { github, signal },
      ): Promise<void> => {
        await github.rest.request({
          method: "POST",
          path: `${deliveryPath(scope, input)}/attempts`,
          signal,
        });
      },
    },
    {
      name: `${prefix}_ping`,
      domain: "webhook",
      action: `${scope}-ping`,
      description: `Send a ping event to a ${scope} webhook to verify its configuration.`,
      access: "write",
      inputSchema: objectInput(identityProperties, identityRequired),
      execute: async (
        input: WebhookInput,
        { github, signal },
      ): Promise<void> => {
        await github.rest.request({
          method: "POST",
          path: `${webhookPath(scope, input)}/pings`,
          signal,
        });
      },
    },
  ] satisfies readonly GitHubOperationDefinition<never, unknown>[];
}

function createRepositoryTestOperation(): GitHubOperationDefinition<never, unknown> {
  return {
    name: "github_webhook_repository_test_push",
    domain: "webhook",
    action: "repository-test-push",
    description: "Trigger the configured repository webhook with the latest push to the repository. No test POST is generated unless the hook subscribes to push events.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        hookId: integerProperty("Webhook ID."),
      },
      ["owner", "repo", "hookId"],
    ),
    execute: async (
      input: WebhookInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "POST",
        path: `${webhookPath("repository", input)}/tests`,
        signal,
      });
    },
  };
}

export function registerWebhooksOperations(
  registry: GitHubOperationRegistry,
): GitHubWebhooksApi {
  registry.registerMany([
    ...createScopeOperations("repository"),
    createRepositoryTestOperation(),
    ...createScopeOperations("organization"),
  ]);

  const invoke = <TOutput>(
    name: string,
    input: object,
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(
    name,
    input as Record<string, unknown>,
    signal,
  );

  function createScopeApi<TTarget, TConfig extends GitHubWebhookConfigInput, TUpdate>(
    scope: WebhookScope,
  ): GitHubWebhookScopeApi<TTarget, TConfig, TUpdate> {
    const prefix = `github_webhook_${scope}`;
    return {
      list: (input, signal) =>
        invoke(`${prefix}_list`, input as object, signal),
      create: (input, signal) =>
        invoke(`${prefix}_create`, input as object, signal),
      get: (input, signal) =>
        invoke(`${prefix}_get`, input as object, signal),
      update: (input, signal) =>
        invoke(`${prefix}_update`, input as object, signal),
      delete: (input, signal) =>
        invoke(`${prefix}_delete`, input as object, signal),
      getConfig: (input, signal) =>
        invoke(`${prefix}_get_config`, input as object, signal),
      updateConfig: (input, signal) =>
        invoke(`${prefix}_update_config`, input as object, signal),
      listDeliveries: (input, signal) =>
        invoke(`${prefix}_list_deliveries`, input as object, signal),
      getDelivery: (input, signal) =>
        invoke(`${prefix}_get_delivery`, input as object, signal),
      redeliverDelivery: (input, signal) =>
        invoke(`${prefix}_redeliver_delivery`, input as object, signal),
      ping: (input, signal) =>
        invoke(`${prefix}_ping`, input as object, signal),
    };
  }

  const repository = createScopeApi<
    GitHubRepositoryWebhookTarget,
    GitHubWebhookConfigInput,
    GitHubRepositoryWebhookUpdateInput
  >("repository");
  return {
    repository: {
      ...repository,
      testPush: (input, signal) =>
        invoke("github_webhook_repository_test_push", input, signal),
    },
    organization: createScopeApi<
      GitHubOrganizationWebhookTarget,
      GitHubOrganizationWebhookConfigInput,
      GitHubOrganizationWebhookUpdateInput
    >("organization"),
  };
}
