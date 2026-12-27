import type { GitHubJsonSchemaValidationIssue } from "./json-schema.ts";

export class GitHubOperationNotFoundError extends Error {
  readonly operationName: string;

  constructor(operationName: string) {
    super(`Unknown GitHub operation: ${operationName}`);
    this.name = "GitHubOperationNotFoundError";
    this.operationName = operationName;
  }
}

export class GitHubOperationInputError extends Error {
  readonly operationName: string;
  readonly issues: readonly GitHubJsonSchemaValidationIssue[];

  constructor(
    operationName: string,
    issues: readonly GitHubJsonSchemaValidationIssue[],
  ) {
    super(
      `Invalid input for GitHub operation '${operationName}': ` +
        issues.map(issue => `${issue.path}: ${issue.message}`).join("; "),
    );
    this.name = "GitHubOperationInputError";
    this.operationName = operationName;
    this.issues = issues;
  }
}
