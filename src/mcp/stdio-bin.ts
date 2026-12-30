#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { Readable, Writable } from "node:stream";
import { createGitHubClient } from "../client/github-client.ts";
import type { GitHubClient } from "../client/github-client.ts";
import { SERVER_NAME, startGitHubMcpStdioServer } from "./stdio-server.ts";

export interface GitHubMcpStdioBinOptions {
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** Injectable client for tests; by default a client is built from the resolved token. */
  readonly github?: GitHubClient;
  readonly input?: Readable;
  readonly output?: Writable;
  readonly errorOutput?: Writable;
  readonly maxOutputBytes?: number;
  readonly maxBinaryBytes?: number;
  readonly serverInfo?: { name: string; version?: string };
}

const TOKEN_ENV = "GITHUB_TOKEN";
const TOKEN_FILE_ENV = "GITHUB_TOKEN_FILE";

/**
 * Resolves the GitHub token from the environment: `GITHUB_TOKEN` wins,
 * otherwise the first non-empty line of the file named by `GITHUB_TOKEN_FILE`.
 * Throws a refusal message when no credential is available, so the caller
 * keeps ownership of how credentials reach the process.
 */
export function resolveGitHubToken(env: Readonly<Record<string, string | undefined>>): string {
  const direct = env[TOKEN_ENV];
  if (direct !== undefined && direct.trim() !== "") return direct.trim();
  if (direct !== undefined) throw new Error(`${TOKEN_ENV} is empty — refusing to start without a credential`);

  const pointer = env[TOKEN_FILE_ENV];
  if (pointer === undefined || pointer.trim() === "") {
    throw new Error(`${TOKEN_ENV} is not set and ${TOKEN_FILE_ENV} is not set — refusing to start without a credential`);
  }
  let file: string;
  try {
    file = readFileSync(pointer, "utf8");
  } catch {
    throw new Error(`${TOKEN_FILE_ENV} points to ${pointer}, which cannot be read — refusing to start without a credential`);
  }
  const token = file.replace(/\r/g, "").split("\n").find(line => line.trim() !== "")?.trim() ?? "";
  if (token === "") throw new Error(`${pointer} holds no token — refusing to start`);
  return token;
}

/**
 * Entrypoint for the `azh-gh-mcp` bin: resolves credentials from the
 * environment, wires `createGitHubMcpTools` to stdin/stdout, and returns the
 * process exit code once stdin has ended and all in-flight responses drained.
 */
export async function runGitHubMcpStdioBin(options: GitHubMcpStdioBinOptions = {}): Promise<number> {
  const env = options.env ?? process.env;
  const errorOutput = options.errorOutput ?? process.stderr;
  const refuse = (message: string): number => {
    errorOutput.write(`${SERVER_NAME}-mcp: ${message}\n`);
    return 1;
  };

  let token: string;
  try {
    token = resolveGitHubToken(env);
  } catch (error) {
    return refuse(error instanceof Error ? error.message : String(error));
  }

  const server = startGitHubMcpStdioServer({
    github: options.github ?? createGitHubClient({ token }),
    input: options.input,
    output: options.output,
    errorOutput,
    maxOutputBytes: options.maxOutputBytes,
    maxBinaryBytes: options.maxBinaryBytes,
    serverInfo: options.serverInfo,
  });

  try {
    await server.closed;
    return 0;
  } catch {
    // The server already wrote the failure to errorOutput before rejecting.
    return 1;
  } finally {
    // Let pending output writes flush before signaling exit on either path; a
    // zero-length write is a barrier whose callback fires after earlier writes.
    await new Promise<void>(resolve => { (options.output ?? process.stdout).write("", () => resolve()); });
  }
}

if (
  process.argv[1] !== undefined
  && import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exitCode = await runGitHubMcpStdioBin();
}
