import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";

export const paths = ["package.json", "package-lock.json", "src/manifest.json"];

export function versionFiles(read = (path) => readFileSync(path, "utf8")) {
  const files = paths.map(read);
  const [pkg, lock, manifest] = files.map((file) => JSON.parse(file));
  assert.match(pkg.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
  for (const version of [lock.version, lock.packages[""].version, manifest.version]) {
    assert.equal(version, pkg.version, "Package, lockfile and manifest versions must match");
  }
  assert.equal(manifest.browser_specific_settings.gecko.id, "no-detours@galind.github.io");
  return { version: pkg.version, files };
}

export function setVersion(source, version) {
  // Preserve formatting, including the compact manifest. Never edit dependency versions.
  const files = source.files.map((file) =>
    file.replace(`"version": "${source.version}"`, `"version": "${version}"`),
  );
  const lock = JSON.parse(source.files[1]);
  lock.version = lock.packages[""].version = version;
  files[1] = `${JSON.stringify(lock, null, 2)}\n`;
  assert.equal(versionFiles((_, i) => files[i]).version, version);
  return files;
}

if (import.meta.main) {
  const updated = setVersion(versionFiles(), process.argv[2]);
  for (const [i, path] of paths.entries()) writeFileSync(path, updated[i]);
}
