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
    assert.equal(await selected(), "Wide,Simple,Hide");
    assert.equal(await panel("browser.storage.local.get().then(v=>Object.keys(v).length)"), 0);
  });
  await t.test(
    "each pair occupies one Tab stop and arrow keys update only its preference",
    async () => {
      await panel('document.querySelector("#enabled").focus()');
      for (const key of ["wide", "navigation", "counts"]) {
        await press(popup, "\uE004"); // Tab
        assert.equal(await focus(), key);
        await press(popup, "\uE012"); // Left
        await until(
          () => panel(`browser.storage.local.get("x.${key}").then(v=>v["x.${key}"]===false)`),
          key,
        );
      }
      assert.equal(await selected(), "Standard,Standard,Show");
      await press(popup, "\uE014"); // Right
      assert.equal(await selected(), "Standard,Standard,Hide");
    },
  );
  await t.test("saved values update the open popup and remain intact while disabled", async () => {
    await panel(
      'browser.storage.local.set({"x.enabled":false,"x.wide":true,"x.navigation":false,"x.counts":false})',
    );
    await until(() => panel('document.querySelector("#features").disabled'), "Disabled");
    assert.equal(await selected(), "Wide,Standard,Show");
    await panel('document.querySelector("input[name=wide]:not(:checked)").click()');
    assert.equal(await selected(), "Wide,Standard,Show");
    await panel('document.querySelector("#enabled").click()');
    await until(() => panel('!document.querySelector("#features").disabled'), "Enabled");
    assert.equal(await selected(), "Wide,Standard,Show");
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
    assert.equal(await selected(), "Wide,Standard,Show");
  });
});
