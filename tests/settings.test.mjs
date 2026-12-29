import assert from "node:assert/strict";
import test from "node:test";
import { preferences } from "../src/sites/settings.ts";

function storage(t, get) {
  const tabs = [];
  globalThis.browser = {
    storage: { local: { get, onChanged: { addListener: (listener) => tabs.push(listener) } } },
  };
  t.after(() => {
    delete globalThis.browser;
  });
  return (changes) => {
    for (const listener of tabs) listener(changes);
  };
}

const site = preferences("youtube", { enabled: true, counts: true, foldComments: true });

test("Both tabs honor Off and deletions before a stale startup read completes", async (t) => {
  const delayed = Promise.withResolvers();
  let reads = 0;
  const initial = {
    "youtube.counts": false,
    "youtube.foldComments": false,
    "youtube.enabled": true,
  };
  const change = storage(t, async () => {
    if (++reads === 1) return initial;
    if (reads === 2) return delayed.promise;
    throw new Error("Storage unavailable");
  });
  const first = [];
  const second = [];
  await site.watchSettings((value) => first.push(value));
  const loading = site.watchSettings((value) => second.push(value));
  change({ "x.enabled": { newValue: false } });
  assert.equal(first.length, 1);
  assert.equal(second.length, 0);
  change({ "youtube.enabled": { newValue: false }, "youtube.counts": { oldValue: false } });
  assert.equal(first.at(-1).enabled, false);
  assert.equal(second.at(-1).enabled, false);
  delayed.resolve(initial);
  await loading;
  const disabled = { enabled: false, counts: true, foldComments: false };
  assert.deepEqual(first.at(-1), disabled);
  assert.deepEqual(second.at(-1), disabled);
  change({ "youtube.counts": { newValue: false } });
  change({ "youtube.enabled": { oldValue: false }, "youtube.foldComments": { oldValue: false } });
  for (const tab of [first, second]) {
    assert.deepEqual(tab.at(-2), { ...disabled, counts: false });
    assert.deepEqual(tab.at(-1), { ...site.defaults, counts: false });
  }
  assert.equal(reads, 2);
});

test("A transient startup failure retries without losing an intervening Off", async (t) => {
  let reads = 0;
  const change = storage(t, async () => {
    if (++reads === 1) throw new Error("Read failed");
    return { "youtube.enabled": true, "youtube.counts": false };
  });
  const applied = [];
  const loading = site.watchSettings((value) => applied.push(value), assert.fail);
  change({ "youtube.enabled": { newValue: false } });
  assert.equal(applied.at(-1).enabled, false);
  await loading;
  assert.equal(reads, 2);
  assert.deepEqual(applied.at(-1), { enabled: false, counts: false, foldComments: true });
});

test("Failed startup reads leave a site native until its settings recover", async (t) => {
  const applied = [];
  let failed = 0;
  let available = false;
  const change = storage(t, async () => {
    if (!available) throw new Error("Read failed");
    return { "youtube.enabled": true, "youtube.foldComments": false };
  });
  await site.watchSettings(
    (value) => applied.push(value),
    () => failed++,
  );
  assert.equal(failed, 1);
  change({ "youtube.counts": { newValue: false } });
  await Promise.resolve();
  assert.equal(applied.length, 0);
  change({ "youtube.enabled": { newValue: false } });
  assert.equal(applied.at(-1).enabled, false);
  await Promise.resolve();
  assert.equal(failed, 3);
  available = true;
  change({ "youtube.counts": { oldValue: false } });
  await Promise.resolve();
  assert.deepEqual(applied.at(-1), { enabled: false, counts: true, foldComments: false });
});

test("An exception applying settings is not a storage failure", async (t) => {
  storage(t, async () => ({}));
  await assert.rejects(
    site.watchSettings(() => {
      throw new Error("Render failed");
    }, assert.fail),
    /Render failed/,
  );
});
