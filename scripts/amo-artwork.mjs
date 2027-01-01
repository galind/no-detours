import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { PNG } from "pngjs";

// AMO re-encodes PNGs and may drop an opaque alpha channel. Match full-size
// pixels, never filenames, thumbnail bytes, positions or editable captions.
export function pixels(bytes) {
  const { width, height, data } = PNG.sync.read(bytes);
  const digest = createHash("sha256").update(data).digest("hex");
  return `${width}x${height}:${digest}`;
}

export function artwork(file, dimensions) {
  assert.match(file, /^[a-z0-9-]+\.png$/);
  const bytes = readFileSync(`docs/amo/${file}`);
  const hash = pixels(bytes);
  assert.ok(hash.startsWith(`${dimensions}:`), `Expected ${dimensions} PNG for ${file}`);
  return { file: new File([bytes], file, { type: "image/png" }), hash };
}

async function remotePixels(url, directory, send) {
  // Media requests are always public and separate from the signing client.
  const source = new URL(url);
  assert.equal(source.origin, "https://addons.mozilla.org");
  assert.ok(source.pathname.startsWith(`/user-media/${directory}/`));
  const response = await send(source, { redirect: "error", signal: AbortSignal.timeout(30000) });
  assert.ok(response.ok);
  return pixels(Buffer.from(await response.arrayBuffer()));
}

export async function compareArtwork(plan, listing, addon, send) {
  // Never infer "missing" from an unreadable or still-processing image.
  const previews = new Map();
  const ids = new Set();
  try {
    const hash = await remotePixels(addon.icons[128], "addon_icons", send);
    if (hash !== listing.icon.hash) {
      plan.icon = listing.icon.file;
      plan.changes.push(`Replace icon with ${plan.icon.name}`);
    }
    for (const preview of addon.previews) {
      assert.ok(Number.isSafeInteger(preview.id) && preview.id > 0 && !ids.has(preview.id));
      ids.add(preview.id);
      assert.ok(Number.isInteger(preview.position));
      const key = await remotePixels(preview.image_url, "previews/full", send);
      assert.ok(key.startsWith(`${preview.image_size.join("x")}:`));
      if (previews.has(key)) {
        plan.blockers.push(`Duplicate AMO images #${previews.get(key).id} and #${preview.id}`);
      }
      previews.set(key, preview);
    }
  } catch {
    plan.blockers.push(
      "Cannot verify AMO artwork. Wait for image processing and check Developer Hub.",
    );
    return;
  }

  plan.previewIds = ids;
  const managed = new Set(listing.screenshots.map(({ hash }) => hash));
  const unmatched = [];
  for (const [hash, preview] of previews) {
    if (managed.has(hash)) continue;
    unmatched.push(preview);
    if (listing.screenshots.some(({ caption }) => caption === preview.caption?.["en-US"])) {
      plan.blockers.push(
        `Different image #${preview.id} already uses a managed caption. Review it in Developer Hub.`,
      );
    }
  }

  for (const [position, { file, hash, caption }] of listing.screenshots.entries()) {
    const current = previews.get(hash);
    const patch = {};
    if (current?.caption?.["en-US"] !== caption) patch.caption = { "en-US": caption };
    if (current?.position !== position) patch.position = position;
    if (Object.keys(patch).length) {
      const action = current ? `Edit screenshot #${current.id}` : "Add screenshot";
      plan.changes.push(`${action} ${file.name} ${JSON.stringify(patch)}`);
      plan.previews.push({ id: current?.id, file, patch });
    }
  }

  // Keep old artwork and its captions, but let the current release lead.
  // Move displaced images only after the replacement uploads have succeeded.
  let next = listing.screenshots.length;
  for (const preview of unmatched.sort((a, b) => a.position - b.position)) {
    const position = Math.max(preview.position, next);
    const label = `unmatched screenshot #${preview.id}`;
    if (preview.position === position) {
      plan.kept.push(`Keep ${label} at position ${position}`);
    } else {
      plan.changes.push(`Move ${label} from position ${preview.position} to ${position}`);
      plan.previews.push({ id: preview.id, patch: { position } });
    }
    next = position + 1;
  }
}

export async function syncArtwork(api, path, plan) {
  if (plan.icon) {
    const form = new FormData();
    form.set("icon", plan.icon);
    await api(path, "PATCH", form);
  }

  for (const { id, file, patch } of plan.previews) {
    let target = id;
    if (!target) {
      const form = new FormData();
      form.set("image", file);
      form.set("position", String(patch.position));
      const created = await api(`${path}previews/`, "POST", form);
      target = created.id;
      assert.ok(
        Number.isSafeInteger(target) && target > 0 && !plan.previewIds.has(target),
        "Check the new screenshot in Developer Hub",
      );
      plan.previewIds.add(target);
    }
    // AMO accepts the translated caption only in a separate JSON PATCH.
    const fields = id ? patch : { caption: patch.caption };
    await api(`${path}previews/${target}/`, "PATCH", JSON.stringify(fields));
  }
}
