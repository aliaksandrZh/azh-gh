import type { GitHubOperationRegistry } from "./operation-registry.ts";

export interface GitHubRepositoryCoordinates {
  readonly owner: string;
  readonly repo: string;
}

export function repositoryPath(input: GitHubRepositoryCoordinates): string {
  return `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}`;
}

export function issuePath(
  input: GitHubRepositoryCoordinates & { readonly issueNumber: number },
): string {
  return `${repositoryPath(input)}/issues/${input.issueNumber}`;
}

export function pullRequestPath(
  input: GitHubRepositoryCoordinates & { readonly pullRequestNumber: number },
): string {
  return `${repositoryPath(input)}/pulls/${input.pullRequestNumber}`;
}

export function encodeRepositoryPath(path: string): string {
  if (
    path.startsWith("/") ||
    path.endsWith("/") ||
    path.split("/").some(segment => segment === "" || segment === "." || segment === "..")
  ) {
    throw new Error("Repository content path must be a relative path without empty or traversal segments");
  }
  return path.split("/").map(segment => encodeURIComponent(segment)).join("/");
}

export type GitHubOperationRegistryReference = GitHubOperationRegistry;
