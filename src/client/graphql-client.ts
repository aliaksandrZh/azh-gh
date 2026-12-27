import type {
  GitHubClientOptions,
  GitHubRetryOptions,
} from "./github-client-options.ts";
import type {
  GitHubGraphQLClient,
  GitHubGraphQLErrorDetail,
  GitHubGraphQLPaginationOptions,
  GitHubGraphQLRequest,
  GitHubGraphQLResponse,
  GitHubPaginationResult,
} from "./github-api-types.ts";
import {
  GitHubAbortError,
  GitHubConfigurationError,
  GitHubCredentialError,
  GitHubGraphQLExecutionError,
  GitHubHttpError,
  GitHubPaginationError,
  GitHubResponseError,
  GitHubTimeoutError,
  GitHubTransportError,
} from "./github-errors.ts";
import {
  normalizeGitHubClientOptions,
  resolveGitHubToken,
  type NormalizedGitHubClientOptions,
} from "./github-client-config.ts";
import {
  createGitHubHttpError,
  isJsonContentType,
  parseRateLimit,
} from "./github-response.ts";

const PROTECTED_HEADERS = new Set([
  "authorization",
  "content-length",
  "content-type",
  "host",
  "proxy-authorization",
  "user-agent",
  "x-github-api-version",
]);

const DEFAULT_MAX_PAGES = 10;
const DEFAULT_MAX_ITEMS = 1_000;

interface GraphQLPayload<TData> {
  readonly data?: TData | null;
  readonly errors?: unknown;
}

export function createGitHubGraphQLClient(
  options: GitHubClientOptions,
): GitHubGraphQLClient {
  return createGitHubGraphQLClientFromNormalized(
    normalizeGitHubClientOptions(options),
  );
}

export function createGitHubGraphQLClientFromNormalized(
  normalized: NormalizedGitHubClientOptions,
): GitHubGraphQLClient {
  return {
    request<TData = unknown>(input: GitHubGraphQLRequest) {
      return request<TData>(normalized, input);
    },
    paginate<TData, TItem>(
      input: GitHubGraphQLRequest,
      paginationOptions: GitHubGraphQLPaginationOptions<TData, TItem>,
    ) {
      return paginate<TData, TItem>(normalized, input, paginationOptions);
    },
  };
}

async function request<TData>(
  options: NormalizedGitHubClientOptions,
  input: GitHubGraphQLRequest,
): Promise<GitHubGraphQLResponse<TData>> {
  if (typeof input.query !== "string" || input.query.trim() === "") {
    throw new GitHubConfigurationError("GraphQL query must be a non-empty string");
  }
  if (
    input.operationName !== undefined &&
    (input.operationName.trim() === "" || /[\r\n]/.test(input.operationName))
  ) {
    throw new GitHubConfigurationError("GraphQL operationName must be a non-empty single-line value");
  }

  const url = options.graphqlUrl;
  const body: {
    query: string;
    operationName?: string;
    variables?: Readonly<Record<string, unknown>>;
  } = {
    query: input.query,
    ...(input.operationName === undefined ? {} : { operationName: input.operationName }),
    ...(input.variables === undefined ? {} : { variables: input.variables }),
  };

  let serializedBody: string;
  try {
    serializedBody = JSON.stringify(body);
  } catch {
    throw new GitHubConfigurationError("GraphQL request could not be serialized as JSON");
  }

  const headers = buildRequestHeaders(options, input);
  const retry = options.retry;
  const retrySafe = isReadOnlyQuery(input.query, input.operationName);
  const maxRetries = retry !== false && retrySafe ? retry.maxRetries : 0;
  let attempt = 0;
  const timeoutSignal = AbortSignal.timeout(options.timeoutMs);
  const signal = input.signal
    ? AbortSignal.any([input.signal, timeoutSignal])
    : timeoutSignal;

  while (true) {
    const abortError = getAbortError(input, timeoutSignal, options.timeoutMs);
    if (abortError !== null) throw abortError;

    let response: Response;
    try {
      const token = await resolveGitHubToken(options, "graphql", url, signal);
      const requestHeaders = new Headers(headers);
      if (token !== undefined) requestHeaders.set("Authorization", `Bearer ${token}`);

      response = await options.fetch(url, {
        method: "POST",
        headers: requestHeaders,
        body: serializedBody,
        redirect: "manual",
        signal,
      });
    } catch (error) {
      const mappedAbort = getAbortError(input, timeoutSignal, options.timeoutMs);
      if (mappedAbort !== null) throw mappedAbort;
      if (
        error instanceof GitHubCredentialError ||
        error instanceof GitHubConfigurationError
      ) {
        throw error;
      }
      if (retry !== false && retrySafe && attempt < maxRetries) {
        await waitBeforeRetry(retry, attempt, null, signal).catch(waitError => {
          throw getAbortError(input, timeoutSignal, options.timeoutMs) ?? waitError;
        });
        attempt += 1;
        continue;
      }
      throw new GitHubTransportError("POST", url.toString());
    }

    if (!response.ok) {
      let error: GitHubHttpError;
      try {
        error = await createGitHubHttpError(response, "POST", url.toString());
      } catch (readError) {
        throw getAbortError(input, timeoutSignal, options.timeoutMs) ??
          new GitHubTransportError("POST", url.toString());
      }

      if (
        retry !== false &&
        retrySafe &&
        attempt < maxRetries &&
        isRetryableResponse(error, retry)
      ) {
        const delay = calculateRetryDelay(retry, attempt, error);
        if (delay !== null) {
          await waitBeforeRetry(retry, attempt, delay, signal).catch(waitError => {
            throw getAbortError(input, timeoutSignal, options.timeoutMs) ?? waitError;
          });
          attempt += 1;
          continue;
        }
      }

      throw error;
    }

    const requestId = response.headers.get("x-github-request-id");
    const contentType = response.headers.get("content-type") ?? "";
    if (!isJsonContentType(contentType)) {
      await response.body?.cancel().catch(() => undefined);
      throw new GitHubResponseError(response.status, requestId);
    }

    let payload: GraphQLPayload<TData>;
    try {
      const parsed: unknown = await response.json();
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed)
      ) {
        throw new Error("GraphQL response must be an object");
      }
      payload = parsed as GraphQLPayload<TData>;
    } catch {
      throw getAbortError(input, timeoutSignal, options.timeoutMs) ??
        new GitHubResponseError(response.status, requestId);
    }

    const data =
      Object.prototype.hasOwnProperty.call(payload, "data")
        ? payload.data ?? null
        : null;
    const errors = parseGraphQLErrors(payload.errors);
    const rateLimit = parseRateLimit(response.headers);

    if (
      errors.length > 0 &&
      data === null &&
      rateLimit !== null &&
      isRateLimitGraphQLError(errors) &&
      retry !== false &&
      retrySafe &&
      attempt < maxRetries
    ) {
      const delay = calculateGraphQLRateLimitDelay(retry, attempt, rateLimit);
      if (delay !== null) {
        await waitBeforeRetry(retry, attempt, delay, signal).catch(waitError => {
          throw getAbortError(input, timeoutSignal, options.timeoutMs) ?? waitError;
        });
        attempt += 1;
        continue;
      }
    }

    return {
      api: "graphql",
      status: response.status,
      headers: response.headers,
      requestId,
      rateLimit,
      data,
      errors,
    };
  }
}

async function paginate<TData, TItem>(
  clientOptions: NormalizedGitHubClientOptions,
  input: GitHubGraphQLRequest,
  paginationOptions: GitHubGraphQLPaginationOptions<TData, TItem>,
): Promise<GitHubPaginationResult<TItem>> {
  const maxPages = paginationOptions.maxPages ?? DEFAULT_MAX_PAGES;
  const maxItems = paginationOptions.maxItems ?? DEFAULT_MAX_ITEMS;
  validatePaginationBounds(maxPages, maxItems);

  const baseVariables = input.variables ?? {};
  const items: TItem[] = [];
  const errors: GitHubGraphQLErrorDetail[] = [];
  let cursor: string | null = null;
  let nextCursor: string | null = null;
  let pages = 0;
  let hasMore = false;
  let truncated = false;

  while (pages < maxPages && items.length < maxItems) {
    const variables =
      cursor === null
        ? baseVariables
        : paginationOptions.withCursor(baseVariables, cursor);
    const page = await request<TData>(clientOptions, { ...input, variables });
    pages += 1;
    errors.push(...page.errors);

    if (page.data === null) {
      if (items.length === 0) {
        if (page.errors.length > 0) {
          throw new GitHubGraphQLExecutionError(page.data, page.errors);
        }
        throw new GitHubPaginationError("GraphQL pagination returned no data");
      }
      hasMore = true;
      truncated = true;
      break;
    }

    const pageItems = paginationOptions.getItems(page.data);
    if (!Array.isArray(pageItems)) {
      throw new GitHubPaginationError("The GraphQL pagination item selector must return an array");
    }

    const pageInfo = paginationOptions.getPageInfo(page.data);
    if (
      typeof pageInfo !== "object" ||
      pageInfo === null ||
      typeof pageInfo.hasNextPage !== "boolean" ||
      (pageInfo.endCursor !== null && typeof pageInfo.endCursor !== "string")
    ) {
      throw new GitHubPaginationError("GraphQL page info is invalid");
    }

    const remaining = maxItems - items.length;
    if (pageItems.length > remaining) truncated = true;
    items.push(...pageItems.slice(0, remaining));

    if (!pageInfo.hasNextPage) {
      hasMore = false;
      nextCursor = null;
      break;
    }

    if (pageInfo.endCursor === null || pageInfo.endCursor === cursor) {
      throw new GitHubPaginationError(
        "GraphQL hasNextPage is true but endCursor is missing or did not advance",
      );
    }

    hasMore = true;
    nextCursor = pageInfo.endCursor;
    if (items.length >= maxItems || pages >= maxPages) {
      truncated = true;
      break;
    }
    cursor = pageInfo.endCursor;
  }

  return {
    items,
    pages,
    hasMore,
    truncated,
    nextUrl: null,
    nextCursor,
    ...(errors.length === 0 ? {} : { errors }),
  };
}

function buildRequestHeaders(
  options: NormalizedGitHubClientOptions,
  input: GitHubGraphQLRequest,
): Headers {
  const headers = new Headers({
    Accept: "application/vnd.github+json, application/graphql-response+json",
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": options.apiVersion,
    "User-Agent": options.userAgent,
  });

  if (input.headers !== undefined) {
    const supplied = new Headers(input.headers);
    for (const [name, value] of supplied) {
      if (PROTECTED_HEADERS.has(name.toLowerCase())) {
        throw new GitHubConfigurationError(
          `Request header ${name} is controlled by the GitHub client`,
        );
      }
      headers.set(name, value);
    }
  }

  return headers;
}

function parseGraphQLErrors(value: unknown): readonly GitHubGraphQLErrorDetail[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return [];
    const error = item as Record<string, unknown>;
    if (typeof error.message !== "string") return [];

    const locations = Array.isArray(error.locations)
      ? error.locations.flatMap(location => {
          if (typeof location !== "object" || location === null) return [];
          const candidate = location as Record<string, unknown>;
          if (
            typeof candidate.line !== "number" ||
            typeof candidate.column !== "number"
          ) {
            return [];
          }
          return [{ line: candidate.line, column: candidate.column }];
        })
      : undefined;
    const path = Array.isArray(error.path)
      ? error.path.filter(
          (entry): entry is string | number =>
            typeof entry === "string" || typeof entry === "number",
        )
      : undefined;
    const extensions =
      typeof error.extensions === "object" &&
      error.extensions !== null &&
      !Array.isArray(error.extensions)
        ? (error.extensions as Record<string, unknown>)
        : undefined;

    return [{
      message: error.message,
      ...(locations === undefined ? {} : { locations }),
      ...(path === undefined ? {} : { path }),
      ...(extensions === undefined ? {} : { extensions }),
    }];
  });
}

function isReadOnlyQuery(query: string, operationName?: string): boolean {
  const source = query.replace(/#[^\r\n]*/g, "").trim();
  if (operationName !== undefined) {
    const escapedName = operationName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = source.match(
      new RegExp(`\\b(query|mutation|subscription)\\s+${escapedName}\\b`),
    );
    return match?.[1] === "query" && !/\bmutation\b|\bsubscription\b/.test(source);
  }

  if (/^mutation\b|^subscription\b/.test(source)) return false;
  return /^query\b/.test(source) || source.startsWith("{");
}

function isRateLimitGraphQLError(errors: readonly GitHubGraphQLErrorDetail[]): boolean {
  return errors.some(error =>
    /rate limit|secondary rate limit|abuse detection/i.test(error.message),
  );
}

function isRetryableResponse(
  error: GitHubHttpError,
  retry: GitHubRetryOptions,
): boolean {
  if (retry.retryableStatusCodes.includes(error.status)) return true;
  return (
    error.status === 403 &&
    (error.rateLimit?.retryAfterMs !== null &&
      error.rateLimit?.retryAfterMs !== undefined ||
      error.rateLimit?.remaining === 0)
  );
}

function calculateRetryDelay(
  retry: GitHubRetryOptions,
  attempt: number,
  error: GitHubHttpError,
): number | null {
  const serverDelay = error.rateLimit?.retryAfterMs;
  if (serverDelay !== null && serverDelay !== undefined) {
    return serverDelay <= retry.maxDelayMs ? serverDelay : null;
  }
  const exponential = retry.baseDelayMs * 2 ** attempt;
  return Math.min(exponential, retry.maxDelayMs);
}

function calculateGraphQLRateLimitDelay(
  retry: GitHubRetryOptions,
  attempt: number,
  rateLimit: NonNullable<GitHubGraphQLResponse<unknown>["rateLimit"]>,
): number | null {
  const serverDelay =
    rateLimit.retryAfterMs ??
    (rateLimit.remaining === 0 && rateLimit.resetAt !== null
      ? Math.max(0, rateLimit.resetAt.getTime() - Date.now())
      : null);
  if (serverDelay !== null) {
    return serverDelay <= retry.maxDelayMs ? serverDelay : null;
  }
  return Math.min(retry.baseDelayMs * 2 ** attempt, retry.maxDelayMs);
}

function validatePaginationBounds(maxPages: number, maxItems: number): void {
  if (!Number.isInteger(maxPages) || maxPages < 1) {
    throw new GitHubConfigurationError("maxPages must be a positive integer");
  }
  if (!Number.isInteger(maxItems) || maxItems < 1) {
    throw new GitHubConfigurationError("maxItems must be a positive integer");
  }
}

function getAbortError(
  input: GitHubGraphQLRequest,
  timeoutSignal: AbortSignal,
  timeoutMs: number,
): GitHubAbortError | GitHubTimeoutError | null {
  if (input.signal?.aborted) return new GitHubAbortError();
  if (timeoutSignal.aborted) return new GitHubTimeoutError(timeoutMs);
  return null;
}

async function waitBeforeRetry(
  retry: GitHubRetryOptions,
  attempt: number,
  requestedDelay: number | null,
  signal: AbortSignal,
): Promise<void> {
  const delayMs =
    requestedDelay ?? Math.min(retry.baseDelayMs * 2 ** attempt, retry.maxDelayMs);
  if (delayMs <= 0) {
    signal.throwIfAborted();
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);

    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
