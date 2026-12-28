import { describe, expect, it } from "vitest";
import type {
  GitHubClientOptions,
  GitHubTokenProvider,
} from "./github-client-options.ts";

const staticTokenOptions = {
  token: "consumer-supplied-token",
} satisfies GitHubClientOptions;

const tokenProvider: GitHubTokenProvider = async () => "consumer-supplied-token";

const dynamicTokenOptions = {
  tokenProvider,
} satisfies GitHubClientOptions;

// @ts-expect-error A credential source is required.
const missingCredentials: GitHubClientOptions = {};

// @ts-expect-error Static token and provider are mutually exclusive.
const duplicateCredentials: GitHubClientOptions = {
  token: "consumer-supplied-token",
  tokenProvider,
};

describe("GitHubClientOptions", () => {
  it("accepts a consumer-supplied static token", () => {
    expect(staticTokenOptions.token).toBe("consumer-supplied-token");
  });

  it("accepts a synchronous or asynchronous consumer-supplied token provider", async () => {
    await expect(
      dynamicTokenOptions.tokenProvider({
        api: "rest",
        host: "api.github.com",
      }),
    ).resolves.toBe("consumer-supplied-token");
  });

  it("requires exactly one credential source at the type level", () => {
    expect(missingCredentials).toEqual({});
    expect(duplicateCredentials.token).toBe("consumer-supplied-token");
  });
});
