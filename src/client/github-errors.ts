import type { GitHubRateLimit } from "./github-api-types.ts";

export class GitHubConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GitHubConfigurationError";
  }
}

export class GitHubCredentialError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GitHubCredentialError";
  }
}

export class GitHubAbortError extends Error {
  constructor() {
    super("The GitHub request was aborted");
    this.name = "GitHubAbortError";
  }
}

export class GitHubTimeoutError extends Error {
  readonly timeoutMs: number;

  constructor(timeoutMs: number) {
    super(`The GitHub request timed out after ${timeoutMs} ms`);
    this.name = "GitHubTimeoutError";
    this.timeoutMs = timeoutMs;
  }
}

export class GitHubTransportError extends Error {
  readonly method: string;
  readonly url: string;

  constructor(method: string, url: string) {
    super(`The GitHub ${method} request failed before an HTTP response was received`);
    this.name = "GitHubTransportError";
    this.method = method;
    this.url = url;
  }
}

export interface GitHubValidationError {
  readonly resource?: string;
  readonly field?: string;
  readonly code?: string;
  readonly message?: string;
}

export interface GitHubHttpErrorOptions {
  readonly method: string;
  readonly url: string;
  readonly status: number;
  readonly statusText: string;
  readonly message: string;
  readonly requestId: string | null;
  readonly rateLimit: GitHubRateLimit | null;
  readonly validationErrors: readonly GitHubValidationError[];
}

export class GitHubHttpError extends Error {
  readonly method: string;
  readonly url: string;
  readonly status: number;
  readonly statusText: string;
  readonly requestId: string | null;
  readonly rateLimit: GitHubRateLimit | null;
  readonly validationErrors: readonly GitHubValidationError[];

  constructor(options: GitHubHttpErrorOptions) {
    super(options.message);
    this.name = "GitHubHttpError";
    this.method = options.method;
    this.url = options.url;
    this.status = options.status;
    this.statusText = options.statusText;
    this.requestId = options.requestId;
    this.rateLimit = options.rateLimit;
    this.validationErrors = options.validationErrors;
  }
}

export class GitHubResponseError extends Error {
  readonly status: number;
  readonly requestId: string | null;

  constructor(status: number, requestId: string | null) {
    super(`GitHub returned a non-JSON response for a JSON API request (HTTP ${status})`);
    this.name = "GitHubResponseError";
    this.status = status;
    this.requestId = requestId;
  }
}

export class GitHubPaginationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GitHubPaginationError";
  }
}

import type { GitHubGraphQLErrorDetail } from "./github-api-types.ts";

export class GitHubGraphQLExecutionError extends Error {
  readonly data: unknown;
  readonly errors: readonly GitHubGraphQLErrorDetail[];

  constructor(
    data: unknown,
    errors: readonly GitHubGraphQLErrorDetail[],
  ) {
    super(errors.map(error => error.message).join("; ") || "GitHub GraphQL execution failed");
    this.name = "GitHubGraphQLExecutionError";
    this.data = data;
    this.errors = errors;
  }
}

export class GitHubRedirectError extends GitHubConfigurationError {
  constructor(message: string) {
    super(message);
    this.name = "GitHubRedirectError";
  }
}
