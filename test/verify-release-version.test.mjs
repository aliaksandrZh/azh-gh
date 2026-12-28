import { describe, expect, it } from "vitest";
import { validateReleaseVersion } from "../scripts/verify-release-version.mjs";

describe("validateReleaseVersion", () => {
  it("accepts a tag that exactly matches the package version", () => {
    expect(validateReleaseVersion({
      eventName: "push",
      refName: "v0.0.1",
      requestedVersion: "",
      packageVersion: "0.0.1",
    })).toBe("0.0.1");
  });

  it("rejects a tag whose version differs from package.json", () => {
    expect(() => validateReleaseVersion({
      eventName: "push",
      refName: "v0.0.2",
      requestedVersion: "",
      packageVersion: "0.0.1",
    })).toThrow(/must exactly match/);
  });

  it("rejects a tag without the v prefix", () => {
    expect(() => validateReleaseVersion({
      eventName: "push",
      refName: "0.0.1",
      requestedVersion: "",
      packageVersion: "0.0.1",
    })).toThrow(/must exactly match/);
  });

  it("accepts manual dispatch with the exact package version", () => {
    expect(validateReleaseVersion({
      eventName: "workflow_dispatch",
      refName: "main",
      requestedVersion: "0.0.1",
      packageVersion: "0.0.1",
    })).toBe("0.0.1");
  });

  it("rejects manual dispatch with a mismatched or prefixed version", () => {
    expect(() => validateReleaseVersion({
      eventName: "workflow_dispatch",
      refName: "main",
      requestedVersion: "v0.0.1",
      packageVersion: "0.0.1",
    })).toThrow(/must exactly match/);
  });

  it("rejects unsupported workflow events", () => {
    expect(() => validateReleaseVersion({
      eventName: "pull_request",
      refName: "main",
      requestedVersion: "",
      packageVersion: "0.0.1",
    })).toThrow(/Unsupported release event/);
  });

  it("rejects an empty package version", () => {
    expect(() => validateReleaseVersion({
      eventName: "push",
      refName: "v0.0.1",
      requestedVersion: "",
      packageVersion: "",
    })).toThrow(/non-empty version/);
  });
});
