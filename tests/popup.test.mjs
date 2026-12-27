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
  const ready = () =>
    until(
      () => panel('document.querySelector("#settings")?.ariaBusy === "false"'),
      "Site settings loaded",
    );
  const click = (id) => panel(`document.getElementById("${id}").click()`);
  const checked = (site) => panel(`document.getElementById("${site}-enabled").checked`);
  const expanded = () =>
    panel(`[...document.querySelectorAll(".site button[aria-expanded=true]")].map(b=>b.id).join()`);
  await ready();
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
  await t.test(
    "other pages start collapsed with three independent switches and an overview",
    async () => {
      assert.equal(await expanded(), "");
      assert.equal(await panel('document.querySelector("#features").checkVisibility()'), false);
      for (const [site, name] of [
        ["x", "X"],
        ["youtube", "YouTube"],
        ["instagram", "Instagram"],
      ]) {
        assert.ok(
          await panel(`(() => {
        const button = document.getElementById("${site}");
        const toggle = document.getElementById("${site}-enabled");
        return button.checkVisibility() && button.ariaExpanded === "false" &&
          document.getElementById(button.getAttribute("aria-controls")).hidden &&
          toggle.checkVisibility() && toggle.role === "switch" && toggle.checked &&
          !toggle.disabled && toggle.ariaLabel === "Enable No Detours on ${name}";
      })()`),
        );
      }
      await click("info");
      assert.equal(await text("heading"), "How No Detours works");
      assert.ok(await panel('document.querySelector("#overview").checkVisibility()'));
      await press(popup, "\uE00C");
      assert.equal(await expanded(), "");
      await press(popup, "\uE004");
      assert.equal(await focus(), "x");
      await press(popup, "\uE007");
      assert.equal(await expanded(), "x");
      assert.ok(await panel('document.querySelector("#x-panel #features").checkVisibility()'));
      await press(popup, " ");
      assert.equal(await expanded(), "");
      await click("x");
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
      () => panel('frames[0].document.querySelector("#settings")?.ariaBusy === "false"'),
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
              doc.querySelector("#${site}-panel #features").checkVisibility() &&
              [...doc.querySelectorAll("button, label, .row > span, a")].every(el =>
                !el.checkVisibility() || el.getBoundingClientRect().right <= ${width}) &&
              [...doc.querySelectorAll(".site-header")].every(header => {
                const toggle = header.querySelector("input").getBoundingClientRect();
                const name = header.querySelector("span");
                const range = doc.createRange();
                range.selectNodeContents(name);
                const bounds = range.getBoundingClientRect();
                const y = toggle.top + toggle.height/2;
                return toggle.left > bounds.right && bounds.top < y && bounds.bottom > y &&
                  doc.elementFromPoint(toggle.left + 5, y) === header.querySelector("input") &&
                  doc.elementFromPoint(toggle.right + 24, y).closest("button") === header.querySelector("button");
              });
          })()`),
          `${site} settings fit at ${width}px`,
        );
      }
    }
  });
  await t.test(
    "each switch works without opening, closing or changing the selected panel",
    async () => {
      const height = () => panel("document.body.offsetHeight");
      const xHeight = await height();
      await click("youtube-enabled");
      await until(
        () => panel('browser.storage.local.get().then(v=>v["youtube.enabled"]===false)'),
        "YouTube off",
      );
      assert.equal(await expanded(), "x");
      assert.equal(await selected(), "720,Simple,Hide");
      assert.equal(await checked("x"), true);
      assert.equal(await checked("youtube"), false);
      assert.equal(await height(), xHeight);
      await click("youtube");
      assert.equal(await expanded(), "youtube");
      assert.ok(
        await panel(
          'document.querySelector("#x-panel").hidden && document.querySelector("#youtube-panel #features").disabled',
        ),
      );
      assert.equal(await selected(), "Folded,Hide");
      const youtubeHeight = await height();
      assert.ok(youtubeHeight < xHeight);
      await panel('document.querySelector("#youtube").focus()');
      await press(popup, "\uE004");
      assert.equal(await focus(), "youtube-enabled");
      await press(popup, " ");
      await until(() => panel('!document.querySelector("#features").disabled'), "YouTube on");
      assert.equal(await expanded(), "youtube");
      assert.equal(await height(), youtubeHeight);
      await press(popup, "\uE004");
      assert.equal(await focus(), "foldComments");
      await press(popup, "\uE012");
      await until(
        () => panel('browser.storage.local.get().then(v=>v["youtube.foldComments"]===false)'),
        "Open comments saved",
      );
      await click("info");
      assert.equal(await text("heading"), "What changes on YouTube");
      assert.match(await text("youtube-info"), /Comments button/);
      await click("back");
      assert.equal(await expanded(), "youtube");
      await click("youtube");
      assert.equal(await expanded(), "");
      assert.ok((await height()) < youtubeHeight);
      await click("instagram-enabled");
      await until(
        () => panel('browser.storage.local.get().then(v=>v["instagram.enabled"]===false)'),
        "Instagram off",
      );
      assert.equal(await expanded(), "");
      await panel("browser.storage.local.clear()");
      await until(() => checked("instagram"), "Switches reflect storage changes while collapsed");
    },
  );
  await t.test(
    "shared choices keep each site's values, keyboard focus and desktop presets",
    async () => {
      const rows = () =>
        panel(
          `Array.from(document.querySelectorAll(".row:not([hidden]) > span"), el => el.textContent).join()`,
        );
      const widths = () =>
        panel(`Array.from(document.querySelectorAll("[name=width]"), el => el.value).join()`);
      await panel('browser.storage.local.set({"instagram.counts":0,"youtube.counts":"show"})');
      await click("instagram");
      assert.equal(await rows(), "Feed width (px),Engagement counts");
      assert.equal(await widths(), "470,600,720,840");
      assert.equal(await selected(), "720,Hide");
      await panel('document.querySelector("#instagram-enabled").focus()');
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
      await click("youtube");
      assert.equal(await rows(), "Comments,Engagement counts");
      assert.equal(await widths(), "");
      assert.equal(await selected(), "Folded,Hide");
      await click("x");
      assert.equal(await rows(), "Feed width (px),Navigation,Engagement counts");
      assert.equal(await widths(), "600,720,840,960");
      assert.equal(await selected(), "720,Simple,Hide");
      await openPopup();
      await ready();
      assert.equal(await expanded(), "");
      await click("instagram");
      assert.equal(await selected(), "600,Show");
      await click("instagram-enabled");
      await until(() => panel('document.querySelector("#features").disabled'), "Instagram off");
      assert.equal(await selected(), "600,Show");
      await click("x");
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
      await panel('document.querySelector("#x-enabled").focus()');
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
    await ready();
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
    assert.equal(await checked("x"), false);
    assert.equal(await selected(), "960,Standard,Show");
    await panel('document.querySelector("input[name=width]:not(:checked)").click()');
    assert.equal(await selected(), "960,Standard,Show");
    await panel('document.querySelector("#x-enabled").click()');
    await until(() => panel('!document.querySelector("#features").disabled'), "Enabled");
    assert.equal(await selected(), "960,Standard,Show");
  });
  await t.test(
    "missing permissions appear on the corresponding rows even when collapsed",
    async () => {
      for (const [id, host] of [
        ["youtube", "www.youtube.com"],
        ["instagram", "www.instagram.com"],
        ["x", "x.com"],
      ]) {
        await panel(`browser.permissions.remove({ origins:["https://${host}/*"] })`);
        await openPopup();
        await ready();
        assert.equal(await expanded(), "");
        assert.ok(await panel(`document.querySelector("#${id} small").checkVisibility()`));
        assert.ok(await panel(`document.querySelector("#${id}-enabled").disabled`));
        assert.equal(await checked(id), false);
        assert.equal(await panel('document.querySelector("#access").checkVisibility()'), false);
        await click(id);
        assert.equal(await expanded(), id);
        assert.ok(await panel(`document.querySelector("#${id}-panel #access").checkVisibility()`));
        assert.ok((await text("access")).includes(host));
        assert.equal(await panel('document.querySelector("#features").checkVisibility()'), false);
        if (id !== "x") {
          assert.equal(await checked("x"), true);
          await click("x");
          assert.equal(await panel('document.querySelector("#access").checkVisibility()'), false);
          assert.equal(await selected(), "960,Standard,Show");
        }
      }
    },
  );
});
