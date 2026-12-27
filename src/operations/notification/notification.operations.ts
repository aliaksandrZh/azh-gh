import type { GitHubOperationDefinition } from "../operation.ts";
import { GitHubOperationRegistry } from "../operation-registry.ts";
import {
  booleanProperty,
  integerProperty,
  objectInput,
  ownerRepoProperties,
  stringProperty,
} from "../input-schema.ts";
import type { GitHubQuery } from "../../client/github-api-types.ts";
import type {
  GitHubNotificationThread,
  GitHubNotificationSubscription,
} from "../github-domain-types.ts";

type NotificationListInput = {
  readonly all?: boolean;
  readonly is_done?: boolean;
  readonly participating?: boolean;
  readonly since?: string;
  readonly before?: string;
  readonly per_page?: number;
  readonly page?: number;
};

type RepositoryNotificationListInput = NotificationListInput & {
  readonly owner: string;
  readonly repo: string;
};

type NotificationThreadIdentity = {
  readonly threadId: string;
};

type MarkNotificationsReadInput = {
  readonly last_read_at?: string;
  readonly read?: boolean;
};

type MarkRepositoryNotificationsReadInput = {
  readonly owner: string;
  readonly repo: string;
  readonly last_read_at?: string;
};

type ThreadSubscriptionUpdateInput = NotificationThreadIdentity & {
  readonly ignored: boolean;
};

export interface GitHubNotificationsApi {
  list(input?: NotificationListInput, signal?: AbortSignal): Promise<readonly GitHubNotificationThread[]>;
  listForRepository(
    input: RepositoryNotificationListInput,
    signal?: AbortSignal,
  ): Promise<readonly GitHubNotificationThread[]>;
  getThread(
    input: NotificationThreadIdentity,
    signal?: AbortSignal,
  ): Promise<GitHubNotificationThread>;
  markAllAsRead(
    input?: MarkNotificationsReadInput,
    signal?: AbortSignal,
  ): Promise<void>;
  markThreadAsRead(
    input: NotificationThreadIdentity,
    signal?: AbortSignal,
  ): Promise<void>;
  markThreadAsDone(
    input: NotificationThreadIdentity,
    signal?: AbortSignal,
  ): Promise<void>;
  getThreadSubscription(
    input: NotificationThreadIdentity,
    signal?: AbortSignal,
  ): Promise<GitHubNotificationSubscription>;
  setThreadSubscription(
    input: ThreadSubscriptionUpdateInput,
    signal?: AbortSignal,
  ): Promise<GitHubNotificationSubscription>;
  deleteThreadSubscription(
    input: NotificationThreadIdentity,
    signal?: AbortSignal,
  ): Promise<void>;
  markRepositoryAsRead(
    input: MarkRepositoryNotificationsReadInput,
    signal?: AbortSignal,
  ): Promise<void>;
}

const notificationListProperties = {
  all: booleanProperty("Include notifications already marked as read."),
  is_done: booleanProperty("Filter by done state. Use with all=true."),
  participating: booleanProperty("Include only threads where the user is participating or mentioned."),
  since: stringProperty("Only include notifications updated after this ISO 8601 timestamp."),
  before: stringProperty("Only include notifications updated before this ISO 8601 timestamp."),
  per_page: { type: "integer" as const, minimum: 1, maximum: 100 },
  page: integerProperty("Page number.", 1),
};

const notificationThreadProperties = {
  threadId: stringProperty("Notification thread ID returned by the notifications API."),
};

function notificationQuery(input: NotificationListInput): GitHubQuery {
  return {
    ...(input.all === undefined ? {} : { all: input.all }),
    ...(input.is_done === undefined ? {} : { is_done: input.is_done }),
    ...(input.participating === undefined ? {} : { participating: input.participating }),
    ...(input.since === undefined ? {} : { since: input.since }),
    ...(input.before === undefined ? {} : { before: input.before }),
    ...(input.per_page === undefined ? {} : { per_page: input.per_page }),
    ...(input.page === undefined ? {} : { page: input.page }),
  };
}

function notificationThreadPath(threadId: string): string {
  return `/notifications/threads/${encodeURIComponent(threadId)}`;
}

const notificationOperations = [
  {
    name: "github_notification_list",
    domain: "notification",
    action: "list",
    description: "List notifications for the authenticated user.",
    access: "read",
    inputSchema: objectInput(
      notificationListProperties,
      [],
    ),
    execute: async (
      input: NotificationListInput,
      { github, signal },
    ): Promise<readonly GitHubNotificationThread[]> => {
      const response = await github.rest.request<readonly GitHubNotificationThread[]>({
        path: "/notifications",
        query: notificationQuery(input),
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_notification_list_repository",
    domain: "notification",
    action: "list-repository",
    description: "List notifications for the authenticated user in a repository.",
    access: "read",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        ...notificationListProperties,
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: RepositoryNotificationListInput,
      { github, signal },
    ): Promise<readonly GitHubNotificationThread[]> => {
      const response = await github.rest.request<readonly GitHubNotificationThread[]>({
        path: `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/notifications`,
        query: notificationQuery(input),
        signal,
      });
      return response.data ?? [];
    },
  },
  {
    name: "github_notification_get_thread",
    domain: "notification",
    action: "get-thread",
    description: "Get a notification thread.",
    access: "read",
    inputSchema: objectInput(notificationThreadProperties, ["threadId"]),
    execute: async (
      input: NotificationThreadIdentity,
      { github, signal },
    ): Promise<GitHubNotificationThread> => {
      const response = await github.rest.request<GitHubNotificationThread>({
        path: notificationThreadPath(input.threadId),
        signal,
      });
      return response.data as GitHubNotificationThread;
    },
  },
  {
    name: "github_notification_mark_all_as_read",
    domain: "notification",
    action: "mark-all-as-read",
    description: "Mark all notifications for the authenticated user as read, optionally bounded by last_read_at.",
    access: "write",
    inputSchema: objectInput(
      {
        last_read_at: stringProperty("Only mark notifications updated up to this ISO 8601 timestamp."),
        read: booleanProperty("Whether notifications should be marked as read."),
      },
      [],
    ),
    execute: async (
      input: MarkNotificationsReadInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "PUT",
        path: "/notifications",
        body: {
          ...(input.last_read_at === undefined ? {} : { last_read_at: input.last_read_at }),
          ...(input.read === undefined ? {} : { read: input.read }),
        },
        signal,
      });
    },
  },
  {
    name: "github_notification_mark_thread_as_read",
    domain: "notification",
    action: "mark-thread-as-read",
    description: "Mark a notification thread as read.",
    access: "write",
    inputSchema: objectInput(notificationThreadProperties, ["threadId"]),
    execute: async (
      input: NotificationThreadIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "PATCH",
        path: notificationThreadPath(input.threadId),
        signal,
      });
    },
  },
  {
    name: "github_notification_mark_thread_as_done",
    domain: "notification",
    action: "mark-thread-as-done",
    description: "Mark a notification thread as done.",
    access: "write",
    inputSchema: objectInput(notificationThreadProperties, ["threadId"]),
    execute: async (
      input: NotificationThreadIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: notificationThreadPath(input.threadId),
        signal,
      });
    },
  },
  {
    name: "github_notification_get_thread_subscription",
    domain: "notification",
    action: "get-thread-subscription",
    description: "Get the authenticated user's subscription state for a notification thread.",
    access: "read",
    inputSchema: objectInput(notificationThreadProperties, ["threadId"]),
    execute: async (
      input: NotificationThreadIdentity,
      { github, signal },
    ): Promise<GitHubNotificationSubscription> => {
      const response = await github.rest.request<GitHubNotificationSubscription>({
        path: `${notificationThreadPath(input.threadId)}/subscription`,
        signal,
      });
      return response.data as GitHubNotificationSubscription;
    },
  },
  {
    name: "github_notification_set_thread_subscription",
    domain: "notification",
    action: "set-thread-subscription",
    description: "Set whether future notifications for a thread should be ignored.",
    access: "write",
    inputSchema: objectInput(
      {
        ...notificationThreadProperties,
        ignored: booleanProperty("Whether to ignore future notifications for this thread."),
      },
      ["threadId", "ignored"],
    ),
    execute: async (
      input: ThreadSubscriptionUpdateInput,
      { github, signal },
    ): Promise<GitHubNotificationSubscription> => {
      const response = await github.rest.request<GitHubNotificationSubscription>({
        method: "PUT",
        path: `${notificationThreadPath(input.threadId)}/subscription`,
        body: { ignored: input.ignored },
        signal,
      });
      return response.data as GitHubNotificationSubscription;
    },
  },
  {
    name: "github_notification_delete_thread_subscription",
    domain: "notification",
    action: "delete-thread-subscription",
    description: "Delete the authenticated user's subscription to a notification thread.",
    access: "write",
    inputSchema: objectInput(notificationThreadProperties, ["threadId"]),
    execute: async (
      input: NotificationThreadIdentity,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "DELETE",
        path: `${notificationThreadPath(input.threadId)}/subscription`,
        signal,
      });
    },
  },
  {
    name: "github_notification_mark_repository_as_read",
    domain: "notification",
    action: "mark-repository-as-read",
    description: "Mark notifications in a repository as read, optionally bounded by last_read_at.",
    access: "write",
    inputSchema: objectInput(
      {
        ...ownerRepoProperties,
        last_read_at: stringProperty("Only mark notifications updated up to this ISO 8601 timestamp."),
      },
      ["owner", "repo"],
    ),
    execute: async (
      input: MarkRepositoryNotificationsReadInput,
      { github, signal },
    ): Promise<void> => {
      await github.rest.request({
        method: "PUT",
        path: `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/notifications`,
        body: input.last_read_at === undefined ? {} : { last_read_at: input.last_read_at },
        signal,
      });
    },
  },
] satisfies readonly GitHubOperationDefinition<never, unknown>[];

export function registerNotificationOperations(
  registry: GitHubOperationRegistry,
): GitHubNotificationsApi {
  registry.registerMany(notificationOperations);

  const invoke = <TOutput>(
    name: string,
    input: object = {},
    signal?: AbortSignal,
  ): Promise<TOutput> => registry.invoke<TOutput>(
    name,
    input as Record<string, unknown>,
    signal,
  );

  return {
    list: (input = {}, signal) =>
      invoke("github_notification_list", input, signal),
    listForRepository: (input, signal) =>
      invoke("github_notification_list_repository", input, signal),
    getThread: (input, signal) =>
      invoke("github_notification_get_thread", input, signal),
    markAllAsRead: (input = {}, signal) =>
      invoke("github_notification_mark_all_as_read", input, signal),
    markThreadAsRead: (input, signal) =>
      invoke("github_notification_mark_thread_as_read", input, signal),
    markThreadAsDone: (input, signal) =>
      invoke("github_notification_mark_thread_as_done", input, signal),
    getThreadSubscription: (input, signal) =>
      invoke("github_notification_get_thread_subscription", input, signal),
    setThreadSubscription: (input, signal) =>
      invoke("github_notification_set_thread_subscription", input, signal),
    deleteThreadSubscription: (input, signal) =>
      invoke("github_notification_delete_thread_subscription", input, signal),
    markRepositoryAsRead: (input, signal) =>
      invoke("github_notification_mark_repository_as_read", input, signal),
  };
}
