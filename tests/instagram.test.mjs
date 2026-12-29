import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { chooseSetting, firefox, until } from "./firefox.mjs";

const html = await readFile(new URL("instagram.html", import.meta.url), "utf8");

async function instagram(t) {
  const browser = await firefox(t, html, { site: "instagram" });
  const { page, openPopup: reloadPopup, tab, panel, navigate, origin } = browser;
  const { run: ig, shown, resize } = tab(page);
  const openPopup = async (site = "instagram") => {
    await reloadPopup();
    await until(
      () =>
        panel(`document.querySelector("#settings")?.ariaBusy === "false" &&
        (document.querySelector('.site button[aria-expanded=true]')?.id ?? "") === "${site}"`),
      site ? "Active Instagram tab" : "No active site",
    );
  };
  const ready = () =>
    until(
      () =>
        ig('document.readyState === "complete" && !!document.documentElement.dataset.ndInstagram'),
      "Instagram initialized",
    );
  const following = () =>
    until(
      () =>
        ig(
          'document.readyState === "complete" && document.documentElement?.dataset.ndInstagram === "home" && location.search === "?variant=following"',
        ),
      "Instagram Following loaded",
    );
  const load = async (path) => {
    await navigate(page, origin + path);
    await ready();
  };
  await ready();
  return { ...browser, ig, openPopup, load, shown, following, resize };
}

test("Instagram opens Following on signed-in Home and preserves Back", {
  timeout: 30000,
}, async (t) => {
  const { ig, shown, following, load, page, press } = await instagram(t);
  await shown(true, "login");
  assert.equal(await ig("location.search"), "");
  await ig("signIn()");
  await following();
  await shown(
    true,
    "home",
    "messages",
    "first",
    "last",
    "comment",
    "like",
    "search",
    "profile",
    "create",
    "mobile-search",
    "clip",
    "story",
    "options",
    "following",
    "profile-reels",
  );
  await shown(false, "stories", "tray", "people", "explore", "reels", "rail", "ad", "suggestion");
  await shown(false, "switch", "for-you", "launcher");
  assert.equal(
    await ig(
      '[...document.querySelectorAll("#posts article")].filter(el=>el.checkVisibility()).map(el=>el.id).join()',
    ),
    "first,last",
  );
  await load("/direct/inbox/");
  await ig('document.querySelector("#home").focus()');
  await press(page, "\uE007");
  await following();
  await ig("history.back()");
  await until(
    () =>
      ig(
        'document.readyState === "complete" && location.pathname === "/direct/inbox/" && document.documentElement?.dataset.ndInstagram === "browse"',
      ),
    "Back to inbox",
  );
  await shown(true, "messages", "first", "ad");
});

test("Instagram keeps a blurred draft through late navigation and re-enabling", {
  timeout: 30000,
}, async (t) => {
  const { ig, panel, page, press, load, following } = await instagram(t);
  const disable = async () => {
    await panel('browser.storage.local.set({"instagram.enabled":false})');
    await until(() => ig("!document.documentElement.dataset.ndInstagram"), "Disabled");
  };
  const sidebar = () =>
    until(() => ig('!!document.querySelector("[data-nd-ig-launcher]")'), "Sidebar ready");
  for (const editWhileDisabled of [false, true]) {
    if (editWhileDisabled) {
      await load("/");
      await disable();
    }
    await ig(
      'document.querySelector("#login").hidden=true; document.querySelector("#comment").focus()',
    );
    await press(page, "a");
    await ig('document.activeElement.blur(); document.querySelector("#messages").hidden=false');
    if (!editWhileDisabled) {
      await sidebar();
      await disable();
    }
    await panel('browser.storage.local.set({"instagram.enabled":true})');
    await sidebar();
    assert.equal(await ig("location.search"), "");
    assert.equal(await ig('document.querySelector("#comment").value'), "a");
  }

  // Instagram must get the Home click so its own draft handling can run.
  await load("/direct/t/123/");
  await ig(`const editor=document.createElement("div");
    editor.contentEditable="true";document.querySelector("main").append(editor);
    editor.focus();getSelection().collapse(editor,0);
    const home=document.querySelector("#home");
    home.onclick=event=>{event.preventDefault();home.dataset.handled="true"}`);
  await press(page, "b");
  assert.equal(await ig("editor.textContent"), "b");
  await ig("home.focus()");
  await press(page, "\uE007");
  assert.equal(await ig('document.querySelector("#home").dataset.handled'), "true");
  assert.equal(await ig("editor.textContent"), "b");
  await ig("editor.remove();home.focus()");
  await press(page, "\uE007");
  await following();
});

test("Instagram keeps Search and ambiguous Explore links in narrow navigation", async (t) => {
  const { ig, shown, resize } = await instagram(t);
  await resize(390);
  await ig(`document.documentElement.lang="fr";
    const search = document.querySelector("#mobile-search");
    search.querySelector("svg").ariaLabel="Rechercher";search.lastChild.data="Rechercher";
    document.querySelector("#search").remove();
    document.querySelector("nav").insertAdjacentHTML("beforeend",
      '<a href="/explore" id="unknown" aria-label="Unknown"><svg></svg></a>'+
      '<a href="/explore/" id="plain">Rechercher</a>'+
      '<a href="/explore/" id="icon-only"><svg></svg></a>'+
      '<a href="/explore" id="explorar"><svg aria-label="Explorar"></svg></a>')`);
  await shown(true, "mobile-search", "unknown", "icon-only", "plain");
  await shown(false, "explorar", "explore", "reels");
  await ig('document.querySelector("#explorar svg").ariaLabel="Buscar"');
  await shown(true, "explorar");
});

test("Instagram leaves other routes, dialogs, in-progress edits and chosen variants alone", {
  timeout: 30000,
}, async (t) => {
  const { ig, shown, load } = await instagram(t);
  await ig('document.querySelector("#conversation").hidden=false; signIn()');
  await shown(true, "shared", "sent", "draft");
  assert.equal(await ig("location.search"), "");
  await ig(`const draft = document.querySelector("#draft");
    draft.value="Unsent"; draft.focus(); go("/direct/t/123/");
    document.querySelector("#shared span").textContent="Publicidad";`);
  assert.equal(await ig("document.activeElement.value"), "Unsent");
  await shown(true, "shared", "sent", "draft", "ad");
  await ig(`document.querySelector("#conversation").hidden=true;
    document.querySelector("#comment").focus(); go("/")`);
  assert.equal(await ig("document.activeElement.id"), "comment");
  assert.equal(await ig("location.search"), "");
  for (const path of [
    "/p/abc/",
    "/reel/abc/",
    "/stories/lily/1/",
    "/clover/",
    "/explore/",
    "/direct/t/123/",
  ]) {
    await ig(`go("${path}")`);
    await shown(true, "ad", "suggestion", "people", "stories", "profile-reels", "clip");
    assert.equal(await ig("location.pathname"), path);
  }
  for (const path of ["/?variant=favorites", "/?next=login", "/?variant=following"]) {
    await load(path);
    assert.equal(await ig("location.pathname + location.search"), path);
  }
  // An SPA may drop the variant after loading it. Do not start a reload loop.
  await ig('history.replaceState(null, "", "/"); document.querySelector("#last span").remove()');
  await shown(true, "last");
  assert.equal(await ig("location.search"), "");
});

test("Instagram rechecks post headers without matching captions or comment text", {
  timeout: 30000,
}, async (t) => {
  const { ig, shown, load } = await instagram(t);
  await load("/?variant=following");
  await ig(`const article = document.createElement("article");
    article.id="new";
    article.innerHTML='<header><span>Publicidad</span></header><span>Sponsored</span>';
    document.querySelector("#posts").append(article)`);
  await shown(false, "new");
  await ig('article.querySelector("span").firstChild.data="Original audio"');
  await shown(true, "new");
  await ig('article.querySelector("span").ariaLabel="Suggeriments per a tu"');
  await shown(false, "new");
  await ig(
    'article.querySelector("header").remove(); document.querySelector("#ad header").replaceChildren()',
  );
  await shown(true, "new", "ad");
  await ig(
    'document.querySelector("#first header").insertAdjacentHTML("beforeend", "<button><span>Sponsored</span></button>")',
  );
  await shown(true, "first");
  await ig(
    `article.insertAdjacentHTML("afterbegin", '<div role="article" id="nested"><header><span>Sponsored</span></header></div>')`,
  );
  await shown(true, "new");
  await shown(false, "nested");
  await ig('document.querySelector("#nested span").role = "button"');
  await shown(true, "nested");

  // A More menu can share a wrapper with the photo and caption.
  await ig(`article.innerHTML='<div><div><button><svg aria-label="More options"></svg></button>'+
    '<img alt="photo"><p><span>Sponsored</span></p></div><div>Likes</div></div>'`);
  await shown(true, "new");
  await ig(
    'article.querySelector("img").remove();article.querySelector("span").textContent="Publicidad"',
  );
  await shown(true, "new");
  await ig('article.querySelector("p").outerHTML="<div><span>Suggested for you</span></div>"');
  await shown(true, "new");
  await ig(`article.querySelector("div > div").innerHTML=
    '<span>Publicidad</span><button><svg aria-label="Más opciones"></svg></button>'`);
  await shown(false, "new");
  await ig('article.querySelector("span").after(document.createElement("img"))');
  await shown(true, "new");
});

test("Instagram switch persists, restores the page and stays independent", {
  timeout: 30000,
}, async (t) => {
  const { ig, panel, shown, openPopup, load, page, origin, navigate, following } =
    await instagram(t);
  await load("/?variant=following");
  const select = (id) => panel(`document.getElementById("${id}").click()`);
  await openPopup();
  assert.equal(await panel('document.querySelector("#instagram-enabled").checked'), true);
  await select("info");
  assert.equal(await panel('document.querySelector("#instagram-info").checkVisibility()'), true);
  await select("back");
  await select("instagram-enabled");
  await until(
    () => ig('!document.documentElement.hasAttribute("data-nd-instagram")'),
    "Instagram off",
  );
  await shown(true, "stories", "explore", "reels", "people", "ad", "suggestion");
  await navigate(page, `${origin}/`);
  await ig("signIn()");
  await openPopup();
  assert.equal(await ig("location.search"), "");
  assert.equal(await panel('document.querySelector("#instagram-enabled").checked'), false);
  for (const site of ["x", "youtube"]) {
    assert.equal(await panel(`document.querySelector("#${site}-enabled").checked`), true);
  }
  assert.deepEqual(JSON.parse(await panel("browser.storage.local.get().then(JSON.stringify)")), {
    "instagram.enabled": false,
  });
  await select("instagram-enabled");
  await following();
  await shown(false, "ad", "reels");
  for (const path of ["/p/abc/embed/", "/reel/abc/embed", "/p/abc/embed/captioned/"]) {
    await navigate(page, origin + path);
    await openPopup("");
    assert.equal(
      await panel('[...document.querySelectorAll(".panel")].some(el=>el.checkVisibility())'),
      false,
    );
    await shown(true, "reels", "explore", "ad");
    assert.equal(await ig('document.documentElement.hasAttribute("data-nd-instagram")'), false);
  }
});

test("Desktop Instagram centers the feed and keeps the selected width independent of X", {
  timeout: 30000,
}, async (t) => {
  const { ig, panel, openPopup, load, shown, resize } = await instagram(t);
  await resize(1440);
  await load("/?variant=following");
  const width = () => ig('document.querySelector("#first").offsetWidth');
  const layout = async (expected) => {
    await until(async () => (await width()) === expected, `Feed width ${expected}`);
    assert.ok(
      await ig(`(() => {
      const feed = document.querySelector("#posts").getBoundingClientRect();
      const main = document.querySelector("main").getBoundingClientRect();
      const photo = document.querySelector("#photo").getBoundingClientRect();
      const carousel = document.querySelector("#carousel").getBoundingClientRect();
      const aligned = [...document.querySelectorAll(
        "#first, #first header, #photo, #actions, #caption, #last, #carousel, #slide"
      )].every(el => {
        const rect = el.getBoundingClientRect();
        return rect.left === feed.left && rect.width === feed.width;
      });
      return aligned && Math.abs(feed.left + feed.right - main.left - main.right) < 2 &&
        (innerWidth < 768 || document.querySelector("#tabs").offsetWidth === feed.width) &&
        Math.abs(photo.height - photo.width * 3 / 4) < 1 &&
        Math.abs(carousel.height - carousel.width * 5 / 4) < 1 &&
        document.documentElement.scrollWidth <= innerWidth;
    })()`),
      "Centered posts, native aspect ratios and no horizontal overflow",
    );
  };
  await layout(720);
  await shown(false, "account", "for-you", "launcher", "avatars");
  await shown(true, "messages", "unrelated", "following", "next");
  await openPopup();
  const selected = () => panel('document.querySelector("#instagram-width")?.value');
  assert.equal(await selected(), "720");
  await panel('browser.storage.local.set({"x.width":960,"instagram.width":999})');
  await layout(720);
  for (const size of [470, 600, 720, 840]) {
    await panel(chooseSetting("instagram-width", size));
    await layout(size);
    await until(async () => (await selected()) === String(size), "Popup matches the feed");
  }
  await resize(1024);
  await layout(840);
  await resize(800);
  await layout(680);
  await resize(600);
  await layout(470);
  await until(
    () => ig('document.querySelector("#launcher").checkVisibility()'),
    "Show the only inbox shortcut",
  );
  await shown(false, "messages");
  await shown(true, "avatars");
  await resize(390);
  await layout(await ig("document.documentElement.clientWidth"));
  await resize(2560);
  await layout(840);
  await ig(`document.querySelector("#posts").insertAdjacentHTML("beforeend",
    '<div style="width:470px"><div role="article" id="added" style="max-width:470px"></div></div>')`);
  assert.equal(await ig('document.querySelector("#added").offsetWidth'), 840);
  await until(
    () => ig('!document.querySelector("#launcher").checkVisibility()'),
    "Hide the duplicate again",
  );
  await openPopup();
  await until(async () => (await selected()) === "840", "Instagram width persisted");
  await panel('document.querySelector("#instagram-enabled").click()');
  await until(() => ig("!document.documentElement.dataset.ndInstagram"), "Instagram off");
  await shown(true, "for-you", "following", "account", "switch", "launcher", "avatars", "messages");
  assert.equal(await width(), 470);
  await until(
    () => panel('document.querySelector("#instagram-panel fieldset").disabled'),
    "Width disabled",
  );
  assert.equal(await selected(), "840");
  await panel('document.querySelector("#x").click()');
  assert.equal(await panel('document.querySelector("#x-width").value'), "960");
  assert.equal(await selected(), "840");
  await panel('document.querySelector("#instagram-enabled").click()');
  await layout(840);
  await shown(false, "account", "for-you", "launcher", "avatars");
});

test("Instagram media fills the inside of wide posts without shifting slides or stretching controls", {
  timeout: 30000,
}, async (t) => {
  const { ig, load, resize, openPopup, panel } = await instagram(t);
  await resize(2560);
  await load("/?variant=following");
  await openPopup();
  await panel('browser.storage.local.set({"instagram.width":840})');
  await until(() => ig('document.querySelector("#posts").offsetWidth === 840'), "Wide posts");
  await ig(`addMedia();
    const rect = id => document.getElementById(id).getBoundingClientRect();
    const fits = (frame, media, control, ratio) => {
      const outer = rect(frame), inner = rect(media), button = rect(control);
      return inner.width === outer.width - 2 && inner.left === outer.left + 1 &&
        inner.top === outer.top + 1 && Math.abs(inner.height - outer.height + 2) < 1 &&
        Math.abs(inner.height - inner.width * ratio) < 1 &&
        button.width === 32 && button.right === inner.right - 12;
    };`);
  const check = async (width) => {
    // The carousel updates the other slide’s inline width in a ResizeObserver.
    await until(
      () =>
        ig(`rect("video-frame").width === ${width} &&
          rect("album-frame").width === ${width} &&
          rect("album-video").width === ${width - 2} &&
          fits("video-frame", "video", "mute", 5/4) &&
          fits("album-frame", "album-photo", "previous", 2/3)`),
      `Media fills ${width}px posts`,
    );
    assert.equal(await ig('rect("reel-link").width'), width - 2);
    assert.equal(await ig('rect("reel-video").width'), width - 2);
    assert.equal(await ig('rect("reel-video").height'), ((width - 2) * 5) / 4);
    assert.equal(await ig('rect("avatar").width'), 32);
    assert.equal(await ig('rect("viewport").width'), width - 2);
    assert.ok(await ig('Math.abs(rect("viewport").height - rect("album-photo").height) < 1'));
    assert.equal(await ig('rect("extent").width'), 1);
    assert.ok(await ig('rect("album-video").right === rect("album-photo").left'));
    assert.equal(await ig('document.querySelector("#viewport").scrollWidth'), 2 * (width - 2));
    assert.equal(await ig('document.querySelector("#viewport").scrollLeft'), width - 2);
  };
  await check(840);
  for (const width of [470, 600, 720, 840]) {
    await panel(`browser.storage.local.set({"instagram.width":${width}})`);
    await check(width);
  }
  await resize(800);
  await check(680);
  await resize(600);
  await check(470);
  await resize(1440);
  await check(840);
  await panel('browser.storage.local.set({"instagram.enabled":false})');
  await check(470);
});

test("Instagram keeps active tabs, conversations and the only Messages link visible", {
  timeout: 30000,
}, async (t) => {
  const { ig, load, shown, resize } = await instagram(t);
  await resize(1280);
  await load("/?variant=following");
  await shown(false, "launcher", "avatars");
  await shown(true, "messages", "unrelated");
  await ig('document.querySelector("nav").style.opacity = "0"');
  await shown(true, "launcher", "avatars");
  await ig('document.querySelector("nav").style.opacity = ""');
  await shown(false, "launcher", "avatars");
  await ig(`const forYouTab = document.querySelector("#for-you");
    const followingTab = document.querySelector("#following");
    forYouTab.ariaSelected="true"; followingTab.ariaSelected="false"`);
  await shown(true, "for-you", "following");
  await ig(`forYouTab.ariaSelected="false"; followingTab.ariaSelected="true";
    forYouTab.textContent="Para ti"; followingTab.textContent="Siguiendo";`);
  await shown(false, "for-you");
  await ig('followingTab.textContent="Unknown"');
  await shown(true, "for-you");
  await ig('document.querySelector("nav").style.display = "none"');
  await until(
    () => ig('document.querySelector("#launcher").checkVisibility()'),
    "Sidebar collapsed",
  );
  await ig(`const chats = document.querySelector("#avatars button");
    chats.focus(); document.querySelector("nav").style.display = "";
    chats.ariaExpanded="false"`);
  await shown(true, "launcher", "avatars", "messages");
  assert.equal(await ig("document.activeElement === chats"), true);
  await ig('chats.ariaExpanded="true"; chats.blur()');
  await shown(true, "launcher", "avatars", "messages");
  await ig('chats.ariaExpanded="false"');
  await until(
    () => ig('!document.querySelector("#launcher").checkVisibility()'),
    "Sidebar restored",
  );
  await ig(`document.querySelector("#messages").hidden=true;
    document.querySelector("#conversation").hidden=false;
    document.querySelector("#draft").focus();`);
  await shown(true, "launcher", "avatars", "draft");
  assert.equal(await ig('document.querySelector("#shared").offsetWidth'), 470);
  await ig(`document.querySelector("#messages").hidden=false;
    document.querySelector("#launcher").ariaExpanded="true";`);
  await shown(true, "launcher", "avatars", "draft", "messages");
  await ig('document.querySelector("#launcher").ariaExpanded="false"');
  await shown(false, "launcher", "avatars");
  assert.equal(await ig("document.activeElement.id"), "draft");
  await ig(`const avatars = document.querySelector("#avatars");
    avatars.innerHTML = '<a href="/clover/" id="other-profile"><img alt=""></a>'`);
  await shown(false, "launcher");
  await shown(true, "other-profile", "unrelated");
  await ig("avatars.replaceChildren(chats)");
  await shown(false, "launcher", "avatars");
  await ig(`document.querySelector("#account footer").remove();
    document.querySelector("#account").insertAdjacentHTML("beforeend",'<a href="/legal/privacy/">Privacy</a>')`);
  await shown(true, "account", "switch");
  await ig(`go("/clover/");
    document.querySelector("#account").insertAdjacentHTML("beforeend",'<a href="/legal/terms/">Terms</a>')`);
  await shown(true, "account", "for-you", "launcher", "avatars");
  assert.equal(await ig('document.querySelector("#posts").offsetWidth'), 470);
});

test("Instagram keeps actionable counts reachable and leaves unrelated buttons and messages alone", {
  timeout: 30000,
}, async (t) => {
  const { ig, panel, load, openPopup, shown, send, page } = await instagram(t);
  await load("/?variant=following");
  await openPopup();
  await ig(`const actions = document.querySelector("#actions");
    actions.insertAdjacentHTML("beforeend", \`<div>
      <span><button aria-pressed="false"><svg aria-label="Me gusta"></svg></button></span>
      <span role="button" tabindex="0" id="likes">123</span>
      <span><button><svg aria-label="Comment"></svg></button></span>
      <span role="button" tabindex="0" id="replies">9.1K</span>
      <span><button><svg aria-label="Share"></svg></button></span>
      <span role="button" tabindex="0" id="other">Send</span>
    </div>\`);
    const likes = document.querySelector("#likes");
    const width = likes.offsetWidth;
    likes.onclick = () => likes.ariaExpanded = "true";
    const masked = id => getComputedStyle(document.getElementById(id)).color === "rgba(0, 0, 0, 0)"`);
  await shown(true, "like", "likes", "replies", "other", "caption");
  assert.ok(await ig('masked("likes") && masked("replies") && !masked("other")'));
  const move = (x, y) =>
    send("input.performActions", {
      context: page,
      actions: [
        {
          type: "pointer",
          id: "mouse",
          parameters: { pointerType: "mouse" },
          actions: [{ type: "pointerMove", x, y }],
        },
      ],
    });
  const point = await ig(`likes.scrollIntoView({block:"center"});
    const bounds = likes.getBoundingClientRect();
    JSON.stringify([Math.round(bounds.left + bounds.width/2), Math.round(bounds.top + bounds.height/2)])`);
  await move(...JSON.parse(point));
  await until(() => ig('!masked("likes") && masked("replies")'), "Hover reveals one number");
  await move(1, 1);
  await until(() => ig('masked("likes")'), "Pointer left");
  await ig("likes.focus(); likes.click()");
  assert.equal(await ig("likes.ariaExpanded"), "true");
  if (await ig("document.hasFocus()")) assert.ok(await ig('!masked("likes")'));
  await ig('likes.blur(); likes.previousElementSibling.querySelector("svg").ariaLabel = "Unlike"');
  assert.ok(await ig('masked("likes")'));
  await panel(chooseSetting("instagram-counts", false));
  await until(() => ig('!masked("likes") && !masked("replies")'), "Show Instagram counts");
  assert.ok(await ig("likes.offsetWidth === width && width > 0"));
  await shown(false, "ad", "reels");
  await panel(chooseSetting("instagram-counts", true));
  await until(() => ig('masked("likes")'), "Hide Instagram counts");
  for (const path of ["/p/abc/", "/clover/reel/abc/"]) {
    await ig(`go("${path}")`);
    assert.ok(await ig('masked("likes") && masked("replies")'));
  }
  await ig('go("/direct/t/123/")');
  assert.ok(await ig('!masked("likes") && !masked("replies")'));
  await ig(
    'go("/?variant=following"); document.querySelector("#conversation").hidden = false; document.querySelector("#shared").append(actions)',
  );
  assert.ok(await ig('!masked("likes") && !masked("replies")'));
  await ig('document.querySelector("#first").append(actions)');
  assert.ok(await ig('masked("likes")'));
  await panel('document.querySelector("#instagram-enabled").click()');
  await until(() => ig('!masked("likes") && !masked("replies")'), "Disable Instagram");
});
