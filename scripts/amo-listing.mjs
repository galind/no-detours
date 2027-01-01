import assert from "node:assert/strict";
import { appendFileSync, readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { client } from "./amo.mjs";
import { artwork, compareArtwork, syncArtwork } from "./amo-artwork.mjs";

const guid = "no-detours@galind.github.io";
const path = `addon/${guid}/`;
const policyPath = `${path}eula_policy/`;
const locale = "en-US";

// Only the explicit public fields below can reach an AMO PATCH. The runbook
// also contains reviewer instructions and must never be used as listing text.
export function loadListing() {
  const read = (file) => readFileSync(file, "utf8").replaceAll("\r\n", "\n").trim();
  const data = JSON.parse(read("docs/amo/listing.json"));
  assert.match(data.publicVersion, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
  const fields = {
    name: data.name,
    summary: data.summary,
    description: read("docs/amo/description.txt"),
    homepage: data.homepage,
    support_url: data.support_url,
  };
  if (data.support_email !== undefined) fields.support_email = data.support_email;
  for (const [key, value] of Object.entries(fields)) {
    assert.ok(typeof value === "string" && value && value === value.trim(), `Invalid ${key}`);
  }
  assert.ok(
    fields.name.length <= 50 && fields.summary.length <= 250,
    "Check AMO name and summary lengths",
  );
  for (const url of [fields.homepage, fields.support_url])
    assert.equal(new URL(url).protocol, "https:");
  const { categories, tags } = data;
  assert.ok(categories.length > 0 && categories.length <= 3 && tags.length <= 10);
  for (const list of [categories, tags]) {
    assert.ok(Array.isArray(list) && list.every((item) => typeof item === "string" && item.trim()));
    assert.equal(new Set(list).size, list.length, "Duplicate category or tag");
  }

  const screenshots = data.screenshots.map(({ file, caption }) => {
    assert.ok(
      caption && caption.trim() === caption && caption.length <= 280,
      `Invalid caption for ${file}`,
    );
    return { ...artwork(file, "1280x800"), caption };
  });
  assert.ok(screenshots.length);
  for (const key of ["hash", "caption"]) {
    assert.equal(
      new Set(screenshots.map((item) => item[key])).size,
      screenshots.length,
      `Duplicate screenshot ${key}`,
    );
  }
  // AMO strips Markdown heading tags. Keep the text, including the link target.
  const privacy = read("PRIVACY.md")
    .replace(/^#+ /gm, "")
    .replace(/\[([^\]]+)\]\((https:\/\/[^)]+)\)/g, "$1 ($2)");
  assert.ok(privacy, "Missing privacy policy");
  return {
    publicVersion: data.publicVersion,
    fields,
    categories,
    tags,
    privacy,
    screenshots,
    icon: artwork(data.icon, "128x128"),
  };
}

async function publicRead(endpoint) {
  const response = await fetch(`https://addons.mozilla.org/api/v5/addons/${endpoint}`, {
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  assert.ok(response.ok, `AMO GET ${endpoint} failed (HTTP ${response.status})`);
  return response.json();
}

function checkListing(addon, expected) {
  assert.ok(
    addon.id === 3184138 &&
      addon.guid === guid &&
      addon.slug === "no-detours" &&
      addon.type === "extension" &&
      addon.default_locale === locale,
    "Unexpected AMO listing identity or default locale. Check No Detours in Developer Hub.",
  );
  const current = addon.current_version;
  if (
    addon.status !== "public" ||
    addon.is_disabled !== false ||
    current?.file?.status !== "public" ||
    current.is_disabled ||
    (current.channel && current.channel !== "listed") ||
    current.version !== expected
  ) {
    const status = addon.is_disabled ? "disabled" : addon.status;
    return `Requires approved public No Detours ${expected}. AMO reports ${current?.version ?? "no version"} (${status}, ${current?.channel ?? "listed"}, file ${current?.file?.status ?? "missing"}).`;
  }
}

// Public responses can wrap plain URLs in outgoing links. Authenticated
// comparisons use show_source=true so formatting can't cause repeated writes.
function publicText(value) {
  return value?.replace(/<a [^>]+>([^<]*)<\/a>/g, "$1").replaceAll("&amp;", "&");
}

function difference(field, before, after) {
  if (field === "privacy_policy" && !before) {
    return `Add privacy_policy from PRIVACY.md (${after.length} characters)`;
  }
  if (typeof before === "string" && after.includes("\n")) {
    const old = before.split("\n");
    const next = after.split("\n");
    const removed = old.filter((line) => line && !next.includes(line));
    const added = next.filter((line) => line && !old.includes(line));
    if (removed.length || added.length) {
      return [
        field,
        ...removed.map((line) => `- ${line}`),
        ...added.map((line) => `+ ${line}`),
      ].join("\n");
    }
  }
  return `${field}\n- ${JSON.stringify(before ?? null)}\n+ ${JSON.stringify(after)}`;
}

export async function compare(listing, { read = publicRead, send = fetch, source = false } = {}) {
  const addon = await read(path);
  const blocked = checkListing(addon, listing.publicVersion);
  const policy = await read(policyPath);
  const plan = {
    version: addon.current_version?.version,
    blockers: blocked ? [blocked] : [],
    changes: [],
    kept: [],
    patch: {},
    previews: [],
  };
  for (const [key, value] of Object.entries(listing.fields)) {
    const field = addon[key];
    const current = (field?.url ?? field)?.[locale];
    if ((source ? current : publicText(current)) !== value) {
      plan.patch[key] = { [locale]: value };
      plan.changes.push(difference(key, current, value));
    }
  }
  for (const key of ["categories", "tags"]) {
    const current =
      key === "categories" ? (addon.categories.firefox ?? addon.categories) : addon.tags;
    assert.ok(Array.isArray(current), `Unexpected AMO ${key}`);
    const desired = listing[key];
    if (JSON.stringify(current.toSorted()) !== JSON.stringify(desired.toSorted())) {
      plan.patch[key] = key === "categories" ? { firefox: desired } : desired;
      plan.changes.push(difference(key, current, desired));
    }
  }
  const privacy = policy.privacy_policy?.[locale];
  if ((source ? privacy : publicText(privacy)) !== listing.privacy) {
    plan.policy = { privacy_policy: { [locale]: listing.privacy } };
    plan.changes.push(difference("privacy_policy", privacy, listing.privacy));
  }
  await compareArtwork(plan, listing, addon, send);
  return plan;
}

export function report(plan) {
  return [
    `No Detours on Firefox Add-ons · ${plan.version ?? "no public version"} · ${locale}`,
    ...plan.kept,
    ...plan.changes,
    ...plan.blockers.map((reason) => `Sync blocked. ${reason}`),
    !plan.blockers.length && !plan.changes.length ? "No changes." : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function sync(listing, api, { read = publicRead, send = fetch, wait = delay } = {}) {
  // Repeat the public gate after environment approval, then plan from fresh
  // author reads. Never send these responses to the log or step summary.
  const blocked = checkListing(await read(path), listing.publicVersion);
  assert.ok(!blocked, blocked);
  const inspect = () =>
    compare(listing, {
      read: (endpoint) => api(`${endpoint}?show_source=true`),
      send,
      source: true,
    });
  const plan = await inspect();
  assert.ok(!plan.blockers.length, plan.blockers.join("\n"));
  if (!plan.changes.length) return;
  if (Object.keys(plan.patch).length) await api(path, "PATCH", JSON.stringify(plan.patch));
  if (plan.policy) await api(policyPath, "PATCH", JSON.stringify(plan.policy));
  await syncArtwork(api, path, plan);

  // Mozilla processes artwork asynchronously. Retry reads only. A timeout or
  // partial failure must never replay an upload or delete a previous preview.
  for (let attempt = 0; attempt < 12; attempt++) {
    if (attempt) await wait(5000);
    const remaining = await inspect();
    if (!remaining.blockers.length && !remaining.changes.length) return;
  }
  throw new Error(
    "AMO changes are still unverified. Check Developer Hub and run a fresh preview before retrying.",
  );
}

if (import.meta.main) {
  const [mode, ...rest] = process.argv.slice(2);
  assert.ok(!rest.length && [undefined, "--require-ready", "--sync"].includes(mode));
  const listing = loadListing();
  if (mode === "--sync") {
    assert.equal(process.env.GITHUB_REPOSITORY, "galind/no-detours");
    assert.equal(process.env.GITHUB_REF, "refs/heads/main");
    assert.equal(process.env.GITHUB_EVENT_NAME, "workflow_dispatch");
    await sync(listing, client(process.env.AMO_JWT_ISSUER, process.env.AMO_JWT_SECRET));
    console.log(
      "Verified the managed listing fields. Check the public page after Mozilla processing.",
    );
  } else {
    const plan = await compare(listing);
    const output = report(plan);
    console.log(output);
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${output.replace(/^/gm, "    ")}\n`);
    }
    if (mode === "--require-ready" && plan.blockers.length) process.exitCode = 1;
  }
}
