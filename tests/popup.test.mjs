import assert from "node:assert/strict";
import test from "node:test";
import manifest from "../dist/manifest.json" with { type: "json" };
import { chooseSetting, firefox, until } from "./firefox.mjs";

test("A failed read affects only that site and the popup recovers on a change", {
  timeout: 30000,
}, async (t) => {
  const { panel } = await firefox(t, "<!doctype html>", { background: true });
  await until(
    () => panel('document.querySelector("#settings")?.ariaBusy === "false"'),
    "Host ready",
  );
  // Reload the markup in the same extension window to keep the simulated
  // failure in place for startup. Blank frames lack the API in Firefox 140.
  await panel(`const local = browser.storage.local;
    const get = local.get.bind(local);
    local.get = async keys => {
      if (keys.includes("x.enabled")) throw new Error("Read failed");
      return get(keys);
    };
    fetch(location.href).then(response => response.text()).then(html => {
      document.open(); document.write(html); document.close();
    })`);
  const field = (id) => `document.getElementById("${id}")`;
  const alert = 'document.querySelector("[role=alert]")';
  await until(() => panel(`${field("settings")}?.ariaBusy === "false"`), "Popup ready");
  assert.ok(await panel(`${field("x-enabled")}.disabled`));
  assert.match(await panel(`${alert}.textContent`), /X settings.*retry/);
  await panel(`${field("youtube-enabled")}.click()`);
  await until(
    () => panel(`${field("youtube-summary")}.textContent.startsWith("Off")`),
    "YouTube off",
  );
  assert.ok(await panel(`!${alert}.hidden && ${field("instagram-enabled")}.checked`));
  await panel(`local.get = get; local.set({"x.wide":false,"x.width":840})`);
  await until(() => panel(`${alert}.hidden && ${field("x-enabled")}.checked`), "X recovered");
  assert.equal(await panel(`${field("x-width")}.value`), "840");
  await panel('local.remove("x.width")');
  await until(() => panel(`${field("x-width")}.value === "600"`), "Legacy width after deletion");
  assert.ok(await panel(`!${field("youtube-enabled")}.checked`));
});

test("Firefox sizes the toolbar popup to the open sections", { timeout: 30000 }, async (t) => {
  const { panel, popup, press } = await firefox(t, "<!doctype html>", { background: true });
  // Open the actual toolbar action with a user gesture from the extension's test tab.
  await panel(
    `document.addEventListener("keydown", () => browser.action.openPopup(), { once: true })`,
  );
  await press(popup, "o");
  await until(
    () =>
      panel(
        `browser.extension.getViews({type: "popup"})[0]?.document.querySelector("#settings")?.ariaBusy === "false"`,
      ),
    "Toolbar action ready",
  );
  await panel('window.toolbarView = browser.extension.getViews({type: "popup"})[0]');
  const measure = async () => {
    await until(
      () =>
        panel(`toolbarView.innerWidth === 344 &&
      toolbarView.document.documentElement.scrollWidth <= toolbarView.innerWidth &&
      Math.abs(toolbarView.innerHeight - toolbarView.document.body.offsetHeight) <= 1`),
      "Firefox fits the popup without clipping or empty space",
    );
    return panel("toolbarView.innerHeight");
  };
  const closed = await measure();
  for (const id of ["x", "youtube", "instagram", "reddit", "reddit", "instagram", "youtube", "x"]) {
    await panel(`toolbarView.document.getElementById("${id}").click()`);
    const height = await measure();
    const open = await panel(
      'toolbarView.document.querySelectorAll(".panel:not([hidden])").length',
    );
    assert.ok(open ? height > closed : height === closed);
  }
});

// Evaluated inside the popup. Firefox cannot resize a privileged tab via WebDriver.
function frameProblem(width) {
  const doc = frames[0].document;
  const { scrollWidth } = doc.documentElement;
  const { offsetHeight } = doc.body;
  if (scrollWidth > width || offsetHeight > 600) return `Popup is ${scrollWidth} × ${offsetHeight}`;
  for (const control of doc.querySelectorAll("button, label, select")) {
    if (!control.checkVisibility()) continue;
    const box = control.getBoundingClientRect();
    if (box.left < 0 || box.right > width || box.width < 32 || box.height < 32) {
      return `${control.id || control.textContent} at ${box.left}, ${box.width} × ${box.height}`;
    }
  }
  for (const row of doc.querySelectorAll(".top")) {
    const toggle = row.querySelector("input");
    const rect = toggle.getBoundingClientRect();
    const y = rect.top + rect.height / 2;
    if (doc.elementFromPoint(rect.left + 4, y) !== toggle) return toggle.id;
    const arrow = doc.elementFromPoint(rect.left - 24, y);
    if (arrow?.closest("button") !== row.querySelector("button"))
      return `Arrow beside ${toggle.id}`;
  }
  return "";
}

for (const dark of [false, true])
  test(`Collapsible popup in Firefox (${dark ? "dark" : "light"})`, {
    timeout: 30000,
  }, async (t) => {
    const { panel, popup, press, openPopup } = await firefox(t, "<!doctype html>", {
      background: true,
      dark,
    });
    const ready = () =>
      until(() => panel('document.querySelector("#settings")?.ariaBusy==="false"'), "Popup ready");
    const click = (id) => panel(`document.getElementById("${id}").click()`);
    const focus = () => panel("document.activeElement.id");
    const key = (value) => press(popup, value);
    const expanded = () =>
      panel(
        `[...document.querySelectorAll(".site button[aria-expanded=true]")].map(b=>b.id).join()`,
      );
    const values = (site) =>
      panel(`Array.from(document.querySelectorAll("#${site}-panel select"),s=>s.value).join()`);
    const height = () => panel("document.body.offsetHeight");
    const get = async () =>
      JSON.parse(await panel("browser.storage.local.get().then(JSON.stringify)"));
    const saved = async (id, value) =>
      until(async () => (await get())[id] === value, `${id} saved`);
    const choose = (id, value) => panel(chooseSetting(id, value));
    await ready();
    const closed = await height();
    await t.test("The header loads the detailed toolbar icon", async () => {
      const icon = 'document.querySelector("h1 img")';
      await panel(`${icon}.decode()`);
      assert.equal(await panel(`${icon}.getAttribute("src")`), manifest.action.default_icon[32]);
      assert.equal(await panel(`${icon}.getAttribute("alt")`), "");
    });
    await t.test("Other pages show four independent switches and no settings", async () => {
      assert.equal(await expanded(), "");
      assert.equal(await panel("location.pathname"), `/${manifest.action.default_popup}`);
      for (const [id, name] of [
        ["x", "X"],
        ["youtube", "YouTube"],
        ["instagram", "Instagram"],
        ["reddit", "Reddit"],
      ]) {
        const button = `document.getElementById("${id}")`;
        const toggle = `document.getElementById("${id}-enabled")`;
        assert.ok(await panel(`${button}.checkVisibility()`));
        assert.equal(await panel(`${button}.ariaLabel`), `${name} settings`);
        assert.equal(await panel(`${button}.ariaExpanded`), "false");
        assert.ok(
          await panel(`document.getElementById(${button}.getAttribute("aria-controls")).hidden`),
        );
        assert.ok(
          await panel(`${toggle}.checkVisibility() && ${toggle}.checked && !${toggle}.disabled`),
        );
        assert.equal(await panel(`${toggle}.role`), "switch");
        assert.equal(await panel(`${toggle}.ariaLabel`), `Enable No Detours on ${name}`);
      }
      await click("info");
      assert.ok(await panel('document.querySelector("#overview").checkVisibility()'));
      assert.equal(await panel('document.querySelector("#maker").textContent'), manifest.author);
      assert.equal(
        await panel('document.querySelector("#version").textContent'),
        `v${manifest.version}`,
      );
      for (const [id, path] of [
        ["releases", "/releases"],
        ["project", ""],
      ]) {
        const link = `document.querySelector("#${id}")`;
        assert.equal(await panel(`${link}.href`), manifest.homepage_url + path);
        assert.ok(await panel(`${link}.target==="_blank"&&${link}.relList.contains("noreferrer")`));
      }
      await key("\uE00C");
      assert.equal(await focus(), "info");
      assert.equal(await expanded(), "");
    });
    await t.test(
      "Keyboard can open independent panels and return from contextual help",
      async () => {
        await key("\uE004");
        assert.equal(await focus(), "x");
        await key("\uE007");
        assert.equal(await expanded(), "x");
        const xHeight = await height();
        assert.ok(xHeight > closed);
        await key("\uE004");
        assert.equal(await focus(), "x-enabled");
        await key("\uE004");
        assert.equal(await focus(), "x-width");
        await key("\uE004");
        assert.equal(await focus(), "x-navigation");
        await key("\uE004");
        assert.equal(await focus(), "x-counts");
        await key("\uE004");
        assert.equal(await focus(), "youtube");
        await key(" ");
        assert.equal(await expanded(), "x,youtube");
        await click("instagram");
        assert.equal(await expanded(), "x,youtube,instagram");
        assert.ok((await height()) > xHeight);
        await click("info");
        assert.equal(await focus(), "back");
        assert.ok(await panel('document.querySelector("#settings").hidden'));
        assert.ok(await panel('document.querySelector("#instagram-info").checkVisibility()'));
        await choose("guide", "reddit");
        assert.ok(await panel('document.querySelector("#reddit-info").checkVisibility()'));
        await choose("guide", "youtube");
        assert.ok(await panel('document.querySelector("#youtube-info").checkVisibility()'));
        await click("back");
        assert.equal(await expanded(), "x,youtube,instagram");
        await click("youtube");
        assert.equal(await expanded(), "x,instagram");
        assert.deepEqual(await get(), {});
      },
    );
    await t.test("Saved settings stay independent with all sites visible", async () => {
      await click("youtube");
      await click("reddit");
      assert.equal(await values("x"), "720,simple,true");
      assert.equal(await values("instagram"), "720,true");
      assert.equal(await values("reddit"), "720,true");
      assert.equal(await values("youtube"), "true,true");
      for (const [id, expected] of [
        ["x", "600,720,840,960"],
        ["instagram", "470,600,720,840"],
        ["reddit", "0,600,720,840"],
      ]) {
        assert.equal(
          await panel(
            `Array.from(document.querySelector("#${id}-width").options,o=>o.value).join()`,
          ),
          expected,
        );
      }
      await panel('document.querySelector("#x-width").focus()');
      await key("8");
      await key("\uE007");
      await saved("x.width", 840);
      assert.equal(await focus(), "x-width");
      await choose("instagram-width", 470);
      await saved("instagram.width", 470);
      await choose("instagram-counts", false);
      await saved("instagram.counts", false);
      assert.equal(await values("reddit"), "720,true");
      await choose("reddit-width", 0);
      await saved("reddit.width", 0);
      await choose("reddit-counts", false);
      await saved("reddit.counts", false);
      await choose("youtube-foldComments", false);
      await saved("youtube.foldComments", false);
      await choose("x-navigation", "minimal");
      await saved("x.navigation", "minimal");
      assert.equal(await values("instagram"), "470,false");
      assert.equal(await values("x"), "840,minimal,true");
      assert.equal(await values("youtube"), "false,true");
      assert.equal(await values("reddit"), "0,false");
    });
    await t.test("Switches never collapse panels and reopening resets only the view", async () => {
      const all = await height();
      await panel('document.querySelector("#instagram-enabled").focus()');
      await key(" ");
      await saved("instagram.enabled", false);
      await until(
        () => panel('document.querySelector("#instagram-width").matches(":disabled")'),
        "Disabled",
      );
      assert.equal(await values("instagram"), "470,false");
      assert.equal(await expanded(), "x,youtube,instagram,reddit");
      assert.equal(await height(), all);
      assert.ok(await panel('document.querySelector("#youtube-counts").matches(":enabled")'));
      await click("x");
      await click("x-enabled");
      await saved("x.enabled", false);
      assert.equal(await expanded(), "youtube,instagram,reddit");
      await openPopup();
      await ready();
      assert.equal(await height(), closed);
      assert.equal(await expanded(), "");
      assert.equal(await values("reddit"), "0,false");
      await click("instagram");
      await click("instagram-enabled");
      await saved("instagram.enabled", true);
      assert.equal(await values("instagram"), "470,false");
      assert.equal(await values("x"), "840,minimal,true");
      assert.equal(await values("youtube"), "false,true");
      await panel("browser.storage.local.clear()");
      await until(async () => (await values("x")) === "720,simple,true", "reset");
    });
    await t.test("Legacy choices and invalid settings normalize", async () => {
      await panel(
        'browser.storage.local.set({"x.wide":false,"x.width":1200,"x.navigation":false,"instagram.counts":0})',
      );
      await until(async () => (await values("x")) === "600,standard,true", "legacy values");
      assert.equal(await values("instagram"), "720,true");
      await panel('browser.storage.local.set({"x.wide":true,"x.navigation":true})');
      await until(async () => (await values("x")) === "720,simple,true", "legacy wide and simple");
      await panel(
        'browser.storage.local.set({"x.wide":false,"x.width":960,"x.navigation":"invalid","x.counts":false})',
      );
      await until(async () => (await values("x")) === "960,simple,false", "valid width");
    });
    await t.test(
      "A failed write restores the saved selection without closing any site",
      async () => {
        await click("x");
        const before = await get();
        await panel('browser.storage.local.set = async () => { throw new Error("Write failed"); }');
        await choose("x-width", 600);
        await until(
          () => panel('document.querySelector("[role=alert]").checkVisibility()'),
          "Write error",
        );
        assert.equal(await values("x"), "960,simple,false");
        assert.equal(await expanded(), "x,instagram");
        assert.deepEqual(await get(), before);
        await openPopup();
        await ready();
      },
    );
    await t.test("All panels fit and have separate hit areas at 280 through 344 px", async (t) => {
      await panel(`document.body.append(Object.assign(document.createElement("iframe"), {
        width: 280, height: 600, src: location.href
      }))`);
      t.after(() => panel('document.querySelector("iframe").remove()'));
      await until(
        () => panel('frames[0].document.querySelector("#settings")?.ariaBusy==="false"'),
        "Frame ready",
      );
      for (const width of [280, 306, 320, 344]) {
        await panel(`document.querySelector("iframe").width=${width}`);
        for (const id of [
          "x",
          "instagram",
          "youtube",
          "reddit",
          "instagram",
          "x",
          "youtube",
          "reddit",
        ]) {
          await panel(`frames[0].document.getElementById("${id}").click()`);
          assert.equal(
            await panel(`(${frameProblem})(${width})`),
            "",
            `${width} px toggling ${id}`,
          );
        }
      }
      // Reproduce two-line summaries even on systems with a narrower UI font.
      await panel(`document.querySelector("iframe").width=280;
        const doc = frames[0].document;
        for (const summary of doc.querySelectorAll("small")) {
          summary.firstChild.splitText(summary.textContent.indexOf(" ")).before(doc.createElement("br"));
        }`);
      for (const id of ["x", "instagram", "youtube", "reddit"]) {
        await panel(`frames[0].document.getElementById("${id}").click()`);
        assert.equal(await panel(`(${frameProblem})(280)`), "", `Wrapped summaries with ${id}`);
      }
    });
    await t.test("Missing access stays visible, with independent recovery", async () => {
      for (const [id, host] of [
        ["reddit", "www.reddit.com"],
        ["instagram", "www.instagram.com"],
        ["youtube", "www.youtube.com"],
        ["x", "x.com"],
      ]) {
        await panel(`browser.permissions.remove({origins:["https://${host}/*"]})`);
        await openPopup();
        await ready();
        assert.equal(await expanded(), "");
        assert.equal(
          await panel(`document.querySelector("#${id}-summary").textContent`),
          "Access needed",
        );
        assert.ok(await panel(`document.querySelector("#${id}-enabled").disabled`));
        assert.ok(await panel(`!document.querySelector("#${id}-enabled").checked`));
        if (id !== "x") assert.ok(await panel('document.querySelector("#x-enabled").checked'));
        await click(id);
        assert.ok(await panel(`document.querySelector("#${id}-panel .access").checkVisibility()`));
        assert.ok(await panel(`document.querySelector("#${id}-panel fieldset").hidden`));
        assert.ok(
          await panel(
            `document.querySelector("#${id}-panel .access").innerText.includes("${host}")`,
          ),
        );
        assert.ok(
          await panel(
            `document.querySelector("#${id}-panel .access").innerText.includes("about:addons")`,
          ),
        );
      }
      await panel(
        "browser.permissions.request=async({origins})=>{window.requested=origins;return !!window.grant}",
      );
      const allow = () => panel('document.querySelector("#x-panel .access button").click()');
      await allow();
      await until(
        () => panel('document.querySelector("[role=alert]").checkVisibility()'),
        "declined",
      );
      assert.equal(await panel("window.requested.join()"), "https://x.com/*");
      await panel("window.grant=true");
      await allow();
      await until(() => panel('document.querySelector("#x-enabled").checked'), "granted");
      assert.equal(await focus(), "x-enabled");
      assert.equal(await values("x"), "960,simple,false");
      assert.ok(await panel('document.querySelector("#youtube-enabled").disabled'));
    });
  });
