import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { spawn, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import assert from "node:assert/strict";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const temporaryRoot = await mkdtemp(join(tmpdir(), "azh-gh-consumer-"));

function run(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

  if (result.error !== undefined) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      command + " " + args.join(" ") + " failed with exit code " + result.status
      + "\n" + result.stdout + "\n" + result.stderr,
    );
  }

  return result.stdout;
}

async function requireFile(path, description) {
  try {
    await stat(path);
  } catch {
    throw new Error(description + " is missing: " + path);
  }
}

try {
  await requireFile(join(repositoryRoot, "dist", "index.js"), "Build output");
  await requireFile(join(repositoryRoot, "dist", "index.d.ts"), "Declaration output");

  const packOutput = run(
    "pnpm",
    ["pack", "--json", "--pack-destination", temporaryRoot],
    repositoryRoot,
  );
  let packResult;
  try {
    packResult = JSON.parse(packOutput);
  } catch {
    throw new Error("pnpm pack did not return valid JSON: " + packOutput);
  }

  const packed = Array.isArray(packResult) ? packResult : [packResult];
  if (packed.length !== 1 || typeof packed[0].filename !== "string") {
    throw new Error("pnpm pack did not produce exactly one package archive");
  }

  if (packed[0].filename === undefined || typeof packed[0].filename !== "string") {
    throw new Error("pnpm pack did not report the archive filename");
  }
  const manifest = JSON.parse(await readFile(join(repositoryRoot, "package.json"), "utf8"));
  if (manifest.bin?.["azh-gh-mcp"] !== "./dist/mcp/stdio-bin.js") {
    throw new Error("Package manifest does not declare the azh-gh-mcp bin");
  }

  const packedFiles = new Set((packed[0].files ?? []).map(file => file.path));
  for (const requiredPath of ["README.md", "dist/index.js", "dist/index.d.ts", "dist/mcp/stdio-bin.js"]) {
    if (!packedFiles.has(requiredPath)) {
      throw new Error("Package archive is missing " + requiredPath);
    }
  }
  if ([...packedFiles].some(path => path.startsWith("src/"))) {
    throw new Error("Package archive unexpectedly contains repository source files");
  }

  const consumerRoot = join(temporaryRoot, "consumer");
  await mkdir(consumerRoot);
  await writeFile(
    join(consumerRoot, "package.json"),
    JSON.stringify({
      name: "azh-gh-downstream-consumer-fixture",
      private: true,
      type: "module",
    }, null, 2) + "\n",
  );

  const archivePath = join(temporaryRoot, basename(packed[0].filename));
  run(
    "npm",
    [
      "install",
      "--prefix",
      consumerRoot,
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      archivePath,
    ],
    repositoryRoot,
  );

  const installedPackageRoot = join(
    consumerRoot,
    "node_modules",
    "@aliaksandrzh",
    "azh-gh",
  );
  const installedManifest = JSON.parse(
    await readFile(join(installedPackageRoot, "package.json"), "utf8"),
  );
  if (
    installedManifest.types !== "./dist/index.d.ts"
    || installedManifest.exports?.["."]?.types !== "./dist/index.d.ts"
    || installedManifest.exports?.["."]?.import !== "./dist/index.js"
  ) {
    throw new Error("Installed package root exports do not target the published ESM and declaration files");
  }

  const binShim = join(consumerRoot, "node_modules", ".bin", "azh-gh-mcp");
  await requireFile(binShim, "Installed azh-gh-mcp bin shim");

  const installedBin = join(installedPackageRoot, "dist", "mcp", "stdio-bin.js");

  // The bin refuses to start without a credential, on stderr, with exit code 1.
  const refusal = spawnSync(process.execPath, [installedBin], {
    encoding: "utf8",
    env: { ...process.env, GITHUB_TOKEN: "", GITHUB_TOKEN_FILE: "" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (refusal.status !== 1 || !refusal.stderr.includes("GITHUB_TOKEN")) {
    throw new Error(
      "azh-gh-mcp without credentials did not refuse cleanly: status " + refusal.status
      + "\n" + refusal.stderr,
    );
  }

  // One-shot session over the shipped stdio transport: initialize, ping,
  // tools/list, tools/call — network-free calls only, no live credential used.
  const binSession = spawn(
    process.execPath,
    [installedBin],
    { env: { ...process.env, GITHUB_TOKEN: "fixture-token" }, stdio: ["pipe", "pipe", "inherit"] },
  );
  const binResponses = [];
  let binOutput = "";
  binSession.stdout.setEncoding("utf8");
  binSession.stdout.on("data", chunk => {
    binOutput += chunk;
    for (;;) {
      const newline = binOutput.indexOf("\n");
      if (newline === -1) break;
      const line = binOutput.slice(0, newline).trim();
      binOutput = binOutput.slice(newline + 1);
      if (line.length > 0) binResponses.push(JSON.parse(line));
    }
  });
  binSession.stdin.write(JSON.stringify({
    jsonrpc: "2.0", id: 1, method: "initialize",
    params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "fixture", version: "0.0.0" } },
  }) + "\n");
  binSession.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "ping" }) + "\n");
  binSession.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/list" }) + "\n");
  binSession.stdin.write(JSON.stringify({
    jsonrpc: "2.0", id: 4, method: "tools/call",
    params: { name: "github_unknown_tool", arguments: {} },
  }) + "\n");
  binSession.stdin.end();
  const binExit = await new Promise((resolve, reject) => {
    binSession.on("error", reject);
    binSession.on("close", code => resolve(code));
  });
  if (binResponses.length !== 4 || binExit !== 0) {
    throw new Error(
      "azh-gh-mcp one-shot session failed: exit " + binExit + ", responses " + binResponses.length,
    );
  }
  assert.equal(binResponses[0].result.protocolVersion, "2025-06-18");
  assert.deepEqual(binResponses[1].result, {});
  assert.ok(binResponses[2].result.tools.length >= 218);
  assert.equal(binResponses[3].result.isError, true);

  await writeFile(
    join(consumerRoot, "consumer.mts"),
    await readFile(join(repositoryRoot, "test", "consumer-fixture", "consumer.mts"), "utf8"),
  );
  await writeFile(
    join(consumerRoot, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        target: "ES2023",
        module: "NodeNext",
        moduleResolution: "NodeNext",
        strict: true,
        skipLibCheck: true,
        noEmitOnError: true,
        rootDir: ".",
        outDir: "./dist",
        types: ["node"],
        typeRoots: [join(repositoryRoot, "node_modules", "@types")],
      },
      include: ["consumer.mts"],
    }, null, 2) + "\n",
  );

  const typeScriptCompiler = join(repositoryRoot, "node_modules", "typescript", "bin", "tsc");
  await requireFile(typeScriptCompiler, "TypeScript compiler");
  run(
    process.execPath,
    [typeScriptCompiler, "--project", join(consumerRoot, "tsconfig.json"), "--pretty", "false"],
    consumerRoot,
  );

  await requireFile(join(consumerRoot, "dist", "consumer.mjs"), "Compiled consumer fixture");
  run(process.execPath, [join(consumerRoot, "dist", "consumer.mjs")], consumerRoot);
  console.log("Packed artifact: " + archivePath);
} finally {
  await rm(temporaryRoot, { recursive: true, force: true });
}
