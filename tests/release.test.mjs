import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  assets,
  labelAtMerge,
  mergedPRs,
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
  assert.equal(check("Maintenance only.\n\n- [x] No release\n"), "No release");
  assert.throws(() => check(template, "patch", "minor"), /Conflicting/);
});

test("only one visible checkbox in Release or a legacy standalone line can skip", () => {
  const box = "- [x] No release";
  const check = (body, ...labels) =>
    releaseDecision({ body, labels: labels.map((name) => ({ name })) });
  for (const example of [
    `\`\`\`md\n${box}\n\`\`\``,
    `   ~~~~markdown\n~~~\n${box}\n~~~~~`,
    `<!--\n## Release\n${box}\n-->`,
    `text <!-- example\n${box}\n--> more text`,
    "- [<!-- Example -->x] No release",
    `    ${box}`,
    `> ${box}`,
  ]) {
    assert.throws(() => check(example), /Apply one GitHub label/);
    assert.equal(check(`## Release\n${example}`, "patch"), "patch");
    assert.equal(check(`## Release\n${example}\n${box}`), "No release");
  }
  assert.equal(check(`## Release\n~~~\n<!--\n~~~\n<!--\n~~~\n-->\n${box}`), "No release");
  assert.equal(check(`## Release\n\`\`\`inline\`\`\`\n${box} <!-- reason -->`), "No release");
  assert.throws(() => check(`## Release\n## Examples\n${box}`), /into the Release section/);
  assert.throws(() => check(`${box}\n## Release`), /into the Release section/);
  assert.throws(() => check(`## Release\n${box}\n## Release`), /single "Release"/);
  assert.throws(() => check(`${box}\n${box}`), /single "No release"/);
  assert.throws(
    () => check(`## Release\n- [ ] No release\n${box}`, "minor"),
    /single "No release"/,
  );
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
});

test("reconcile missing associations by exact main merge SHA, including later pages", async () => {
  const pr = { number: 7, base: { ref: "main" }, merged_at: "today", merge_commit_sha: "abc" };
  const waits = [];
  const api = async (path) => {
    if (path.startsWith("commits/member/")) return [pr];
    if (path.startsWith("commits/")) return [];
    assert.match(path, /^pulls\?state=closed&base=main&per_page=100&page=/);
    if (path.endsWith("page=1")) return Array(100).fill({ ...pr, merged_at: null });
    return [pr, { ...pr, base: { ref: "other" }, merge_commit_sha: "def" }];
  };
  const found = await mergedPRs(api, ["abc", "def", "member"], (ms) => waits.push(ms));
  assert.deepEqual(waits, [5000, 10000, 20000]);
  assert.equal(found.get("abc"), pr);
  assert.equal(found.get("member"), null);
  assert.equal(found.has("def"), false);
  await assert.rejects(
    mergedPRs(async () => [pr, { ...pr, number: 8 }], ["abc"]),
    /Multiple merged/,
  );
});

function repository(t) {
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
    if (path.startsWith("pulls?")) return [...prs.values()];
    return prs.has(id) ? [prs.get(id)] : [];
  };
  function merge(number, version, ...labels) {
    const files = setVersion(source, version);
    for (const [i, path] of paths.entries()) writeFileSync(path, files[i]);
    writeFileSync("change", String(number));
    git("add", ...paths, "change");
    git("-c", "user.email=noreply@github.com", "commit", "-qm", "No PR number in this subject");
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
  const prepare = (sha, milestone) => plan(api, sha, milestone, originals, () => {});
  return { api, git, merge, originals, prepare, prs };
}

test("delayed current and earlier associations preserve titles and release order", async (t) => {
  const { api, merge, originals } = repository(t);
  const skipped = merge(3, "0.2.0");
  const first = merge(4, "0.2.0", "patch");
  const second = merge(5, "0.2.0", "minor");
  const waits = [];
  const missing = new Map([
    [skipped, 1],
    [first, 2],
  ]);
  const delayed = async (path) => {
    const [, sha] = path.split("/");
    if (missing.get(sha)) {
      missing.set(sha, missing.get(sha) - 1);
      return [];
    }
    return api(path);
  };
  const prepare = (sha) => plan(delayed, sha, undefined, originals, (ms) => waits.push(ms));
  const candidate = await prepare(first);
  assert.equal(candidate.version, "0.2.1");
  assert.match(candidate.notes, /Change 3.*\n- Change 4/);
  assert.deepEqual(waits, [5000, 10000, 5000]);
  missing.set(first, 3);
  await assert.rejects(prepare(second), /Finish the release for #4/);
  missing.set(first, 10); // Only the closed PR list knows the merge.
  await assert.rejects(prepare(second), /Finish the release for #4/);
});

test("direct pushes cannot publish and unresolved merges stop this and later releases", async (t) => {
  const { git, merge, prepare, prs } = repository(t);
  git("commit", "--allow-empty", "-qm", "Merge pull request #4: release a major version");
  const direct = git("rev-parse", "HEAD");
  prs.set(direct, { number: 4, base: { ref: "main" }, merged_at: null, merge_commit_sha: direct });
  assert.match((await prepare(direct)).skip, /Direct push/);
  const missing = merge(3, "0.2.0", "patch");
  const pr = prs.get(missing);
  prs.delete(missing);
  await assert.rejects(prepare(missing), /Unresolved merge association/);
  const next = merge(4, "0.2.0", "minor");
  await assert.rejects(prepare(next), /Unresolved merge association/);
  prs.set(missing, pr);
  assert.equal((await prepare(missing)).version, "0.2.1");
  await assert.rejects(prepare(next), /Finish the release for #3/);
  git("switch", "-qc", "topic");
  git("commit", "--allow-empty", "-qm", "Topic");
  git("switch", "-q", "main");
  git("merge", "--no-ff", "-qm", "Two parents", "topic");
  await assert.rejects(prepare(git("rev-parse", "HEAD")), /Unresolved merge association/);
});

test("squash merges, overlapping checks and retries use the original versioned tree", async (t) => {
  const { git, merge, originals, prepare } = repository(t);
  for (const [version, sha] of Object.entries(originals)) {
    const preview = await prepare(sha, version);
    assert.equal(preview.tree, git("rev-parse", `${sha}^{tree}`));
    assert.equal(preview.version, version);
  }
  assert.match((await prepare(merge(3, "0.2.0", "documentation"))).skip, /No release for #3/);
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
  assert.match((await prepare(git("rev-parse", "HEAD"))).skip, /Direct push/);
  assert.equal(record(await prepare(first)), released);
  const third = merge(6, "0.3.0", "major");
  const major = record(await prepare(third));
  assert.equal(git("rev-parse", "origin/main"), major);
  assert.equal(git("rev-parse", `${major}^`), third);
  git("merge", "--ff-only", "origin/main");
  assert.equal(versionFiles().version, "1.0.0");
  await assert.rejects(prepare(merge(7, "1.0.0", "major", "minor")), /Conflicting/);
});

test("interrupted uploads resume only after restoring the original PR title", async (t) => {
  const { merge, prepare, prs } = repository(t);
  const sha = merge(3, "0.2.0", "patch");
  const candidate = await prepare(sha);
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
  const run = (plan = candidate) => publish(api, plan, sha, files);
  await assert.rejects(run(), /upload failed/);
  assert.equal(releases[0].draft, true);
  const before = structuredClone(releases);
  prs.get(sha).title = "Edited after merge";
  const edited = await prepare(sha);
  assert.equal(edited.tree, candidate.tree);
  await assert.rejects(run(edited), /Unexpected draft notes/);
  assert.deepEqual(releases, before);
  prs.get(sha).title = "Change 3";
  await run(await prepare(sha));
  // A retry never rewrites an already published release.
  await run(edited);
  await run();
  assert.equal(releases.length, 1);
  assert.equal(releases[0].name, "No Detours v0.2.1");
  assert.equal(releases[0].draft, false);
  assert.equal(releases[0].assets.length, 2);
  releases[0].assets[0].digest = "changed";
  await assert.rejects(run(), /Wrong digest/);
});

test("the publish response and existing releases must describe the exact verified files", async () => {
  const candidate = { version: "0.2.1", notes: "Preview" };
  const files = assets(candidate.version, Buffer.from("test"));
  const uploaded = files.map(({ name, data }) => ({
    name,
    state: "uploaded",
    digest: `sha256:${createHash("sha256").update(data).digest("hex")}`,
  }));
  const draft = {
    id: 1,
    tag_name: "v0.2.1",
    name: "No Detours v0.2.1",
    body: candidate.notes,
    draft: true,
    prerelease: false,
    assets: uploaded,
  };
  const [zip, checksum] = uploaded;
  for (const [changes, error] of [
    [{ draft: true }, /still a draft/],
    [{ prerelease: true }, /prerelease/],
    [{ id: 2 }, /release ID/],
    [{ tag_name: "v0.2.2" }, /release tag/],
    [{ name: "Other" }, /release title/],
    [{ assets: [zip] }, /Missing published/],
    [{ assets: [zip, zip] }, /duplicate asset/],
    [{ assets: [...uploaded, { name: "extra" }] }, /Unexpected or duplicate asset/],
    [{ assets: [zip, { ...checksum, state: "starter" }] }, /Incomplete upload/],
    [{ assets: [{ ...zip, digest: "wrong" }, checksum] }, /Wrong digest/],
  ]) {
    const api = async (path, method) => {
      if (!method) return [draft];
      assert.equal(path, "releases/1");
      assert.equal(method, "PATCH");
      return { ...draft, draft: false, ...changes };
    };
    await assert.rejects(publish(api, candidate, "abc", files), error);
  }
  for (const existing of [
    { ...draft, assets: [...uploaded, { name: "extra" }] },
    { ...draft, draft: false, assets: [...uploaded, { name: "extra" }] },
    { ...draft, draft: false, prerelease: true },
    { ...draft, draft: false, assets: [zip] },
  ]) {
    const readOnly = async (_, method) => {
      assert.equal(method, undefined);
      return [existing];
    };
    await assert.rejects(
      publish(readOnly, candidate, "abc", files),
      /Unexpected|Missing published/,
    );
  }
});
