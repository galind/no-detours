import assert from "node:assert/strict";
import test from "node:test";
import { PNG } from "pngjs";
import { client } from "../scripts/amo.mjs";
import { pixels } from "../scripts/amo-artwork.mjs";
import { compare, loadListing, report, sync } from "../scripts/amo-listing.mjs";

// Validate the real assets, but keep the test scenario stable as the listing evolves.
const actual = loadListing();
const listing = {
  ...actual,
  publicVersion: "0.7.0",
  categories: ["appearance", "social-communication"],
  tags: [],
  screenshots: ["settings", "youtube", "help"].map((caption, index) => {
    const png = new PNG({ width: 16, height: 10 });
    png.data.fill(255);
    png.data[0] = index;
    const bytes = PNG.sync.write(png);
    return {
      file: new File([bytes], `${caption}.png`, { type: "image/png" }),
      hash: pixels(bytes),
      caption,
    };
  }),
};
const guid = "no-detours@galind.github.io";
const path = `addon/${guid}/`;
const policyPath = `${path}eula_policy/`;
const media = "https://addons.mozilla.org/user-media/";
const en = (value) => ({ "en-US": value });
const current = { version: listing.publicVersion, file: { status: "public" } };

// Start in sync. Like AMO, serve the screenshot as a re-encoded RGB PNG.
const first = listing.screenshots[0];
const rgb = PNG.sync.write(PNG.sync.read(Buffer.from(await first.file.arrayBuffer())), {
  colorType: 2,
});
function fixture() {
  const addon = {
    id: 3184138,
    guid,
    slug: "no-detours",
    type: "extension",
    default_locale: "en-US",
    status: "public",
    is_disabled: false,
    current_version: current,
    name: en(listing.fields.name),
    summary: en(listing.fields.summary),
    description: en(listing.fields.description),
    homepage: { url: en(listing.fields.homepage), outgoing: en("redirect") },
    support_url: { url: en(listing.fields.support_url) },
    support_email: en(listing.fields.support_email ?? "unmanaged@example.org"),
    categories: listing.categories.toReversed(),
    tags: listing.tags,
    icons: { 128: `${media}addon_icons/1/1-128.png?modified=abcd` },
    previews: listing.screenshots.map(({ caption }, position) => ({
      id: position + 1,
      position,
      caption: en(caption),
      image_size: [16, 10],
      image_url: `${media}previews/full/1/${position + 1}.png`,
    })),
  };
  const policy = { eula: en("Untouched"), privacy_policy: en(listing.privacy) };
  const images = new Map([[addon.icons[128], listing.icon.file]]);
  for (const { position, image_url } of addon.previews) {
    images.set(image_url, position === 0 ? rgb : listing.screenshots[position].file);
  }

  const read = async (endpoint) => {
    assert.ok([path, policyPath].includes(endpoint));
    return endpoint === path ? addon : policy;
  };
  const send = async (url, options) => {
    assert.equal(options.headers, undefined);
    assert.equal(options.redirect, "error");
    const file = images.get(url.href);
    return file ? new Response(file) : new Response(null, { status: 404 });
  };
  const writes = [];
  let nextId = 42;
  const api = async (endpoint, method, body) => {
    if (!method) {
      assert.ok(endpoint.endsWith("?show_source=true"));
      return read(endpoint.split("?")[0]);
    }
    const data = body instanceof FormData ? Object.fromEntries(body) : JSON.parse(body);
    writes.push({ endpoint, method, data });
    if (method === "POST") {
      assert.equal(endpoint, `${path}previews/`);
      const id = nextId++;
      const preview = {
        id,
        caption: null,
        position: Number(data.position),
        image_size: [16, 10],
        image_url: `${media}previews/full/1/${id}.png`,
      };
      images.set(preview.image_url, data.image);
      addon.previews.push(preview);
      return preview;
    }
    assert.equal(method, "PATCH");
    if (data.icon) {
      assert.equal(endpoint, path);
      images.set(addon.icons[128], data.icon);
    } else {
      const target = addon.previews.find(({ id }) => endpoint === `${path}previews/${id}/`);
      Object.assign(target ?? (await read(endpoint)), data);
    }
  };
  return {
    addon,
    policy,
    images,
    read,
    send,
    writes,
    api,
    wait: () => assert.fail("Unexpected retry"),
  };
}

test("dry run compares public v5 shapes and explains the four-site version gate", async () => {
  const mock = fixture();
  const { addon, policy } = mock;
  assert.ok(actual.publicVersion.localeCompare("0.8.0", "en", { numeric: true }) >= 0);
  for (const site of ["X", "YouTube", "Instagram", "Reddit"]) {
    assert.ok(actual.fields.summary.includes(site), `Missing ${site} in the listing summary`);
  }
  assert.deepEqual(
    actual.screenshots.map(({ file }) => file.name),
    ["overview.png", "settings.png", "youtube.png", "help.png"],
  );
  assert.match(listing.privacy, /Access to Reddit/);
  assert.doesNotMatch(listing.fields.description, /reviewers|npm ci/);
  addon.current_version = { ...current, version: "0.6.2" };
  addon.summary = en("Three sites");
  addon.homepage = null;
  policy.privacy_policy = null;
  const plan = await compare(listing, mock);
  assert.deepEqual(plan.patch, {
    summary: en(listing.fields.summary),
    homepage: en(listing.fields.homepage),
  });
  assert.deepEqual(plan.policy, { privacy_policy: en(listing.privacy) });
  const output = report(plan);
  assert.match(output, /Sync blocked.*0\.7\.0.*0\.6\.2/);
  assert.match(output, /Three sites/);
  assert.doesNotMatch(output, /unmanaged|Untouched|redirect/);
  assert.deepEqual(mock.writes, []);
});

test("wrong listing, disabled, missing, unapproved or different public version cannot write", async () => {
  for (const changes of [
    { id: 1 },
    { slug: "another" },
    { guid: "another" },
    { type: "theme" },
    { default_locale: "fr" },
    { is_disabled: true },
    { status: "nominated" },
    { current_version: null },
    { current_version: { ...current, version: "0.6.2" } },
    { current_version: { ...current, version: "0.7.1" } },
    { current_version: { ...current, channel: "unlisted" } },
    { current_version: { ...current, is_disabled: true } },
    { current_version: { ...current, file: { status: "unreviewed" } } },
  ]) {
    const mock = fixture();
    Object.assign(mock.addon, changes);
    await assert.rejects(
      sync(listing, () => assert.fail("Unexpected author request"), mock),
      /identity|approved public/,
    );
  }
  const changed = fixture();
  changed.addon.status = "disabled";
  changed.addon.summary = null;
  await assert.rejects(
    sync(listing, changed.api, { ...changed, read: fixture().read }),
    /approved public/,
  );
  assert.deepEqual(changed.writes, []);
});

test("only changed English fields, Firefox categories, tags and policy are sent, with no EULA or version", async () => {
  const mock = fixture();
  const { addon, policy, writes } = mock;
  addon.name = { ...en("Old name"), fr: "French" };
  addon.description = en("Previous description");
  addon.support_url = { url: en("https://example.org") };
  addon.categories = { firefox: ["appearance"] };
  policy.privacy_policy = { ...en("Previous"), de: "German" };
  const desired = { ...listing, tags: ["privacy", "social media"] };
  await sync(desired, mock.api, mock);
  assert.deepEqual(writes, [
    {
      endpoint: path,
      method: "PATCH",
      data: {
        name: en(listing.fields.name),
        description: en(listing.fields.description),
        support_url: en(listing.fields.support_url),
        categories: { firefox: listing.categories },
        tags: desired.tags,
      },
    },
    { endpoint: policyPath, method: "PATCH", data: { privacy_policy: en(listing.privacy) } },
  ]);
  addon.tags = desired.tags.toReversed();
  await sync(desired, mock.api, mock);
  assert.equal(writes.length, 2);
});

test("matching re-encoded images, translated URLs and linkified public policy need no writes", async () => {
  const mock = fixture();
  const linked = listing.privacy.replace(
    "www.youtube.com",
    '<a href="https://example.org">www.youtube.com</a>',
  );
  mock.policy.privacy_policy = en(linked);
  assert.match(report(await compare(listing, mock)), /No changes/);
  mock.policy.privacy_policy = en(listing.privacy);
  await sync(listing, mock.api, mock);
  assert.deepEqual(mock.writes, []);
});

test("multipart icon, new screenshot, separate captions and order preserve unmatched images", async () => {
  const mock = fixture();
  const { addon, images, writes } = mock;
  const [settings, youtube, help] = addon.previews;
  settings.caption = { fr: "Keep" };
  youtube.position = 5;
  addon.previews.pop();
  images.set(addon.icons[128], rgb);
  const old = {
    id: 77,
    position: 2,
    image_size: [128, 128],
    image_url: `${media}previews/full/1/77.png`,
    caption: null,
  };
  images.set(old.image_url, listing.icon.file);
  addon.previews.push(old);
  let waited = 0;
  const send = async (url, options) => {
    if (url.pathname.endsWith("/42.png") && !waited) return new Response(null, { status: 404 });
    return mock.send(url, options);
  };
  const plan = await compare(listing, mock);
  assert.match(report(plan), /Move unmatched screenshot #77 from position 2 to 3/);
  await sync(listing, mock.api, { ...mock, send, wait: () => waited++ });
  assert.equal(waited, 1);
  assert.deepEqual(writes, [
    { endpoint: path, method: "PATCH", data: { icon: listing.icon.file } },
    { endpoint: `${path}previews/1/`, method: "PATCH", data: { caption: en(first.caption) } },
    { endpoint: `${path}previews/2/`, method: "PATCH", data: { position: 1 } },
    {
      endpoint: `${path}previews/`,
      method: "POST",
      data: { image: listing.screenshots[2].file, position: "2" },
    },
    { endpoint: `${path}previews/42/`, method: "PATCH", data: { caption: help.caption } },
    { endpoint: `${path}previews/77/`, method: "PATCH", data: { position: 3 } },
  ]);
  assert.equal(writes[0].data.icon.name, listing.icon.file.name);
  assert.equal(writes[3].data.image.name, listing.screenshots[2].file.name);
  await sync(listing, mock.api, mock);
  assert.equal(writes.length, 6);
});

test("the first sync moves the old Settings behind three new screenshots exactly once", async () => {
  const mock = fixture();
  const { addon, images, writes } = mock;
  const old = {
    id: 502083,
    position: 0,
    image_size: [128, 128],
    image_url: `${media}previews/full/502/502083.png`,
    caption: { fr: "Ancien" },
  };
  addon.previews = [old];
  images.set(old.image_url, listing.icon.file);
  await sync(listing, mock.api, mock);
  const ordered = addon.previews.toSorted((a, b) => a.position - b.position);
  assert.deepEqual(
    ordered.map(({ id }) => id),
    [42, 43, 44, old.id],
  );
  assert.deepEqual(old.caption, { fr: "Ancien" });
  assert.match(report(await compare(listing, mock)), /Keep unmatched screenshot #502083/);
  await sync(listing, mock.api, mock);
  assert.deepEqual(
    writes.map(({ method }) => method),
    ["POST", "PATCH", "POST", "PATCH", "POST", "PATCH", "PATCH"],
  );
});

test("interrupted caption retries reuse the processed upload, blocked while image unavailable", async () => {
  const mock = fixture();
  mock.addon.previews.pop();
  await assert.rejects(
    sync(
      listing,
      (endpoint, ...args) => {
        if (endpoint.endsWith("42/")) throw new Error("caption failed");
        return mock.api(endpoint, ...args);
      },
      mock,
    ),
    /caption failed/,
  );
  const url = mock.addon.previews.at(-1).image_url;
  const file = mock.images.get(url);
  mock.images.delete(url);
  await assert.rejects(sync(listing, mock.api, mock), /Cannot verify/);
  mock.images.set(url, file);
  await sync(listing, mock.api, mock);
  assert.deepEqual(
    mock.writes.map(({ method }) => method),
    ["POST", "PATCH"],
  );
});

test("unknown media hosts, ambiguous matches and conflicting captions block all writes", async () => {
  for (const change of [
    { image_url: "https://example.org/image.png" },
    { image_size: null },
    { id: 2 },
    { image_url: `${media}previews/full/1/2.png` },
    { image_url: `${media}addon_icons/1/1-128.png?modified=abcd`, image_size: [128, 128] },
    { image_url: `${media}previews/full/1/conflict.png`, image_size: [128, 128] },
  ]) {
    const mock = fixture();
    mock.addon.summary = null;
    mock.images.set(`${media}previews/full/1/conflict.png`, listing.icon.file);
    Object.assign(mock.addon.previews[0], change);
    await assert.rejects(
      sync(listing, mock.api, mock),
      /Cannot verify|Duplicate AMO|Different image/,
    );
    assert.deepEqual(mock.writes, []);
  }
});

test("a reused ID from a preview upload cannot overwrite an existing caption", async () => {
  const mock = fixture();
  mock.addon.previews.pop();
  const api = (endpoint, method, body) =>
    method === "POST" ? { id: 1 } : mock.api(endpoint, method, body);
  await assert.rejects(sync(listing, api, mock), /Check the new screenshot/);
  assert.deepEqual(mock.writes, []);
});

test("verification times out without replaying an accepted upload", async () => {
  const mock = fixture();
  mock.addon.previews.pop();
  const send = async (url, options) =>
    url.pathname.endsWith("/42.png")
      ? new Response(null, { status: 404 })
      : mock.send(url, options);
  await assert.rejects(
    sync(listing, mock.api, { ...mock, send, wait: () => {} }),
    /still unverified/,
  );
  assert.deepEqual(
    mock.writes.map(({ method }) => method),
    ["POST", "PATCH"],
  );
});

test("client lets fetch set the multipart PATCH boundary and preserves JSON PATCH", async () => {
  const api = client("test", "test", async (_, options) => {
    const type = options.headers["Content-Type"];
    assert.equal(type, options.body instanceof FormData ? undefined : "application/json");
    return Response.json({});
  });
  await api(path, "PATCH", new FormData());
  await api(path, "PATCH", "{}");
});
