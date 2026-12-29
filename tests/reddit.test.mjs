import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { chooseSetting, firefox, until } from "./firefox.mjs";

const html = await readFile(new URL("reddit.html", import.meta.url), "utf8");

async function reddit(t) {
  const browser = await firefox(t, html, { site: "reddit" });
  const { page, tab, navigate, origin } = browser;
  const { run, shown, resize, key } = tab(page);
  const ready = () =>
    until(() => run('document.documentElement.dataset.ndReddit === "720"'), "Reddit ready");
  async function load(path) {
    await navigate(page, origin + path);
    await ready();
  }
  await ready();
  return { ...browser, run, shown, resize, key, load };
}

test("Reddit selects a recognized Following tab once on plain Home", {
  timeout: 30000,
}, async (t) => {
  const { run, load, panel, key, shown } = await reddit(t);
  for (const [lang, from, to] of [
    ["en", "For You", "Following"],
    ["es", "Para ti", "Siguiendo"],
    ["ca", "Per a tu", "Seguint"],
  ]) {
    await load("/");
    await run(`document.documentElement.lang="${lang}"; tabs("${from}", "${to}")`);
    await until(() => run("switches === 1"), lang);
    // The automatic click can fail. Don't hide the tab until Reddit confirms the change.
    await shown(true, "feed-tab-1", "feed-tab-2");
    await run(`document.getElementById("feed-tab-1").className="";
      document.getElementById("feed-tab-2").className="tab-selected"`);
    await shown(false, "feed-tab-1");
    await shown(true, "feed-tab-2", "sort");
    assert.ok(
      await run(`document.getElementById("feed-tab-2").getBoundingClientRect().left ===
        document.getElementById("first").getBoundingClientRect().left`),
      `${lang} Following aligns with the post`,
    );
    assert.ok(
      await run('!document.querySelector("#feed-tab-2 .bottom-border-selected").checkVisibility()'),
    );
    await run(
      'document.getElementById("feed-tab-group").insertAdjacentHTML("beforeend", "<button>Saved</button>")',
    );
    assert.ok(
      await run('document.querySelector("#feed-tab-2 .bottom-border-selected").checkVisibility()'),
    );
    await run("tabs()");
    await shown(true, "feed-tab-1", "feed-tab-2");
    assert.equal(await run("switches"), 1);
    assert.ok(await run("document.activeElement === document.body"));
  }
  for (const path of [
    "/?feed=home",
    "/?feed=following",
    "/new/",
    "/#saved",
    "/r/garden/",
    "/search/?q=plants",
  ]) {
    await load(path);
    await run("tabs()");
    assert.equal(await run("switches"), 0, path);
  }
  for (const setup of [
    'document.querySelector("#login-button").hidden=false; tabs()',
    'document.querySelector("#search").focus(); tabs()',
    'document.body.appendChild(document.createElement("dialog")).showModal(); tabs()',
    'tabs("Following","For You")',
    'tabs("Popular","Following")',
    'tabs("For You","Join")',
    'tabs(); document.querySelector("#feed-tab-2").disabled=true',
  ]) {
    await load("/");
    await run(setup);
    assert.equal(await run("switches"), 0, setup);
  }
  await load("/");
  await run('document.querySelector("#draft").focus()');
  await key("a");
  await run("document.activeElement.blur(); tabs()");
  assert.equal(await run("switches"), 0);
  assert.equal(await run('document.querySelector("#draft").value'), "a");

  await load("/");
  await run('history.pushState({}, "", "/r/garden/"); history.back()');
  await until(() => run('location.pathname === "/"'), "Back to Home");
  await run("tabs()");
  assert.equal(await run("switches"), 0);

  await load("/");
  await panel('browser.storage.local.set({"reddit.enabled":false})');
  await until(() => run("!document.documentElement.dataset.ndReddit"), "Off");
  await run("tabs()");
  await panel('browser.storage.local.set({"reddit.enabled":true})');
  await until(() => run("!!document.documentElement.dataset.ndReddit"), "On");
  assert.equal(await run("switches"), 0);
});

test("Reddit Home centers Following and keeps personal navigation and post controls", {
  timeout: 30000,
}, async (t) => {
  const { run, shown, resize, panel } = await reddit(t);
  await resize(1920);
  await run(`tabs("Following", "For You");
    const nav = document.querySelector("left-nav-top-section");
    const shortcut = document.getElementById("account-create").cloneNode(true);
    shortcut.id = "nav-create";
    nav.after(shortcut);
    const link = id => nav.shadowRoot.getElementById(id).checkVisibility()`);
  const links = async (expected) => {
    for (const id of ["popular-posts", "news-posts", "explore-communities", "games"])
      assert.equal(await run(`link("${id}")`), expected, id);
    assert.ok(await run('link("home-posts") && link("chat")'));
  };
  const distractions = [
    "advertise",
    "recent-posts",
    "games-drawer",
    "games-divider",
    "recent-communities-section",
    "resources",
    "start-community",
    "nav-create",
  ];
  await links(false);
  await shown(false, ...distractions, "feed-tab-2", "reposts");
  await shown(
    true,
    "feed-tab-1",
    "sort",
    "custom",
    "communities",
    "search",
    "inbox",
    "create",
    "account-create",
    "flex-nav-collapse-button",
    "repost",
    "share-label",
  );
  assert.equal(await run('document.querySelector("#repost").ariaLabel'), "Repost");
  const navStyle = (selector, property) =>
    run(`getComputedStyle(document.querySelector("${selector}")).${property}`);
  const homeBackground =
    'getComputedStyle(nav.shadowRoot.querySelector("#home-posts > a")).backgroundColor';
  assert.notEqual(await run(homeBackground), "rgb(40, 50, 55)");
  assert.equal(
    await navStyle("#flex-left-nav-container", "borderInlineEndColor"),
    "rgba(0, 0, 0, 0)",
  );
  assert.equal(await navStyle("summary .text-caption-1", "fontWeight"), "500");
  await shown(false, "nav-divider");
  await run('document.querySelector("summary").click()');
  await shown(false, "custom");
  await shown(true, "communities");
  await run('document.querySelector("summary").click()');
  await shown(true, "custom");
  await run('document.querySelector("flex-left-nav-container").setAttribute("expanded", "0")');
  await shown(true, "nav-divider", "custom", "communities");
  await run('document.querySelector("flex-left-nav-container").setAttribute("expanded", "1")');
  await resize(980);
  await shown(true, "nav-divider", "custom", "communities", "create");
  await shown(false, "start-community");
  assert.equal(await run(homeBackground), "rgb(40, 50, 55)");
  await resize(1920);
  const centered =
    'Math.abs(document.querySelector("main").getBoundingClientRect().x + 360 - innerWidth/2) < 1';
  assert.ok(await run(centered));
  await shown(true, "signup");
  await run('nav.removeAttribute("home"); document.getElementById("login-button").hidden=false');
  await links(true);
  await shown(true, "resources", "login-button");
  await shown(false, "signup");
  await run('nav.setAttribute("home",""); document.getElementById("login-button").hidden=true');
  await panel('browser.storage.local.set({"reddit.counts":false})');
  await until(
    () => run('getComputedStyle(document.getElementById("reposts")).opacity === "1"'),
    "Reposts shown",
  );
  await links(false);
  await shown(true, "reposts", "share-label");
  await panel('browser.storage.local.set({"reddit.enabled":false})');
  await until(() => run("!document.documentElement.dataset.ndReddit"), "Off");
  await links(true);
  await shown(true, ...distractions, "feed-tab-2", "nav-divider");
  assert.equal(await run(homeBackground), "rgb(40, 50, 55)");
  assert.equal(await navStyle("summary .text-caption-1", "fontWeight"), "600");
  assert.ok(
    await run('document.querySelector("#feed-tab-1 .bottom-border-selected").checkVisibility()'),
  );
  await panel('browser.storage.local.set({"reddit.enabled":true})');
  await until(() => run("!!document.documentElement.dataset.ndReddit"), "On");
  await links(false);
  await shown(false, ...distractions, "feed-tab-2");
  await shown(true, "reposts");
  await run('document.getElementById("feed-tab-2").textContent="Saved"');
  await shown(true, "feed-tab-2");
  assert.ok(
    await run('document.querySelector("#feed-tab-1 .bottom-border-selected").checkVisibility()'),
  );
  await run('tabs("For You", "Following")');
  await shown(true, "feed-tab-1", "feed-tab-2");
  assert.equal(await run("switches"), 0);
});

test("Subreddits center the header and feed while keeping community information accessible", {
  timeout: 30000,
}, async (t) => {
  // The initial Firefox window can keep keyboard focus in the address bar.
  const { send, tab, navigate, origin, panel } = await firefox(t, html, { site: "reddit" });
  const { context: page } = await send("browsingContext.create", { type: "tab" });
  const { run, shown, resize, key } = tab(page);
  await resize(1920);
  await navigate(page, `${origin}/r/garden/`);
  await run("community()");
  const expanded = (value) =>
    until(
      () => run(`document.getElementById("nd-reddit-community")?.ariaExpanded === "${value}"`),
      `Community information expanded: ${value}`,
    );
  await expanded(false);
  await shown(false, "subreddit-banner-img", "rules", "wiki", "members");
  await shown(
    true,
    "name",
    "subreddit-icon-img-desktop",
    "community-sort",
    "view",
    "post",
    "notifications",
    "join",
    "menu",
    "pins",
    "first",
  );
  assert.equal(
    await run('document.querySelector("#nd-reddit-community").getAttribute("aria-controls")'),
    "right-sidebar-container",
  );
  for (const width of [720, 600, 840]) {
    await panel(`browser.storage.local.set({"reddit.width":${width}})`);
    await until(
      () =>
        run(`[".subreddit-feed-masthead","main"].every(selector => {
      const {x,width}=document.querySelector(selector).getBoundingClientRect();
      return width === ${width} && Math.abs(x + width/2 - innerWidth/2) < 1;
    })`),
      `Centered at ${width}`,
    );
  }
  await run('document.querySelector("#nd-reddit-community").focus()');
  await key("\uE007");
  await expanded(true);
  await shown(true, "rules", "wiki", "members", "first");
  await shown(false, "sidebar-ad");
  await key(" ");
  await expanded(false);
  await run(`const skip = document.querySelector("reddit-skip-to-sidebar").shadowRoot;
    skip.querySelector("a:first-child").click()`);
  await expanded(false);
  await run('skip.querySelector("a:last-child").click()');
  await expanded(true);
  assert.equal(await run("document.activeElement.id"), "wiki");
  await run('document.getElementById("nd-reddit-community").click()');
  await expanded(false);
  await run('location.hash = "right-sidebar-container"');
  await expanded(true);
  await shown(true, "rules", "wiki");
  await run(
    'history.replaceState({}, "", "/r/garden/"); document.getElementById("nd-reddit-community").click()',
  );
  await resize(960);
  await expanded(false);
  assert.ok(await run("document.documentElement.scrollWidth <= innerWidth"));
  await resize(900);
  await until(() => run('!document.getElementById("nd-reddit-community")'), "Native narrow layout");
  await shown(true, "subreddit-banner-img", "community-sort");
  await resize(1920);
  await expanded(false);
  await panel('browser.storage.local.set({"reddit.width":0})');
  await until(() => run('!document.getElementById("nd-reddit-community")'), "Native width");
  await shown(true, "subreddit-banner-img", "rules");
  await run('document.getElementById("wiki").focus()');
  await panel('browser.storage.local.set({"reddit.width":720})');
  await expanded(true);
  assert.equal(await run("document.activeElement.id"), "wiki");
  await run('document.querySelector("shreddit-app").setAttribute("routename","post_page")');
  await shown(true, "subreddit-banner-img", "rules", "wiki");
  assert.ok(await run('!document.getElementById("nd-reddit-community")'));
});

test("Community highlights fold once, respect focus and keep pinned controls and titles", {
  timeout: 30000,
}, async (t) => {
  const { run, load, shown, resize, panel } = await reddit(t);
  await resize(1440);
  await load("/r/garden/new/");
  await run("community()");
  await shown(true, "interactive", "pinned");
  await run("defineHighlights()");
  await until(() => run('!document.getElementById("interactive").checkVisibility()'), "Folded");
  await shown(true, "pins", "first");
  await run(
    'document.querySelector("community-highlight-carousel").shadowRoot.querySelector("button").click()',
  );
  await shown(true, "interactive", "calendar", "headline", "pinned");
  await shown(false, "pin-counts");
  await panel('browser.storage.local.set({"reddit.counts":false})');
  await until(
    () => run('document.getElementById("pin-counts").checkVisibility()'),
    "Pinned scores",
  );
  await shown(true, "calendar", "headline");
  await panel('browser.storage.local.set({"reddit.enabled":false})');
  await until(() => run("!document.documentElement.dataset.ndReddit"), "Off");
  await shown(true, "subreddit-banner-img", "pin-counts", "calendar", "wiki");
  assert.ok(await run('!document.getElementById("nd-reddit-community")'));
  await panel('browser.storage.local.set({"reddit.enabled":true})');
  await until(() => run("!!document.documentElement.dataset.ndReddit"), "On");
  await shown(true, "calendar");
  await load("/r/garden/");
  await run('community(); defineHighlights(); document.getElementById("calendar").focus()');
  await shown(true, "calendar");
  assert.equal(await run("document.activeElement.id"), "calendar");
});

test("A post and its comments share one column without losing a draft or the community sidebar", {
  timeout: 30000,
}, async (t) => {
  const { run, load, shown, resize, panel } = await reddit(t);
  await resize(1920);
  await load("/r/garden/comments/test/sunrise/");
  await run(`document.querySelector("shreddit-app").setAttribute("routename", "post_page");
    document.querySelector("shreddit-feed").replaceWith(document.querySelector("#thread").content.cloneNode(true));
    const draft = document.getElementById("draft");
    draft.value = "Keep this reply"; draft.focus();
    const info = () => document.getElementById("nd-reddit-community");
    const rules = document.getElementById("rules");
    rules.ariaLabel = "Información de la comunidad"`);
  // An unrelated labelled sidebar is not enough to identify a community.
  await shown(true, "wiki", "rules", "post-menu");
  assert.ok(await run("!info()"));
  await run('rules.prepend(document.createElement("shreddit-subreddit-header"))');
  await until(() => run('info()?.ariaExpanded === "false"'), "Late community header");
  assert.equal(await run("info().textContent"), "Información de la comunidad");
  await shown(false, "right-sidebar-container", "rules");
  await shown(
    true,
    "back",
    "sub",
    "author",
    "post-menu",
    "title",
    "next",
    "sort",
    "search-comments",
    "more",
    "draft",
  );
  for (const width of [720, 600, 840]) {
    await panel(`browser.storage.local.set({"reddit.width":${width}})`);
    await until(
      () =>
        run(`["#gallery", "shreddit-comment-tree"].every(selector => {
      const box = document.querySelector(selector).getBoundingClientRect();
      return box.width === ${width} && Math.abs(box.x + box.width/2 - innerWidth/2) < 1;
    })`),
      `Post and comments at ${width}`,
    );
  }
  assert.ok(await run('document.activeElement === draft && draft.value === "Keep this reply"'));
  await resize(1480);
  assert.ok(
    await run(`document.querySelector("pdp-back-button").getBoundingClientRect().left >=
    document.querySelector("main").getBoundingClientRect().left`),
  );
  await resize(1920);
  await run("info().click()");
  await shown(true, "rules", "members", "wiki", "post-menu", "next");
  await shown(false, "related", "answers-suggested-queries-pdp", "inline-ad");
  await run("info().click()");
  await resize(900);
  await until(() => run("!info()"), "Narrow post");
  await resize(1920);
  await until(() => run("!!info()"), "Desktop post");
  await panel('browser.storage.local.set({"reddit.width":0})');
  await until(
    () => run('!info() && document.querySelector("main").offsetWidth === 732'),
    "Native thread",
  );
  await shown(true, "rules", "wiki");
  assert.equal(
    await run('getComputedStyle(document.querySelector("pdp-back-button")).position'),
    "absolute",
  );
  await panel('browser.storage.local.set({"reddit.width":720})');
  await until(() => run("!!info()"), "Custom width");
  await run(`history.pushState({}, "", "/r/garden/comments/test/comment/abc/?context=3");
    document.querySelector("shreddit-app").setAttribute("routename","comments_page")`);
  await shown(true, "nd-reddit-community", "search-comments", "more");
  await shown(false, "right-sidebar-container");
  await run('document.querySelector("shreddit-app").setAttribute("routename","search")');
  assert.ok(await run('!info() && draft.value === "Keep this reply"'));
  await shown(true, "rules", "wiki");
});

test("Reddit hides promotions and action counts without disturbing native controls", {
  timeout: 30000,
}, async (t) => {
  const { run, panel, openPopup, shown, resize } = await reddit(t);
  await resize(1440);
  await openPopup();
  await until(
    () =>
      panel('document.querySelector("#reddit[aria-current=page][aria-expanded=true]") !== null'),
    "Active Reddit panel",
  );
  const change = (key, value) => panel(chooseSetting(`reddit-${key}`, value));
  const toggle = () => panel('document.querySelector("#reddit-enabled").click()');
  const width = (value) =>
    until(
      () => run(`document.querySelector("main").offsetWidth === ${value}`),
      `Feed width ${value}`,
    );
  const hidden = [
    "promotion",
    "ad-divider",
    "inline-ad",
    "sidebar-ad",
    "popular",
    "related",
    "answers-suggested-queries-pdp",
  ];
  await shown(false, ...hidden);
  await shown(true, "first", "last", "divider", "search", "inbox", "sort", "draft", "more");
  await width(720);
  const counts = (id, value) =>
    until(
      () =>
        run(`[...document.getElementById("${id}").shadowRoot.querySelectorAll("faceplate-number")]
    .map(node=>getComputedStyle(node).opacity).join() === "${value},${value},1"`),
      `${id} counts`,
    );
  await counts("first", 0);
  await run(`defineRow("shreddit-comment-action-row");
    document.querySelector("shreddit-feed").insertAdjacentHTML("beforeend",'<article><shreddit-post id="late">New</shreddit-post></article>')`);
  await counts("reply", 0);
  await counts("late", 0);
  await run(`const root=document.querySelector("#first").shadowRoot;
    const vote=root.querySelector("[upvote]"); vote.focus(); vote.click()`);
  assert.ok(
    await run(`root.activeElement === vote && vote.ariaPressed === "true" && vote.textContent === "Upvote"
    && root.querySelector("[downvote]").checkVisibility() && root.querySelector("[data-action-bar-action=comments]").checkVisibility()`),
  );
  await run('const late = document.querySelector("#late").parentElement; late.remove()');
  await change("counts", false);
  await counts("first", 1);
  await counts("reply", 1);
  await run('document.querySelector("shreddit-feed").append(late)');
  await counts("late", 1);
  await shown(false, ...hidden);
  await change("counts", true);
  await counts("first", 0);
  assert.equal(await run("root.adoptedStyleSheets.length"), 1);
  assert.equal(await run("getComputedStyle(vote).minWidth"), "32px");
  for (const [preset, expected] of [
    [600, 600],
    [0, 732],
    [840, 840],
  ]) {
    await change("width", preset);
    await width(expected);
  }
  await panel('browser.storage.local.set({"instagram.width":470,"x.counts":false})');
  await width(840);
  await counts("late", 0);
  await resize(390);
  await width(390);
  assert.ok(await run("document.documentElement.scrollWidth <= innerWidth"));
  await resize(1440);
  await run(`document.querySelector("shreddit-app").setAttribute("routename","post_page");
    history.pushState({}, "", "/r/garden/comments/test/")`);
  await width(732);
  await shown(false, ...hidden);
  await shown(true, "rules", "wiki", "members");
  await counts("reply", 0);
  await toggle();
  await counts("first", 1);
  await counts("reply", 1);
  await shown(true, ...hidden);
  assert.ok(await panel('document.querySelector("#reddit-width").matches(":disabled")'));
  await toggle();
  await counts("first", 0);
  await shown(false, ...hidden);
  await run(`document.querySelector("shreddit-app").setAttribute("routename","subreddit");
    history.pushState({}, "", "/r/garden/")`);
  await width(828);
  await resize(1600);
  await width(840);
  await shown(true, "rules", "wiki", "members");
  await panel('browser.storage.local.set({"reddit.width":900,"reddit.counts":"show"})');
  await width(720);
  await counts("late", 0);
});
