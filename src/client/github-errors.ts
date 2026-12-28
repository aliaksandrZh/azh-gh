export class GitHubConfigurationError extends Error {
  readonly code = "GITHUB_CONFIGURATION_ERROR";

  constructor(message: string) {
    super(message);
    this.name = "GitHubConfigurationError";
  }
}

export class GitHubCredentialError extends Error {
  readonly code = "GITHUB_CREDENTIAL_ERROR";

  constructor(message: string) {
    super(message);
    this.name = "GitHubCredentialError";
  }
}
