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

const JSON_SCHEMA_TYPES = new Set<GitHubJsonSchemaType>([
  "array",
  "boolean",
  "integer",
  "null",
  "number",
  "object",
  "string",
]);
const SCHEMA_KEYS = new Set([
  "type",
  "title",
  "description",
  "enum",
  "properties",
  "required",
  "additionalProperties",
  "nullable",
  "items",
  "minLength",
  "maxLength",
  "minimum",
  "maximum",
  "minItems",
  "maxItems",
]);
const MAX_SCHEMA_DEPTH = 64;
const MAX_VALUE_DEPTH = 100;
const MAX_VALIDATION_ISSUES = 100;

/** A schema supplied by an operation definition is structurally invalid. */
export class GitHubJsonSchemaDefinitionError extends TypeError {
  readonly path: string;

  constructor(path: string, message: string) {
    super("Invalid GitHub JSON Schema at " + path + ": " + message);
    this.name = "GitHubJsonSchemaDefinitionError";
    this.path = path;
  }
}

/** An input contains a value which cannot be represented as JSON. */
export class GitHubJsonValueError extends TypeError {
  readonly path: string;

  constructor(path: string, message: string) {
    super("Invalid JSON-compatible value at " + path + ": " + message);
    this.name = "GitHubJsonValueError";
    this.path = path;
  }
}

/**
 * Creates a detached, deeply frozen schema snapshot. Only the documented
 * JSON Schema subset represented by GitHubJsonSchema is accepted.
 */
export function snapshotGitHubJsonSchema(value: unknown): GitHubJsonSchema {
  const snapshot = cloneSchema(value, "$schema", new WeakSet<object>(), 0);
  return deepFreeze(snapshot);
}

/** Clone and validate a JSON object before handing it to an operation handler. */
export function cloneGitHubJsonObject(value: unknown): Record<string, unknown> {
  const cloned = cloneJsonValue(value, "$", new WeakSet<object>(), 0);
  if (!isRecord(cloned)) {
    throw new GitHubJsonValueError("$", "The operation input must be a JSON object");
  }
  return cloned;
}

/**
 * Validate JSON-compatible input against the supported JSON Schema subset.
 *
 * Supported keywords: type, enum, properties, required, additionalProperties,
 * items, nullable, minLength/maxLength, minimum/maximum, and minItems/maxItems.
 */
export function validateGitHubJsonSchema(
  schema: GitHubJsonSchema,
  value: unknown,
  path = "$",
): readonly GitHubJsonSchemaValidationIssue[] {
  const jsonIssues = validateJsonValue(value, path, new WeakSet<object>(), 0);
  if (jsonIssues.length > 0) return freezeIssues(jsonIssues);

  const issues: GitHubJsonSchemaValidationIssue[] = [];
  validateValue(schema, value, path, issues);
  return freezeIssues(issues);
}

function cloneSchema(
  value: unknown,
  path: string,
  ancestors: WeakSet<object>,
  depth: number,
): GitHubJsonSchema {
  if (depth > MAX_SCHEMA_DEPTH) {
    throw new GitHubJsonSchemaDefinitionError(path, "Schema nesting exceeds " + MAX_SCHEMA_DEPTH);
  }
  if (!isRecord(value)) {
    throw new GitHubJsonSchemaDefinitionError(path, "Expected a plain object");
  }
  if (ancestors.has(value)) {
    throw new GitHubJsonSchemaDefinitionError(path, "Circular schema references are not supported");
  }

  ancestors.add(value);
  try {
    const descriptors = getDataProperties(value, path, GitHubJsonSchemaDefinitionError);
    const schema = Object.create(null) as Record<string, unknown>;

    for (const [key, descriptor] of Object.entries(descriptors)) {
      if (!SCHEMA_KEYS.has(key)) {
        throw new GitHubJsonSchemaDefinitionError(path + "." + key, "Unsupported keyword");
      }
      const entry = descriptor.value as unknown;

      switch (key) {
        case "type": {
          if (typeof entry === "string") {
            if (!isSchemaType(entry)) {
              throw new GitHubJsonSchemaDefinitionError(path + ".type", "Unsupported JSON Schema type");
            }
            schema.type = entry;
          } else if (Array.isArray(entry)) {
            if (entry.length === 0 || !entry.every(isSchemaType) || new Set(entry).size !== entry.length) {
              throw new GitHubJsonSchemaDefinitionError(path + ".type", "Expected a non-empty array of unique JSON Schema types");
            }
            schema.type = Object.freeze([...entry]);
          } else {
            throw new GitHubJsonSchemaDefinitionError(path + ".type", "Expected a type name or an array of type names");
          }
          break;
        }
        case "title":
        case "description": {
          if (typeof entry !== "string") {
            throw new GitHubJsonSchemaDefinitionError(path + "." + key, "Expected a string");
          }
          schema[key] = entry;
          break;
        }
        case "enum": {
          if (
            !Array.isArray(entry) ||
            entry.length === 0 ||
            !entry.every(isJsonScalar) ||
            entry.some((item, index) => entry.findIndex(candidate => Object.is(candidate, item)) !== index)
          ) {
            throw new GitHubJsonSchemaDefinitionError(path + ".enum", "Expected a non-empty array of unique JSON scalar values");
          }
          schema.enum = Object.freeze([...entry]);
          break;
        }
        case "properties": {
          if (!isRecord(entry)) {
            throw new GitHubJsonSchemaDefinitionError(path + ".properties", "Expected an object");
          }
          const properties = Object.create(null) as Record<string, GitHubJsonSchema>;
          const propertyDescriptors = getDataProperties(entry, path + ".properties", GitHubJsonSchemaDefinitionError);
          for (const [property, propertyDescriptor] of Object.entries(propertyDescriptors)) {
            properties[property] = cloneSchema(
              propertyDescriptor.value,
              pathForProperty(path + ".properties", property),
              ancestors,
              depth + 1,
            );
          }
          schema.properties = Object.freeze(properties);
          break;
        }
        case "required": {
          if (
            !Array.isArray(entry) ||
            !entry.every(item => typeof item === "string") ||
            new Set(entry).size !== entry.length
          ) {
            throw new GitHubJsonSchemaDefinitionError(path + ".required", "Expected an array of unique property names");
          }
          schema.required = Object.freeze([...entry]);
          break;
        }
        case "additionalProperties": {
          if (typeof entry === "boolean") {
            schema.additionalProperties = entry;
          } else {
            schema.additionalProperties = cloneSchema(
              entry,
              path + ".additionalProperties",
              ancestors,
              depth + 1,
            );
          }
          break;
        }
        case "items": {
          schema.items = cloneSchema(entry, path + ".items", ancestors, depth + 1);
          break;
        }
        case "nullable": {
          if (typeof entry !== "boolean") {
            throw new GitHubJsonSchemaDefinitionError(path + ".nullable", "Expected a boolean");
          }
          schema.nullable = entry;
          break;
        }
        case "minLength":
        case "maxLength":
        case "minItems":
        case "maxItems": {
          if (!Number.isSafeInteger(entry) || (entry as number) < 0) {
            throw new GitHubJsonSchemaDefinitionError(path + "." + key, "Expected a non-negative safe integer");
          }
          schema[key] = entry;
          break;
        }
        case "minimum":
        case "maximum": {
          if (typeof entry !== "number" || !Number.isFinite(entry)) {
            throw new GitHubJsonSchemaDefinitionError(path + "." + key, "Expected a finite number");
          }
          schema[key] = entry;
          break;
        }
      }
    }

    if (
      typeof schema.minLength === "number" &&
      typeof schema.maxLength === "number" &&
      schema.minLength > schema.maxLength
    ) {
      throw new GitHubJsonSchemaDefinitionError(path, "minLength cannot exceed maxLength");
    }
    if (
      typeof schema.minimum === "number" &&
      typeof schema.maximum === "number" &&
      schema.minimum > schema.maximum
    ) {
      throw new GitHubJsonSchemaDefinitionError(path, "minimum cannot exceed maximum");
    }
    if (
      typeof schema.minItems === "number" &&
      typeof schema.maxItems === "number" &&
      schema.minItems > schema.maxItems
    ) {
      throw new GitHubJsonSchemaDefinitionError(path, "minItems cannot exceed maxItems");
    }

    return schema as GitHubJsonSchema;
  } finally {
    ancestors.delete(value);
  }
}

function validateValue(
  schema: GitHubJsonSchema,
  value: unknown,
  path: string,
  issues: GitHubJsonSchemaValidationIssue[],
): void {
  if (issues.length >= MAX_VALIDATION_ISSUES) return;

  const expectedTypes = schema.type === undefined
    ? []
    : Array.isArray(schema.type)
      ? schema.type
      : [schema.type];

  if (
    expectedTypes.length > 0 &&
    !(schema.nullable === true && value === null) &&
    !expectedTypes.some(type => matchesType(type, value))
  ) {
    addIssue(
      issues,
      path,
      "Expected " + expectedTypes.join(" or ") + ", received " + describeType(value),
    );
    return;
  }

  if (schema.enum !== undefined && !schema.enum.some(entry => Object.is(entry, value))) {
    addIssue(
      issues,
      path,
      "Expected one of: " + schema.enum.map(entry => JSON.stringify(entry)).join(", "),
    );
  }

  if (typeof value === "string") {
    const length = [...value].length;
    if (schema.minLength !== undefined && length < schema.minLength) {
      addIssue(issues, path, "Must contain at least " + schema.minLength + " characters");
    }
    if (schema.maxLength !== undefined && length > schema.maxLength) {
      addIssue(issues, path, "Must contain at most " + schema.maxLength + " characters");
    }
  }

  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) {
      addIssue(issues, path, "Must be greater than or equal to " + schema.minimum);
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      addIssue(issues, path, "Must be less than or equal to " + schema.maximum);
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      addIssue(issues, path, "Must contain at least " + schema.minItems + " items");
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      addIssue(issues, path, "Must contain at most " + schema.maxItems + " items");
    }
    if (schema.items !== undefined) {
      value.forEach((item, index) => {
        validateValue(schema.items!, item, path + "[" + index + "]", issues);
      });
    }
  }

  if (isRecord(value)) {
    for (const requiredKey of schema.required ?? []) {
      if (!Object.prototype.hasOwnProperty.call(value, requiredKey)) {
        addIssue(issues, pathForProperty(path, requiredKey), "Required property is missing");
      }
    }

    const properties = schema.properties ?? {};
    for (const [key, propertyValue] of Object.entries(value)) {
      const propertySchema = properties[key];
      if (propertySchema === undefined) {
        if (schema.additionalProperties === false) {
          addIssue(issues, pathForProperty(path, key), "Additional properties are not allowed");
        } else if (typeof schema.additionalProperties === "object") {
          validateValue(
            schema.additionalProperties,
            propertyValue,
            pathForProperty(path, key),
            issues,
          );
        }
        continue;
      }

      validateValue(propertySchema, propertyValue, pathForProperty(path, key), issues);
    }
  }
}

function cloneJsonValue(
  value: unknown,
  path: string,
  ancestors: WeakSet<object>,
  depth: number,
): unknown {
  if (depth > MAX_VALUE_DEPTH) {
    throw new GitHubJsonValueError(path, "Value nesting exceeds " + MAX_VALUE_DEPTH);
  }
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new GitHubJsonValueError(path, "Numbers must be finite");
    return value;
  }
  if (typeof value !== "object") {
    throw new GitHubJsonValueError(path, "Expected a JSON value");
  }
  if (ancestors.has(value)) {
    throw new GitHubJsonValueError(path, "Circular references are not supported");
  }

  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      const ownKeys = Reflect.ownKeys(value);
      if (ownKeys.some(key => typeof key === "symbol" || (key !== "length" && !isArrayIndex(key, value.length)))) {
        throw new GitHubJsonValueError(path, "Arrays cannot contain symbol or non-index properties");
      }

      const result: unknown[] = [];
      for (let index = 0; index < value.length; index += 1) {
        if (!Object.prototype.hasOwnProperty.call(value, index)) {
          throw new GitHubJsonValueError(path + "[" + index + "]", "Sparse arrays are not supported");
        }
        const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
        if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
          throw new GitHubJsonValueError(path + "[" + index + "]", "Array entries must be enumerable data properties");
        }
        result.push(cloneJsonValue(descriptor.value, path + "[" + index + "]", ancestors, depth + 1));
      }
      return result;
    }

    if (!isRecord(value)) {
      throw new GitHubJsonValueError(path, "Objects must have a plain or null prototype");
    }
    const descriptors = getDataProperties(value, path, GitHubJsonValueError);
    const result: Record<string, unknown> = {};
    for (const [key, descriptor] of Object.entries(descriptors)) {
      Object.defineProperty(result, key, {
        value: cloneJsonValue(
          descriptor.value,
          pathForProperty(path, key),
          ancestors,
          depth + 1,
        ),
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
    return result;
  } catch (error) {
    if (error instanceof GitHubJsonValueError) throw error;
    throw new GitHubJsonValueError(path, "Value could not be inspected as JSON");
  } finally {
    ancestors.delete(value);
  }
}

function validateJsonValue(
  value: unknown,
  path: string,
  ancestors: WeakSet<object>,
  depth: number,
): GitHubJsonSchemaValidationIssue[] {
  try {
    cloneJsonValue(value, path, ancestors, depth);
    return [];
  } catch (error) {
    if (error instanceof GitHubJsonValueError) {
      return [{ path: error.path, message: error.message.slice(error.message.indexOf(": ") + 2) }];
    }
    return [{ path, message: "Value is not JSON-compatible" }];
  }
}

function getDataProperties(
  value: Record<string, unknown>,
  path: string,
  ErrorType: typeof GitHubJsonSchemaDefinitionError | typeof GitHubJsonValueError,
): Record<string, PropertyDescriptor> {
  try {
    if (Object.getOwnPropertySymbols(value).length > 0) {
      throw new Error("Symbol properties are not supported");
    }
    const descriptors = Object.getOwnPropertyDescriptors(value);
    for (const [key, descriptor] of Object.entries(descriptors)) {
      if (!descriptor.enumerable || !("value" in descriptor)) {
        throw new Error("Properties must be enumerable data properties (" + key + ")");
      }
    }
    return descriptors;
  } catch (error) {
    if (error instanceof GitHubJsonSchemaDefinitionError || error instanceof GitHubJsonValueError) {
      throw error;
    }
    throw new ErrorType(path, error instanceof Error ? error.message : "Object could not be inspected");
  }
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

function isSchemaType(value: unknown): value is GitHubJsonSchemaType {
  return typeof value === "string" && JSON_SCHEMA_TYPES.has(value as GitHubJsonSchemaType);
}

function isJsonScalar(value: unknown): value is string | number | boolean | null {
  return value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isArrayIndex(key: string, length: number): boolean {
  const index = Number(key);
  return Number.isInteger(index) &&
    index >= 0 &&
    index < length &&
    String(index) === key;
}

function pathForProperty(path: string, key: string): string {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)
    ? path + "." + key
    : path + "[" + JSON.stringify(key) + "]";
}

function describeType(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

function addIssue(
  issues: GitHubJsonSchemaValidationIssue[],
  path: string,
  message: string,
): void {
  if (issues.length < MAX_VALIDATION_ISSUES) issues.push({ path, message });
}

function freezeIssues(
  issues: readonly GitHubJsonSchemaValidationIssue[],
): readonly GitHubJsonSchemaValidationIssue[] {
  return Object.freeze(issues.map(issue => Object.freeze({ ...issue })));
}

function deepFreeze<T extends object>(value: T): T {
  for (const child of Object.values(value)) {
    if (typeof child === "object" && child !== null && !Object.isFrozen(child)) {
      deepFreeze(child);
    }
  }
  return Object.freeze(value);
}
