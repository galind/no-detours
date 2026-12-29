import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { chooseSetting, firefox, until } from "./firefox.mjs";

const html = await readFile(new URL("youtube.html", import.meta.url), "utf8");

async function youtube(t, dark = false) {
  const {
    page: first,
    send,
    tab,
    panel,
    navigate,
    origin,
    openPopup,
  } = await firefox(t, html, {
    site: "youtube",
    dark,
  });
  // The initial about:blank context can leave keyboard focus in Firefox's address bar.
  const { context: page } = await send("browsingContext.create", { type: "tab" });
  await navigate(page, `${origin}/`);
  const { run: firstTab } = tab(first);
  const { run: yt, resize, shown, key } = tab(page);
  const load = async (path, { expectFilters = true } = {}) => {
    await navigate(page, origin + path);
    // A small fixture can finish loading before storage.local.get resolves.
    if (expectFilters) {
      await until(
        () => yt('document.documentElement.hasAttribute("data-nd-youtube")'),
        `YouTube settings applied on ${path}`,
      );
    }
  };
  await until(() => yt('!!document.querySelector("#nd-shortcuts")'), "Home mounted");
  return { yt, panel, load, resize, shown, key, openPopup, firstTab };
}

test("Home stays quiet through loading and delayed page swaps", { timeout: 30000 }, async (t) => {
  const { yt, shown, resize, panel } = await youtube(t);
  await resize(1440);
  const searchTop = () => yt('document.querySelector("#search").getBoundingClientRect().top');
  const settled = await searchTop();

  // Before the Home page mounts, YouTube shows a placeholder grid.
  await yt(`const home = document.querySelector('ytd-browse[page-subtype="home"]');
    home.hidden = true;
    document.body.insertAdjacentHTML("beforeend", '<div id="home-page-skeleton"><div id="guide-skeleton">Guide</div><div id="home-container-skeleton">Loading</div></div>')`);
  await shown(false, "home-container-skeleton");
  await shown(true, "guide-skeleton", "search");
  assert.equal(await searchTop(), settled);
  await yt('document.querySelector("#home-page-skeleton").remove(); home.hidden = false');
  await shown(true, "nd-shortcuts");

  // The URL can change several frames before YouTube replaces Home.
  await yt(`document.querySelector("#search").focus();
    document.dispatchEvent(new Event("yt-navigate-start"));
    history.pushState(null, "", "/results?search_query=demo");
    document.dispatchEvent(new Event("yt-page-data-updated"))`);
  assert.equal(await yt('!!document.querySelector("#nd-shortcuts")'), false);
  await shown(false, "feed");
  assert.equal(await yt("document.activeElement.id"), "search");
  assert.ok((await searchTop()) < settled);
  await yt("render()");
  await shown(true, "hit");

  // On return the Home DOM can become visible before the route event.
  await yt('document.querySelector("ytd-search").hidden = true; home.hidden = false');
  await shown(false, "feed");
  await yt('go("/")');
  await shown(true, "nd-shortcuts", "search");
  await panel('browser.storage.local.set({"youtube.enabled":false})');
  await until(
    () => yt('document.querySelector("#feed").checkVisibility()'),
    "Native Home restored",
  );
});

test("Search, Subscriptions and videos stay filtered between page swaps", {
  timeout: 30000,
}, async (t) => {
  const { yt, shown, resize } = await youtube(t);
  await resize(1440);
  const results = "/results?search_query=demo";
  const subs = "/feed/subscriptions";
  await yt(`go("${results}");
    const watch = document.querySelector("ytd-watch-flexy");
    const grid = document.querySelector("#contents");
    grid.append(document.querySelector("#ranked-shelf").content.cloneNode(true));
    grid.insertAdjacentHTML("beforeend", '<ytd-rich-item-renderer id="upload"><a href="/watch?v=one">Upload</a></ytd-rich-item-renderer>')`);

  const checkBrowse = async (path) => {
    if (path === results) {
      await shown(true, "hit", "filters");
      await shown(false, "sponsor", "reel", "extra");
    } else {
      await shown(true, "latest", "upload");
      await shown(false, "ranked", "sub-shorts");
    }
  };
  const checkWatch = async () => {
    await shown(true, "video", "next", "captions");
    await shown(false, "related", "wall", "card");
    assert.equal(await yt('document.querySelector("#secondary").offsetWidth'), 0);
  };
  const changeRoute = (path) =>
    yt(`history.pushState(null, "", "${path}");
      document.dispatchEvent(new Event("yt-page-data-updated"))`);
  for (const [from, to] of [
    [results, subs],
    [subs, results],
  ]) {
    // A previous page can stay visible while the destination is loading.
    await changeRoute(to);
    await checkBrowse(from);
    await yt("render()");
    await checkBrowse(to);

    // On entry the player can render before YouTube signals the new route.
    await yt(`document.dispatchEvent(new Event("yt-navigate-start"));
      history.pushState(null, "", "/watch?v=one");
      document.querySelector("ytd-page-manager > :not([hidden])").hidden = true;
      watch.hidden = false`);
    await checkWatch();
    await yt("render()");
    await checkWatch();

    // On exit the URL can change while the old player is still visible.
    await changeRoute(to);
    await checkWatch();
    await yt("render()");
    await checkBrowse(to);
  }
});

test("Signed-out Home, search, watch and Back", { timeout: 30000 }, async (t) => {
  const { yt, load, resize, shown, key } = await youtube(t);
  await t.test(
    "shortcut text and icon strokes track YouTube's theme independently of Firefox",
    async () => {
      const colors = async (expected) => {
        assert.equal(
          await yt(`Array.from(document.querySelectorAll("#nd-shortcuts a")).every(link =>
          getComputedStyle(link).color === "${expected}" &&
          getComputedStyle(link.querySelector("path")).stroke === "${expected}")`),
          true,
          expected,
        );
      };
      await yt(
        'document.body.style.color = "black"; document.documentElement.setAttribute("dark", "")',
      );
      await colors("rgb(241, 241, 241)");
      await yt('document.body.style.setProperty("--yt-spec-text-primary", "#ededed")');
      await colors("rgb(237, 237, 237)");
      await yt(
        'document.body.style.setProperty("--yt-sys-color-baseline--text-primary", "#f7f7f7")',
      );
      await colors("rgb(247, 247, 247)");
      await yt(
        'document.body.removeAttribute("style"); document.documentElement.removeAttribute("dark")',
      );
      await colors("rgb(15, 15, 15)");
    },
  );
  await t.test("native search, focus and shortcuts survive a resize", async () => {
    assert.equal(await yt("location.pathname"), "/");
    assert.equal(await yt("document.activeElement.tagName"), "BODY");
    assert.equal(
      await yt(
        'Array.from(document.querySelectorAll("#nd-shortcuts a"),a=>a.getAttribute("href")).join()',
      ),
      "/feed/subscriptions,/playlist?list=WL,/feed/playlists,/feed/history",
    );
    await shown(false, "feed", "mini", "shortcuts");
    for (const width of [1440, 1024, 840, 390]) {
      await resize(width);
      await shown(true, "search", "signin", "channel", "subs", "nd-shortcuts");
      assert.ok(await yt("document.documentElement.scrollWidth <= innerWidth"));
    }
    await yt('document.querySelector("#search").focus()');
    await key("\uE007");
    assert.equal(await yt("document.activeElement.id"), "search");
  });
  await t.test("search keeps matches, filters and playlists through recycled results", async () => {
    await shown(true, "filters", "creator", "collection", "hit");
    await shown(false, "sponsor", "reel", "extra", "grid");
    await yt(`document.querySelector("#grid a").href="/watch?v=three";
      document.querySelector("ytd-search").insertAdjacentHTML("beforeend",'<ytd-ad-slot-renderer id="late">Late</ytd-ad-slot-renderer>')`);
    await shown(true, "grid");
    await shown(false, "late");
    await yt('document.querySelector("#grid a").href="/shorts/another"');
    await shown(false, "grid");
    await yt('document.querySelector("#hit a").click()');
  });
  await t.test("watch leaves controls and focus alone, including late panels", async () => {
    await resize(1440);
    await shown(
      true,
      "video",
      "title",
      "description",
      "chapters",
      "captions",
      "next",
      "replay",
      "pip",
      "theater",
      "fullscreen",
      "nd-comments",
    );
    await shown(false, "comments", "related", "wall", "card");
    // Linux may reserve a scrollbar gutter inside the requested viewport.
    assert.equal(
      await yt('document.querySelector("#primary").offsetWidth'),
      await yt('document.querySelector("#columns").clientWidth'),
    );
    assert.equal(await yt('document.querySelector("#secondary").offsetWidth'), 0);
    await yt('document.querySelector("#chapters").focus()');
    await key("\uE004");
    assert.equal(await yt("document.activeElement.id"), "nd-comments");
    const action = () => yt('document.querySelector("#nd-comments").textContent');
    assert.equal(await action(), "Mostrar comentarios");
    assert.ok(await yt('document.querySelector("#nd-comments").offsetHeight >= 44'));
    await key("\uE007");
    assert.equal(await action(), "Ocultar comentarios");
    assert.equal(await yt("document.activeElement.id"), "nd-comments");
    // The watch page consumes Space on both edges for its playback shortcut.
    await yt(`window.playerKeys = [];
      for (const type of ["keydown","keyup"]) document.addEventListener(type, event => {
        if (event.key === " ") {
          event.preventDefault();
          window.playerKeys.push(type);
        }
      });`);
    await key(" ");
    assert.equal(await yt("window.playerKeys.length"), 0);
    await shown(false, "comments");
    assert.equal(await action(), "Mostrar comentarios");
    await yt('document.querySelector("#chapters").focus()');
    await key(" ");
    assert.equal(await yt("window.playerKeys.join()"), "keydown,keyup");
    await key("\uE004");
    await key("\uE007");
    await shown(true, "comments");
    await yt(`document.querySelector("#editor").focus();
      document.querySelector("#secondary-inner").insertAdjacentHTML("beforeend",'<ytd-watch-next-secondary-results-renderer id="more">More</ytd-watch-next-secondary-results-renderer>');
      document.querySelector("#transcript").setAttribute("visibility","ENGAGEMENT_PANEL_VISIBILITY_EXPANDED")`);
    await shown(false, "more");
    await shown(true, "transcript", "editor");
    assert.equal(await yt('document.querySelector("#secondary").offsetWidth'), 360);
    await yt(`document.querySelector("#transcript").remove();
      document.querySelector("#chat-container").insertAdjacentHTML("beforeend",'<ytd-live-chat-frame id="chat">Live</ytd-live-chat-frame>')`);
    await shown(true, "chat");
    assert.equal(await yt('document.querySelector("#secondary").offsetWidth'), 360);
    assert.equal(await yt("document.activeElement.id"), "editor");
    await yt('document.querySelector("#chat").remove()');
    for (const mode of ["theater", "fullscreen"]) {
      await yt(`document.querySelector("ytd-watch-flexy").setAttribute("${mode}","")`);
      assert.equal(await yt('document.querySelector("#secondary").offsetWidth'), 360);
      await yt(`document.querySelector("ytd-watch-flexy").removeAttribute("${mode}")`);
    }
    await yt('document.querySelector("ytd-watch-flexy").removeAttribute("is-two-columns_")');
    await resize(390);
    await shown(true, "video", "comments", "next");
    assert.ok(await yt("document.documentElement.scrollWidth <= innerWidth"));
  });
  await t.test("history restores search then Home exactly once", async () => {
    await yt("history.back()");
    await until(
      () =>
        yt('location.pathname==="/results" && document.querySelector("#hit").checkVisibility()'),
      "Search",
    );
    await shown(false, "sponsor", "grid");
    await yt("history.back()");
    await until(
      () => yt('location.pathname==="/" && document.querySelectorAll("#nd-shortcuts").length===1'),
      "Home",
    );
    await shown(false, "feed");
  });
  await t.test("direct and empty destinations never redirect", async () => {
    for (const [path, id] of [
      ["/feed/subscriptions", "empty"],
      ["/@example", "uploads"],
      ["/shorts/example", "direct"],
      ["/watch?v=one&lc=demo", "editor"],
      ["/live/demo", "video"],
    ]) {
      await load(path);
      assert.equal(await yt("location.pathname + location.search"), path);
      await shown(true, id);
      if (id === "empty") {
        await shown(true, "subscriptions", "signin");
        await shown(false, "sub-shorts");
      }
    }
    await load("/embed/demo", { expectFilters: false });
    assert.equal(await yt("document.documentElement.dataset.ndYoutube"), undefined);
    await shown(true, "mini");
  });
});

async function subscriptions(t, dark = false) {
  const browser = await youtube(t, dark);
  const { yt } = browser;
  await yt(`go("/feed/subscriptions");
    document.querySelector("#empty").hidden = true;
    const list = document.querySelector("#contents");
    const ranked = document.querySelector("#ranked-shelf").content.firstElementChild.cloneNode(true);
    const uploads = Array.from({length: 21}, (_, i) => {
      const card = document.createElement("ytd-rich-item-renderer");
      const link = document.createElement("a");
      link.href = "/watch?v=" + (i + 1);
      link.textContent = "Most relevant " + (i + 1);
      card.append(link);
      return card;
    })`);
  const rows = () =>
    yt(
      "Object.values(Object.groupBy(uploads, card => card.offsetTop)).map(row => row.length).join()",
    );
  return { ...browser, rows };
}

test("Mixed Shorts shelves keep regular results and keyboard order", async (t) => {
  const { yt, shown, key, panel } = await youtube(t);
  await yt(`go("/results?search_query=demo");
    const grid=document.querySelector("#grid");
    grid.firstElementChild.id="short";
    grid.insertAdjacentHTML("beforeend",
      '<a id="full" href="/watch?v=regular">Full video</a>'+
      '<yt-lockup-view-model id="short-card"><a href="/shorts/one">Short</a></yt-lockup-view-model>'+
      '<ytd-rich-item-renderer id="nested-short"><div><a href="/shorts/clip">Clip</a></div></ytd-rich-item-renderer>'+
      '<a id="set" href="/playlist?list=demo">Playlist</a>');
    const fullLink=document.querySelector("#full");
    const section=document.createElement("ytd-rich-section-renderer");
    document.querySelector("#contents").append(section);
    section.insertAdjacentHTML("afterend",'<ytd-rich-item-renderer><a href="/watch?v=upload">Upload</a></ytd-rich-item-renderer>')`);
  for (const route of ["search", "subscriptions", "history"]) {
    if (route === "subscriptions") await yt('go("/feed/subscriptions");section.append(grid)');
    if (route === "history")
      await yt('grid.closest("ytd-browse").setAttribute("page-subtype","history")');
    await shown(true, "grid", "full", "set");
    await shown(false, "short", "short-card", "nested-short");
    await yt("fullLink.focus()");
    await key("\uE004");
    assert.equal(await yt("document.activeElement.id"), "set");
    await yt("document.activeElement.blur();fullLink.remove()");
    await shown(true, "set");
    await yt('document.querySelector("#short-card").before(fullLink)');
  }
  await panel('browser.storage.local.set({"youtube.enabled":false})');
  await until(() => yt("!document.documentElement.dataset.ndYoutube"), "Disabled");
  await shown(true, "short", "short-card", "nested-short", "full", "set");
});

test("Subscriptions fills the first row across a ranked shelf after four uploads", {
  timeout: 30000,
}, async (t) => {
  const { yt, shown, resize, key, panel, rows } = await subscriptions(t, true);
  await resize(2560);
  await yt(`list.style.marginInlineStart = "72px";
    list.append(...uploads);
    uploads[3].firstChild.focus()`);
  // Compare every original upload's position with the uninterrupted grid.
  const positions = () =>
    yt("JSON.stringify(uploads.map(card => [card.offsetLeft, card.offsetTop]))");
  const uninterrupted = await positions();
  await yt("uploads[3].after(ranked)");
  const checkGrid = async () => {
    assert.equal(await rows(), "7,7,7");
    assert.equal(await positions(), uninterrupted);
    await shown(false, "ranked", "ranked-title", "show-more-button");
    await shown(true, "latest", "all");
  };
  await checkGrid();
  assert.ok(await yt("document.activeElement === uploads[3].firstChild"));
  await key("\uE004");
  assert.ok(await yt("document.activeElement === uploads[4].firstChild"));
  await yt('go("/watch?v=5")');
  await shown(true, "video");
  await yt("history.back()");
  await until(() => yt("list.checkVisibility()"), "Back to Subscriptions");
  await checkGrid();
  await panel('browser.storage.local.set({"youtube.enabled":false})');
  await until(() => yt("!document.documentElement.dataset.ndYoutube"), "Disabled");
  await shown(true, "ranked", "ranked-title", "show-more-button");
  await panel('browser.storage.local.set({"youtube.enabled":true})');
  await until(() => yt("!!document.documentElement.dataset.ndYoutube"), "Enabled");
  await checkGrid();
});

test("Subscriptions fills the row across a Shorts shelf with a View all link", {
  timeout: 30000,
}, async (t) => {
  const { yt, shown, resize, key, panel, rows } = await subscriptions(t, true);
  await resize(2560);
  await yt(`document.documentElement.lang = "en";
    list.style.marginInlineStart = "72px";
    list.append(...uploads);
    uploads[7].after(document.querySelector("#shorts-shelf").content.cloneNode(true));
    const viewAll = document.querySelector("#view-shorts")`);
  assert.equal(await rows(), "7,7,7");
  await shown(false, "shorts-section", "view-shorts", "clip", "more-shorts");
  await shown(true, "latest", "all");
  await yt("uploads[7].firstChild.focus()");
  await key("\uE004");
  assert.ok(await yt("document.activeElement === uploads[8].firstChild"));

  // The same header can lead to something other than Shorts.
  await yt('viewAll.href = "/feed/subscriptions"');
  await shown(true, "shorts-section", "view-shorts", "more-shorts");
  await shown(false, "clip");
  await yt('viewAll.focus(); viewAll.href = "/feed/subscriptions/shorts?feature=feed"');
  assert.ok(await yt("document.activeElement === viewAll"));
  await yt("viewAll.blur()");
  assert.equal(await rows(), "7,7,7");
  await panel('browser.storage.local.set({"youtube.enabled":false})');
  await until(() => yt("!document.documentElement.dataset.ndYoutube"), "Disabled");
  await shown(true, "shorts-section", "view-shorts", "clip", "more-shorts");
});

test("Subscriptions keeps unfamiliar shelves and waits for a regular upload", {
  timeout: 30000,
}, async (t) => {
  const { yt, shown } = await subscriptions(t);
  await yt(`const card = uploads[0];
    card.hidden = true;
    list.append(ranked, card, document.querySelector("#other-shelves").content.cloneNode(true))`);
  await shown(true, "ranked");
  await yt("card.hidden = false");
  await shown(false, "ranked");
  await shown(true, "events", "collection-shelf", "more");
  // A single action is insufficient. Wait for the paired expansion controls.
  await yt(`document.querySelector("#more-actions").insertAdjacentHTML("beforeend",
    '<div hidden><button-view-model><button>Mostrar menos</button></button-view-model></div>')`);
  await shown(false, "more");
  await yt('document.querySelector("#more").append(document.querySelector("#all"))');
  await shown(true, "more", "all");
  await yt("card.remove()");
  await shown(true, "ranked");
});

test("Subscriptions keeps uploads in order without gaps from hidden shelves", {
  timeout: 30000,
}, async (t) => {
  const { yt, shown, panel, resize, rows } = await subscriptions(t);
  await yt("list.append(ranked)");
  // Keep the only available videos until YouTube mounts the regular grid.
  await shown(true, "latest", "all", "ranked", "show-more-button");
  await yt(`document.querySelector("#show-more-button").focus();
    list.append(...uploads.slice(0, 4))`);
  await shown(true, "ranked");
  assert.equal(await yt("document.activeElement.id"), "show-more-button");
  await yt("uploads[3].firstChild.focus()");
  await shown(false, "ranked", "show-more-button");
  await yt("list.append(ranked)");
  await shown(false, "ranked");
  await yt(`list.append(...uploads.slice(4));
    list.lastElementChild.firstChild.id = "last";
    document.querySelector("#last").focus()`);
  await shown(true, "latest", "all", "last");
  // A full-width shelf after eight uploads used to split a seven-column
  // layout into rows of 7, 1, 7 and 6 even though its contents were hidden.
  await yt(`const section = document.createElement("ytd-rich-section-renderer");
    section.id = "mid-feed";
    uploads[7].after(section);
    section.append(document.querySelector("#sub-shorts"))`);
  for (const [width, count] of [
    [740, 2],
    [1024, 3],
    [1200, 4],
    [1470, 5],
    [1760, 6],
    [2280, 7],
    [2600, 8],
  ]) {
    await resize(width);
    const expected = Array(Math.floor(21 / count)).fill(count);
    if (21 % count) expected.push(21 % count);
    assert.equal(await rows(), expected.join(), `Grid at ${width}px`);
    assert.equal(await yt("document.activeElement.id"), "last");
    assert.ok(await yt("document.documentElement.scrollWidth <= innerWidth"));
  }
  await yt('list.style.marginInlineStart="320px"');
  await shown(false, "sub-shorts", "mid-feed");
  assert.equal(await rows(), "7,7,7");
  await yt(
    `section.innerHTML = '<grid-shelf-view-model><a href="/shorts/example">Clip</a></grid-shelf-view-model>'`,
  );
  assert.equal(await rows(), "7,7,7");
  await yt(
    `section.insertAdjacentHTML("beforeend", '<a id="regular" href="/watch?v=regular">Upload</a>')`,
  );
  await shown(true, "mid-feed", "regular");
  await yt('section.replaceChildren(document.createElement("ytd-reel-shelf-renderer"))');
  assert.equal(await rows(), "7,7,7");
  assert.equal(await yt("document.activeElement.id"), "last");
  await yt("uploads[0].before(ranked)");
  await shown(false, "ranked");
  await yt('list.closest("ytd-browse").setAttribute("page-subtype", "channel")');
  await shown(true, "ranked", "last", "mid-feed");
  assert.equal(await rows(), "3,3,2,3,3,3,3,1");
  await yt('list.closest("ytd-browse").setAttribute("page-subtype", "subscriptions")');
  await shown(false, "ranked");
  await panel('browser.storage.local.set({"youtube.enabled":false})');
  await until(() => yt("!document.documentElement.dataset.ndYoutube"), "Disabled");
  await shown(true, "ranked", "last", "all", "mid-feed");
  assert.equal(await rows(), "3,3,2,3,3,3,3,1");
});

test("Home shortcuts survive a new manager, Back and site switches", {
  timeout: 30000,
}, async (t) => {
  const { yt, panel, shown } = await youtube(t);
  const restored = async () => {
    await until(
      () => yt('document.querySelectorAll("#nd-shortcuts").length === 1'),
      "Exactly one shortcut bar",
    );
    await shown(true, "nd-shortcuts");
    await shown(false, "feed");
  };
  await yt(`const manager = document.querySelector("ytd-page-manager");
    const replacement = manager.cloneNode(true);
    replacement.querySelector("#nd-shortcuts").remove();
    manager.replaceWith(replacement)`);
  await restored();
  await yt(`const copy = replacement.cloneNode(true); replacement.replaceWith(copy)`);
  await restored();
  await yt('go("/watch?v=one"); history.back()');
  await restored();
  await yt("copy.remove()");
  await panel('browser.storage.local.set({"youtube.enabled":false})');
  await until(() => yt("!document.documentElement.dataset.ndYoutube"), "Disabled");
  await yt('const container = document.body.appendChild(document.createElement("div"))');
  await panel('browser.storage.local.set({"youtube.enabled":true})');
  await until(() => yt('document.documentElement.dataset.ndYoutube === "home"'), "Enabled");
  await yt("container.append(copy)");
  await restored();
  await yt("copy.remove()");
  await yt("container.append(copy)");
  await restored();
});

test("Comments wait for focus to leave the thread before folding", {
  timeout: 30000,
}, async (t) => {
  const { yt, shown, panel } = await youtube(t);
  await yt(`go("/watch?v=one");
    const section = document.querySelector("#comments");
    const editor = document.querySelector("#editor");
    const other = section.appendChild(document.createElement("button"));
    const toggle = () => document.querySelector("#nd-comments");
    toggle().click();
    editor.value = "Draft"; editor.focus()`);
  await panel('browser.storage.local.set({"youtube.foldComments":false})');
  await until(() => yt("!toggle()"), "Comments open");
  await panel('browser.storage.local.set({"youtube.foldComments":true,"youtube.counts":false})');
  await until(
    () => yt('!document.documentElement.hasAttribute("data-nd-youtube-counts")'),
    "Fold requested",
  );
  assert.ok(await yt("document.activeElement === editor && !toggle()"));
  await yt("other.focus()");
  assert.ok(await yt("document.activeElement === other && !toggle()"));
  await yt('document.querySelector("#chapters").focus()');
  await shown(true, "nd-comments");
  await shown(false, "editor");
  assert.equal(await yt("document.activeElement.id"), "chapters");
  await yt("toggle().click(); editor.focus(); render(); editor.blur()");
  assert.ok(
    await yt(
      'section.contains(editor) && editor.value === "Draft" && toggle().ariaExpanded === "true"',
    ),
  );
  await yt("editor.focus()");
  await panel('browser.storage.local.set({"youtube.enabled":false})');
  await until(() => yt("!toggle()"), "Disabled");
  await yt("editor.blur()");
  assert.ok(await yt("!toggle()"));
  await panel('browser.storage.local.set({"youtube.enabled":true})');
  await until(() => yt('document.querySelectorAll("#nd-comments").length === 1'), "One disclosure");
  await yt('toggle().click(); go("/"); history.back()');
  await until(
    () => yt('document.querySelectorAll("#nd-comments").length === 1'),
    "Back to comments",
  );
  await yt("toggle().click()");
  await shown(true, "editor");
  assert.ok(await yt('section.contains(editor) && editor.value === "Draft"'));
});

test("A background editor keeps its draft even without a focusout event", {
  timeout: 30000,
}, async (t) => {
  const { firstTab, panel } = await youtube(t);
  await firstTab(`go("/watch?v=background");
    const editor = document.querySelector("#editor");
    const toggle = () => document.querySelector("#nd-comments");
    toggle().remove();
    editor.value = "Draft"; editor.focus()`);
  assert.ok(await firstTab("!document.hasFocus() && document.activeElement === editor"));
  assert.ok(await firstTab('editor.checkVisibility() && toggle().ariaExpanded === "true"'));
  await panel('browser.storage.local.set({"youtube.foldComments":false})');
  await until(() => firstTab("!toggle()"), "Comments open");
  await panel('browser.storage.local.set({"youtube.foldComments":true})');
  await until(() => firstTab('toggle()?.ariaExpanded === "true"'), "Thread still open");
  assert.ok(await firstTab("document.activeElement === editor && editor.checkVisibility()"));
  await firstTab("editor.blur()");
  assert.ok(await firstTab('editor.value === "Draft" && toggle().checkVisibility()'));
});

test("Lazy mounts and recycled controls follow the current route", {
  timeout: 30000,
}, async (t) => {
  const { yt, shown } = await youtube(t);
  await yt(`const home=document.querySelector('[page-subtype="home"]');
    home.replaceChildren(document.querySelector("#feed"))`);
  await shown(true, "nd-shortcuts");
  await shown(false, "feed");
  await yt(`document.querySelector("#comments").remove(); go("/watch?v=first")`);
  assert.equal(await yt('!!document.querySelector("#nd-comments")'), false);
  await yt(
    `document.querySelector("#below").insertAdjacentHTML("beforeend",'<ytd-comments id="comments">Thread</ytd-comments>')`,
  );
  await shown(false, "comments");
  await yt('document.querySelector("#nd-comments").click();render()');
  await shown(true, "comments");
  await yt('go("/watch?v=second")');
  await shown(false, "comments");
  await yt(`const below = document.querySelector("#below");
    const replacement = below.cloneNode(true);
    replacement.querySelector("#nd-comments").remove();
    below.replaceWith(replacement)`);
  await shown(true, "nd-comments");
  await shown(false, "comments");
  for (const [language, show, hide] of [
    ["ca", "Mostra els comentaris", "Amaga els comentaris"],
    ["en", "Show comments", "Hide comments"],
  ]) {
    await yt(`document.documentElement.lang="${language}";go("/watch?v=${language}")`);
    assert.equal(await yt('document.querySelector("#nd-comments").textContent'), show);
    await yt('document.querySelector("#nd-comments").click()');
    assert.equal(await yt('document.querySelector("#nd-comments").textContent'), hide);
  }
  await yt('go("/watch?v=second&lc=example")');
  await shown(true, "comments");
  await yt(
    'go("/"); document.querySelector("#feed").parentElement.setAttribute("page-subtype","channel")',
  );
  await shown(true, "feed");
  assert.equal(await yt('!!document.querySelector("#nd-shortcuts")'), false);
  await yt('document.querySelector("#feed").parentElement.setAttribute("page-subtype","home")');
  await shown(false, "feed");
});

// Three silent frames recorded from a 32 × 18 canvas in Firefox (VP8).
// Let the browser set video.ended and dispatch the trusted event on each play.
async function playback(t) {
  const browser = await youtube(t);
  const { yt, load } = browser;
  await load("/watch?v=one");
  const clip = await readFile(new URL("blank.webm", import.meta.url), "base64");
  await yt(`const player = document.querySelector("#movie_player");
    const video = document.querySelector("#video");
    const cancel = document.querySelector("#cancel");
    const overlay = cancel.parentElement;
    async function finish(media = video) {
      media.muted = true;
      if (!media.src) media.src = "data:video/webm;base64,${clip}";
      const ended = new Promise(resolve => media.addEventListener("ended", () => resolve(), { once: true }));
      await media.play();
      await ended;
      if (!media.ended || !media.videoWidth) throw new Error("Expected a decoded video to end");
    }`);
  return { ...browser, count: () => yt("Number(cancel.dataset.clicks ?? 0)") };
}

test("Only the active video can arm or replace a pending Cancel", { timeout: 30000 }, async (t) => {
  const { yt, count } = await playback(t);
  await yt(`overlay.hidden = false;
    video.dispatchEvent(new Event("ended"));
    const extra = video.cloneNode();
    extra.id = "extra-video";
    extra.hidden = true;
    player.prepend(extra);
    finish(extra)`);
  assert.equal(await count(), 0);
  await yt("extra.hidden = false; finish(extra)");
  assert.equal(await count(), 0);
  await yt('extra.className = ""; finish(extra)');
  assert.equal(await count(), 0);
  await yt("overlay.hidden = true; finish()");
  await yt("extra.hidden = true; extra.className = video.className; finish(extra)");
  await yt("extra.remove(); overlay.hidden = false");
  assert.equal(await count(), 1);
  await yt('video.dispatchEvent(new Event("ended")); overlay.hidden = false');
  assert.equal(await count(), 1);
  await yt("overlay.hidden = true; finish()");
  await yt("video.hidden = true; overlay.hidden = false");
  assert.equal(await count(), 1);
  await yt("video.hidden = false; overlay.hidden = true; finish()");
  await yt("video.currentTime = 0; overlay.hidden = false");
  assert.equal(await count(), 1);
});

test("Cancel needs a usable area even after a real media end", { timeout: 30000 }, async (t) => {
  const { yt, count } = await playback(t);
  await yt(`const stale = cancel.cloneNode(true);
    stale.id = "stale";
    stale.hidden = true;
    cancel.before(stale);
    cancel.style.cssText = "width:0;height:0;padding:0;border:0;overflow:hidden";
    overlay.hidden = false;
    finish()`);
  assert.equal(await count(), 0);
  for (const style of ["transform: scale(0)", "pointer-events:none", "opacity:0"]) {
    await yt(`cancel.style.cssText = "${style}"`);
    assert.equal(await count(), 0);
  }
  await yt('cancel.disabled = true; cancel.removeAttribute("style")');
  assert.equal(await count(), 0);
  await yt("cancel.disabled = false");
  assert.equal(await yt("stale.dataset.clicks"), undefined);
  assert.equal(await count(), 1);
});

test("A pending countdown belongs to the video that ended", { timeout: 30000 }, async (t) => {
  const { yt, count } = await playback(t);
  for (const change of [
    'history.replaceState(null, "", "/watch?v=two")',
    'document.querySelector("ytd-watch-flexy").setAttribute("video-id", "two")',
    'video.dispatchEvent(new Event("emptied"))',
    'video.dispatchEvent(new Event("play"))',
    'player.classList.add("ad-interrupting")',
    'player.id = "old-player"',
    'document.querySelector("#playlist").hidden = false',
    "video.replaceWith(video.cloneNode())",
  ]) {
    await yt(`go("/watch?v=one"); overlay.hidden = true;
      document.querySelector("ytd-watch-flexy").setAttribute("video-id", "one");
      player.id = "movie_player"; player.classList.remove("ad-interrupting"); finish()`);
    await yt(`${change}; overlay.hidden = false`);
    assert.equal(await yt("overlay.hidden"), false, change);
    assert.equal(await count(), 0, change);
  }
});

test("Autoplay cancels a visible suggestion only", { timeout: 30000 }, async (t) => {
  const { yt, count, shown, panel, openPopup } = await playback(t);
  await yt('document.querySelector("#next").focus(); finish()');
  assert.equal(await count(), 0);
  await yt("overlay.hidden = false");
  await until(async () => (await count()) === 1, "Countdown cancelled once");
  assert.equal(await yt("document.activeElement.id"), "next");
  assert.equal(await yt('document.querySelector("#autoplay").dataset.clicks'), undefined);
  await yt("overlay.hidden = false; finish()");
  assert.equal(await count(), 2);
  await yt('go("/watch?v=two&list=chosen"); overlay.hidden = false; finish()');
  await shown(true, "playlist", "play-now");
  assert.equal(await count(), 2);
  await yt('go("/watch?v=three");document.querySelector("#playlist").hidden=false; finish()');
  assert.equal(await count(), 2);
  await yt(`document.querySelector("#playlist").hidden=true;
    document.querySelector("#secondary-inner").insertAdjacentHTML("beforeend",'<ytd-queue-renderer id="queue">Queue</ytd-queue-renderer>'); finish()`);
  await shown(true, "queue", "play-now");
  assert.equal(await count(), 2);
  await yt(`document.querySelector("#queue").remove();
    player.classList.add("ad-showing"); finish()`);
  await shown(true, "wall", "card", "cancel");
  assert.equal(await count(), 2);
  for (const id of ["next", "play-now", "replay"]) {
    assert.equal(
      await yt(
        `document.getElementById("${id}").click();document.getElementById("${id}").dataset.clicks`,
      ),
      "1",
    );
  }
  await yt('player.classList.remove("ad-showing"); overlay.hidden = true; finish()');
  await openPopup();
  await until(
    () => panel('document.querySelector("#youtube")?.ariaExpanded==="true"'),
    "YouTube detected",
  );
  await panel('document.querySelector("#youtube-enabled").click()');
  await until(() => yt("!document.documentElement.dataset.ndYoutube"), "Disabled");
  await yt("overlay.hidden = false; finish()");
  assert.equal(await count(), 2);
});

test("Off and deletion reach both tabs and the popup without another read", {
  timeout: 30000,
}, async (t) => {
  const { yt, firstTab, panel } = await youtube(t);
  await panel(`const local = browser.storage.local;
    const get = local.get.bind(local);
    const toggle = document.querySelector("#youtube-enabled");
    const summary = document.querySelector("#youtube-summary");
    const fields = document.querySelector("#youtube-panel fieldset");
    local.set({"youtube.foldComments":false, "instagram.counts":false})`);
  await until(
    () => panel('document.querySelector("#youtube-foldComments").value === "false"'),
    "Saved option",
  );
  await panel(`local.get = async () => { throw new Error("Read failed") };
    toggle.click()`);
  const checkTabs = async (enabled) => {
    for (const run of [firstTab, yt]) {
      await until(
        () => run(`!!document.querySelector("#nd-shortcuts") === ${enabled}`),
        "Home shortcuts",
      );
      assert.equal(await run('document.querySelector("#feed").checkVisibility()'), !enabled);
    }
  };
  await checkTabs(false);
  assert.ok(await panel('get("youtube.enabled").then(s => s["youtube.enabled"] === false)'));
  assert.ok(
    await panel('!toggle.checked && fields.disabled && summary.textContent.startsWith("Off")'),
  );
  await panel('local.remove(["youtube.enabled", "youtube.foldComments"])');
  await checkTabs(true);
  assert.ok(
    await panel('toggle.checked && !fields.disabled && !summary.textContent.startsWith("Off")'),
  );
  assert.equal(await panel('document.querySelector("#youtube-foldComments").value'), "true");
  assert.equal(await panel('document.querySelector("#instagram-counts").value'), "false");
});

test("Independent popup switches, persistence and dark appearance", {
  timeout: 30000,
}, async (t) => {
  const { yt, load, panel, shown, openPopup, firstTab } = await youtube(t, true);
  const select = (id) => panel(`document.getElementById("${id}").click()`);
  const active = () =>
    until(
      () => panel('document.querySelector("#youtube")?.ariaExpanded==="true"'),
      "Active YouTube tab",
    );
  assert.equal(await yt('matchMedia("(prefers-color-scheme: dark)").matches'), true);
  await panel(
    'browser.storage.local.set({"x.enabled":false,"x.wide":false,"x.counts":false,"x.navigation":true})',
  );
  await openPopup();
  await active();
  const current = () => panel('document.querySelector("[aria-current=page]")?.id');
  assert.equal(await current(), "youtube");
  await select("info");
  assert.equal(await panel('document.getElementById("youtube-info").checkVisibility()'), true);
  await select("back");
  assert.equal(await panel("document.activeElement.id"), "info");
  await select("x");
  assert.equal(await current(), "youtube");
  assert.equal(await panel('document.querySelector("#x-enabled").checked'), false);
  assert.equal(await panel('document.querySelector("#youtube-enabled").checked'), true);
  assert.equal(await panel('document.querySelector("#x-panel fieldset").checkVisibility()'), true);
  assert.equal(
    await panel('document.querySelector("#youtube-foldComments").checkVisibility()'),
    true,
  );
  await load("/watch?v=one");
  await shown(false, "editor");
  await yt(
    'document.documentElement.setAttribute("dark", ""); document.body.style.color = "black"',
  );
  assert.equal(
    await yt('getComputedStyle(document.querySelector("#nd-comments")).color'),
    "rgb(241, 241, 241)",
  );
  await panel(chooseSetting("youtube-foldComments", false));
  await until(() => yt('document.querySelector("#editor").checkVisibility()'), "Comments open");
  await shown(false, "related");
  await select("youtube-enabled");
  await until(() => yt("!document.documentElement.dataset.ndYoutube"), "Site disabled");
  await shown(true, "related", "wall", "editor", "shortcuts");
  await until(
    () => firstTab('document.querySelector("#feed").checkVisibility()'),
    "Other tab disabled",
  );
  await load("/", { expectFilters: false });
  await openPopup();
  await active();
  await shown(true, "feed");
  assert.equal(await panel('document.querySelector("#youtube-enabled").checked'), false);
  assert.equal(await panel('document.querySelector("#youtube-foldComments").value'), "false");
  await select("youtube-enabled");
  await until(() => yt('!!document.querySelector("#nd-shortcuts")'), "Home restored");
  await select("youtube-enabled");
  await until(() => yt('!document.querySelector("#nd-shortcuts")'), "Shortcuts removed");
  await shown(true, "feed");
  const stored = JSON.parse(await panel("browser.storage.local.get().then(JSON.stringify)"));
  assert.deepEqual(stored, {
    "x.enabled": false,
    "x.wide": false,
    "x.counts": false,
    "x.navigation": true,
    "youtube.foldComments": false,
    "youtube.enabled": false,
  });
});

test("YouTube hides only action counts and preserves an open thread and active editor", {
  timeout: 30000,
}, async (t) => {
  const { yt, load, openPopup, panel, shown } = await youtube(t);
  await load("/watch?v=one");
  await openPopup();
  await until(
    () => panel('document.querySelector("#youtube")?.ariaExpanded === "true"'),
    "YouTube selected",
  );
  await yt(`document.querySelector("#nd-comments").click();
    document.querySelector("#title").insertAdjacentHTML("afterend", \`
      <ytd-watch-metadata>
        <like-button-view-model>
          <button id="like" aria-label="Like with 123 others" aria-pressed="false">
            <div aria-hidden="true" id="icon"></div><div id="likes">123</div>
          </button>
        </like-button-view-model>
        <button id="share"><div aria-hidden="true"></div><div id="label">Share</div></button>
        <span id="views">456 views</span>
      </ytd-watch-metadata>\`);
    document.querySelector("#comments").insertAdjacentHTML("beforeend", \`
      <ytd-comment-engagement-bar>
        <button id="vote">Like</button><span id="vote-count-middle">42</span>
      </ytd-comment-engagement-bar>\`);
    const editor = document.querySelector("#editor");
    editor.value = "Draft"; editor.focus()`);
  await shown(false, "likes", "vote-count-middle", "related");
  await yt(`document.querySelector("#icon").innerHTML = "<svg></svg>";
    document.querySelector("#like").ariaPressed = "true";
    document.querySelector("#likes").textContent = "124"`);
  await shown(true, "icon", "like", "vote", "label", "share", "views", "editor");
  await shown(false, "likes");
  const counts = (hide) => panel(chooseSetting("youtube-counts", hide));
  await counts(false);
  await until(() => yt('document.querySelector("#likes").checkVisibility()'), "Show video likes");
  await shown(true, "vote-count-middle", "editor");
  await shown(false, "related");
  await counts(true);
  await until(() => yt('!document.querySelector("#likes").checkVisibility()'), "Hide video likes");
  assert.ok(await yt('document.activeElement === editor && editor.value === "Draft"'));
  assert.ok(await yt('document.querySelector("#nd-comments").ariaExpanded === "true"'));
  assert.equal(await yt('document.querySelector("#like").ariaLabel'), "Like with 123 others");
  assert.equal(await yt('document.querySelector("#like").ariaPressed'), "true");
  await panel('document.querySelector("#youtube-enabled").click()');
  await until(
    () => yt('!document.documentElement.hasAttribute("data-nd-youtube-counts")'),
    "Disabled",
  );
  await shown(true, "likes", "vote-count-middle", "editor", "related");
});
