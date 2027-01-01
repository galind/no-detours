import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { unzipSync } from "fflate";
import manifest from "../dist/manifest.json" with { type: "json" };
import { assets } from "../scripts/github.mjs";
import { versionFiles } from "../scripts/version.mjs";

test("Only the four supported HTTPS hosts receive content scripts", () => {
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.optional_host_permissions, undefined);
  assert.deepEqual(
    manifest.content_scripts.flatMap((s) => s.matches),
    [
      "https://x.com/*",
      "https://www.youtube.com/*",
      "https://www.instagram.com/*",
      "https://www.reddit.com/*",
    ],
  );
  assert.equal(manifest.background, undefined);
  for (const script of manifest.content_scripts) {
    assert.equal(script.run_at, "document_start");
    assert.ok(!script.all_frames);
  }
});

test("the toolbar and extension use the simplified icon only at 16 px", () => {
  const icons = { 16: "icon-16.svg", 32: "icon.svg" };
  assert.deepEqual(manifest.action.default_icon, icons);
  assert.deepEqual(manifest.icons, { ...icons, 48: "icon.svg", 96: "icon.svg" });
});

test("production ZIP matches the manifest, Firefox ID, files and checksum", () => {
  const { version, files } = versionFiles();
  const name = `no-detours-${version}.zip`;
  const zip = readFileSync(`artifacts/${name}`);
  const entries = unzipSync(zip);
  assert.deepEqual(Object.keys(entries), [
    "icon-16.svg",
    "icon.svg",
    "instagram.css",
    "instagram.js",
    "manifest.json",
    "popup.css",
    "popup.html",
    "popup.js",
    "reddit.css",
    "reddit.js",
    "x.css",
    "x.js",
    "youtube.css",
    "youtube.js",
  ]);
  assert.equal(Buffer.from(entries["manifest.json"]).toString(), files[2]);
  const [, checksum] = assets(version, zip);
  assert.equal(checksum.name, `${name}.sha256`);
  assert.equal(
    checksum.data.toString(),
    `${createHash("sha256").update(zip).digest("hex")}  ${name}\n`,
  );
});

test("the build rejects a mismatched lockfile version", () => {
  const { files } = versionFiles();
  const lock = JSON.parse(files[1]);
  lock.packages[""].version = "wrong";
  assert.throws(
    () => versionFiles((_, i) => (i === 1 ? JSON.stringify(lock) : files[i])),
    /must match/,
  );
});
