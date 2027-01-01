import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { chooseSetting, firefox, until } from "./firefox.mjs";

const html = await readFile(new URL("fixture.html", import.meta.url), "utf8");

test("A background Home tab selects Following and Recent on activation", {
  timeout: 30000,
}, async (t) => {
  const { evaluate, page, panel, send } = await firefox(t, html, { background: true });
  assert.equal(await evaluate(page, "document.hidden"), true);
  await send("browsingContext.activate", { context: page });
  await until(() => panel('document.querySelector("#x-enabled")?.checked'), "Popup enabled");
  await until(
    () => evaluate(page, 'document.documentElement.dataset.order==="Recent"'),
    "Selected Recent",
  );
  assert.equal(await evaluate(page, 'document.querySelector("#follow").ariaSelected'), "true");
});

test("X count filtering preserves text-derived action names", async (t) => {
  const { page, send, panel, tab } = await firefox(t, html);
  const { run: x, shown, visible } = tab(page);
  const named = async (id, name) => {
    const { nodes } = await send("browsingContext.locateNodes", {
      context: page,
      locator: { type: "accessibility", value: { role: "button", name } },
    });
    assert.ok(
      nodes.some((node) => node.value.attributes.id === id),
      name,
    );
  };
  await until(() => x("!!document.documentElement.dataset.closed"), "Home ready");
  await x(`document.querySelector("#like").insertAdjacentHTML("afterend",
    '<button data-testid="like" id="text-action"><svg aria-hidden="true"></svg><span id="verb">Like</span></button>')`);
  for (const hide of [true, false, true]) {
    await panel(`browser.storage.local.set({"x.counts":${hide}})`);
    await until(async () => (await visible("number")) === !hide, "Count setting applied");
    await shown(!hide, "likes");
    await named("like", "42");
    await named("reply", "3 Replies. Reply");
    await x('document.querySelector("#verb").textContent="1.2K"');
    await shown(!hide, "verb");
    await named("text-action", "1.2K");
    for (const action of ["Like", "Unlike"]) {
      await x(`document.querySelector("#text-action").dataset.testid="${action.toLowerCase()}";
        document.querySelector("#verb").textContent="${action}"`);
      await shown(true, "text-action", "verb");
      await named("text-action", action);
    }
  }
});

test("Live settings, storage, navigation and virtualized rows", { timeout: 60000 }, async (t) => {
  const { tab, page, panel, openPopup, navigate, origin } = await firefox(t, html);
  const { run: x, visible, resize } = tab(page);
  const toggleSite = () => panel('document.querySelector("#x-enabled").click()');
  const choose = (key, value) => panel(chooseSetting(`x-${key}`, value));
  async function expectVisible(id, expected) {
    await until(
      async () => (await visible(id)) === expected,
      `Expected ${id} visible = ${expected}`,
    );
  }
  const fixed = ["for", "suggested", "ad", "people", "news", "trends", "offer", "ai", "discover"];
  const optional = { navigation: "history-link", counts: "number" };
  const hidden = [...fixed, ...Object.values(optional)];
  const column = () => x('document.querySelector("main").offsetWidth');
  await resize(1440);
  const ordered = () => x('document.documentElement.dataset.order==="Recent"');

  await t.test("preserve actions, search, pinned lists and ordinary posts", async () => {
    await until(ordered, "Recent selected");
    await openPopup();
    await until(
      () => panel('document.querySelector("#x")?.ariaExpanded === "true"'),
      "Active X tab",
    );
    for (const id of [...hidden, "likes"]) await expectVisible(id, false);
    for (const id of [
      "ordinary",
      "ordinary-end",
      "like",
      "reply",
      "search",
      "filters",
      "login",
      "follow",
      "list",
    ])
      await expectVisible(id, true);
    assert.equal(
      await x(
        'Array.from(document.querySelectorAll("[data-app-frame-nav] a")).filter(a=>a.checkVisibility()).map(a=>a.textContent).join()',
      ),
      "X,Home,Explore,Bookmarks,Lists,Notifications,Chat,Profile,Post",
    );
    assert.equal(
      await x('document.querySelector("#reply").click();document.documentElement.dataset.reply'),
      "opened",
    );
    assert.equal(
      await panel(
        'Array.from(document.querySelectorAll("#x-panel select"),el=>el.selectedOptions[0].textContent).join()',
      ),
      "720 px,Simple,Hidden",
    );
    assert.equal(await panel('document.querySelectorAll("#x-panel option").length'), 9);
    assert.equal(await panel('matchMedia("(prefers-color-scheme: light)").matches'), true);
  });

  await t.test("ad disclosures, ordinary links, and recycled rows", async () => {
    await x(`document.getElementById("feed").insertAdjacentHTML("beforeend",
      '<li data-index="5" id="disclosed"><article><a href="/example">Ad</a><button><svg><use href="#icon-more-dots-hor"></use></svg></button></article></li>')`);
    await expectVisible("disclosed", false);
    await x('document.querySelector("#disclosed a").textContent="Alex"');
    await expectVisible("disclosed", true);
    await x('document.querySelector("#disclosed").remove()');
  });

  await t.test("each appearance preference only reveals its own elements", async () => {
    for (const [option, target] of Object.entries(optional)) {
      await choose(option, option === "navigation" ? "standard" : false);
      await expectVisible(target, true);
      for (const other of hidden)
        if (other !== target)
          assert.equal(await visible(other), false, `${option} leaked ${other}`);
      await choose(option, option === "navigation" ? "simple" : true);
      await expectVisible(target, false);
    }
  });

  await t.test("scrolling and recycled content keep order without reopening menus", async () => {
    await x(`for(let i=5;i<75;i++){
      const row=document.createElement("li"); row.dataset.index=i;
      row.innerHTML='<article><span data-testid="socialContext">Alex reposted</span></article>';
      document.getElementById("feed").append(row);
    }
    scrollTo(0,document.body.scrollHeight);
    document.querySelector("li:last-child span").firstChild.data="Suggested for you";`);
    await until(
      () => x('getComputedStyle(document.querySelector("li:last-child")).visibility==="hidden"'),
      "new suggestion hidden",
    );
    assert.equal(
      await x(
        'scrollY>0 && Array.from(document.querySelectorAll("li")).every((row,i)=>Number(row.dataset.index)===i)',
      ),
      true,
    );
    await x('document.querySelector("li:last-child span").textContent="Lee reposted"');
    await until(
      () => x('getComputedStyle(document.querySelector("li:last-child")).visibility==="visible"'),
      "reused row visible",
    );
    assert.equal(await x("document.documentElement.dataset.opens"), "1");
  });

  await t.test("SPA routes, pinned tabs, and already checked Recent", async () => {
    await x('document.querySelector("#list").click()');
    assert.equal(await x('document.querySelector("#list").ariaSelected'), "true");
    await x('history.pushState(null,"","/example"); document.querySelector("#for").click()');
    await expectVisible("for", true);
    assert.equal(await x('document.querySelector("#for").ariaSelected'), "true");
    // A real navigation unmounts the focused list tab. This fixture reuses the header.
    await x("document.activeElement.blur(); history.back()");
    await until(
      () =>
        x('document.documentElement.dataset.opens==="2" && !document.querySelector("[role=menu]")'),
      "Recent menu dismissed",
    );
    await expectVisible("for", false);
  });

  await t.test("master switch restores X and remembers exceptions across reloads", async () => {
    await choose("width", 840);
    await until(async () => (await column()) === 840, "Updated width");
    await choose("counts", false);
    await expectVisible("number", true);
    await toggleSite();
    await expectVisible("for", true);
    assert.equal(await column(), 600);
    await navigate(page, `${origin}/home`);
    await openPopup();
    await until(
      () => panel('document.querySelector("#x")?.ariaExpanded === "true"'),
      "Popup reopened",
    );
    assert.equal(await panel('document.querySelector("#x-enabled").checked'), false);
    assert.equal(await panel('document.querySelector("#x-counts").value'), "false");
    assert.equal(await panel('document.querySelector("#x-width").value'), "840");
    assert.equal(
      await panel('document.querySelectorAll("#x-panel select:disabled option").length'),
      9,
    );
    for (const id of hidden) await expectVisible(id, true);
    assert.equal(await x('document.querySelector("#for").ariaSelected'), "true");
    await toggleSite();
    await until(ordered, "Following and Recent re-enabled");
    await expectVisible("number", true);
    await expectVisible("suggested", false);
    assert.equal(await column(), 840);
    await choose("width", 720);
    await until(async () => (await column()) === 720, "Default width");
  });

  await t.test("a cold header ignores the first event and then accepts Recent", async () => {
    await x(`document.documentElement.dataset.order="Popular";
      document.documentElement.dataset.opens="0";
      document.addEventListener("keydown",event=>{
        if(event.key==="ArrowDown") event.stopImmediatePropagation();
      },{capture:true,once:true});
      const header=document.querySelector("header");
      header.replaceWith(header.cloneNode(true));`);
    await until(ordered, "Retried the unresponsive Following menu");
    assert.equal(await x("document.documentElement.dataset.opens"), "1");
  });

  await t.test("old opt-outs cannot bypass core filters or change the feed order", async () => {
    const retired = [
      "following",
      "recent",
      "forYou",
      "suggestions",
      "promoted",
      "whoToFollow",
      "trends",
      "premium",
      "grok",
    ];
    const stale = Object.fromEntries(retired.map((key) => [`x.${key}`, false]));
    await panel(`browser.storage.local.set(${JSON.stringify(stale)})`);
    await navigate(page, `${origin}/home`);
    await until(ordered, "Recent selected with stale settings");
    for (const id of fixed) await expectVisible(id, false);
    await expectVisible("number", true);
  });

  await t.test("X hydration cannot remove filters or restart the sort menu", async () => {
    await x('document.documentElement.removeAttribute("data-nd")');
    await expectVisible("ad", false);
    assert.equal(await column(), 720);
    assert.equal(await x("document.documentElement.dataset.opens"), "1");
    await x(`history.pushState(null,"","/example/status/1");
      document.querySelector("main").insertAdjacentHTML("beforeend",
      '<div data-testid="cellInnerDiv"><h2>Discover more</h2></div><div data-testid="cellInnerDiv" id="related"><article>Related</article></div>')`);
    await expectVisible("related", false);
    await x('document.documentElement.removeAttribute("data-nd-thread")');
    await expectVisible("related", false);
    await x("history.back()");
    await expectVisible("related", true);
    await expectVisible("for", false);
  });

  await t.test(
    "width adapts to space for navigation and search, and respects the native layout",
    async () => {
      await choose("width", 600);
      await until(async () => (await column()) === 600, "Native width");
      for (const id of fixed) await expectVisible(id, false);
      for (const preset of [720, 840, 960]) {
        await resize(1920);
        await choose("width", preset);
        await until(async () => (await column()) === preset, `Selected ${preset}px`);
        assert.equal(
          await x(
            'getComputedStyle(document.querySelector("main")).getPropertyValue("--x-timeline-max-width").trim()',
          ),
          `${preset}px`,
        );
        await x('document.documentElement.setAttribute("data-has-theater-mode","")');
        assert.equal(await column(), 600);
        await x('document.documentElement.removeAttribute("data-has-theater-mode")');
        for (const [width, available] of [
          [1440, 896],
          [1280, 736],
          [1024, 664],
          [960, 888],
          [780, 708],
          [390, 390],
        ]) {
          await resize(width);
          assert.equal(
            await column(),
            Math.min(preset, available),
            `${preset}px preset at ${width}px`,
          );
          assert.equal(await x("document.documentElement.scrollWidth <= innerWidth"), true);
          await expectVisible("reply", true);
          await expectVisible("search", width >= 1024);
          if (width >= 1024)
            assert.equal(await x('document.querySelector("aside").offsetWidth>=288'), true);
        }
      }
      assert.equal(await x('document.querySelector("nav a:nth-child(2)").checkVisibility()'), true);
    },
  );
  await t.test(
    "the legacy two-column layout preserves its sidebar and restores native width",
    async () => {
      await resize(1440);
      await x(
        `document.body.innerHTML = '<main role="main"><div style="display:flex"><div data-testid="primaryColumn" style="width:600px"></div><div data-testid="sidebarColumn" style="flex:none;width:350px"></div></div></main>'`,
      );
      const primary = () => x('document.querySelector("[data-testid=primaryColumn]").offsetWidth');
      for (const preset of [720, 840, 960]) {
        await choose("width", preset);
        await until(async () => (await primary()) === preset, `Legacy width ${preset}px`);
      }
      assert.equal(
        await x('document.querySelector("[data-testid=sidebarColumn]").offsetWidth'),
        350,
      );
      await choose("width", 600);
      await until(async () => (await primary()) === 600, "Restored native width");
    },
  );
});

test("Incremental rendering and recycled timeline labels", { timeout: 30000 }, async (t) => {
  const { tab, page } = await firefox(t, html);
  const { run: x, visible, shown } = tab(page);
  await until(() => x('document.documentElement.dataset.closed==="true"'), "Home ready");
  await t.test("the disclosure and More button can appear in separate renders", async () => {
    await x(
      `document.getElementById("feed").insertAdjacentHTML("beforeend",'<li data-index="5" id="ad-row"><article><a href="/example">Ad</a><button type="button"></button></article></li>')`,
    );
    assert.equal(await visible("ad-row"), true);
    await x(
      `document.querySelector("#ad-row button").innerHTML='<svg data-icon="icon-more-dots-hor"></svg>'`,
    );
    assert.equal(await visible("ad-row"), false);
    await x('document.querySelector("#ad-row a").href="/example/status/1"');
    assert.equal(await visible("ad-row"), true);
    await x('document.querySelector("#ad-row a").href="/example"');
    assert.equal(await visible("ad-row"), false);
    await x('document.querySelector("#ad-row button").remove()');
    assert.equal(await visible("ad-row"), true);
  });
  await t.test("a label reused as post text no longer hides the post", async () => {
    assert.equal(await visible("suggested"), false);
    await x('delete document.querySelector("#suggested").dataset.index');
    assert.ok(await x('document.querySelector("#suggested article").checkVisibility()'));
    await x('document.querySelector("#suggested").dataset.index="2"');
    assert.equal(await visible("suggested"), false);
    await x('document.querySelector("#suggested article").dataset.slot="embedded-tweet-frame"');
    assert.equal(await visible("suggested"), true);
    await x('delete document.querySelector("#suggested article").dataset.slot');
    assert.equal(await visible("suggested"), false);
    await x('document.querySelector("#suggested span").dataset.testid="tweetText"');
    assert.equal(await visible("suggested"), true);
    await x(
      'document.querySelector("#discover article").append(document.querySelector("#discover h2"))',
    );
    assert.equal(await visible("discover"), true);
  });
  await t.test(
    "one thousand row updates preserve posts, scroll position and sort state",
    async () => {
      await x(`const batch = document.createElement('ul');
      batch.id = "batch";
      batch.innerHTML='<li data-index="0"><article><span data-testid="socialContext">Alex reposted</span></article></li>'.repeat(50);
      document.querySelector("main").append(batch);
      scrollTo(0,200);`);
      const scroll = await x("scrollY");
      assert.ok(scroll > 0);
      for (let n = 0; n < 20; n++) {
        await x(`document.querySelectorAll("#batch span").forEach((label,i)=>{
        label.closest("li").dataset.index=String(${n * 50}+i);
        label.firstChild.data = (i+${n})%5===0 ? "Suggested for you" : "Lee reposted";
      })`);
        assert.equal(await x('document.querySelectorAll("#batch [data-nd-suggested]").length'), 10);
        assert.equal(
          await x(
            'Array.from(document.querySelectorAll("#batch article")).filter(post=>post.checkVisibility()).length',
          ),
          40,
        );
      }
      assert.equal(await x("scrollY"), scroll);
      assert.equal(await x("document.documentElement.dataset.opens"), "1");
      assert.equal(await x('document.querySelector("#batch li:last-child").dataset.index'), "999");
    },
  );
  await t.test(
    "legacy suggestions stop at the next section and follow recycled headings",
    async () => {
      await x(`history.pushState(null, "", "/example/status/1");
      const thread = document.createElement("section");
      thread.innerHTML = [
        '<h2 id="more">Discover more</h2>',
        '<article id="suggestion1">Related</article>',
        '<article id="suggestion2">Also related</article>',
        '<h2 id="replies">Replies</h2>',
        '<article id="normal-reply"><button id="respond">Reply</button></article>',
        '<h2 id="who">Who to follow</h2>',
        '<div data-testid="UserCell" id="suggestion3">Suggested account</div>',
        '<div role="heading">People</div>',
        '<div data-testid="UserCell" id="result">Search result</div>',
      ].map(content => '<div data-testid="cellInnerDiv">'+content+'</div>').join("");
      document.querySelector("main").append(thread)`);
      await shown(false, "suggestion1", "suggestion2", "suggestion3");
      await shown(true, "replies", "normal-reply", "result");
      await x(`const more = thread.querySelector("#more");
      const who = thread.querySelector("#who");
      more.firstChild.data = "Conversation"; who.ariaLabel = "People"`);
      await shown(true, "suggestion1", "suggestion2", "suggestion3", "normal-reply", "result");
      await x(`document.querySelector("#respond").focus();
      more.textContent = "Discover more"; who.removeAttribute("aria-label");
      thread.querySelector("#replies").parentElement.remove()`);
      await shown(false, "suggestion1", "suggestion2", "suggestion3");
      await shown(true, "normal-reply", "respond", "result");
      assert.equal(await x("document.activeElement.id"), "respond");
      await x(`thread.children[1].after(document.createElement("hr"))`);
      await shown(true, "suggestion2");
      await x('thread.querySelector("hr").remove()');
      await shown(false, "suggestion2");
      await shown(true, "normal-reply", "result");
      await x("thread.remove()");
    },
  );
});

test("Dark theme, missing sort control, unrelated menu and legacy tabs", {
  timeout: 30000,
}, async (t) => {
  const { page, panel, tab } = await firefox(t, html.replace('aria-haspopup="menu"', ""), {
    dark: true,
  });
  const { run: x } = tab(page);
  await until(() => x('document.querySelector("#follow").ariaSelected==="true"'), "Following tab");
  assert.equal(await panel('matchMedia("(prefers-color-scheme: dark)").matches'), true);
  assert.equal(await x('matchMedia("(prefers-color-scheme: dark)").matches'), true);
  await delay(200);
  assert.equal(await x("document.documentElement.dataset.opens"), "0");
  await x(`const unrelated = document.createElement('div');
    unrelated.innerHTML='<div role="menu" aria-labelledby="reply"><button role="menuitemradio">Recent</button><button role="menuitemradio">Popular</button></div>';
    unrelated.onclick=()=>document.documentElement.dataset.wrong="clicked";
    document.body.append(unrelated);
    document.querySelector("#follow").setAttribute("aria-haspopup","menu");`);
  await delay(250);
  assert.equal(await x("document.documentElement.dataset.wrong"), undefined);
  await x(`document.querySelector('[role=menu]').remove();
    const header = document.querySelector('header');
    header.innerHTML='<div data-testid="primaryColumn"><nav><div role="tablist"><div><button role="tab" aria-selected="true">Para ti</button></div><div><button role="tab" id="legacy" aria-selected="false">Siguiendo<svg></svg></button></div></div></nav></div>';
    const legacy = header.querySelector('#legacy');
    let clicks=0;
    legacy.onclick=()=>{
      if(++clicks!==2) return;
      const sheet=document.createElement("div");
      sheet.dataset.testid="sheetDialog";
      sheet.innerHTML='<div role="menuitem">Recientes</div><div role="menuitem">Popular</div>';
      sheet.onclick=e=>{document.documentElement.dataset.legacy=e.target.textContent;sheet.remove()};
      document.body.append(sheet);
    };`);
  await until(
    () => x('document.documentElement.dataset.legacy==="Recientes"'),
    "Legacy Recent selected by label",
  );
});
