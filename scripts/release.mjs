import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assets, labelAtMerge, labels, mergedPRs, publish, request } from "./github.mjs";
import { paths, setVersion, versionFiles } from "./version.mjs";

export const milestones = {
  "0.1.0": "6fcc04a014f033c3698cc10a832ebaa7006f4273",
  "0.2.0": "66d98e815e89e4811657faa777ec865391c9dfd7",
};

export function bump(version, label) {
  const part = labels.indexOf(label);
  assert.ok(part >= 0);
  const numbers = version.split(".").map(Number);
  numbers[part]++;
  return numbers.fill(0, part + 1).join(".");
}

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: "pipe" }).trimEnd();
}

function versions(sha) {
  return versionFiles((path) => `${git("show", `${sha}:${path}`)}\n`);
}

// Work with Git objects only. Never run the candidate's build in the write job.
export function versionTree(sha, version) {
  const files = setVersion(versions(sha), version);
  const dir = mkdtempSync(join(tmpdir(), "release-"));
  function index(args, input) {
    return execFileSync("git", args, {
      env: { ...process.env, GIT_INDEX_FILE: join(dir, "index") },
      encoding: "utf8",
      input,
    }).trim();
  }
  try {
    index(["read-tree", sha]);
    paths.forEach((path, i) => {
      const blob = index(["hash-object", "-w", "--stdin"], files[i]);
      index(["update-index", "--cacheinfo", "100644", blob, path]);
    });
    return index(["write-tree"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function tagTarget(version) {
  const tag = `refs/tags/v${version}`;
  if (git("tag", "--list", `v${version}`)) return git("rev-parse", `${tag}^{commit}`);
}

function history(baseline) {
  const commits = git("log", "--first-parent", "--format=%H %s", `${baseline}..HEAD`);
  const record = /^([a-f0-9]{40}) Release v(\d+\.\d+\.\d+) for #\d+ \(([a-f0-9]{40})\)$/gm;
  return [...commits.matchAll(record)].map(([, commit, version, source]) => ({
    commit,
    version,
    source,
  }));
}

async function associations(api, commits, entries, wait) {
  // The workflow's own version commit is tagged or carries the tag as a second
  // parent when main advanced during validation. Don't retry those on every run.
  const pending = new Set(commits);
  for (const { commit, version } of entries) {
    if (!pending.has(commit)) continue;
    const tag = tagTarget(version);
    if (tag && (commit === tag || git("show", "-s", "--format=%P", commit).split(" ")[1] === tag)) {
      pending.delete(commit);
    }
  }
  const matches = await mergedPRs(api, pending, wait);
  for (const commit of pending) {
    if (matches.has(commit)) continue;
    // Missing metadata is ambiguous for merge commits and GitHub-created
    // single-parent commits (including squashes). Never use a subject as proof.
    const [parents, committer] = git("show", "-s", "--format=%P%n%ce", commit).split("\n");
    if (parents.includes(" ") || committer === "noreply@github.com") {
      throw new Error(
        `Unresolved merge association for ${commit}. Rerun all jobs after GitHub updates.`,
      );
    }
  }
  return matches;
}

export async function plan(api, sha, milestone, originals = milestones, wait) {
  assert.match(sha, /^[a-f0-9]{40}$/);
  git("merge-base", "--is-ancestor", sha, "HEAD");
  const entries = history(originals["0.2.0"]);
  const pr = (await associations(api, [sha], entries, wait)).get(sha);
  if (!pr && !milestone) return { skip: `Direct push ${sha} is ineligible for a release.` };
  const existing = entries.findIndex((entry) => entry.source === sha);
  const previous = entries[existing + 1] ?? { version: "0.2.0", source: originals["0.2.0"] };
  let version;
  let start;
  if (milestone) {
    assert.equal(originals[milestone], sha);
    assert.equal(versions(sha).version, milestone);
    assert.equal(pr?.number, milestone === "0.1.0" ? 1 : 2);
    version = milestone;
    start = git("rev-parse", `${sha}^`);
  } else {
    const label = await labelAtMerge(api, pr);
    if (!label) return { skip: `No release for #${pr.number}. No release label at merge.` };
    version = bump(previous.version, label);
    start = previous.source;
    if (existing >= 0) {
      assert.equal(entries[existing].version, version);
    } else {
      assert.equal(versions("HEAD").version, previous.version, "Unexpected version on main");
      if (previous.version !== "0.2.0") {
        assert.ok(tagTarget(previous.version), "Previous tag missing");
        await api(`releases/tags/v${previous.version}`); // Finish a partial release first.
      }
    }
  }

  const changes = [];
  const range = git("rev-list", "--first-parent", "--reverse", `${start}..${sha}`).split("\n");
  assert.ok(range.includes(sha), "Out-of-order release. Check earlier runs.");
  const earlier = await associations(api, range.slice(0, -1), entries, wait);
  for (const commit of range) {
    const change = commit === sha ? pr : earlier.get(commit);
    if (!change) continue;
    if (commit !== sha && (await labelAtMerge(api, change))) {
      throw new Error(`Finish the release for #${change.number} first, then retry.`);
    }
    const title = change.title.replace(/[\r\n]/g, " ").replace(/[\\`*_{}[\]()<>!@#]/g, "\\$&");
    changes.push(`- ${title} (#${change.number})`);
  }
  const notes = `**Unsigned Firefox preview for temporary testing only.** Extract the ZIP and load \`manifest.json\` from \`about:debugging\`.\n\n## What's changed\n\n${changes.join("\n")}`;
  const tree = milestone ? git("rev-parse", `${sha}^{tree}`) : versionTree(sha, version);
  const tag = tagTarget(version);
  if (milestone) {
    if (tag) assert.equal(tag, sha, "Milestone tag points elsewhere");
  } else if (existing >= 0) {
    assert.ok(tag, "Missing release tag");
    assert.equal(
      git("show", "-s", "--format=%T %P", tag),
      `${tree} ${sha}`,
      "Unexpected release tag",
    );
  } else {
    assert.ok(!tag, `Refusing to move v${version}`);
  }
  return { version, source: sha, tree, tag, notes, milestone, number: pr.number };
}

export function record({ version, source, tree, tag, milestone, number }) {
  if (tag) return tag;
  const ref = `refs/tags/v${version}`;
  if (milestone) {
    git("push", "origin", `${source}:${ref}`);
    return source;
  }
  const message = `Release v${version} for #${number} (${source})`;
  const release = git("commit-tree", tree, "-p", source, "-m", message);
  // A later merge may have landed during CI. Keep it on main, but out of this ZIP.
  const head = git("rev-parse", "HEAD");
  const main =
    head === source
      ? release
      : git("commit-tree", versionTree(head, version), "-p", head, "-p", release, "-m", message);
  git("push", "--atomic", "origin", `${main}:refs/heads/main`, `${release}:${ref}`);
  return release;
}

if (import.meta.main) {
  const { MILESTONE, GITHUB_SHA, GITHUB_OUTPUT, RELEASE_TREE } = process.env;
  const candidate = await plan(request, MILESTONE ? milestones[MILESTONE] : GITHUB_SHA, MILESTONE);
  const publishing = process.argv[2] === "publish";
  if (candidate.skip) {
    assert.ok(!publishing, "Missing approved release request");
    console.log(candidate.skip);
  } else {
    const { source, version, tree, notes } = candidate;
    console.log(`No Detours v${version} from ${source}\n${notes}`);
    if (publishing) {
      assert.equal(tree, RELEASE_TREE, "Release plan changed. Rerun all jobs.");
      const files = assets(version, readFileSync(`artifacts/no-detours-${version}.zip`));
      const sha = record(candidate);
      await publish(request, candidate, sha, files);
    } else {
      appendFileSync(GITHUB_OUTPUT, `source=${source}\nversion=${version}\ntree=${tree}\n`);
    }
  }
}
