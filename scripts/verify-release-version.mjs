import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function validateReleaseVersion({
  eventName,
  refName,
  requestedVersion,
  packageVersion,
}) {
  if (typeof packageVersion !== "string" || packageVersion.trim() === "") {
    throw new Error("package.json must contain a non-empty version");
  }

  if (eventName === "push") {
    const expectedTag = "v" + packageVersion;
    if (refName !== expectedTag) {
      throw new Error(
        "Release tag " + JSON.stringify(refName)
        + " must exactly match " + JSON.stringify(expectedTag),
      );
    }
    return packageVersion;
  }

  if (eventName === "workflow_dispatch") {
    if (requestedVersion !== packageVersion) {
      throw new Error(
        "Manual release version " + JSON.stringify(requestedVersion)
        + " must exactly match package.json version "
        + JSON.stringify(packageVersion),
      );
    }
    return packageVersion;
  }

  throw new Error("Unsupported release event: " + JSON.stringify(eventName));
}

async function main() {
  const packageJson = JSON.parse(
    await readFile(new URL("../package.json", import.meta.url), "utf8"),
  );
  const version = validateReleaseVersion({
    eventName: process.env.GITHUB_EVENT_NAME ?? "",
    refName: process.env.GITHUB_REF_NAME ?? "",
    requestedVersion: process.env.RELEASE_VERSION ?? "",
    packageVersion: packageJson.version,
  });

  console.log("Validated package release version " + version);
}

if (
  process.argv[1] !== undefined
  && fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  await main();
}
