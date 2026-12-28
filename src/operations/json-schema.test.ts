import { describe, expect, it } from "vitest";
import {
  GitHubJsonSchemaDefinitionError,
  GitHubJsonValueError,
  cloneGitHubJsonObject,
  snapshotGitHubJsonSchema,
  validateGitHubJsonSchema,
} from "./json-schema.ts";

describe("GitHub JSON Schema validation", () => {
  const schema = {
    type: "object" as const,
    properties: {
      owner: { type: "string" as const, minLength: 1 },
      repository: {
        type: "object" as const,
        properties: {
          name: { type: "string" as const, minLength: 1 },
          private: { type: "boolean" as const },
        },
        required: ["name", "private"],
        additionalProperties: false,
      },
      page: { type: "integer" as const, minimum: 1, maximum: 100 },
      state: { type: "string" as const, enum: ["open", "closed"] },
      labels: {
        type: "array" as const,
        items: { type: "string" as const, minLength: 1 },
        maxItems: 3,
      },
    },
    required: ["owner", "repository"],
    additionalProperties: false,
  };

  it("accepts valid nested JSON-compatible input", () => {
    expect(validateGitHubJsonSchema(schema, {
      owner: "octo-org",
      repository: { name: "octo-repo", private: false },
      page: 2,
      state: "open",
      labels: ["bug", "triage"],
    })).toEqual([]);
  });

  it("reports all missing, invalid, and additional properties with their paths", () => {
    const issues = validateGitHubJsonSchema(schema, {
      owner: "",
      repository: { name: "", extra: true },
      page: 0,
      state: "merged",
      labels: ["a", "", "c", "d"],
      extra: true,
    });

    expect(issues).toEqual(expect.arrayContaining([
      { path: "$.owner", message: "Must contain at least 1 characters" },
      { path: "$.repository.name", message: "Must contain at least 1 characters" },
      { path: "$.repository.private", message: "Required property is missing" },
      { path: "$.repository.extra", message: "Additional properties are not allowed" },
      { path: "$.page", message: "Must be greater than or equal to 1" },
      { path: "$.state", message: 'Expected one of: "open", "closed"' },
      { path: "$.labels", message: "Must contain at most 3 items" },
      { path: "$.labels[1]", message: "Must contain at least 1 characters" },
      { path: "$.extra", message: "Additional properties are not allowed" },
    ]));
    expect(Object.isFrozen(issues)).toBe(true);
    expect(issues.every(Object.isFrozen)).toBe(true);
  });

  it("validates additional properties against a nested value schema", () => {
    const issues = validateGitHubJsonSchema({
      type: "object",
      properties: {
        query: {
          type: "object",
          additionalProperties: { type: ["string", "number", "boolean"] },
        },
        headers: {
          type: "object",
          additionalProperties: { type: "string" },
        },
      },
      required: ["query", "headers"],
    }, {
      query: { page: 2, state: "open", include: true },
      headers: { accept: "application/json", "if-none-match": 42 },
    });

    expect(issues).toEqual([
      { path: '$.headers["if-none-match"]', message: "Expected string, received number" },
    ]);
  });

  it("supports type unions and nullable values", () => {
    expect(validateGitHubJsonSchema({
      type: ["string", "null"],
    }, null)).toEqual([]);
    expect(validateGitHubJsonSchema({
      type: "string",
      nullable: true,
    }, null)).toEqual([]);
    expect(validateGitHubJsonSchema({
      type: ["string", "integer"],
    }, 3)).toEqual([]);
    expect(validateGitHubJsonSchema({
      type: ["string", "integer"],
    }, false)).toEqual([
      { path: "$", message: "Expected string or integer, received boolean" },
    ]);
  });

  it("distinguishes integers from finite numbers", () => {
    expect(validateGitHubJsonSchema({ type: "integer" }, 1.5)).toEqual([
      { path: "$", message: "Expected integer, received number" },
    ]);
    expect(validateGitHubJsonSchema({ type: "number" }, Number.POSITIVE_INFINITY)).toEqual([
      { path: "$", message: "Numbers must be finite" },
    ]);
  });

  it("counts string length by Unicode code points", () => {
    expect(validateGitHubJsonSchema({ type: "string", minLength: 1, maxLength: 1 }, "😀")).toEqual([]);
  });

  it("validates array item types and non-index paths", () => {
    expect(validateGitHubJsonSchema({
      type: "object",
      properties: {
        "filter.value": { type: "array", items: { type: "string" } },
      },
    }, {
      "filter.value": ["ok", 42],
    })).toEqual([
      { path: '$["filter.value"][1]', message: "Expected string, received number" },
    ]);
  });

  it("rejects a root value which is not an object when cloning operation input", () => {
    expect(() => cloneGitHubJsonObject(null)).toThrow(GitHubJsonValueError);
    expect(() => cloneGitHubJsonObject(["not", "an", "object"])).toThrow(GitHubJsonValueError);
    expect(() => cloneGitHubJsonObject("text")).toThrow(GitHubJsonValueError);
  });

  it("rejects non-JSON values, cycles, sparse arrays, accessors, and non-plain objects", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    const accessor = Object.defineProperty({}, "value", {
      enumerable: true,
      get: () => "not a data property",
    });
    const sparse = new Array(1);

    for (const value of [
      { value: undefined },
      { value: Number.NaN },
      { value: 1n },
      { value: () => undefined },
      { value: Symbol("value") },
      { value: new Date() },
      circular,
      { value: sparse },
      accessor,
    ]) {
      expect(() => cloneGitHubJsonObject(value)).toThrow(GitHubJsonValueError);
      expect(validateGitHubJsonSchema({ type: "object" }, value).length).toBeGreaterThan(0);
    }
  });

  it("returns a detached and deeply frozen schema snapshot", () => {
    const mutable = {
      type: "object" as const,
      properties: {
        options: {
          type: "array" as const,
          items: { type: "string" as const },
        },
      },
      required: ["options"],
      additionalProperties: false,
    };
    const snapshot = snapshotGitHubJsonSchema(mutable);

    Object.assign(mutable.properties.options.items, { type: "boolean" });
    mutable.required.push("extra");

    expect(snapshot.properties?.options.items?.type).toBe("string");
    expect(snapshot.required).toEqual(["options"]);
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.properties)).toBe(true);
    expect(Object.isFrozen(snapshot.properties?.options)).toBe(true);
    expect(Object.isFrozen(snapshot.properties?.options.items)).toBe(true);
    expect(Object.isFrozen(snapshot.required)).toBe(true);
  });

  it("rejects unsupported keywords, malformed schemas, inconsistent bounds, and cycles", () => {
    const circular: Record<string, unknown> = { type: "object" };
    circular.properties = { self: circular };

    for (const invalid of [
      { type: "unknown" },
      { type: [] },
      { type: ["object", "object"] },
      { type: "object", properties: [] },
      { type: "object", required: ["x", "x"] },
      { type: "object", enum: [] },
      { type: "object", nullable: "yes" },
      { type: "string", minLength: 5, maxLength: 2 },
      { type: "number", minimum: 10, maximum: 1 },
      { type: "array", minItems: 4, maxItems: 2 },
      { type: "object", pattern: "unsupported" },
      circular,
    ]) {
      expect(() => snapshotGitHubJsonSchema(invalid)).toThrow(GitHubJsonSchemaDefinitionError);
    }
  });
});
