export type GitHubJsonSchemaType =
  | "array"
  | "boolean"
  | "integer"
  | "null"
  | "number"
  | "object"
  | "string";

export interface GitHubJsonSchema {
  readonly type?: GitHubJsonSchemaType | readonly GitHubJsonSchemaType[];
  readonly title?: string;
  readonly description?: string;
  readonly enum?: readonly (string | number | boolean | null)[];
  readonly properties?: Readonly<Record<string, GitHubJsonSchema>>;
  readonly required?: readonly string[];
  readonly additionalProperties?: boolean | GitHubJsonSchema;
  readonly nullable?: boolean;
  readonly items?: GitHubJsonSchema;
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly minimum?: number;
  readonly maximum?: number;
  readonly minItems?: number;
  readonly maxItems?: number;
}

export interface GitHubJsonSchemaValidationIssue {
  readonly path: string;
  readonly message: string;
}

export function validateGitHubJsonSchema(
  schema: GitHubJsonSchema,
  value: unknown,
  path = "$",
): readonly GitHubJsonSchemaValidationIssue[] {
  const issues: GitHubJsonSchemaValidationIssue[] = [];

  const expectedTypes =
    schema.type === undefined
      ? []
      : Array.isArray(schema.type)
        ? schema.type
        : [schema.type];

  if (
    expectedTypes.length > 0 &&
    !(schema.nullable === true && value === null) &&
    !expectedTypes.some(type => matchesType(type, value))
  ) {
    return [{
      path,
      message: `Expected ${expectedTypes.join(" or ")}, received ${describeType(value)}`,
    }];
  }

  if (schema.enum !== undefined && !schema.enum.some(entry => Object.is(entry, value))) {
    issues.push({
      path,
      message: `Expected one of: ${schema.enum.map(entry => JSON.stringify(entry)).join(", ")}`,
    });
  }

  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      issues.push({ path, message: `Must contain at least ${schema.minLength} characters` });
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      issues.push({ path, message: `Must contain at most ${schema.maxLength} characters` });
    }
  }

  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) {
      issues.push({ path, message: `Must be greater than or equal to ${schema.minimum}` });
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      issues.push({ path, message: `Must be less than or equal to ${schema.maximum}` });
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      issues.push({ path, message: `Must contain at least ${schema.minItems} items` });
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      issues.push({ path, message: `Must contain at most ${schema.maxItems} items` });
    }
    if (schema.items !== undefined) {
      value.forEach((item, index) => {
        issues.push(
          ...validateGitHubJsonSchema(schema.items!, item, `${path}[${index}]`),
        );
      });
    }
  }

  if (isRecord(value)) {
    for (const requiredKey of schema.required ?? []) {
      if (!Object.prototype.hasOwnProperty.call(value, requiredKey)) {
        issues.push({
          path: `${path}.${requiredKey}`,
          message: "Required property is missing",
        });
      }
    }

    const properties = schema.properties ?? {};
    for (const [key, propertyValue] of Object.entries(value)) {
      const propertySchema = properties[key];
      if (propertySchema === undefined) {
        if (schema.additionalProperties === false) {
          issues.push({
            path: `${path}.${key}`,
            message: "Additional properties are not allowed",
          });
        } else if (typeof schema.additionalProperties === "object") {
          issues.push(
            ...validateGitHubJsonSchema(
              schema.additionalProperties,
              propertyValue,
              `${path}.${key}`,
            ),
          );
        }
        continue;
      }

      issues.push(...validateGitHubJsonSchema(propertySchema, propertyValue, `${path}.${key}`));
    }
  }

  return issues;
}

function matchesType(type: GitHubJsonSchemaType, value: unknown): boolean {
  switch (type) {
    case "array":
      return Array.isArray(value);
    case "boolean":
      return typeof value === "boolean";
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "null":
      return value === null;
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "object":
      return isRecord(value);
    case "string":
      return typeof value === "string";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function describeType(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}
