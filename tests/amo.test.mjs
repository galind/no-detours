import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { unzipSync } from "fflate";
import { client, prepare, submit } from "../scripts/amo.mjs";
import { assets } from "../scripts/github.mjs";
import { paths, setVersion, versionFiles } from "../scripts/version.mjs";

const version = "0.10.0";
const zip = "no-detours-0.10.0.zip";
const source = "no-detours-0.10.0-source.zip";
const versions = "addon/no-detours@galind.github.io/versions/";
const listed = "listed";
const upload = {
  uuid: "abcd",
  version,
  channel: listed,
  processed: true,
  valid: true,
  submitted: false,
};
const created = { version, channel: listed, source: "source.zip", file: { status: "unreviewed" } };

function sandbox(t) {
  const root = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), "amo-"));
  t.after(() => {
    process.chdir(root);
    rmSync(dir, { recursive: true, force: true });
  });
  process.chdir(dir);
}

test("prepare binds both GitHub digests and the source instructions to the selected tag", async (t) => {
  const files = setVersion(versionFiles(), version);
  sandbox(t);
  const git = (...args) => execFileSync("git", args, { stdio: "pipe" });
  git("init", "--quiet", "-b", "main");
  mkdirSync("src");
  mkdirSync("docs/amo", { recursive: true });
  writeFileSync("docs/amo/BUILD.md", "Tagged instructions");
  for (const [i, path] of paths.entries()) writeFileSync(path, files[i]);
  git("add", ".");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.org",
    "commit",
    "--no-gpg-sign",
    "-qm",
    "Release",
  );
  git("tag", "v0.10.0");
  git("tag", "v0.10.1");
  writeFileSync("docs/amo/BUILD.md", "Later instructions");
  const release = {
    tag_name: "v0.10.0",
    name: "No Detours v0.10.0",
    draft: false,
    prerelease: false,
    assets: assets(version, Buffer.from("package")).map(({ name, data }) => ({
      name,
      state: "uploaded",
      digest: `sha256:${createHash("sha256").update(data).digest("hex")}`,
    })),
  };
  const api = async (path) => {
    assert.equal(path, "releases/tags/v0.10.0");
    return release;
  };
  const download = async (url) => {
    assert.equal(url, `https://github.com/galind/no-detours/releases/download/v0.10.0/${zip}`);
    return new Response("package");
  };
  for (const invalid of ["../main", "0.10.0;echo", "v0.10.0", "00.10.0"]) {
    await assert.rejects(prepare(invalid, api, download), /Enter X.Y.Z/);
  }
  await assert.rejects(prepare("0.10.1", api, download), /disagree/);
  await assert.rejects(
    prepare(version, api, async () => new Response("modified")),
    /digest/,
  );
  await prepare(version, api, download);
  assert.equal(readFileSync(`artifacts/amo/${zip}`, "utf8"), "package");
  const tree = unzipSync(readFileSync(`artifacts/amo/${source}`));
  assert.equal(Buffer.from(tree["BUILD.md"]).toString(), "Tagged instructions");
  assert.equal(Buffer.from(tree["src/manifest.json"]).toString(), files[2]);
  release.assets[1].digest = "changed";
  await assert.rejects(prepare(version, api, download), /digest/);
  release.draft = true;
  await assert.rejects(prepare(version, api, download), /draft/);
});

function packages(t) {
  sandbox(t);
  mkdirSync("artifacts/amo", { recursive: true });
  for (const name of [zip, source]) writeFileSync(`artifacts/amo/${name}`, name);
}

test("listed submission validates first and attaches source before updating public notes", async (t) => {
  packages(t);
  const calls = [];
  let checks = 0;
  const api = async (path, method, body) => {
    calls.push(path);
    if (!method && path.startsWith(versions)) {
      return { results: [{ version: "0.9.9", channel: listed, file: { status: "public" } }] };
    }
    if (!method) return ++checks === 1 ? { processed: false } : upload;
    if (method === "PATCH") {
      assert.deepEqual(JSON.parse(body), { release_notes: { "en-US": "New feature" } });
      return created;
    }
    assert.equal(method, "POST");
    const isUpload = path === "upload/";
    const file = body.get(isUpload ? "upload" : "source");
    assert.equal(file.name, isUpload ? zip : source);
    assert.equal(await file.text(), file.name);
    assert.equal(body.get(isUpload ? "channel" : "upload"), isUpload ? listed : upload.uuid);
    return isUpload ? upload : created;
  };
  const status = await submit(version, " New feature ", api, (ms) => assert.equal(ms, 5000));
  assert.equal(status, "unreviewed");
  assert.deepEqual(calls, [
    `${versions}?filter=all_with_unlisted&page=1`,
    "upload/",
    "upload/abcd/?full_check=true&addon=no-detours",
    "upload/abcd/?full_check=true&addon=no-detours",
    versions,
    `${versions}${version}/`,
  ]);
});

test("older, duplicate and pending versions stop before uploading, including on later pages", async (t) => {
  packages(t);
  for (const prior of [
    { version, channel: "unlisted" },
    { version: "0.11.0", channel: listed },
    { version: "0.9.0", channel: listed, file: { status: "unreviewed" } },
  ]) {
    const api = async (path, method) => {
      assert.equal(method, undefined);
      if (path.endsWith("page=1")) return { results: [], next: "another page" };
      assert.ok(path.endsWith("page=2"));
      return { results: [prior] };
    };
    await assert.rejects(submit(version, "", api), /newer|awaiting review/);
  }
});

test("a failed, mismatched, spent or timed-out upload cannot create a version", async (t) => {
  packages(t);
  for (const patch of [
    { valid: false },
    { version: "1.0.0" },
    { channel: "unlisted" },
    { uuid: "ffff" },
    { submitted: true },
    { processed: false },
  ]) {
    let calls = 0;
    const api = async (path, method) => {
      if (method) calls++;
      if (path === "upload/") return upload;
      if (path.startsWith(versions)) return { results: [] };
      return { ...upload, ...patch };
    };
    await assert.rejects(submit(version, "", api, () => {}));
    assert.equal(calls, 1);
  }
});

test("submission checks the returned version and source even without release notes", async (t) => {
  packages(t);
  const run = (changes) =>
    submit(version, "", async (path, method) => {
      assert.notEqual(method, "PATCH");
      if (path === versions) return { ...created, ...changes };
      if (path.startsWith(versions)) return { results: [] };
      return upload;
    });
  assert.equal(await run({ file: { status: "public" } }), "public");
  await assert.rejects(run({ source: null }), /submitted source/);
  await assert.rejects(run({ file: { status: "disabled" } }), /version status/);
  await assert.rejects(run({ version: "0.9.9" }), /0.9.9/);
  await assert.rejects(run({ channel: "unlisted" }), /unlisted/);
});

test("an interrupted notes update cannot retry the version creation", async (t) => {
  packages(t);
  let attempts = 0;
  const api = async (path, method) => {
    if (method === "PATCH") throw new Error("notes failed");
    if (path === versions) {
      attempts++;
      return created;
    }
    if (path.startsWith(versions)) return { results: attempts ? [created] : [] };
    return upload;
  };
  await assert.rejects(submit(version, "Notes", api), /Submitted 0.10.0. Edit the release notes/);
  await assert.rejects(submit(version, "Notes", api), /newer/);
  assert.equal(attempts, 1);
});

test("AMO credentials stay on Mozilla requests and errors omit private response data", async () => {
  assert.throws(() => client("issuer", ""), /AMO_JWT_SECRET/);
  const ids = new Set();
  const api = client("issuer", "test-secret", async (url, options) => {
    assert.equal(url, "https://addons.mozilla.org/api/v5/addons/upload/");
    assert.equal(options.redirect, "error");
    const [header, claims, signature] = options.headers.Authorization.slice(4).split(".");
    const payload = JSON.parse(Buffer.from(claims, "base64url"));
    assert.equal(payload.iss, "issuer");
    assert.equal(payload.exp - payload.iat, 60);
    ids.add(payload.jti);
    assert.equal(
      signature,
      createHmac("sha256", "test-secret").update(`${header}.${claims}`).digest("base64url"),
    );
    return new Response("private response", { status: 401 });
  });
  for (let i = 0; i < 2; i++) {
    await assert.rejects(
      api("upload/"),
      (e) => e.message.includes("401") && !e.message.includes("private"),
    );
  }
  assert.equal(ids.size, 2);
});
