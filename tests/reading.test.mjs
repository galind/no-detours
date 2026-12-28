import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { chooseSetting, firefox, until } from "./firefox.mjs";

const html = await readFile(new URL("fixture.html", import.meta.url), "utf8");

test("Desktop X reading layout", { timeout: 45000 }, async (t) => {
  const { page, tab, panel, openPopup } = await firefox(t, html, { dark: true });
  const { run: x, resize, visible, key } = tab(page);
  const dockWidth = () => x('document.getElementById("dock").offsetWidth');
  const frameWidth = () => x('document.getElementById("dock-frame").offsetWidth');
  const choose = (name, value) => panel(chooseSetting(`x-${name}`, value));
  await resize(1440);
  await until(() => x('document.documentElement.dataset.closed==="true"'), "Following ready");

  await t.test(
    "only a lone Following tab drops the underline and aligns to the start",
    async () => {
      const alignment = () =>
        x('getComputedStyle(document.getElementById("follow")).justifyContent');
      assert.equal(await visible("underline"), true);
      assert.equal(await alignment(), "center");
      await x('window.pinned=document.getElementById("list"); pinned.remove()');
      await until(async () => !(await visible("underline")), "Single tab");
      assert.equal(await alignment(), "flex-start");
      assert.equal(await visible("follow"), true);
      await x('document.querySelector("[role=tablist]").append(pinned)');
      await until(() => visible("underline"), "Pinned tab restores indicator");
      assert.equal(await alignment(), "center");
      assert.equal(await x("document.documentElement.dataset.opens"), "1");
      await x("pinned.remove()");
    },
  );

  await t.test("legacy composer only folds an empty, disabled inline toolbar", async () => {
    await x(`document.querySelector("main").insertAdjacentHTML("beforeend",
      '<div data-testid="primaryColumn"><div><div data-testid="tweetTextarea_0" contenteditable></div>'+
      '<div data-testid="toolBar" id="legacy-tools"><button data-testid="tweetButtonInline" disabled>Post</button></div></div></div>')`);
    assert.equal(await visible("legacy-tools"), false);
    await x('document.querySelector("#legacy-tools button").disabled=false');
    assert.equal(await visible("legacy-tools"), true);
    await x(`document.querySelector("#legacy-tools button").disabled=true;
      document.querySelector("[contenteditable]").innerHTML='<span data-text="true">Draft</span>'`);
    assert.equal(await visible("legacy-tools"), true);
    await x('document.querySelector("[data-testid=primaryColumn]").remove()');
  });

  await t.test(
    "the empty Home composer expands for editing and keeps drafts accessible",
    async () => {
      assert.equal(await visible("draft"), true);
      assert.equal(await visible("tools"), false);
      assert.equal(await x('document.getElementById("tools").offsetHeight'), 0);
      await x('document.getElementById("draft").focus()');
      // macOS headless Firefox can have an active element in an unfocused window.
      if (await x("document.hasFocus()")) assert.equal(await visible("gif"), true);
      await key("a");
      await key("\uE004");
      assert.equal(await x("document.activeElement.id"), "gif");
      await x("document.activeElement.blur()");
      assert.equal(await visible("tools"), true);
      await x('document.getElementById("draft").value=""');
      assert.equal(await visible("tools"), false);
      await x(
        'document.getElementById("inline").insertAdjacentHTML("beforeend","<div data-tile-slot></div>")',
      );
      assert.equal(await visible("gif"), true);
      await x('document.querySelector("[data-tile-slot]").remove()');
      await x(`const dialog = document.createElement('div');
      dialog.role="dialog"; dialog.innerHTML=document.getElementById("inline").outerHTML;
      document.querySelector("main").append(dialog)`);
      assert.equal(
        await x(
          'document.querySelector("[role=dialog] #gif").checkVisibility({visibilityProperty:true})',
        ),
        true,
      );
      await x('document.querySelector("[role=dialog]").remove()');
      await x('history.pushState(null,"","/example");document.querySelector("main").append(" ")');
      await until(() => visible("tools"), "Leaving Home restores the form");
      assert.equal(await visible("underline"), true);
      await x("history.back()");
      await until(async () => !(await visible("tools")), "Home restores compact form");
    },
  );

  await t.test("Simple keeps search, legal links and Post", async () => {
    await openPopup();
    await until(() => panel('document.querySelector("#x")?.ariaExpanded === "true"'), "X settings");
    await x(`const sidebar = document.querySelector("aside");
      const sticky = document.createElement("div");
      sticky.append(...sidebar.children);
      sticky.insertAdjacentHTML("beforeend",
        '<nav id="other-links"><a href="/settings">Settings</a></nav>'+
        '<nav id="legal"><a href="https://x.com/tos">Terms</a><a href="https://x.com/privacy">Privacy</a> © X</nav>');
      sidebar.append(sticky)`);
    const footer = () => x('document.getElementById("legal").getBoundingClientRect().bottom');
    const post = () => x('document.getElementById("post").offsetWidth');
    assert.equal(Math.round(await footer()), 900);
    assert.equal(await visible("search"), true);
    assert.ok((await post()) <= 144 && (await post()) > 0);
    assert.equal(await x('getComputedStyle(document.getElementById("post")).borderStyle'), "solid");
    await choose("navigation", "standard");
    await until(async () => (await post()) > 144, "Standard navigation");
    assert.equal(await visible("launcher"), true);
    assert.equal(await dockWidth(), 52);
    assert.equal(await frameWidth(), 50);
    assert.equal(await visible("legal"), true);
    assert.ok((await footer()) < 900);
    await choose("navigation", "simple");
    await until(async () => (await post()) <= 144, "Simple navigation");
  });

  await t.test(
    "Minimal centers the timeline and keeps keyboard access to the icon sidebar",
    async () => {
      const rail = () => x('document.querySelector("[data-app-frame-nav]").offsetWidth');
      const labelWidth = () => x('document.getElementById("chat-label").offsetWidth');
      const borders = () => x('getComputedStyle(document.querySelector("main")).borderWidth');
      await resize(1920);
      assert.equal(await rail(), 256);
      assert.ok((await labelWidth()) > 0);
      assert.equal(await borders(), "0px 1px 1px");
      await choose("navigation", "minimal");
      await until(async () => (await rail()) === 72, "Compact sidebar");
      assert.equal(await labelWidth(), 0);
      assert.equal(await borders(), "0px 0px 1px");
      assert.equal(await frameWidth(), 0);
      assert.equal(await visible("legal"), false);
      for (const id of ["chat", "chat-icon", "search", "post", "other-links", "reply"])
        assert.equal(await visible(id), true);
      assert.equal(await visible("history-link"), false);
      await x('document.getElementById("chat").focus()');
      assert.equal(await x("document.activeElement.ariaLabel"), "Chat");
      await key("\uE004");
      assert.equal(await x('document.activeElement.getAttribute("href")'), "/example");
      for (const width of [600, 720, 840, 960]) {
        await choose("width", width);
        await until(
          () => x(`document.querySelector("main").offsetWidth===${width}`),
          "Width applied",
        );
        const left = await x('document.querySelector("main").getBoundingClientRect().left');
        assert.equal(left, ((await x("document.documentElement.clientWidth")) - width) / 2);
      }
      for (const width of [1440, 1280, 1024, 840, 390]) {
        await resize(width);
        assert.equal(await x("document.documentElement.scrollWidth <= innerWidth"), true);
        if (width >= 1024) assert.ok(await x('document.querySelector("aside").offsetWidth>=288'));
      }
      assert.equal(await borders(), "0px 1px 1px");
      assert.equal(await visible("launcher"), true);
      await resize(1440);
      await choose("width", 720);
      await choose("navigation", "simple");
      await until(async () => (await rail()) === 256, "Simple restores label space");
      assert.equal(await visible("legal"), true);
      assert.ok((await labelWidth()) > 0);
      assert.equal(await borders(), "0px 1px 1px");
    },
  );

  await t.test("a mounted Chat panel can close without leaving a circle or hit area", async () => {
    assert.equal(await visible("chat"), true);
    assert.equal(await visible("broadcast"), true);
    assert.equal(await visible("launcher"), false);
    assert.equal(await dockWidth(), 0);
    assert.equal(await frameWidth(), 0, "Closed Chat must not outline the viewport");
    assert.equal(
      await x('!!document.elementFromPoint(innerWidth-46, innerHeight-46).closest("#dock")'),
      false,
    );
    await x('document.getElementById("dock").setAttribute("data-open","")');
    assert.equal(await visible("launcher"), true);
    assert.equal(await visible("dock"), true);
    assert.equal(await frameWidth(), await dockWidth());
    await x(`document.getElementById("launcher").ariaExpanded = "true";
      document.getElementById("chat-panel").hidden = false;
      document.getElementById("dock").removeAttribute("data-open")`);
    assert.equal(await visible("launcher"), true);
    assert.equal(await visible("dock"), true);
    assert.equal(await visible("conversation"), true);
    await x('document.getElementById("launcher").ariaExpanded = "false"');
    assert.equal(await visible("conversation"), true);
    // The closed window can keep a panel mounted with no hidden attribute.
    await x('document.getElementById("dock").setAttribute("data-open","false")');
    assert.equal(await visible("launcher"), false);
    assert.equal(await dockWidth(), 0);
    assert.equal(await frameWidth(), 0);
    await x('document.getElementById("chat-panel").remove()');
    assert.equal(await visible("launcher"), false);
    assert.equal(await dockWidth(), 0);
    assert.equal(await frameWidth(), 0);
    for (const path of ["/messages", "/i/chat/"]) {
      await x(`document.getElementById("chat").href="${path}"`);
      assert.equal(await visible("launcher"), false);
    }
    await x('document.getElementById("chat").href="/other"');
    assert.equal(await visible("launcher"), true);
    assert.equal(await dockWidth(), 52);
    await x(
      'document.getElementById("chat").href="/i/chat";document.getElementById("chat").hidden=true',
    );
    assert.equal(await visible("launcher"), true);
    assert.equal(await dockWidth(), 52);
    await x('document.getElementById("chat").hidden=false');
    assert.equal(await visible("launcher"), false);
  });

  await t.test(
    "a collapsed or unavailable sidebar cannot hide the only Chat shortcut",
    async () => {
      await x(`const nav = document.querySelector("[data-app-frame-nav]");
      nav.style.display = "none"`);
      await until(() => visible("launcher"), "Collapsed desktop navigation");
      await x('nav.style.display = ""; nav.inert = true');
      assert.equal(await visible("launcher"), true);
      await x('nav.inert = false; document.getElementById("chat").ariaDisabled = "true"');
      assert.equal(await visible("launcher"), true);
      await x('document.getElementById("chat").ariaDisabled = "false"');
      await until(async () => !(await visible("launcher")), "Usable Chat link");
      await x('nav.style.visibility = "hidden"');
      await until(() => visible("launcher"), "Hidden desktop navigation");
      await x('document.getElementById("launcher").focus(); nav.style.visibility = ""');
      if (await x("document.hasFocus()")) assert.equal(await visible("launcher"), true);
      await x("document.activeElement.blur()");
      await until(async () => !(await visible("launcher")), "Closed launcher loses focus");
    },
  );

  await t.test("Chat follows a reused sidebar link into a new wrapper", async () => {
    await x(`const chat = document.getElementById("chat");
      const wrapper = document.createElement("div");
      chat.replaceWith(wrapper);
      wrapper.append(chat)`);
    assert.equal(await visible("launcher"), false);
    await x("wrapper.inert = true");
    assert.equal(await visible("launcher"), true);
    await x("wrapper.replaceWith(chat)");
    assert.equal(await visible("launcher"), false);
  });

  await t.test("a Chat icon inside another panel leaves its window intact", async () => {
    await x(`document.getElementById("broadcast").insertAdjacentHTML("beforebegin",
      '<div id="other" data-slot="xds-dock-window"><button id="trigger" aria-label="More"></button>'+
      '<div data-slot="xds-dock-panel" hidden><svg data-icon="icon-chat"></svg></div></div>')`);
    assert.equal(await visible("other"), true);
    assert.equal(await visible("trigger"), true);
    await x('document.getElementById("trigger").setAttribute("aria-label","Chat")');
    assert.equal(await visible("other"), false);
    assert.equal(await visible("trigger"), false);
    await x('document.getElementById("other").remove()');
  });

  await t.test("a direct dock button matches only a Chat label or icon", async () => {
    await x(`document.getElementById("broadcast").insertAdjacentHTML("beforebegin",
      '<button id="bubble" aria-label="Chat"></button>')`);
    assert.equal(await visible("bubble"), false);
    await x('document.getElementById("bubble").setAttribute("aria-label","More")');
    assert.equal(await visible("bubble"), true);
    await x(
      `document.getElementById("bubble").innerHTML='<svg><use href="#icon-chat-fill"></use></svg>'`,
    );
    assert.equal(await visible("bubble"), false);
    assert.equal(await visible("broadcast"), true);
    await x('document.getElementById("bubble").remove()');
  });

  await t.test(
    "wider presets size single photos with their links and leave galleries and viewers alone",
    async () => {
      await x(
        'document.getElementById("ordinary").append(document.getElementById("post-media").content)',
      );
      const height = () => x('document.getElementById("photo").offsetHeight');
      assert.equal(await height(), 342);
      assert.equal(await x('document.getElementById("photo").offsetWidth'), 257);
      assert.equal(await x('document.getElementById("quoted").offsetHeight'), 342);
      assert.equal(await x('document.getElementById("quoted").offsetWidth'), 257);
      assert.equal(await x('document.getElementById("gallery").offsetHeight'), 440);
      assert.equal(await x('document.getElementById("video").offsetHeight'), 510);
      assert.equal(
        await x('getComputedStyle(document.getElementById("body-text")).lineHeight'),
        "24px",
      );
      await x('document.documentElement.setAttribute("data-has-theater-mode","")');
      assert.equal(await height(), 510);
      await x('document.documentElement.removeAttribute("data-has-theater-mode")');
      await choose("width", 600);
      await until(async () => (await height()) === 510, "600 restores photo height");
      await choose("width", 960);
      await until(async () => (await height()) === 342, "960 reapplies photo cap");
    },
  );

  await t.test("phone layout and the site switch restore native controls", async () => {
    await resize(390);
    assert.equal(await dockWidth(), 52);
    for (const id of ["underline", "tools", "launcher"]) assert.equal(await visible(id), true);
    await resize(1440);
    await panel('document.querySelector("#x-enabled").click()');
    await until(() => visible("for"), "Disabled");
    assert.equal(await dockWidth(), 52);
    for (const id of ["underline", "tools", "launcher"]) assert.equal(await visible(id), true);
    assert.equal(
      await x('document.querySelector("[data-nd-home],[data-nd-single-tab]")===null'),
      true,
    );
  });
});
