import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { assets, request, verifyRelease } from "./github.mjs";
import { versionFiles } from "./version.mjs";

const folder = "artifacts/amo";
const versions = "addon/no-detours@galind.github.io/versions/";

function filenames(version) {
  assert.match(version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, "Enter X.Y.Z without v");
  return { zip: `no-detours-${version}.zip`, source: `no-detours-${version}-source.zip` };
}

export async function prepare(version, api = request, download = fetch) {
  const { zip, source } = filenames(version);
  const tag = `v${version}`;
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
  const sha = git("rev-parse", `refs/tags/${tag}^{commit}`).trim();
  git("merge-base", "--is-ancestor", sha, "HEAD");
  const read = (path) => git("show", `${sha}:${path}`);
  assert.equal(versionFiles(read).version, version, "Tag and manifest disagree");

  const release = await api(`releases/tags/${tag}`);
  const url = `https://github.com/galind/no-detours/releases/download/${tag}/${zip}`;
  const response = await download(url);
  assert.ok(response.ok, `Could not download ${zip} (HTTP ${response.status})`);
  const data = Buffer.from(await response.arrayBuffer());
  // Match GitHub's digests for both the ZIP and the exact checksum file it implies.
  verifyRelease(release, tag, assets(version, data), false);

  mkdirSync(folder, { recursive: true });
  writeFileSync(`${folder}/${zip}`, data);
  git(
    "archive",
    "--format=zip",
    `--add-virtual-file=BUILD.md:${read("docs/amo/BUILD.md")}`,
    "-o",
    `${folder}/${source}`,
    sha,
  );
  return sha;
}

// Mozilla requires a fresh, short-lived JWT. Never send it to a URL from a response.
export function client(issuer, secret, send = fetch) {
  assert.ok(issuer && secret, "Set AMO_JWT_ISSUER and AMO_JWT_SECRET in the amo environment");
  return async (path, method = "GET", body) => {
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const iat = Math.floor(Date.now() / 1000);
    const claims = { iss: issuer, jti: randomUUID(), iat, exp: iat + 60 };
    const token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}`;
    const signature = createHmac("sha256", secret).update(token).digest("base64url");
    const headers = { Authorization: `JWT ${token}.${signature}` };
    // Let fetch supply the multipart boundary for icon PATCHes and uploads.
    if (typeof body === "string") headers["Content-Type"] = "application/json";
    const response = await send(`https://addons.mozilla.org/api/v5/addons/${path}`, {
      method,
      headers,
      body,
      redirect: "error",
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok)
      throw new Error(
        `AMO ${method} ${path} failed (HTTP ${response.status}). Check Developer Hub before retrying.`,
      );
    return response.json();
  };
}

export async function submit(version, notes, api, wait = delay) {
  const { zip, source } = filenames(version);
  const file = (name) =>
    new File([readFileSync(`${folder}/${name}`)], name, { type: "application/zip" });
  const extension = file(zip);
  const archive = file(source);

  // A new listed version can supersede an earlier submission still awaiting review.
  for (let page = 1; ; page++) {
    const { results, next } = await api(`${versions}?filter=all_with_unlisted&page=${page}`);
    for (const previous of results) {
      assert.ok(
        version.localeCompare(previous.version, "en", { numeric: true }) > 0,
        "Choose a version newer than all previous AMO submissions.",
      );
      if (previous.channel === "listed") {
        assert.notEqual(previous.file.status, "unreviewed", "Another version is awaiting review");
      }
    }
    if (!next) break;
  }

  const upload = new FormData();
  upload.set("channel", "listed");
  upload.set("upload", extension);
  const { uuid } = await api("upload/", "POST", upload);
  assert.match(uuid, /^[a-f0-9-]+$/i);
  for (let attempt = 0; attempt < 60; attempt++) {
    const result = await api(`upload/${uuid}/?full_check=true&addon=no-detours`);
    if (!result.processed) {
      await wait(5000);
      continue;
    }
    assert.equal(result.uuid, uuid);
    assert.equal(result.channel, "listed");
    assert.equal(result.submitted, false, "AMO already used this upload");
    assert.equal(
      result.valid,
      true,
      `AMO rejected upload ${uuid}. Check validation in Developer Hub.`,
    );
    assert.equal(result.version, version, "AMO parsed a different version");

    // Multipart creation keeps the sources attached even if updating the notes fails.
    const form = new FormData();
    form.set("upload", uuid);
    form.set("source", archive);
    const created = await api(versions, "POST", form);
    assert.equal(created.version, version);
    assert.equal(created.channel, "listed");
    assert.ok(created.source, "Check the submitted source in Developer Hub");
    assert.ok(
      ["public", "unreviewed"].includes(created.file.status),
      "Check the version status in Developer Hub",
    );
    if (notes?.trim()) {
      try {
        await api(
          `${versions}${version}/`,
          "PATCH",
          JSON.stringify({ release_notes: { "en-US": notes.trim() } }),
        );
      } catch (cause) {
        throw new Error(`Submitted ${version}. Edit the release notes in Developer Hub.`, {
          cause,
        });
      }
    }
    return created.file.status;
  }
  throw new Error(`AMO validation timed out for ${uuid}. No version submitted.`);
}

if (import.meta.main) {
  const { VERSION, RELEASE_NOTES, AMO_JWT_ISSUER, AMO_JWT_SECRET } = process.env;
  if (process.argv[2] === "prepare") {
    const sha = await prepare(VERSION);
    console.log(`Verified GitHub release v${VERSION} at ${sha}. Created the source archive.`);
  } else {
    assert.equal(process.argv[2], "submit");
    const status = await submit(VERSION, RELEASE_NOTES, client(AMO_JWT_ISSUER, AMO_JWT_SECRET));
    console.log(`Mozilla status for ${VERSION}: ${status}. Verify publication on Firefox Add-ons.`);
  }
}
