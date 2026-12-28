import type { GitHubClientOptions } from "./github-client-options.ts";
import type {
  GitHubGraphQLClient,
  GitHubGraphQLErrorDetail,
  GitHubGraphQLPageInfo,
  GitHubGraphQLPaginationOptions,
  GitHubGraphQLRequest,
  GitHubGraphQLResponse,
  GitHubPaginationResult,
} from "./github-api-types.ts";
import {
  GitHubAbortError,
  GitHubConfigurationError,
  GitHubCredentialError,
  GitHubHttpError,
  GitHubGraphQLError,
  GitHubPaginationError,
  GitHubResponseError,
  GitHubTimeoutError,
  GitHubTransportError,
} from "./github-errors.ts";
import {
  collectGitHubRedactions,
  createGitHubHttpError,
  isJsonContentType,
  parseRateLimit,
  redactGitHubText,
  redactGitHubValue,
} from "./github-response.ts";
import {
  createGitHubRequestSignals,
  getGitHubRequestAbortError,
  getGitHubResponseRetryDelay,
  getGitHubTransportRetryDelay,
  waitForGitHubRetry,
  throwIfGitHubRequestAborted,
} from "./transport-policy.ts";
import {
  normalizeGitHubClientOptions,
  resolveGitHubToken,
  type NormalizedGitHubClientOptions,
} from "./github-client-config.ts";

const PROTECTED_HEADERS = new Set([
  "authorization",
  "host",
  "content-length",
  "proxy-authorization",
  "content-type",
  "x-github-api-version",
  "user-agent",
]);
const DEFAULT_MAX_PAGES = 10;
const DEFAULT_MAX_ITEMS = 1_000;

export function createGitHubGraphQLClient(
  options: GitHubClientOptions,
): GitHubGraphQLClient {
  return createGitHubGraphQLClientFromNormalized(
    normalizeGitHubClientOptions(options),
  );
}

/** Internal constructor shared by the composed client factory. */
export function createGitHubGraphQLClientFromNormalized(
  options: NormalizedGitHubClientOptions,
): GitHubGraphQLClient {
  return {
    request<TData = unknown>(input: GitHubGraphQLRequest) {
      return request<TData>(options, input);
    },
    paginate<TData, TItem>(
      input: GitHubGraphQLRequest,
      paginationOptions: GitHubGraphQLPaginationOptions<TData, TItem>,
    ) {
      return paginate<TData, TItem>(options, input, paginationOptions);
    },
  };
}

async function request<TData>(
  options: NormalizedGitHubClientOptions,
  input: GitHubGraphQLRequest,
): Promise<GitHubGraphQLResponse<TData>> {
  validateRequest(input);
  const retryOptions = options.retry === false ? undefined : options.retry;
  const safeQuery = retryOptions !== undefined &&
    isExplicitReadOnlyQuery(input.query, input.operationName);
  const maxRetries = safeQuery && retryOptions !== undefined
    ? retryOptions.maxRetries
    : 0;
  const { signal, timeoutSignal } = createGitHubRequestSignals(
    input.signal,
    options.timeoutMs,
  );
  let attempt = 0;

  while (true) {
    try {
      const result = await requestOnce<TData>(options, input, {
        signal,
        timeoutSignal,
      });
      if (result.response.ok) return result.value;

      if (retryOptions !== undefined && attempt < maxRetries) {
        const delayMs = await getGitHubResponseRetryDelay(
          result.response,
          retryOptions,
          attempt,
        );
        throwIfGitHubRequestAborted(input.signal, timeoutSignal, options.timeoutMs);
        if (delayMs !== null) {
          await result.response.body?.cancel().catch(() => undefined);
          attempt += 1;
          await waitForGitHubRetry(
            delayMs,
            input.signal,
            timeoutSignal,
            options.timeoutMs,
          );
          continue;
        }
      }

      throw await createGitHubHttpError(
        result.response,
        "POST",
        sanitizeUrl(options.graphqlUrl),
        result.redactions,
      );
    } catch (error) {
      if (
        error instanceof GitHubHttpError ||
        error instanceof GitHubConfigurationError ||
        error instanceof GitHubCredentialError ||
        error instanceof GitHubAbortError ||
        error instanceof GitHubTimeoutError ||
        error instanceof GitHubResponseError
      ) {
        throw error;
      }

      if (
        error instanceof GitHubTransportError &&
        safeQuery &&
        retryOptions !== undefined &&
        attempt < maxRetries
      ) {
        throwIfGitHubRequestAborted(input.signal, timeoutSignal, options.timeoutMs);
        const delayMs = getGitHubTransportRetryDelay(retryOptions, attempt);
        attempt += 1;
        await waitForGitHubRetry(
          delayMs,
          input.signal,
          timeoutSignal,
          options.timeoutMs,
        );
        continue;
      }

      throw getGitHubRequestAbortError(
        input.signal,
        timeoutSignal,
        options.timeoutMs,
      ) ?? error;
    }
  }
}
interface GraphQLAttemptResult<TData> {
  readonly response: Response;
  readonly value: GitHubGraphQLResponse<TData>;
  readonly token: string;
  readonly redactions: readonly string[];
}

async function requestOnce<TData>(
  options: NormalizedGitHubClientOptions,
  input: GitHubGraphQLRequest,
  signals: { readonly signal: AbortSignal; readonly timeoutSignal: AbortSignal },
): Promise<GraphQLAttemptResult<TData>> {
  const { signal, timeoutSignal } = signals;
  throwIfGitHubRequestAborted(input.signal, timeoutSignal, options.timeoutMs);

  let headers: Headers;
  try {
    headers = new Headers({
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": options.apiVersion,
      "User-Agent": options.userAgent,
    });
    if (input.headers !== undefined) {
      const supplied = new Headers(input.headers);
      for (const [name, value] of supplied) {
        if (PROTECTED_HEADERS.has(name.toLowerCase())) {
          throw new GitHubConfigurationError(
            "Request header " + name + " is controlled by the GitHub client",
          );
        }
        headers.set(name, value);
      }
    }
  } catch (error) {
    if (error instanceof GitHubConfigurationError) throw error;
    throw new GitHubConfigurationError("GraphQL request headers are invalid");
  }

  let body: string;
  try {
    body = JSON.stringify({
      query: input.query,
      ...(input.operationName === undefined ? {} : { operationName: input.operationName }),
      ...(input.variables === undefined ? {} : { variables: input.variables }),
    });
  } catch {
    throw new GitHubConfigurationError("GraphQL request could not be serialized as JSON");
  }

  if (body === undefined) {
    throw new GitHubConfigurationError("GraphQL request did not produce a JSON body");
  }

  let token: string;
  try {
    token = await resolveGitHubToken(
      options,
      "graphql",
      options.graphqlUrl,
      signal,
    );
  } catch (error) {
    throw getGitHubRequestAbortError(input.signal, timeoutSignal, options.timeoutMs) ?? error;
  }
  throwIfGitHubRequestAborted(input.signal, timeoutSignal, options.timeoutMs);
  headers.set("Authorization", "Bearer " + token);

  const redactions = collectGitHubRedactions(token, input.headers, [
    input.variables,
  ]);
  let response: Response;
  try {
    response = await options.fetch(options.graphqlUrl, {
      method: "POST",
      headers,
      body,
      redirect: "error",
      signal,
    });
  } catch {
    throwIfGitHubRequestAborted(input.signal, timeoutSignal, options.timeoutMs);
    throw new GitHubTransportError("POST", sanitizeUrl(options.graphqlUrl));
  }
  throwIfGitHubRequestAborted(input.signal, timeoutSignal, options.timeoutMs);

  if (!response.ok) {
    return {
      response,
      token,
      redactions,
      value: {
        api: "graphql",
        status: response.status,
        headers: response.headers,
        requestId: response.headers.get("x-github-request-id"),
        rateLimit: parseRateLimit(response.headers, response.status),
        data: null,
        errors: [],
      },
    };
  }

  const requestId = response.headers.get("x-github-request-id");
  if (response.body !== null) {
    const contentType = response.headers.get("content-type") ?? "";
    if (!isJsonContentType(contentType)) {
      await response.body.cancel().catch(() => undefined);
      throw new GitHubResponseError(response.status, requestId);
    }
  }

  let payload: unknown;
  try {
    payload = response.body === null ? {} : await response.json();
  } catch {
    throwIfGitHubRequestAborted(input.signal, timeoutSignal, options.timeoutMs);
    throw new GitHubResponseError(response.status, requestId);
  }
  throwIfGitHubRequestAborted(input.signal, timeoutSignal, options.timeoutMs);

  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new GitHubResponseError(response.status, requestId);
  }

  const record = payload as Record<string, unknown>;
  const data = record.data === undefined || record.data === null
    ? null
    : record.data as TData;
  const errors = normalizeGraphQLErrors(record.errors, redactions);

  return {
    response,
    token,
    redactions,
    value: {
      api: "graphql",
      status: response.status,
      headers: response.headers,
      requestId,
      rateLimit: parseRateLimit(response.headers, response.status),
      data,
      errors,
    },
  };
}
function validateRequest(input: GitHubGraphQLRequest): void {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new GitHubConfigurationError("GraphQL request must be an object");
  }
  if (typeof input.query !== "string" || input.query.trim() === "") {
    throw new GitHubConfigurationError("GraphQL query must be a non-empty string");
  }
  if (
    input.operationName !== undefined &&
    (typeof input.operationName !== "string" || input.operationName.trim() === "")
  ) {
    throw new GitHubConfigurationError("GraphQL operationName must be a non-empty string");
  }
  if (
    input.variables !== undefined &&
    (typeof input.variables !== "object" ||
      input.variables === null ||
      Array.isArray(input.variables))
  ) {
    throw new GitHubConfigurationError("GraphQL variables must be an object");
  }
}

function normalizeGraphQLErrors(
  value: unknown,
  redactions: readonly string[],
): readonly GitHubGraphQLErrorDetail[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new GitHubResponseError(200, null);
  }

  return value.map(item => {
    if (
      typeof item !== "object" ||
      item === null ||
      Array.isArray(item) ||
      typeof (item as Record<string, unknown>).message !== "string"
    ) {
      throw new GitHubResponseError(200, null);
    }

    const error = item as Record<string, unknown>;
    const locations = Array.isArray(error.locations)
      ? error.locations.flatMap(location => {
          if (
            typeof location !== "object" ||
            location === null ||
            typeof (location as Record<string, unknown>).line !== "number" ||
            typeof (location as Record<string, unknown>).column !== "number"
          ) return [];
          const entry = location as Record<string, number>;
          return [{ line: entry.line, column: entry.column }];
        })
      : undefined;
    const path = Array.isArray(error.path) &&
      error.path.every(part => typeof part === "string" || typeof part === "number")
      ? error.path as readonly (string | number)[]
      : undefined;
    const extensions = typeof error.extensions === "object" &&
      error.extensions !== null && !Array.isArray(error.extensions)
      ? error.extensions as Readonly<Record<string, unknown>>
      : undefined;

    return new GitHubGraphQLError({
      message: redactGitHubText(error.message as string, redactions),
      ...(locations === undefined ? {} : { locations }),
      ...(path === undefined ? {} : { path }),
      ...(extensions === undefined
        ? {}
        : { extensions: redactGitHubValue(extensions, redactions) as Readonly<Record<string, unknown>> }),
    });
  });
}

async function paginate<TData, TItem>(
  options: NormalizedGitHubClientOptions,
  input: GitHubGraphQLRequest,
  paginationOptions: GitHubGraphQLPaginationOptions<TData, TItem>,
): Promise<GitHubPaginationResult<TItem>> {
  if (
    typeof paginationOptions !== "object" ||
    paginationOptions === null ||
    Array.isArray(paginationOptions)
  ) {
    throw new GitHubConfigurationError("GraphQL pagination options must be an object");
  }
  if (
    typeof paginationOptions.getItems !== "function" ||
    typeof paginationOptions.getPageInfo !== "function" ||
    typeof paginationOptions.withCursor !== "function"
  ) {
    throw new GitHubConfigurationError(
      "GraphQL pagination requires getItems, getPageInfo, and withCursor selectors",
    );
  }

  const maxPages = paginationOptions.maxPages ?? DEFAULT_MAX_PAGES;
  const maxItems = paginationOptions.maxItems ?? DEFAULT_MAX_ITEMS;
  validatePaginationBounds(maxPages, maxItems);

  const items: TItem[] = [];
  const errors: GitHubGraphQLErrorDetail[] = [];
  let variables: Readonly<Record<string, unknown>> = input.variables ?? {};
  let cursor: string | null = null;
  let pages = 0;
  let hasMore = false;
  let truncated = false;

  while (pages < maxPages && items.length < maxItems) {
    if (input.signal?.aborted) throw new GitHubAbortError();
    const page = await request<TData>(options, { ...input, variables });
    pages += 1;
    errors.push(...page.errors);

    if (page.data === null) {
      hasMore = false;
      break;
    }

    let pageItems: readonly TItem[];
    let pageInfo: GitHubGraphQLPageInfo;
    try {
      pageItems = paginationOptions.getItems(page.data);
      pageInfo = paginationOptions.getPageInfo(page.data);
    } catch {
      throw new GitHubPaginationError("GraphQL pagination selector failed");
    }

    if (!Array.isArray(pageItems)) {
      throw new GitHubPaginationError("The GraphQL pagination item selector must return an array");
    }
    if (
      typeof pageInfo !== "object" ||
      pageInfo === null ||
      typeof pageInfo.hasNextPage !== "boolean" ||
      (pageInfo.endCursor !== null && typeof pageInfo.endCursor !== "string")
    ) {
      throw new GitHubPaginationError("The GraphQL page-info selector returned an invalid value");
    }

    const remaining = maxItems - items.length;
    if (pageItems.length > remaining) truncated = true;
    items.push(...pageItems.slice(0, remaining));

    hasMore = pageInfo.hasNextPage;
    if (!hasMore) {
      cursor = null;
      break;
    }
    if (pageInfo.endCursor === null || pageInfo.endCursor === cursor) {
      throw new GitHubPaginationError(
        "GraphQL pagination reported another page without advancing its cursor",
      );
    }
    cursor = pageInfo.endCursor;

    if (items.length >= maxItems || pages >= maxPages) {
      truncated = true;
      break;
    }

    try {
      variables = paginationOptions.withCursor(variables, cursor);
    } catch {
      throw new GitHubPaginationError("GraphQL cursor selector failed");
    }
    if (
      typeof variables !== "object" ||
      variables === null ||
      Array.isArray(variables)
    ) {
      throw new GitHubPaginationError("GraphQL cursor selector must return a variables object");
    }
  }

  return {
    items,
    pages,
    hasMore: hasMore || truncated,
    truncated,
    nextUrl: null,
    nextCursor: cursor,
    errors,
  };
}

function isExplicitReadOnlyQuery(
  document: string,
  operationName: string | undefined,
): boolean {
  const tokens: Array<{ kind: string; name: string | undefined }> = [];
  let depth = 0;
  let index = 0;

  while (index < document.length) {
    const character = document[index] ?? "";
    if (character === "#") {
      while (index < document.length && document[index] !== "\n") index += 1;
      continue;
    }
    if (character === '"' && document.slice(index, index + 3) === '"""') {
      index += 3;
      while (index < document.length && document.slice(index, index + 3) !== '"""') {
        if (document[index] === "\\" && index + 1 < document.length) index += 2;
        else index += 1;
      }
      index += 3;
      continue;
    }
    if (character === '"') {
      index += 1;
      while (index < document.length) {
        if (document[index] === "\\") index += 2;
        else if (document[index] === '"') {
          index += 1;
          break;
        } else index += 1;
      }
      continue;
    }
    if (character === "{") {
      depth += 1;
      index += 1;
      continue;
    }
    if (character === "}") {
      depth -= 1;
      index += 1;
      continue;
    }

    if (depth === 0 && /[_A-Za-z]/.test(character)) {
      const start = index;
      index += 1;
      while (index < document.length && /[_0-9A-Za-z]/.test(document[index] ?? "")) index += 1;
      const token = document.slice(start, index);
      if (token === "query" || token === "mutation" || token === "subscription") {
        while (index < document.length && /\s/.test(document[index] ?? "")) index += 1;
        const nameStart = index;
        if (index < document.length && /[_A-Za-z]/.test(document[index] ?? "")) {
          index += 1;
          while (index < document.length && /[_0-9A-Za-z]/.test(document[index] ?? "")) index += 1;
        }
        const name = nameStart === index ? undefined : document.slice(nameStart, index);
        tokens.push({ kind: token, name });
      }
      continue;
    }
    index += 1;
  }

  if (tokens.length !== 1 || tokens[0]?.kind !== "query") return false;
  const name = tokens[0].name;
  if (operationName !== undefined && name !== operationName) return false;
  return true;
}

function validatePaginationBounds(maxPages: number, maxItems: number): void {
  if (!Number.isInteger(maxPages) || maxPages < 1) {
    throw new GitHubConfigurationError("maxPages must be a positive integer");
  }
  if (!Number.isInteger(maxItems) || maxItems < 1) {
    throw new GitHubConfigurationError("maxItems must be a positive integer");
  }
}

function sanitizeUrl(url: URL): string {
  const sanitized = new URL(url);
  sanitized.search = "";
  sanitized.hash = "";
  return sanitized.toString();
}
