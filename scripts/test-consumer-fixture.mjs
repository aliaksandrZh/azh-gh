import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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

  const packedFiles = new Set((packed[0].files ?? []).map(file => file.path));
  for (const requiredPath of ["README.md", "dist/index.js", "dist/index.d.ts"]) {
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
