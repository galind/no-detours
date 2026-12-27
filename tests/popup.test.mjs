import assert from "node:assert/strict";
import test from "node:test";
import manifest from "../dist/manifest.json" with { type: "json" };
import { firefox, until } from "./firefox.mjs";

test("Toolbar popup in Firefox", { timeout: 30000 }, async (t) => {
  const { evaluate, popup, press, openPopup } = await firefox(t, "<!doctype html>", {
    background: true,
  });
  const panel = (expr) => evaluate(popup, expr);
  const text = (id) => panel(`document.getElementById("${id}").textContent`);
  const focus = () => panel("document.activeElement.id || document.activeElement.name");
  const selected = () =>
    panel(
      'Array.from(document.querySelectorAll("#features input[type=radio]:checked"),el=>el.labels[0].textContent.trim()).join()',
    );
  await until(() => panel('document.querySelector("#enabled")?.checked'), "Ready");
  await t.test(
    "the installed version and maker accompany links to releases and source",
    async () => {
      assert.equal(await text("version"), `v${manifest.version}`);
      assert.equal(await text("maker"), manifest.author);
      for (const [id, url] of [
        ["releases", `${manifest.homepage_url}/releases`],
        ["project", manifest.homepage_url],
      ]) {
        const link = `document.getElementById("${id}")`;
        assert.equal(await panel(`${link}.href`), url);
        assert.equal(await panel(`${link}.target`), "_blank");
        assert.equal(await panel(`${link}.relList.contains("noreferrer")`), true);
      }
    },
  );
  await t.test("info and Back preserve the user's place and settings", async () => {
    assert.equal(await panel('document.querySelector("#info").ariaLabel'), "What changes on X");
    await panel('document.querySelector("#info").click()');
    assert.equal(await focus(), "back");
    assert.equal(await panel('document.querySelector("#info").checkVisibility()'), false);
    assert.equal(await panel('document.querySelector("#settings").hidden'), true);
    assert.equal(await panel('document.querySelector("#details").checkVisibility()'), true);
    assert.equal(await text("heading"), "What changes on X");
    assert.match(await text("x-info"), /Following/);
    assert.equal(await panel('document.querySelector("#version").checkVisibility()'), true);
    assert.equal(await panel('document.querySelector("#maker").checkVisibility()'), true);
    await panel('document.querySelector("#back").click()');
    assert.equal(await focus(), "info");
    await press(popup, "\uE007"); // Enter
    assert.equal(await focus(), "back");
    await press(popup, "\uE00C"); // Escape
    assert.equal(await focus(), "info");
    assert.equal(await selected(), "720,Simple,Hide");
    assert.equal(await panel("browser.storage.local.get().then(v=>Object.keys(v).length)"), 0);
  });
  await t.test("site controls fit narrow popup windows", async (t) => {
    // Firefox cannot resize a privileged extension tab through WebDriver.
    await panel(`document.body.append(Object.assign(document.createElement("iframe"), {
      src: location.href, width: 280, height: 600
    }))`);
    t.after(() => panel('document.querySelector("iframe").remove()'));
    await until(
      () => panel('frames[0].document.querySelector("#enabled")?.checked'),
      "Narrow popup ready",
    );
    for (const width of [280, 306, 320, 344]) {
      for (const site of ["x", "youtube", "instagram"]) {
        assert.ok(
          await panel(`(() => {
            document.querySelector("iframe").width = ${width};
            const doc = frames[0].document;
            doc.getElementById("${site}").click();
            return doc.documentElement.scrollWidth <= ${width} &&
              doc.getElementById("enabled").getBoundingClientRect().top <
                doc.getElementById("sites").getBoundingClientRect().bottom &&
              [...doc.querySelectorAll("button, label, .row > span, #state, a")].every(el =>
                !el.checkVisibility() || el.getBoundingClientRect().right <= ${width});
          })()`),
          `${site} settings fit at ${width}px`,
        );
      }
    }
    // Wider system fonts can make the label wrap. Keep the switch beside the site icons.
    assert.ok(
      await panel(`(() => {
        document.querySelector("iframe").width = 280;
        const doc = frames[0].document;
        doc.getElementById("instagram").click();
        doc.getElementById("site").style.fontSize = "14px";
        const toggle = doc.getElementById("enabled").getBoundingClientRect();
        const sites = doc.getElementById("sites").getBoundingClientRect();
        return toggle.top < sites.bottom && toggle.left > sites.right && toggle.right <= 280;
      })()`),
      "Instagram switch stays in the toolbar with wider text",
    );
  });
  await t.test("the menu fits its rows and keeps the site switch in place", async () => {
    const height = () => panel("document.body.offsetHeight");
    const switchTop = () => panel('document.querySelector("#enabled").getBoundingClientRect().top');
    const xHeight = await height();
    const top = await switchTop();
    await panel('document.querySelector("#youtube").click()');
    assert.ok((await height()) < xHeight, "YouTube fits its two rows");
    assert.equal(await switchTop(), top);
    assert.equal(await text("state"), "On for YouTube");
    assert.equal(
      await panel('document.querySelector("#info").ariaLabel'),
      "What changes on YouTube",
    );
    assert.equal(
      await panel('document.querySelector("#enabled").ariaLabel'),
      "Enable No Detours on YouTube",
    );
    await panel('document.querySelector("#info").click()');
    assert.match(await text("youtube-info"), /Comments button/);
    await panel('document.querySelector("#back").click()');
    const youtubeHeight = await height();
    await panel('document.querySelector("input[name=foldComments][value=false]").click()');
    await until(
      () =>
        panel(
          'browser.storage.local.get("youtube.foldComments").then(v=>v["youtube.foldComments"]===false)',
        ),
      "Open comments saved",
    );
    assert.equal(await height(), youtubeHeight);
    await panel('document.querySelector("#enabled").click()');
    await until(() => panel('document.querySelector("#features").disabled'), "Disabled");
    assert.equal(await text("state"), "Off for YouTube");
    assert.equal(await height(), youtubeHeight);
    await panel('document.querySelector("#x").click()');
    assert.equal(await text("state"), "On for X");
    assert.equal(await panel('document.querySelector("#enabled").checked'), true);
    await panel("browser.storage.local.clear()");
  });
  await t.test(
    "shared choices keep each site's values, keyboard focus and desktop presets",
    async () => {
      const select = (id) => panel(`document.getElementById("${id}").click()`);
      const rows = () =>
        panel(
          `Array.from(document.querySelectorAll(".row:not([hidden]) > span"), el => el.textContent).join()`,
        );
      const widths = () =>
        panel(`Array.from(document.querySelectorAll("[name=width]"), el => el.value).join()`);
      await panel('browser.storage.local.set({"instagram.counts":0,"youtube.counts":"show"})');
      await select("instagram");
      assert.equal(await rows(), "Feed width (px),Engagement counts");
      assert.equal(await widths(), "470,600,720,840");
      assert.equal(await selected(), "720,Hide");
      await panel('document.querySelector("#enabled").focus()');
      await press(popup, "\uE004");
      await press(popup, "\uE012");
      await until(async () => (await selected()) === "600,Hide", "Instagram feed width");
      assert.equal(await focus(), "width");
      await press(popup, "\uE004");
      assert.equal(await focus(), "counts");
      await press(popup, "\uE012");
      await until(
        () =>
          panel(
            'browser.storage.local.get().then(v=>v["instagram.counts"]===false && v["instagram.width"]===600)',
          ),
        "Instagram choices saved",
      );
      await select("youtube");
      assert.equal(await rows(), "Comments,Engagement counts");
      assert.equal(await widths(), "");
      assert.equal(await selected(), "Folded,Hide");
      await select("x");
      assert.equal(await rows(), "Feed width (px),Navigation,Engagement counts");
      assert.equal(await widths(), "600,720,840,960");
      assert.equal(await selected(), "720,Simple,Hide");
      await openPopup();
      await until(
        () => panel('document.querySelector("#state")?.textContent === "On for X"'),
        "Reopened",
      );
      await select("instagram");
      assert.equal(await selected(), "600,Show");
      await select("enabled");
      await until(() => panel('document.querySelector("#features").disabled'), "Instagram off");
      assert.equal(await selected(), "600,Show");
      await select("x");
      await panel("browser.storage.local.clear()");
    },
  );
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
      // Storage writes and the popup's onChanged render can finish on separate turns.
      const expectSelection = (key, value, selection) =>
        until(
          async () =>
            (await panel(
              `browser.storage.local.get("x.${key}").then(v=>v["x.${key}"]===${JSON.stringify(value)})`,
            )) && (await selected()) === selection,
          `${key} saved and ${selection} selected`,
        );
      await panel('document.querySelector("#enabled").focus()');
      for (const [key, value, selection] of [
        ["width", 600, "600,Simple,Hide"],
        ["navigation", "standard", "600,Standard,Hide"],
        ["counts", false, "600,Standard,Show"],
      ]) {
        await press(popup, "\uE004"); // Tab
        assert.equal(await focus(), key);
        await press(popup, "\uE012"); // Left
        await expectSelection(key, value, selection);
      }
      await press(popup, "\uE014"); // Right
      await expectSelection("counts", true, "600,Standard,Hide");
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
      () => panel('document.querySelector("#state")?.textContent === "On for X"'),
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
    assert.equal(await text("state"), "Off for X");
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
      () => panel('document.querySelector("#state")?.textContent === "On for X"'),
      "Loaded the site settings and permissions",
    );
    assert.equal(await panel('document.querySelector("#enabled").checked'), true);
    await panel('document.querySelector("#youtube").click()');
    assert.equal(await panel('document.querySelector("#access").checkVisibility()'), true);
    assert.equal(await text("state"), "Access needed");
    assert.match(await text("access"), /www\.youtube\.com/);
    assert.equal(await panel('document.querySelector("#features").checkVisibility()'), false);
    assert.equal(await panel('document.querySelector("#enabled").disabled'), true);
    await panel('document.querySelector("#x").click()');
    assert.equal(await panel('document.querySelector("#access").checkVisibility()'), false);
    assert.equal(await selected(), "960,Standard,Show");
  });
  await t.test("Instagram access has its own instructions and switch", async () => {
    await panel('document.querySelector("#instagram").click()');
    assert.equal(await text("state"), "On for Instagram");
    await panel('browser.permissions.remove({ origins:["https://www.instagram.com/*"] })');
    await openPopup();
    await until(
      () => panel('document.querySelector("#state")?.textContent === "On for X"'),
      "Ready",
    );
    await panel('document.querySelector("#instagram").click()');
    assert.equal(await text("state"), "Access needed");
    assert.match(await text("access"), /www\.instagram\.com/);
    assert.equal(await panel('document.querySelector("#enabled").disabled'), true);
    assert.equal(await panel('document.querySelector("#features").checkVisibility()'), false);
    await panel('document.querySelector("#youtube").click()');
    assert.match(await text("access"), /www\.youtube\.com/);
    assert.equal(await panel('document.querySelector("#features").checkVisibility()'), false);
    await panel('document.querySelector("#x").click()');
    assert.equal(await selected(), "960,Standard,Show");
  });
  await t.test("X uses the same access-only panel when its permission is missing", async () => {
    await panel('browser.permissions.remove({ origins:["https://x.com/*"] })');
    await openPopup();
    await until(
      () => panel('document.querySelector("#state")?.textContent === "Access needed"'),
      "X access",
    );
    assert.match(await text("access"), /allow x\.com/);
    assert.equal(await panel('document.querySelector("#enabled").disabled'), true);
    assert.equal(await panel('document.querySelector("#features").checkVisibility()'), false);
  });
});
