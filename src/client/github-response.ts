import type { GitHubRateLimit } from "./github-api-types.ts";
import {
  GitHubHttpError,
  type GitHubValidationError,
} from "./github-errors.ts";

const ERROR_BODY_LIMIT = 64 * 1024;

export function isJsonContentType(contentType: string): boolean {
  const normalized = contentType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  return normalized === "application/json" || normalized.endsWith("+json");
}

export function parseRateLimit(headers: Headers): GitHubRateLimit | null {
  const limit = parseIntegerHeader(headers, "x-ratelimit-limit");
  const remaining = parseIntegerHeader(headers, "x-ratelimit-remaining");
  const used = parseIntegerHeader(headers, "x-ratelimit-used");
  const reset = parseIntegerHeader(headers, "x-ratelimit-reset");
  const retryAfterMs = parseRetryAfter(headers.get("retry-after"));

  if (
    limit === null &&
    remaining === null &&
    used === null &&
    reset === null &&
    retryAfterMs === null
  ) {
    return null;
  }

  return {
    limit,
    remaining,
    used,
    resetAt: reset === null ? null : new Date(reset * 1000),
    resource: headers.get("x-ratelimit-resource"),
    retryAfterMs,
  };
}

export async function createGitHubHttpError(
  response: Response,
  method: string,
  url: string,
  redactions: readonly string[] = [],
): Promise<GitHubHttpError> {
  const text = await readResponseText(response, ERROR_BODY_LIMIT);
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    // Preserve the HTTP status when the server or proxy returned non-JSON data.
  }

  const rawMessage = body.message;
  const message = redact(
    typeof rawMessage === "string" && rawMessage !== ""
      ? rawMessage
      : "GitHub API returned HTTP " + response.status + " " + response.statusText,
    redactions,
  );

  return new GitHubHttpError({
    method,
    url,
    status: response.status,
    statusText: response.statusText,
    message,
    requestId: response.headers.get("x-github-request-id"),
    rateLimit: parseRateLimit(response.headers),
    validationErrors: parseValidationErrors(body.errors, redactions),
  });
}

export async function readResponseText(
  response: Response,
  maxBytes = ERROR_BODY_LIMIT,
): Promise<string> {
  if (response.body === null) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let result = "";
  let size = 0;
  let complete = false;

  try {
    while (size < maxBytes) {
      const { done, value } = await reader.read();
      if (done) {
        complete = true;
        break;
      }
      const remaining = maxBytes - size;
      const chunk = value.subarray(0, remaining);
      size += chunk.byteLength;
      result += decoder.decode(chunk, { stream: size < maxBytes });
      if (chunk.byteLength < value.byteLength) break;
    }
  } finally {
    if (!complete) await reader.cancel().catch(() => undefined);
  }

  return result + (complete ? decoder.decode() : "");
}

function parseValidationErrors(
  value: unknown,
  redactions: readonly string[],
): readonly GitHubValidationError[] {
  if (!Array.isArray(value)) return [];
  return value.map(item => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return {};
    const error = item as Record<string, unknown>;
    return {
      ...(typeof error.resource === "string"
        ? { resource: redact(error.resource, redactions) }
        : {}),
      ...(typeof error.field === "string"
        ? { field: redact(error.field, redactions) }
        : {}),
      ...(typeof error.code === "string"
        ? { code: redact(error.code, redactions) }
        : {}),
      ...(typeof error.message === "string"
        ? { message: redact(error.message, redactions) }
        : {}),
    };
  });
}

function redact(value: string, secrets: readonly string[]): string {
  let result = value;
  for (const secret of secrets) {
    if (secret !== "") result = result.split(secret).join("[REDACTED]");
  }
  return result;
}

function parseIntegerHeader(headers: Headers, name: string): number | null {
  const value = headers.get(name);
  if (value === null || value.trim() === "") return null;
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

function parseRetryAfter(value: string | null): number | null {
  if (value === null) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : Math.max(0, timestamp - Date.now());
}
