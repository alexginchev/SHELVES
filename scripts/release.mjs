import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const read = (root, file) =>
  JSON.parse(readFileSync(resolve(root, file), "utf8"));
const write = (root, file, value) =>
  writeFileSync(resolve(root, file), JSON.stringify(value, null, 2) + "\n");

export function versionParts(version) {
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version))
    throw new Error("Use a major.minor.patch version.");
  const parts = version.split(".").map(Number);
  if (parts.some((n) => !Number.isSafeInteger(n)))
    throw new Error("Version is too large.");
  return parts;
}
export function compareVersions(a, b) {
  const aa = versionParts(a),
    bb = versionParts(b);
  for (let i = 0; i < 3; i++)
    if (aa[i] !== bb[i]) return aa[i] > bb[i] ? 1 : -1;
  return 0;
}
export function nextVersion(version, level = "patch") {
  const parts = versionParts(version);
  const index = ["major", "minor", "patch"].indexOf(level);
  if (index < 0) throw new Error("Choose patch, minor, or major.");
  parts[index]++;
  parts.fill(0, index + 1);
  const next = parts.join(".");
  versionParts(next);
  return next;
}
export function checkRelease(root = process.cwd()) {
  const pkg = read(root, "package.json"),
    lock = read(root, "package-lock.json"),
    releases = read(root, "releases.json");
  versionParts(pkg.version);
  if (lock.version !== pkg.version || lock.packages[""].version !== pkg.version)
    throw new Error("Package and lockfile versions differ.");
  if (
    !Array.isArray(releases) ||
    !releases.length ||
    releases[0].version !== pkg.version
  )
    throw new Error("Current release must match the package version.");
  releases.forEach((release, i) => {
    versionParts(release.version);
    if (
      typeof release.name !== "string" ||
      !release.name.trim() ||
      /[\r\n]/.test(release.name)
    )
      throw new Error("Every release needs a one-line name.");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(release.date) ||
      !Number.isFinite(Date.parse(release.date)) ||
      new Date(release.date).toISOString().slice(0, 10) !== release.date
    )
      throw new Error("Every release needs a valid date.");
    if (
      !Array.isArray(release.changes) ||
      !release.changes.length ||
      release.changes.some((c) => typeof c !== "string" || !c.trim())
    )
      throw new Error("Every release needs reader-facing notes.");
    if (i && compareVersions(releases[i - 1].version, release.version) <= 0)
      throw new Error("Release versions must be unique and newest first.");
  });
  return releases[0];
}
export function prepareRelease(
  root,
  level,
  name,
  changes,
  date = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Kyiv" }),
) {
  checkRelease(root);
  if (
    !name?.trim() ||
    /[\r\n]/.test(name) ||
    !changes.length ||
    changes.some((c) => !c.trim())
  )
    throw new Error("Provide a release name and at least one change.");
  const pkg = read(root, "package.json"),
    lock = read(root, "package-lock.json"),
    releases = read(root, "releases.json");
  const version = nextVersion(pkg.version, level);
  pkg.version = lock.version = lock.packages[""].version = version;
  releases.unshift({ version, name: name.trim(), date, changes });
  write(root, "package.json", pkg);
  write(root, "package-lock.json", lock);
  write(root, "releases.json", releases);
  return checkRelease(root);
}
async function publishRelease() {
  const release = checkRelease();
  const repository = process.env.GITHUB_REPOSITORY,
    sha = process.env.GITHUB_SHA,
    token = process.env.GH_TOKEN;
  if (
    !repository ||
    !/^[\w.-]+\/[\w.-]+$/.test(repository) ||
    !/^[a-f0-9]{40}$/.test(sha || "") ||
    !token
  )
    throw new Error(
      "Publish from the authenticated GitHub Actions release job.",
    );
  const endpoint = `https://api.github.com/repos/${repository}`;
  async function request(path, method = "GET", body) {
    const response = await fetch(endpoint + path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
    const data = await response.json();
    if (!response.ok && response.status !== 404)
      throw new Error(
        `GitHub release request failed (${response.status}): ${data.message}`,
      );
    return { status: response.status, data };
  }
  const tag = `v${release.version}`;
  const existing = await request(`/releases/tags/${tag}`);
  if (existing.status === 200) {
    console.log(
      `Release ${tag} already exists; preserving the published release.`,
    );
    return;
  }
  const result = await request("/releases", "POST", {
    tag_name: tag,
    target_commitish: sha,
    name: `${tag} — ${release.name}`,
    body: `${release.date}\n\n${release.changes.map((c) => `- ${c}`).join("\n")}`,
    draft: false,
    prerelease: false,
  });
  if (result.status !== 201)
    throw new Error("GitHub did not create the release.");
  console.log(result.data.html_url);
}
async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === "prepare") {
    const [level = "patch", name, ...changes] = args;
    console.log(prepareRelease(process.cwd(), level, name, changes));
  } else if (command === "check") {
    const release = checkRelease();
    if (args.includes("--deploy")) {
      const response = await fetch(
        "https://shelves-web-9bfd.onrender.com/api/health",
        { signal: AbortSignal.timeout(60000) },
      );
      if (!response.ok)
        throw new Error(
          "Cannot verify the live version; do not deploy without checking it.",
        );
      const live = await response.json();
      if (compareVersions(release.version, live.version) <= 0)
        throw new Error(
          `Prepare a new version before deploying: live is ${live.version}, prepared is ${release.version}.`,
        );
    }
    console.log(`Release ready: v${release.version} — ${release.name}`);
  } else if (command === "publish") await publishRelease();
  else throw new Error("Use prepare, check [--deploy], or publish.");
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
