import assert from "node:assert/strict";
import { createHash } from "node:crypto";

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
  for (let page = 1; ; page++) {
    const results = await api(`${path}?per_page=100&page=${page}`);
    yield* results;
    if (results.length < 100) return;
  }
}

// Match GitHub's actual merge SHA, including squash and rebase merges. A push
// containing PR-like text or a commit from an open PR is not a release request.
export async function mergedPR(api, sha) {
  for await (const pr of pages(api, `commits/${sha}/pulls`)) {
    if (pr.merged_at && pr.base.ref === "main" && pr.merge_commit_sha === sha) return pr;
  }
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

// Only the pre-merge check reads the PR body. Publication uses the label history.
export function releaseDecision(pr) {
  const label = releaseLabel(pr.labels.map(({ name }) => name));
  const skip = /^- \[[xX]\] No release[ \t]*$/m.test(pr.body ?? "");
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

export async function publish(api, { version, notes }, sha, files) {
  const tag = `v${version}`;
  const name = `No Detours ${tag}`;
  const matches = [];
  // The by-tag endpoint omits drafts.
  for await (const release of pages(api, "releases")) {
    if (release.tag_name === tag) matches.push(release);
  }
  assert.ok(matches.length <= 1, `Multiple releases for ${tag}`);
  const release =
    matches[0] ??
    (await api("releases", "POST", {
      tag_name: tag,
      target_commitish: sha,
      name,
      body: notes,
      draft: true,
    }));
  assert.equal(release.name, name);
  if (release.draft) {
    // GitHub ignores target_commitish when the tag already exists.
    assert.equal(release.body.replaceAll("\r\n", "\n"), notes, "Unexpected draft notes");
    assert.ok(!release.prerelease);
    assert.ok(release.assets.every((asset) => files.some((file) => file.name === asset.name)));
  }
  for (const { name, data, type } of files) {
    let asset = release.assets.find((entry) => entry.name === name);
    if (release.draft && asset?.state === "starter") {
      // GitHub can leave an empty placeholder after an interrupted upload.
      await api(`releases/assets/${asset.id}`, "DELETE");
      asset = undefined;
    }
    if (!asset) {
      assert.ok(release.draft, `Missing published asset ${name}`);
      asset = await api(`releases/${release.id}/assets?name=${name}`, "POST", data, type);
    }
    assert.equal(asset.state, "uploaded");
    assert.equal(asset.digest, `sha256:${digest(data)}`, `Wrong digest for ${name}`);
  }
  if (release.draft) {
    await api(`releases/${release.id}`, "PATCH", { draft: false, make_latest: "legacy" });
  }
}
