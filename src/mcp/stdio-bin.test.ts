import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "../client/github-client.ts";
import { resolveGitHubToken, runGitHubMcpStdioBin } from "./stdio-bin.ts";

const clientOptions = {
  token: "consumer-token",
  endpoints: {
    restBaseUrl: "https://api.example.test/api/v3",
    graphqlUrl: "https://api.example.test/api/graphql",
    webBaseUrl: "https://example.test",
  },
  retry: false as const,
};

async function writeTokenFile(content: string): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "azh-gh-bin-"));
  const path = join(directory, "token");
  await writeFile(path, content);
  return path;
}

async function collectResponses(output: PassThrough, count: number): Promise<Record<string, unknown>[]> {
  const responses: Record<string, unknown>[] = [];
  let text = "";
  output.setEncoding("utf8");
  for await (const chunk of output) {
    text += chunk;
    for (;;) {
      const newline = text.indexOf("\n");
      if (newline === -1) break;
      const line = text.slice(0, newline).trim();
      text = text.slice(newline + 1);
      if (line.length > 0) responses.push(JSON.parse(line) as Record<string, unknown>);
    }
    if (responses.length >= count) break;
  }
  return responses;
}

function refuseSession(env: Record<string, string | undefined>, github?: ReturnType<typeof createGitHubClient>, endInput = true) {
  const stderr = new PassThrough();
  const stderrChunks: string[] = [];
  stderr.on("data", chunk => stderrChunks.push(String(chunk)));
  const input = new PassThrough();
  const exitCode = runGitHubMcpStdioBin({
    env,
    ...(github === undefined ? {} : { github }),
    input,
    output: new PassThrough(),
    errorOutput: stderr,
  });
  if (endInput) input.end();
  return { exitCode, stderr: () => stderrChunks.join("") };
}

describe("resolveGitHubToken", () => {
  it("prefers GITHUB_TOKEN over the token file pointer", async () => {
    const tokenFile = await writeTokenFile("file-token\n");
    const token = resolveGitHubToken({ GITHUB_TOKEN: " env-token ", GITHUB_TOKEN_FILE: tokenFile });
    expect(token).toBe("env-token");
  });

  it("reads the first non-empty line of the token file", async () => {
    const tokenFile = await writeTokenFile("\n  \nfile-token\r\ntrailing\n");
    const token = resolveGitHubToken({ GITHUB_TOKEN_FILE: tokenFile });
    expect(token).toBe("file-token");
  });

  it("refuses when neither GITHUB_TOKEN nor GITHUB_TOKEN_FILE is set", () => {
    expect(() => resolveGitHubToken({})).toThrow("GITHUB_TOKEN");
  });

  it("refuses when GITHUB_TOKEN is empty", () => {
    expect(() => resolveGitHubToken({ GITHUB_TOKEN: "   " })).toThrow("GITHUB_TOKEN");
  });

  it("refuses when the token file does not exist", async () => {
    expect(() => resolveGitHubToken({ GITHUB_TOKEN_FILE: join(tmpdir(), "azh-gh-missing-token") }))
      .toThrow("GITHUB_TOKEN_FILE");
  });

  it("refuses when the token file holds no token", async () => {
    const tokenFile = await writeTokenFile("\n \n");
    expect(() => resolveGitHubToken({ GITHUB_TOKEN_FILE: tokenFile })).toThrow("no token");
  });
});

describe("runGitHubMcpStdioBin", () => {
  it("refuses without credentials, writes to stderr, and returns 1 without starting the server", async () => {
    const session = refuseSession({});
    expect(await session.exitCode).toBe(1);
    expect(session.stderr()).toContain("GITHUB_TOKEN");
  });

  it("runs a full one-shot session when credentials are present", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ number: 7 }));
    const input = new PassThrough();
    const output = new PassThrough();
    const stderr = new PassThrough();
    const github = createGitHubClient({ ...clientOptions, fetch });
    const exitCode = runGitHubMcpStdioBin({
      env: { GITHUB_TOKEN: "file-supplied" },
      github,
      input,
      output,
      errorOutput: stderr,
    });

    input.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } })}\n`);
    input.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "github_issue_get", arguments: { owner: "o", repo: "r", issueNumber: 7 } } })}\n`);
    input.end();

    expect(await exitCode).toBe(0);
    const responses = await collectResponses(output, 2);
    expect(responses[0]).toMatchObject({ id: 1, result: { serverInfo: { name: "azh-gh" } } });
    expect(responses[1]).toMatchObject({ id: 2, result: { structuredContent: { number: 7 } } });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("reads the token from the file pointer", async () => {
    const tokenFile = await writeTokenFile("token-from-file\n");
    const session = refuseSession({ GITHUB_TOKEN_FILE: tokenFile }, createGitHubClient(clientOptions));
    // The server starts (no refusal); ending stdin closes it with exit code 0.
    expect(await session.exitCode).toBe(0);
  });

  it("refuses with exit code 1 when the token file is missing", async () => {
    const session = refuseSession({ GITHUB_TOKEN_FILE: join(tmpdir(), "azh-gh-missing-token") }, createGitHubClient(clientOptions));
    expect(await session.exitCode).toBe(1);
    expect(session.stderr()).toContain("GITHUB_TOKEN_FILE");
  });
});
