import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { unzipSync } from "fflate";
import {
  assets,
  labelAtMerge,
  mergedPR,
  publish,
  releaseDecision,
  releaseLabel,
} from "../scripts/github.mjs";
import { bump, plan, record } from "../scripts/release.mjs";
import { paths, setVersion, versionFiles } from "../scripts/version.mjs";

test("PRs need one real release label or an explicit skip in the template", () => {
  const template = readFileSync(".github/pull_request_template.md", "utf8");
  const skip = template.replace("- [ ] No release", "- [x] No release");
  const check = (body, ...names) =>
    releaseDecision({ body, labels: names.map((name) => ({ name })) });
  for (const body of [null, template, "Release: minor", "> - [x] No release"]) {
    assert.throws(() => check(body, "enhancement"), /Apply one GitHub label/);
  }
  for (const label of ["patch", "minor", "major"]) {
    assert.equal(check(template, "enhancement", label), label);
    assert.throws(() => check(skip, label), /Uncheck/);
  }
  assert.equal(check(skip, "documentation"), "No release");
  assert.equal(check("## Release\r\n\r\n- [X] No release\r\n"), "No release");
  assert.throws(() => check(template, "patch", "minor"), /Conflicting/);
});

test("one release label at merge, independent of later edits", async () => {
  assert.equal(releaseLabel(["documentation"]), undefined);
  for (const [label, expected] of [
    ["patch", "0.2.1"],
    ["minor", "0.3.0"],
    ["major", "1.0.0"],
  ]) {
    assert.equal(bump("0.2.0", releaseLabel(["bug", label])), expected);
  }
  assert.throws(() => releaseLabel(["patch", "minor"]), /Conflicting/);
  const events = [
    { event: "labeled", label: { name: "major" } },
    { event: "unlabeled", label: { name: "major" } },
    { event: "labeled", label: { name: "patch" } },
    { event: "merged" },
    { event: "labeled", label: { name: "minor" } },
  ];
  assert.equal(await labelAtMerge(async () => events, { number: 3 }), "patch");
  await assert.rejects(
    labelAtMerge(async () => [], { number: 3 }),
    /Missing merge/,
  );
  const pr = { base: { ref: "main" }, merged_at: "today", merge_commit_sha: "abc" };
  assert.equal(
    await mergedPR(async () => [pr, { ...pr, merged_at: null, merge_commit_sha: "def" }], "def"),
    undefined,
  );
});

test("production ZIP matches the manifest, Firefox ID, files and checksum", () => {
  const { version, files } = versionFiles();
  const name = `no-detours-${version}.zip`;
  const zip = readFileSync(`artifacts/${name}`);
  const entries = unzipSync(zip);
  assert.deepEqual(Object.keys(entries), [
    "icon.svg",
    "instagram.css",
    "instagram.js",
    "manifest.json",
    "popup.css",
    "popup.html",
    "popup.js",
    "road.svg",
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
  const lock = JSON.parse(files[1]);
  lock.packages[""].version = "wrong";
  assert.throws(
    () => versionFiles((_, i) => (i === 1 ? JSON.stringify(lock) : files[i])),
    /must match/,
  );
});

test("squash merges, overlapping checks and retries use the original versioned tree", async (t) => {
  const source = versionFiles();
  const root = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), "releases-"));
  t.after(() => {
    process.chdir(root);
    rmSync(dir, { recursive: true, force: true });
  });
  process.chdir(dir);
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
  git("init", "--quiet", "-b", "main");
  git("config", "user.name", "Test");
  git("config", "user.email", "test@example.org");
  git("config", "commit.gpgsign", "false");
  git("init", "--quiet", "--bare", "remote.git");
  git("remote", "add", "origin", join(dir, "remote.git"));
  mkdirSync("src");
  const prs = new Map();
  const events = new Map();
  const api = async (path) => {
    const [, id] = path.split("/");
    if (path.startsWith("issues/")) return events.get(Number(id));
    if (path.startsWith("releases/")) return { draft: false };
    return prs.has(id) ? [prs.get(id)] : [];
  };
  function merge(number, version, ...labels) {
    const files = setVersion(source, version);
    for (const [i, path] of paths.entries()) writeFileSync(path, files[i]);
    writeFileSync("change", String(number));
    git("add", ...paths, "change");
    git("commit", "-qm", "No PR number in this subject");
    const sha = git("rev-parse", "HEAD");
    prs.set(sha, {
      number,
      title: `Change ${number}`,
      merged_at: "today",
      base: { ref: "main" },
      merge_commit_sha: sha,
    });
    events.set(number, [
      ...labels.map((name) => ({ event: "labeled", label: { name } })),
      { event: "merged" },
    ]);
    return sha;
  }
  git("commit", "--allow-empty", "-qm", "Initial");
  const originals = { "0.1.0": merge(1, "0.1.0"), "0.2.0": merge(2, "0.2.0") };
  const prepare = (sha, milestone) => plan(api, sha, milestone, originals);
  for (const [version, sha] of Object.entries(originals)) {
    const preview = await prepare(sha, version);
    assert.equal(preview.tree, git("rev-parse", `${sha}^{tree}`));
    assert.equal(preview.version, version);
  }
  assert.equal(await prepare(merge(3, "0.2.0", "documentation")), undefined);
  const first = merge(4, "0.2.0", "patch");
  const candidate = await prepare(first);
  assert.match(candidate.notes, /Change 3.*\n- Change 4/);
  assert.equal(git("tag"), ""); // No writes before validation.
  const second = merge(5, "0.2.0", "minor");
  git("push", "-q", "origin", "main");
  await assert.rejects(prepare(second), /Finish the release for #4/);
  // A stale runner cannot fast-forward main. The atomic push must leave no tag.
  git("switch", "-q", "--detach", first);
  assert.throws(() => record(candidate), /git push/);
  assert.equal(git("ls-remote", "--tags", "origin"), "");
  git("switch", "-q", "main");
  git("tag", "v0.2.1", second);
  await assert.rejects(prepare(first), /Refusing to move/);
  git("tag", "-d", "v0.2.1");
  const released = record(candidate);
  git("merge", "--ff-only", "origin/main");
  assert.equal(git("show", `${released}:change`), "4");
  assert.equal(git("show", "HEAD:change"), "5");
  assert.equal(versionFiles().version, "0.2.1");
  git("fetch", "-q", "--tags", "origin");
  assert.equal(record(await prepare(first)), released);
  const next = await prepare(second);
  assert.equal(next.version, "0.3.0");
  assert.doesNotMatch(next.notes, /Change 4/);
  record(next);
  git("merge", "--ff-only", "origin/main");
  git("fetch", "-q", "--tags", "origin");
  assert.equal(versionFiles().version, "0.3.0");
  assert.equal(await prepare(git("rev-parse", "HEAD")), undefined);
  assert.equal(record(await prepare(first)), released);
  const third = merge(6, "0.3.0", "major");
  const major = record(await prepare(third));
  assert.equal(git("rev-parse", "origin/main"), major);
  assert.equal(git("rev-parse", `${major}^`), third);
  git("merge", "--ff-only", "origin/main");
  assert.equal(versionFiles().version, "1.0.0");
  await assert.rejects(prepare(merge(7, "1.0.0", "major", "minor")), /Conflicting/);
});

test("interrupted uploads resume a draft, verified releases are immutable", async () => {
  const candidate = { version: "0.2.1", notes: "Unsigned preview" };
  const files = assets(candidate.version, Buffer.from("test"));
  const releases = [];
  let interrupted = false;
  async function api(path, method, data) {
    if (!method) return releases;
    if (path === "releases") {
      const draft = { ...data, id: 1, assets: [] };
      releases.push(draft);
      return draft;
    }
    const [release] = releases;
    if (method === "PATCH") return Object.assign(release, data);
    if (method === "DELETE") return release.assets.pop();
    const name = path.split("=")[1];
    if (!interrupted && name.endsWith(".sha256")) {
      interrupted = true;
      release.assets.push({ name, state: "starter", id: 2 });
      throw new Error("upload failed");
    }
    const digest = `sha256:${createHash("sha256").update(data).digest("hex")}`;
    const asset = { name, state: "uploaded", digest };
    release.assets.push(asset);
    return asset;
  }
  const run = () => publish(api, candidate, "abc", files);
  await assert.rejects(run(), /upload failed/);
  assert.equal(releases[0].draft, true);
  await run();
  await run();
  assert.equal(releases.length, 1);
  assert.equal(releases[0].name, "No Detours v0.2.1");
  assert.equal(releases[0].draft, false);
  assert.equal(releases[0].assets.length, 2);
  releases[0].assets[0].digest = "changed";
  await assert.rejects(run(), /Wrong digest/);
});
