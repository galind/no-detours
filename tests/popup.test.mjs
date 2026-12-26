import assert from "node:assert/strict";
import test from "node:test";
import { firefox, until } from "./firefox.mjs";

test("Reader popup in Firefox", { timeout: 30000 }, async (t) => {
  const { evaluate, popup, press, openPopup } = await firefox(t, "<!doctype html>", {
    background: true,
  });
  const panel = (expr) => evaluate(popup, expr);
  const focus = () => panel("document.activeElement.id || document.activeElement.name");
  const selected = () =>
    panel(
      'Array.from(document.querySelectorAll("#features input[type=radio]:checked"),el=>el.labels[0].textContent.trim()).join()',
    );
  await until(() => panel('document.querySelector("#enabled")?.checked'), "Ready");
  await t.test("info and Back preserve the user's place and settings", async () => {
    await panel('document.querySelector("#info").click()');
    assert.equal(await focus(), "back");
    assert.equal(await panel('document.querySelector("#settings").hidden'), true);
    assert.equal(await panel('document.querySelector("#details").checkVisibility()'), true);
    await panel('document.querySelector("#back").click()');
    assert.equal(await focus(), "info");
    await press(popup, "\uE007"); // Enter
    assert.equal(await focus(), "back");
    await press(popup, "\uE00C"); // Escape
    assert.equal(await focus(), "info");
    assert.equal(await selected(), "720,Simple,Hide");
    assert.equal(await panel("browser.storage.local.get().then(v=>Object.keys(v).length)"), 0);
  });
  await t.test("old Standard and Wide choices work until a valid width is saved", async () => {
    await panel('browser.storage.local.set({"x.wide":false})');
    await until(async () => (await selected()) === "600,Simple,Hide", "Standard");
    await panel('browser.storage.local.set({"x.wide":true,"x.width":1200})');
    await until(async () => (await selected()) === "720,Simple,Hide", "Ignore invalid width");
    await panel('browser.storage.local.set({"x.wide":false,"x.width":840})');
    await until(async () => (await selected()) === "840,Simple,Hide", "Prefer the saved width");
    await panel("browser.storage.local.clear()");
    await until(async () => (await selected()) === "720,Simple,Hide", "Reset");
  });
  await t.test(
    "each group occupies one Tab stop and arrow keys update only its preference",
    async () => {
      await panel('document.querySelector("#enabled").focus()');
      for (const [key, value] of Object.entries({
        width: 600,
        navigation: "standard",
        counts: false,
      })) {
        await press(popup, "\uE004"); // Tab
        assert.equal(await focus(), key);
        await press(popup, "\uE012"); // Left
        await until(
          () =>
            panel(
              `browser.storage.local.get("x.${key}").then(v=>v["x.${key}"]===${JSON.stringify(value)})`,
            ),
          key,
        );
      }
      assert.equal(await selected(), "600,Standard,Show");
      await press(popup, "\uE014"); // Right
      assert.equal(await selected(), "600,Standard,Hide");
    },
  );
  await t.test("Minimal persists across site switches and respects legacy settings", async () => {
    await panel('browser.storage.local.set({"x.navigation":true})');
    await until(async () => (await selected()) === "600,Simple,Hide", "Legacy Simple");
    await panel('document.querySelector("input[name=navigation]:checked").focus()');
    await press(popup, "\uE014"); // Right
    await until(
      () =>
        panel('browser.storage.local.get("x.navigation").then(v=>v["x.navigation"]==="minimal")'),
      "Saved Minimal",
    );
    await openPopup();
    await until(
      () => panel('document.querySelector("#state")?.textContent === "Enabled on X"'),
      "Reopened",
    );
    await panel('document.querySelector("#youtube").click(); document.querySelector("#x").click()');
    assert.equal(await selected(), "600,Minimal,Hide");
    await panel('browser.storage.local.set({"x.navigation":"invalid"})');
    await until(
      async () => (await selected()) === "600,Simple,Hide",
      "Invalid mode falls back to Simple",
    );
  });
  await t.test("saved values update the open popup and remain intact while disabled", async () => {
    await panel(
      'browser.storage.local.set({"x.enabled":false,"x.width":960,"x.navigation":false,"x.counts":false})',
    );
    await until(() => panel('document.querySelector("#features").disabled'), "Disabled");
    assert.equal(await selected(), "960,Standard,Show");
    await panel('document.querySelector("input[name=width]:not(:checked)").click()');
    assert.equal(await selected(), "960,Standard,Show");
    await panel('document.querySelector("#enabled").click()');
    await until(() => panel('!document.querySelector("#features").disabled'), "Enabled");
    assert.equal(await selected(), "960,Standard,Show");
  });
  await t.test("YouTube access can be missing on upgrade without affecting X", async () => {
    await panel('browser.permissions.remove({ origins:["https://www.youtube.com/*"] })');
    await until(
      () =>
        panel(
          'browser.permissions.contains({ origins:["https://www.youtube.com/*"] }).then(allowed => !allowed)',
        ),
      "YouTube host access removed",
    );
    await openPopup();
    // Firefox can restore a checked input on reload before the permission lookup finishes.
    await until(
      () => panel('document.querySelector("#state")?.textContent === "Enabled on X"'),
      "Loaded the site settings and permissions",
    );
    assert.equal(await panel('document.querySelector("#enabled").checked'), true);
    await panel('document.querySelector("#youtube").click()');
    assert.equal(await panel('document.querySelector("#access").checkVisibility()'), true);
    assert.equal(await panel('document.querySelector("#enabled").disabled'), true);
    await panel('document.querySelector("#x").click()');
    assert.equal(await selected(), "960,Standard,Show");
  });
});
