import type { GitHubRetryOptions } from "./github-client-options.ts";
import {
  GitHubAbortError,
  GitHubTimeoutError,
} from "./github-errors.ts";
import { parseRateLimit, readResponseText } from "./github-response.ts";

export interface GitHubRequestSignals {
  readonly signal: AbortSignal;
  readonly timeoutSignal: AbortSignal;
}

export function createGitHubRequestSignals(
  callerSignal: AbortSignal | undefined,
  timeoutMs: number,
): GitHubRequestSignals {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  return {
    timeoutSignal,
    signal: callerSignal === undefined
      ? timeoutSignal
      : AbortSignal.any([callerSignal, timeoutSignal]),
  };
}

export function getGitHubRequestAbortError(
  callerSignal: AbortSignal | undefined,
  timeoutSignal: AbortSignal,
  timeoutMs: number,
): GitHubAbortError | GitHubTimeoutError | null {
  if (callerSignal?.aborted === true) return new GitHubAbortError();
  if (timeoutSignal.aborted) return new GitHubTimeoutError(timeoutMs);
  return null;
}

export function throwIfGitHubRequestAborted(
  callerSignal: AbortSignal | undefined,
  timeoutSignal: AbortSignal,
  timeoutMs: number,
): void {
  const error = getGitHubRequestAbortError(callerSignal, timeoutSignal, timeoutMs);
  if (error !== null) throw error;
}

export function isSafeGitHubRestMethod(method: string): boolean {
  return method === "GET" || method === "HEAD";
}

export function getGitHubTransportRetryDelay(
  retry: GitHubRetryOptions,
  attempt: number,
): number {
  return Math.min(retry.maxDelayMs, retry.baseDelayMs * 2 ** attempt);
}

/**
 * Returns null when a response is not retryable. Primary rate limits wait
 * until reset; secondary rate limits honor Retry-After or wait at least one
 * minute when GitHub's response identifies the secondary limit.
 */
export async function getGitHubResponseRetryDelay(
  response: Response,
  retry: GitHubRetryOptions,
  attempt: number,
): Promise<number | null> {
  const rateLimit = parseRateLimit(response.headers, response.status);
  const secondaryRateLimit = await isSecondaryRateLimitResponse(
    response,
    rateLimit?.retryAfterMs ?? null,
  );
  const primaryRateLimit = !secondaryRateLimit && (
    rateLimit?.kind === "primary" ||
    await isPrimaryRateLimitResponse(response, rateLimit?.remaining ?? null)
  );
  const retryable = retry.retryableStatusCodes.includes(response.status) ||
    primaryRateLimit ||
    secondaryRateLimit;

  if (!retryable) return null;
  if (rateLimit?.retryAfterMs !== null && rateLimit?.retryAfterMs !== undefined) {
    return rateLimit.retryAfterMs;
  }
  if (primaryRateLimit && rateLimit !== null && rateLimit.resetAt !== null) {
    return Math.max(0, rateLimit.resetAt.getTime() - Date.now());
  }

  const backoff = getGitHubTransportRetryDelay(retry, attempt);
  return secondaryRateLimit ? Math.max(60_000, backoff) : backoff;
}

async function isPrimaryRateLimitResponse(
  response: Response,
  remaining: number | null,
): Promise<boolean> {
  if (response.status !== 403) return false;
  if (remaining === 0) return true;
  if (response.body === null) return false;

  try {
    const text = await readResponseText(response.clone(), 8 * 1024);
    const payload: unknown = JSON.parse(text);
    if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
      return false;
    }
    const message = (payload as Record<string, unknown>).message;
    return typeof message === "string" && /(?:API )?rate limit exceeded/i.test(message);
  } catch {
    return false;
  }
}

async function isSecondaryRateLimitResponse(
  response: Response,
  retryAfterMs: number | null,
): Promise<boolean> {
  if (response.status === 429) return true;
  if (response.status !== 403) return false;
  if (retryAfterMs !== null) return true;
  if (response.body === null) return false;

  try {
    const text = await readResponseText(response.clone(), 8 * 1024);
    const payload: unknown = JSON.parse(text);
    if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
      return false;
    }
    const message = (payload as Record<string, unknown>).message;
    return typeof message === "string" &&
      /secondary rate limit|abuse detection/i.test(message);
  } catch {
    return false;
  }
}

export function waitForGitHubRetry(
  milliseconds: number,
  callerSignal: AbortSignal | undefined,
  timeoutSignal: AbortSignal,
  timeoutMs: number,
): Promise<void> {
  throwIfGitHubRequestAborted(callerSignal, timeoutSignal, timeoutMs);

  return new Promise((resolve, reject) => {
    const finish = (error?: Error): void => {
      clearTimeout(timer);
      callerSignal?.removeEventListener("abort", onAbort);
      timeoutSignal.removeEventListener("abort", onTimeout);
      if (error === undefined) resolve();
      else reject(error);
    };
    const timer = setTimeout(() => finish(), milliseconds);
    const onAbort = (): void => finish(new GitHubAbortError());
    const onTimeout = (): void => finish(new GitHubTimeoutError(timeoutMs));
    callerSignal?.addEventListener("abort", onAbort, { once: true });
    timeoutSignal.addEventListener("abort", onTimeout, { once: true });
  });
}
