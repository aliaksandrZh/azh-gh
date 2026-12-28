import type { GitHubRateLimit } from "./github-api-types.ts";
import {
  GitHubApiValidationError,
  GitHubHttpError,
  GitHubRateLimitError,
  type GitHubValidationError,
} from "./github-errors.ts";

const ERROR_BODY_LIMIT = 64 * 1024;

export function isJsonContentType(contentType: string): boolean {
  const normalized = contentType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  return normalized === "application/json" || normalized.endsWith("+json");
}

export function parseRateLimit(headers: Headers, status?: number): GitHubRateLimit | null {
  const limit = parseIntegerHeader(headers, "x-ratelimit-limit");
  const remaining = parseIntegerHeader(headers, "x-ratelimit-remaining");
  const used = parseIntegerHeader(headers, "x-ratelimit-used");
  const reset = parseIntegerHeader(headers, "x-ratelimit-reset");
  const retryAfterMs = parseRetryAfter(headers.get("retry-after"));

  const kind = status === 429 || (status === 403 && retryAfterMs !== null)
    ? "secondary"
    : status === 403 && remaining === 0
      ? "primary"
      : null;

  if (
    limit === null &&
    remaining === null &&
    used === null &&
    reset === null &&
    retryAfterMs === null &&
    kind === null
  ) {
    return null;
  }

  return {
    limit,
    remaining,
    used,
    resetAt: reset === null ? null : new Date(reset * 1000),
    resource: headers.get("x-ratelimit-resource"),
    ...(kind === null ? {} : { kind }),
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
  const message = redactGitHubText(
    typeof rawMessage === "string" && rawMessage !== ""
      ? rawMessage
      : "GitHub API returned HTTP " + response.status + " " + response.statusText,
    redactions,
  );
  const validationErrors = parseValidationErrors(body.errors, redactions);
  const rateLimit = parseRateLimit(response.headers, response.status);
  const options = {
    method,
    url: sanitizeErrorUrl(url),
    status: response.status,
    statusText: redactGitHubText(response.statusText, redactions),
    message,
    requestId: response.headers.get("x-github-request-id"),
    rateLimit,
    validationErrors,
  };
  const secondaryRateLimit = (response.status === 403 || response.status === 429) &&
    /secondary rate limit|abuse detection/i.test(message);
  const primaryRateLimit = response.status === 403 &&
    /(?:API )?rate limit exceeded/i.test(message);
  const rateLimitKind = secondaryRateLimit
    ? "secondary"
    : rateLimit?.kind ?? (primaryRateLimit ? "primary" : null);

  if (rateLimitKind !== null) {
    return new GitHubRateLimitError({
      ...options,
      rateLimit: rateLimit === null ? null : { ...rateLimit, kind: rateLimitKind },
      kind: rateLimitKind,
    });
  }
  if (response.status === 422 && validationErrors.length > 0) {
    return new GitHubApiValidationError(options);
  }
  return new GitHubHttpError(options);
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
        ? { resource: redactGitHubText(error.resource, redactions) }
        : {}),
      ...(typeof error.field === "string"
        ? { field: redactGitHubText(error.field, redactions) }
        : {}),
      ...(typeof error.code === "string"
        ? { code: redactGitHubText(error.code, redactions) }
        : {}),
      ...(typeof error.message === "string"
        ? { message: redactGitHubText(error.message, redactions) }
        : {}),
    };
  });
}

const SENSITIVE_KEY = /(?:authorization|token|secret|password|cookie|api[-_]?key|credential)/i;

export function collectGitHubRedactions(
  token: string,
  headers?: HeadersInit,
  values: readonly unknown[] = [],
): readonly string[] {
  const secrets = new Set<string>();
  if (token !== "") secrets.add(token);

  if (headers !== undefined) {
    try {
      for (const [name, value] of new Headers(headers)) {
        if (SENSITIVE_KEY.test(name) && value !== "") secrets.add(value);
      }
    } catch {
      // Invalid headers are rejected before transport.
    }
  }

  const seen = new WeakSet<object>();
  const collect = (value: unknown, sensitive = false): void => {
    if (typeof value === "string") {
      if (sensitive && value !== "") secrets.add(value);
      return;
    }
    if (typeof value !== "object" || value === null || seen.has(value)) return;
    seen.add(value);

    if (value instanceof URLSearchParams) {
      for (const [key, item] of value) collect(item, SENSITIVE_KEY.test(key));
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) collect(item, sensitive);
      return;
    }
    for (const [key, item] of Object.entries(value)) {
      collect(item, sensitive || SENSITIVE_KEY.test(key));
    }
  };
  for (const value of values) collect(value);
  return Object.freeze([...secrets]);
}

export function redactGitHubText(value: string, secrets: readonly string[]): string {
  let result = value;
  for (const secret of secrets) {
    if (secret !== "") result = result.split(secret).join("[REDACTED]");
  }
  result = result.replace(/\bBearer\s+[^\s,;]+/gi, "Bearer [REDACTED]");
  result = result.replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]+)\b/g, "[REDACTED]");
  return result.replace(/https?:\/\/[^\s"'<>]+/g, candidate =>
    candidate.replace(/[?#].*$/, ""),
  );
}

export function redactGitHubValue(value: unknown, secrets: readonly string[]): unknown {
  if (typeof value === "string") return redactGitHubText(value, secrets);
  if (Array.isArray(value)) return value.map(item => redactGitHubValue(item, secrets));
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [
    key,
    SENSITIVE_KEY.test(key) ? "[REDACTED]" : redactGitHubValue(item, secrets),
  ]));
}

function sanitizeErrorUrl(value: string): string {
  try {
    const parsed = new URL(value);
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return "[REDACTED_URL]";
  }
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
