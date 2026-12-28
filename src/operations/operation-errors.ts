import type { GitHubJsonSchemaValidationIssue } from "./json-schema.ts";

export abstract class GitHubOperationRegistryError extends Error {
  readonly code: string;

  protected constructor(name: string, code: string, message: string) {
    super(message);
    this.name = name;
    this.code = code;
  }
}

export class GitHubOperationDefinitionError extends GitHubOperationRegistryError {
  readonly operationName: string | null;

  constructor(message: string, operationName: string | null = null) {
    super(
      "GitHubOperationDefinitionError",
      "GITHUB_OPERATION_DEFINITION_ERROR",
      message,
    );
    this.operationName = operationName;
  }
}

export class GitHubOperationAlreadyRegisteredError extends GitHubOperationRegistryError {
  readonly operationName: string;

  constructor(operationName: string) {
    super(
      "GitHubOperationAlreadyRegisteredError",
      "GITHUB_OPERATION_ALREADY_REGISTERED",
      "GitHub operation '" + operationName + "' is already registered",
    );
    this.operationName = operationName;
  }
}

export class GitHubOperationNotFoundError extends GitHubOperationRegistryError {
  readonly operationName: string;

  constructor(operationName: string) {
    super(
      "GitHubOperationNotFoundError",
      "GITHUB_OPERATION_NOT_FOUND",
      "Unknown GitHub operation: " + operationName,
    );
    this.operationName = operationName;
  }
}

export class GitHubOperationInputError extends GitHubOperationRegistryError {
  readonly operationName: string;
  readonly issues: readonly GitHubJsonSchemaValidationIssue[];

  constructor(
    operationName: string,
    issues: readonly GitHubJsonSchemaValidationIssue[],
  ) {
    const snapshot = Object.freeze(issues.map(issue => Object.freeze({ ...issue })));
    super(
      "GitHubOperationInputError",
      "GITHUB_OPERATION_INPUT_ERROR",
      "Invalid input for GitHub operation '" + operationName + "': " +
        snapshot.map(issue => issue.path + ": " + issue.message).join("; "),
    );
    this.operationName = operationName;
    this.issues = snapshot;
  }
}
