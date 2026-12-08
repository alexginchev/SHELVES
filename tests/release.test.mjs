import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  nextVersion,
  compareVersions,
  checkRelease,
  prepareRelease,
} from "../scripts/release.mjs";

test("patch, feature and major releases advance monotonically and reset lower components", () => {
  assert.equal(nextVersion("0.2.9"), "0.2.10");
  assert.equal(nextVersion("0.2.9", "minor"), "0.3.0");
  assert.equal(nextVersion("0.2.9", "major"), "1.0.0");
  assert.equal(compareVersions("0.2.10", "0.2.9"), 1);
  assert.equal(compareVersions("1.0.0", "0.99.99"), 1);
  for (const invalid of ["01.2.0", "0.2", "0.2.0-beta", "garbage"])
    assert.throws(() => nextVersion(invalid));
  assert.throws(() => nextVersion("0.2.0", "invalid"));
});

test("release preparation synchronizes manifests, preserves history, and rejects inconsistent metadata", () => {
  const root = mkdtempSync(join(tmpdir(), "shelves-release-"));
  const save = (path, body) =>
    writeFileSync(join(root, path), JSON.stringify(body));
  try {
    save("package.json", { version: "0.2.0" });
    save("package-lock.json", {
      version: "0.2.0",
      packages: { "": { version: "0.2.0" } },
    });
    save("releases.json", [
      {
        version: "0.2.0",
        name: "About",
        date: "2026-12-08",
        changes: ["Added About."],
      },
    ]);
    assert.throws(() => prepareRelease(root, "patch", "", ["A change."]));
    assert.equal(checkRelease(root).version, "0.2.0");
    const release = prepareRelease(
      root,
      "major",
      "New chapter",
      ["Expanded discovery."],
      "2026-12-08",
    );
    assert.equal(release.version, "1.0.0");
    assert.equal(checkRelease(root).name, "New chapter");
    const history = JSON.parse(readFileSync(join(root, "releases.json")));
    assert.equal(history[1].version, "0.2.0");
    save("releases.json", [release, release]);
    assert.throws(() => checkRelease(root), /unique/);
    save("releases.json", [{ ...release, date: "2026-02-31" }]);
    assert.throws(() => checkRelease(root), /valid date/);
    save("releases.json", [release]);
    save("package-lock.json", {
      version: "0.2.0",
      packages: { "": { version: "0.2.0" } },
    });
    assert.throws(() => checkRelease(root), /lockfile/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the actual release is consistent and the About page contains no GitHub destination", () => {
  assert.ok(checkRelease().name);
  assert.doesNotMatch(
    readFileSync(new URL("../src/AboutPage.tsx", import.meta.url), "utf8"),
    /github\.com/i,
  );
});
