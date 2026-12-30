import { readFileSync } from "node:fs";
import type { GitHubOperationDescriptor } from "../operations/operation.ts";
import type { GitHubJsonSchema } from "../operations/json-schema.ts";

type OpenApiObject = Record<string, unknown>;

/** The OpenAPI info.version tracks the package manifest instead of drifting from it. */
function readPackageVersion(): string {
  try {
    const packageJson = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version?: string };
    return typeof packageJson.version === "string" && packageJson.version !== "" ? packageJson.version : "0.0.0";
  } catch {
    return "0.0.0";
  }
}

const ERROR_SCHEMA = {
  type: "object",
  properties: {
    error: {
      type: "object",
      properties: {
        code: { type: "string" },
        message: { type: "string" },
        details: {},
      },
      required: ["code", "message"],
      additionalProperties: false,
    },
  },
  required: ["error"],
  additionalProperties: false,
};

const ERROR_RESPONSE = {
  description: "Structured HTTP adapter error.",
  content: {
    "application/json": {
      schema: { $ref: "#/components/schemas/ErrorResponse" },
    },
  },
};

const REST_METHODS = [
  "get",
  "head",
  "post",
  "put",
  "patch",
  "delete",
] as const;

/**
 * Builds an OpenAPI document from the same immutable descriptors used to
 * validate and execute typed operations.
 */
export function createGitHubHttpOpenApiDocument(
  operations: readonly GitHubOperationDescriptor[],
  basePath: string,
): OpenApiObject {
  const prefix = basePath === "/" ? "" : basePath;
  const paths: Record<string, OpenApiObject> = {};
  const tags = [...new Set(operations.map(operation => operation.domain))]
    .sort()
    .map(name => ({ name }));

  paths[prefix + "/openapi.json"] = {
    get: {
      operationId: "getHttpOpenApiDocument",
      summary: "Get the HTTP API contract",
      responses: {
        "200": {
          description: "OpenAPI 3.1 document for this configured HTTP adapter.",
          content: {
            "application/json": {
              schema: { type: "object", additionalProperties: true },
            },
          },
        },
      },
    },
  };

  paths[prefix + "/health"] = {
    get: {
      operationId: "getHttpHealth",
      summary: "Check HTTP adapter liveness",
      responses: {
        "200": {
          description: "The HTTP handler is responsive.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: { status: { type: "string", const: "ok" } },
                required: ["status"],
                additionalProperties: false,
              },
            },
          },
        },
      },
    },
  };

  paths[prefix + "/operations"] = {
    get: {
      operationId: "listGitHubOperations",
      summary: "List typed GitHub operations",
      responses: {
        "200": {
          description: "Registered operation descriptors, including each input schema.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  operations: {
                    type: "array",
                    items: { $ref: "#/components/schemas/OperationDescriptor" },
                  },
                },
                required: ["operations"],
                additionalProperties: false,
              },
            },
          },
        },
      },
    },
  };

  paths[prefix + "/operations/{name}"] = {
    get: {
      operationId: "getGitHubOperationDescriptor",
      summary: "Get one typed GitHub operation descriptor",
      parameters: [{
        name: "name",
        in: "path",
        required: true,
        description: "Exact operation name returned by GET /operations.",
        schema: { type: "string", pattern: "^github_[a-z][a-z0-9_]*$" },
      }],
      responses: {
        "200": {
          description: "Operation metadata and the complete JSON input schema.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  operation: { $ref: "#/components/schemas/OperationDescriptor" },
                },
                required: ["operation"],
                additionalProperties: false,
              },
            },
          },
        },
        "404": ERROR_RESPONSE,
      },
    },
  };

  for (const operation of operations) {
    const operationPath = prefix + "/operations/" + operation.name;
    const inputSchema = toOpenApiSchema(operation.inputSchema);
    const outputSchema = operation.outputSchema === undefined
      ? {}
      : toOpenApiSchema(operation.outputSchema);
    paths[operationPath] = {
      post: {
        operationId: "execute_" + operation.name,
        tags: [operation.domain],
        summary: operation.domain + ": " + operation.action,
        description: operation.description,
        "x-azh-gh-access": operation.access,
        "x-azh-gh-operation-name": operation.name,
        requestBody: {
          required: false,
          description: "JSON object validated against this operation's input schema. An omitted body is treated as an empty object.",
          content: {
            "application/json": {
              schema: inputSchema,
            },
          },
        },
        responses: {
          "200": {
            description: "JSON results are returned in a data envelope. A handler that returns a Fetch Response is forwarded as-is, including its status, allowlisted headers, and body.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { data: outputSchema },
                  required: ["data"],
                  additionalProperties: false,
                },
              },
            },
          },
          "400": ERROR_RESPONSE,
          "404": ERROR_RESPONSE,
          "499": ERROR_RESPONSE,
          "500": ERROR_RESPONSE,
          "502": ERROR_RESPONSE,
          "504": ERROR_RESPONSE,
          default: {
            description: "A status or response returned by the GitHub upstream when the operation forwards a Fetch Response.",
          },
        },
      },
    };
  }

  paths[prefix + "/github/graphql"] = {
    post: {
      operationId: "executeGitHubGraphql",
      summary: "Execute a GitHub GraphQL query or mutation",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                query: { type: "string", minLength: 1 },
                operationName: { type: "string", minLength: 1 },
                variables: { type: "object", additionalProperties: true },
              },
              required: ["query"],
              additionalProperties: false,
            },
          },
        },
      },
      responses: {
        "200": {
          description: "GraphQL data without execution errors.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: { data: {} },
                required: ["data"],
                additionalProperties: false,
              },
            },
          },
        },
        "400": ERROR_RESPONSE,
        "502": {
          description: "GraphQL execution returned errors; partial data is preserved when present.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  data: {},
                  errors: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        message: { type: "string" },
                        locations: { type: "array", items: {} },
                        path: { type: "array", items: {} },
                        extensions: { type: "object", additionalProperties: true },
                      },
                      required: ["message"],
                      additionalProperties: true,
                    },
                  },
                },
                required: ["errors"],
                additionalProperties: false,
              },
            },
          },
        },
      },
    },
  };

  const restPathItem: OpenApiObject = {
    parameters: [{
      name: "path",
      in: "path",
      required: true,
      description: "GitHub REST API-relative path. This represents the remaining path and may contain multiple slash-separated segments.",
      schema: { type: "string" },
    }],
  };
  for (const method of REST_METHODS) {
    const operation: OpenApiObject = {
      operationId: method + "GitHubRestPath",
      summary: "Proxy a GitHub REST " + method.toUpperCase() + " request",
      description: "Forwards the method, API-relative path, query string, allowed request headers, and optional body to the configured GitHub REST client. Query parameters are passed through unchanged.",
      "x-azh-gh-request-headers": [
        "Accept",
        "Content-Type",
        "If-Match",
        "If-Modified-Since",
        "If-None-Match",
        "Range",
      ],
      responses: {
        "200": {
          description: "GitHub upstream response. The upstream status, allowlisted headers, and response body are forwarded without buffering.",
          content: { "*/*": { schema: {} } },
        },
        "400": ERROR_RESPONSE,
        "499": ERROR_RESPONSE,
        "500": ERROR_RESPONSE,
        "502": ERROR_RESPONSE,
        "504": ERROR_RESPONSE,
        default: {
          description: "GitHub upstream HTTP response with its status and body preserved.",
          content: { "*/*": { schema: {} } },
        },
      },
    };
    if (method !== "get" && method !== "head") {
      operation.requestBody = {
        required: false,
        description: "Optional raw request body forwarded to GitHub. JSON, text, and binary bodies are supported by the underlying Fetch request.",
        content: { "*/*": { schema: {} } },
      };
    }
    restPathItem[method] = operation;
  }
  paths[prefix + "/github/rest/{path}"] = restPathItem;

  return {
    openapi: "3.1.0",
    info: {
      title: "azh-gh HTTP API",
      version: readPackageVersion(),
      description: "HTTP adapter contract generated from the configured GitHub operation registry. Authentication and authorization are provided by the consumer.",
    },
    jsonSchemaDialect: "https://json-schema.org/draft/2020-12/schema",
    tags,
    paths,
    components: {
      schemas: {
        ErrorResponse: ERROR_SCHEMA,
        OperationDescriptor: {
          type: "object",
          properties: {
            name: { type: "string" },
            domain: { type: "string" },
            action: { type: "string" },
            description: { type: "string" },
            access: { type: "string", enum: ["read", "write", "destructive"] },
            inputSchema: { type: "object", additionalProperties: true },
            outputSchema: { type: "object", additionalProperties: true },
          },
          required: ["name", "domain", "action", "description", "access", "inputSchema"],
          additionalProperties: false,
        },
      },
    },
  };
}

function toOpenApiSchema(schema: GitHubJsonSchema): OpenApiObject {
  const result: OpenApiObject = {};

  if (schema.type !== undefined) result.type = schema.type;
  if (schema.title !== undefined) result.title = schema.title;
  if (schema.description !== undefined) result.description = schema.description;
  if (schema.enum !== undefined) result.enum = schema.enum;
  if (schema.required !== undefined) result.required = schema.required;
  if (schema.minLength !== undefined) result.minLength = schema.minLength;
  if (schema.maxLength !== undefined) result.maxLength = schema.maxLength;
  if (schema.minimum !== undefined) result.minimum = schema.minimum;
  if (schema.maximum !== undefined) result.maximum = schema.maximum;
  if (schema.minItems !== undefined) result.minItems = schema.minItems;
  if (schema.maxItems !== undefined) result.maxItems = schema.maxItems;

  if (schema.properties !== undefined) {
    const properties: OpenApiObject = {};
    for (const [name, propertySchema] of Object.entries(schema.properties)) {
      properties[name] = toOpenApiSchema(propertySchema);
    }
    result.properties = properties;
  }

  if (schema.items !== undefined) {
    result.items = toOpenApiSchema(schema.items);
  }

  if (typeof schema.additionalProperties === "boolean") {
    result.additionalProperties = schema.additionalProperties;
  } else if (schema.additionalProperties !== undefined) {
    result.additionalProperties = toOpenApiSchema(schema.additionalProperties);
  }

  const types = typeof schema.type === "string" ? [schema.type] : schema.type ?? [];
  if (schema.nullable === true && !types.includes("null")) {
    return { anyOf: [result, { type: "null" }] };
  }
  return result;
}
