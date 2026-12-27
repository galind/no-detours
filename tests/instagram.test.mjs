import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { firefox, until } from "./firefox.mjs";

const html = await readFile(new URL("instagram.html", import.meta.url), "utf8");

async function instagram(t) {
  const { page, popup, openPopup, evaluate, navigate, origin, press } = await firefox(t, html, {
    site: "instagram",
  });
  const ig = (expr) => evaluate(page, expr);
  const panel = (expr) => evaluate(popup, expr);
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
          'document.documentElement.dataset.ndInstagram === "home" && new URLSearchParams(location.search).get("variant") === "following" && document.readyState === "complete"',
        ),
      "Instagram Following loaded",
    );
  const load = async (path) => {
    await navigate(page, origin + path);
    await ready();
  };
  async function shown(expected, ...ids) {
    for (const id of ids) {
      assert.equal(await ig(`document.getElementById("${id}")?.checkVisibility()`), expected, id);
    }
  }
  await ready();
  return { ig, panel, openPopup, load, shown, following, navigate, page, origin, press };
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
    "switch",
    "profile-reels",
  );
  await shown(false, "stories", "tray", "people", "explore", "reels", "rail", "ad", "suggestion");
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
        'location.pathname === "/direct/inbox/" && document.documentElement.dataset.ndInstagram === "browse"',
      ),
    "Back to inbox",
  );
  await shown(true, "messages", "first", "ad");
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
});

test("Instagram switch persists, restores the page and stays independent", {
  timeout: 30000,
}, async (t) => {
  const { ig, panel, shown, openPopup, load, page, origin, navigate } = await instagram(t);
  await load("/?variant=following");
  const select = (id) => panel(`document.getElementById("${id}").click()`);
  const active = async () => {
    await openPopup();
    await until(
      () => panel('document.querySelector("#instagram")?.ariaPressed === "true"'),
      "Active Instagram tab",
    );
  };
  await active();
  assert.equal(await panel('document.querySelector("#state").textContent'), "On for Instagram");
  await select("info");
  assert.equal(await panel('document.querySelector("#instagram-info").checkVisibility()'), true);
  await select("back");
  await select("enabled");
  await until(
    () => ig('!document.documentElement.hasAttribute("data-nd-instagram")'),
    "Instagram off",
  );
  await shown(true, "stories", "explore", "reels", "people", "ad", "suggestion");
  await navigate(page, `${origin}/`);
  await ig("signIn()");
  await active();
  assert.equal(await ig("location.search"), "");
  assert.equal(await panel('document.querySelector("#enabled").checked'), false);
  for (const site of ["x", "youtube"]) {
    await select(site);
    assert.equal(await panel('document.querySelector("#enabled").checked'), true);
  }
  assert.deepEqual(JSON.parse(await panel("browser.storage.local.get().then(JSON.stringify)")), {
    "instagram.enabled": false,
  });
  await select("instagram");
  await select("enabled");
  await until(
    () =>
      ig(
        'location.search === "?variant=following" && !!document.documentElement.dataset.ndInstagram',
      ),
    "Re-enabled",
  );
  await shown(false, "ad", "reels");
  for (const path of ["/p/abc/embed/", "/reel/abc/embed", "/p/abc/embed/captioned/"]) {
    await navigate(page, origin + path);
    await activeSiteFallback();
    await shown(true, "reels", "explore", "ad");
    assert.equal(await ig('document.documentElement.hasAttribute("data-nd-instagram")'), false);
  }
  async function activeSiteFallback() {
    await openPopup();
    await until(
      () => panel('document.querySelector("#state")?.textContent === "On for X"'),
      "No script in embedded posts",
    );
  }
});
