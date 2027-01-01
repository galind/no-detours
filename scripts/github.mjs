import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

export async function request(path, method = "GET", data, type) {
  const host = type ? "uploads" : "api";
  const url = `https://${host}.github.com/repos/${process.env.GITHUB_REPOSITORY}/${path}`;
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      "Content-Type": type ?? "application/json",
    },
    body: type ? data : JSON.stringify(data),
  });
  if (!response.ok)
    throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
  return response.status === 204 ? null : response.json();
}

export async function* pages(api, path) {
  const separator = path.includes("?") ? "&" : "?";
  for (let page = 1; ; page++) {
    const results = await api(`${path}${separator}per_page=100&page=${page}`);
    yield* results;
    if (results.length < 100) return;
  }
}

// Retry missing associations in rounds so the wait is bounded for the whole range.
// Only an exact main merge SHA can request a release, including after a rebase.
export async function mergedPRs(api, commits, wait = delay) {
  const pending = new Set(commits);
  const matches = new Map();
  function match(sha, pr) {
    if (!pr.merged_at || pr.base.ref !== "main" || !pr.merge_commit_sha) return;
    if (pr.merge_commit_sha === sha) {
      const previous = matches.get(sha);
      assert.ok(!previous || previous.number === pr.number, `Multiple merged PRs for ${sha}`);
      matches.set(sha, pr);
    } else if (!matches.has(sha)) {
      // Earlier commits in a rebase belong to a PR but cannot authorize a release.
      matches.set(sha, null);
    }
  }
  for (const ms of [0, 5000, 10000, 20000]) {
    if (!pending.size) break;
    if (ms) await wait(ms);
    for (const sha of pending) {
      for await (const pr of pages(api, `commits/${sha}/pulls`)) match(sha, pr);
      if (matches.get(sha)) pending.delete(sha);
    }
  }
  // The PR list can already reflect a merge missing from the commit index.
  if (pending.size) {
    for await (const pr of pages(api, "pulls?state=closed&base=main")) {
      if (pending.has(pr.merge_commit_sha)) match(pr.merge_commit_sha, pr);
    }
  }
  return matches;
}

export const labels = ["major", "minor", "patch"];

export function releaseLabel(names) {
  const selected = labels.filter((label) => names.includes(label));
  assert.ok(
    selected.length <= 1,
    "Conflicting release labels. Keep only one of patch, minor or major.",
  );
  return selected[0];
}

// Ignore examples without letting comment markers inside fences (or vice versa)
// hide a later decision. A longer opening fence needs an equally long close.
function* visibleLines(body) {
  let fence;
  let comment = false;
  for (let line of body.split(/\r?\n/)) {
    if (fence) {
      if (fence.test(line)) fence = undefined;
      continue;
    }
    const marker = !comment && /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})/.exec(line)?.[1];
    if (marker) {
      fence = new RegExp(`^ {0,3}${marker[0]}{${marker.length},}[ \\t]*$`);
      continue;
    }
    let visible = "";
    while (line) {
      const index = line.indexOf(comment ? "-->" : "<!--");
      if (!comment) visible += index < 0 ? line : line.slice(0, index);
      if (index < 0) break;
      if (comment) visible += " ";
      line = line.slice(index + (comment ? 3 : 4));
      comment = !comment;
    }
    yield visible.trimEnd();
  }
}

// Only the pre-merge check reads the PR body. Publication uses the label history.
export function releaseDecision(pr) {
  const label = releaseLabel(pr.labels.map(({ name }) => name));
  let section = false;
  let hasRelease = false;
  let decision;
  for (const line of visibleLines(pr.body ?? "")) {
    if (/^ {0,3}#{1,6}(?:\s|$)/.test(line)) {
      section = /^ {0,3}##\s+Release(?:\s+#+)?$/i.test(line);
      assert.ok(!section || !hasRelease, 'Keep a single "Release" section.');
      if (section) hasRelease = true;
    }
    const box = /^ {0,3}- \[([ xX])\] No release$/.exec(line);
    if (!box) continue;
    assert.ok(!decision, 'Keep a single "No release" checkbox.');
    decision = { section, checked: box[1] !== " " };
  }
  // Legacy descriptions have a standalone line and no Release heading.
  assert.ok(
    !decision || !hasRelease || decision.section,
    'Move "No release" into the Release section.',
  );
  const skip = decision?.checked;
  assert.ok(
    label || skip,
    'Apply one GitHub label (patch, minor or major) or add "- [x] No release" to the PR description.',
  );
  assert.ok(!label || !skip, 'Uncheck "No release" or remove the release label.');
  return label ?? "No release";
}

// Replay up to the merge. Editing labels after the fact must not change a retry.
export async function labelAtMerge(api, pr) {
  const names = new Set();
  for await (const event of pages(api, `issues/${pr.number}/events`)) {
    if (event.event === "labeled") names.add(event.label.name);
    if (event.event === "unlabeled") names.delete(event.label.name);
    if (event.event === "merged") return releaseLabel([...names]);
  }
  throw new Error(`Missing merge event for #${pr.number}. Retry this run.`);
}

function digest(data) {
  return createHash("sha256").update(data).digest("hex");
}

export function assets(version, zip) {
  const name = `no-detours-${version}.zip`;
  return [
    { name, data: zip, type: "application/zip" },
    { name: `${name}.sha256`, data: Buffer.from(`${digest(zip)}  ${name}\n`), type: "text/plain" },
  ];
}

function verifyAsset(asset, file) {
  assert.equal(asset.name, file.name, "Unexpected asset name");
  assert.equal(asset.state, "uploaded", `Incomplete upload for ${file.name}`);
  assert.equal(asset.digest, `sha256:${digest(file.data)}`, `Wrong digest for ${file.name}`);
}

export function verifyRelease(release, tag, files, draft) {
  assert.equal(release.draft, draft, draft ? "Expected a draft" : "Release is still a draft");
  assert.equal(release.prerelease, false, "Unexpected prerelease");
  assert.equal(release.tag_name, tag, "Unexpected release tag");
  assert.equal(release.name, `No Detours ${tag}`, "Unexpected release title");
  const missing = new Map(files.map((file) => [file.name, file]));
  for (const asset of release.assets) {
    const file = missing.get(asset.name);
    assert.ok(file, `Unexpected or duplicate asset ${asset.name}`);
    missing.delete(asset.name);
    if (!draft || asset.state !== "starter") verifyAsset(asset, file);
  }
  if (!draft) assert.equal(missing.size, 0, `Missing published assets: ${[...missing.keys()]}`);
}

export async function publish(api, { version, notes }, sha, files) {
  const tag = `v${version}`;
  const matches = [];
  // The by-tag endpoint omits drafts.
  for await (const release of pages(api, "releases")) {
    if (release.tag_name === tag) matches.push(release);
  }
  assert.ok(matches.length <= 1, `Multiple releases for ${tag}`);
  if (matches[0]?.draft === false) return verifyRelease(matches[0], tag, files, false);

  const draft =
    matches[0] ??
    (await api("releases", "POST", {
      tag_name: tag,
      target_commitish: sha,
      name: `No Detours ${tag}`,
      body: notes,
      draft: true,
      prerelease: false,
    }));
  // GitHub ignores target_commitish when the tag already exists.
  verifyRelease(draft, tag, files, true);
  assert.equal(
    draft.body.replaceAll("\r\n", "\n"),
    notes,
    "Unexpected draft notes. Check PR title edits before retrying.",
  );
  for (const file of files) {
    const existing = draft.assets.find((entry) => entry.name === file.name);
    if (existing?.state === "uploaded") continue;
    if (existing) {
      // GitHub can leave an empty placeholder after an interrupted upload.
      await api(`releases/assets/${existing.id}`, "DELETE");
    }
    const asset = await api(
      `releases/${draft.id}/assets?name=${file.name}`,
      "POST",
      file.data,
      file.type,
    );
    verifyAsset(asset, file);
  }
  const published = await api(`releases/${draft.id}`, "PATCH", {
    draft: false,
    make_latest: "legacy",
  });
  assert.equal(published.id, draft.id, "Unexpected release ID");
  verifyRelease(published, tag, files, false);
}
