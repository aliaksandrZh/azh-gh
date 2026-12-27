import { describe, expect, it } from "vitest";
import { validateGitHubJsonSchema } from "./json-schema.ts";

describe("GitHub JSON Schema validation", () => {
  const schema = {
    type: "object" as const,
    properties: {
      owner: { type: "string" as const, minLength: 1 },
      repo: { type: "string" as const, minLength: 1 },
      page: { type: "integer" as const, minimum: 1, maximum: 100 },
      state: { type: "string" as const, enum: ["open", "closed"] },
      labels: {
        type: "array" as const,
        items: { type: "string" as const },
        maxItems: 3,
      },
    },
    required: ["owner", "repo"],
    additionalProperties: false,
  };

  it("accepts valid nested input", () => {
    expect(
      validateGitHubJsonSchema(schema, {
        owner: "octo-org",
        repo: "octo-repo",
        page: 2,
        state: "open",
        labels: ["bug", "triage"],
      }),
    ).toEqual([]);
  });

  it("reports all missing, invalid, and additional properties", () => {
    const issues = validateGitHubJsonSchema(schema, {
      owner: "",
      page: 0,
      state: "merged",
      labels: ["a", "b", "c", "d"],
      extra: true,
    });

    expect(issues).toEqual(
      expect.arrayContaining([
        { path: "$.owner", message: "Must contain at least 1 characters" },
        { path: "$.repo", message: "Required property is missing" },
        { path: "$.page", message: "Must be greater than or equal to 1" },
        { path: "$.state", message: 'Expected one of: "open", "closed"' },
        { path: "$.labels", message: "Must contain at most 3 items" },
        { path: "$.extra", message: "Additional properties are not allowed" },
      ]),
    );
  });

  it("validates additional properties against their value schema", () => {
    const issues = validateGitHubJsonSchema(
      {
        type: "object",
        properties: {
          query: {
            type: "object",
            additionalProperties: {
              type: ["string", "number", "boolean"] as never,
            },
          },
          headers: {
            type: "object",
            additionalProperties: { type: "string" },
          },
        },
        required: ["query", "headers"],
      },
      {
        query: { page: 2, state: "open", include: true },
        headers: { accept: "application/json", "if-none-match": 42 },
      },
    );

    expect(issues).toEqual([
      {
        path: "$.headers.if-none-match",
        message: "Expected string, received number",
      },
    ]);
  });

  it("rejects values with an incompatible root type", () => {
    expect(validateGitHubJsonSchema(schema, null)).toEqual([
      { path: "$", message: "Expected object, received null" },
    ]);
  });

  it("validates array item types", () => {
    const issues = validateGitHubJsonSchema(
      { type: "array", items: { type: "string" } },
      ["ok", 42],
    );

    expect(issues).toEqual([
      { path: "$[1]", message: "Expected string, received number" },
    ]);
  });
});
