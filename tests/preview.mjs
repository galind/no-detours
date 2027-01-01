import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import test from "node:test";
import { artwork } from "./amo-artwork.mjs";
import { firefox, until } from "./firefox.mjs";
import { openYouTube } from "./youtube-live.mjs";

async function capture(send, context, name, clip) {
  const { data } = await send("browsingContext.captureScreenshot", { context, clip });
  await writeFile(`artifacts/${name}.png`, Buffer.from(data, "base64"));
}

for (const dark of [false, true]) {
  const name = dark ? "popup-dark" : "popup-light";
  test(`artifacts/${name}.png`, { timeout: 30000 }, async (t) => {
    const { popup, send, panel } = await firefox(t, "<!doctype html>", {
      dark,
      background: true,
    });
    await until(
      () => panel('document.querySelector("#settings")?.ariaBusy === "false"'),
      "Popup settings loaded",
    );
    await panel("document.fonts.ready");
    const width = await panel("document.body.offsetWidth");
    for (const site of ["overview", "x", "youtube", "instagram", "reddit"]) {
      const prefix = site === "x" ? name : `${name}-${site}`;
      if (site !== "overview") await panel(`document.getElementById("${site}").click()`);
      for (const info of [false, true]) {
        if (info) await panel('document.querySelector("#info").click()');
        await panel("document.activeElement.blur()");
        await capture(send, popup, info ? `${prefix}-info` : prefix, {
          type: "box",
          x: 0,
          y: 0,
          width,
          height: await panel("document.body.offsetHeight"),
        });
      }
      await panel('document.querySelector("#back").click()');
      if (site !== "overview") await panel(`document.getElementById("${site}").click()`);
    }
  });
}

if (process.argv.includes("--amo")) test("Firefox Add-ons artwork", artwork);

// Opt in explicitly. Use the unmodified shipping build in a fresh signed-out profile.
if (process.argv.includes("--live")) {
  test("Public X profile", { timeout: 45000 }, async (t) => {
    const { send, page, navigate, evaluate } = await firefox(t);
    const x = (expression) => evaluate(page, expression);
    await navigate(page, "https://x.com/Firefox");
    await until(
      () => x('document.querySelector("main article")?.checkVisibility()'),
      "X did not load public posts",
    );
    for (const width of [1440, 1280, 1024, 840, 390]) {
      await send("browsingContext.setViewport", {
        context: page,
        viewport: { width, height: 900 },
      });
      await x(
        "new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))",
      );
      const reading = await x('document.querySelector("main").offsetWidth');
      const name = `x-${width}`;
      t.diagnostic(`artifacts/${name}.png — ${reading}px reading area`);
      await capture(send, page, name);
      assert.equal(
        await x("document.documentElement.scrollWidth <= innerWidth"),
        true,
        `Overflow at ${width}px`,
      );
      assert.ok(width < 720 ? reading <= width : reading > 600, `Unexpected width at ${width}px`);
    }
  });
}

if (process.argv.includes("--instagram")) {
  test("Public Instagram sign-in and profile", { timeout: 45000 }, async (t) => {
    const { page, evaluate, navigate } = await firefox(t);
    const ig = (expression) => evaluate(page, expression);
    await navigate(page, "https://www.instagram.com/");
    await until(
      () => ig("document.querySelector('input[type=\"password\"]')?.checkVisibility()"),
      "Instagram sign-in form",
    );
    assert.equal(await ig("document.documentElement.dataset.ndInstagram"), "home");
    assert.equal(await ig('new URLSearchParams(location.search).has("variant")'), false);

    await navigate(page, "https://www.instagram.com/instagram/");
    await until(
      () =>
        ig(
          `document.querySelector('main a[href^="/instagram/reel/"], main a[href^="/instagram/p/"]')?.checkVisibility()`,
        ),
      "Instagram profile posts",
    );
    assert.equal(await ig("document.documentElement.dataset.ndInstagram"), "browse");
    assert.ok(await ig(`document.querySelector('a[href*="/accounts/login"]')?.checkVisibility()`));
  });
}

if (process.argv.includes("--youtube")) {
  async function home(t, dark) {
    const browser = await openYouTube(t, { dark });
    const { send, page, yt } = browser;
    const visible = (selector) => yt(`document.querySelector('${selector}')?.checkVisibility()`);
    await until(() => visible("#nd-shortcuts"), "YouTube shortcuts");
    assert.ok(await visible("input[name=search_query]"));
    assert.equal(await yt('document.documentElement.hasAttribute("dark")'), dark);
    await yt(
      "document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())))",
    );
    await capture(send, page, dark ? "youtube-home-dark" : "youtube-home");
    return { ...browser, visible };
  }

  test("Public YouTube Home in dark mode", { timeout: 30000 }, async (t) => {
    const { yt } = await home(t, true);
    assert.ok(
      await yt(`Array.from(document.querySelectorAll("#nd-shortcuts a")).every(link => {
        const color = getComputedStyle(link).color;
        return color === getComputedStyle(link.querySelector("path")).stroke &&
          color.match(/\\d+/g).every(value => Number(value) > 180);
      })`),
      "Light shortcut labels and icons on dark Home",
    );
  });

  test("Public YouTube layout", { timeout: 60000 }, async (t) => {
    const { send, navigate, page, yt, visible } = await home(t, false);
    await navigate(page, "https://www.youtube.com/results?search_query=origami+paper+crane");
    await until(
      () =>
        yt(
          'Array.from(document.querySelectorAll("ytd-search ytd-video-renderer img")).some(img => img.naturalWidth && img.checkVisibility())',
        ),
      "Public search results",
    );
    assert.equal(
      await yt(
        `Array.from(document.querySelectorAll('ytd-search :is(ytd-ad-slot-renderer, grid-shelf-view-model a[href^="/shorts/"])')).some(n=>n.checkVisibility())`,
      ),
      false,
    );
    await capture(send, page, "youtube-search");

    await navigate(page, "https://www.youtube.com/watch?v=aqz-KE-bpKQ");
    await until(() => visible("ytd-watch-flexy #movie_player"), "Watch player");
    await until(() => visible("ytd-watch-metadata h1"), "Watch title");
    for (const width of [1440, 1024, 740]) {
      await send("browsingContext.setViewport", {
        context: page,
        viewport: { width, height: 900 },
      });
      await yt(
        "new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))",
      );
      const player = await yt('document.querySelector("#movie_player").offsetWidth');
      t.diagnostic(`YouTube at ${width}px — ${player}px player`);
      assert.ok(player > 0 && player <= width);
      assert.ok(!(await visible("ytd-watch-flexy #related")));
      await capture(send, page, `youtube-watch-${width}`);
    }
  });
}

if (process.argv.includes("--reddit")) {
  test("Public Reddit Home, community, thread and search", { timeout: 60000 }, async (t) => {
    const { send, page, evaluate, navigate } = await firefox(t);
    const reddit = (expression) => evaluate(page, expression);
    const visit = (path) => navigate(page, `https://www.reddit.com${path}`);
    const visible = (selector) =>
      reddit(`document.querySelector('${selector}')?.checkVisibility()`);
    async function checkColumn() {
      assert.equal(await reddit("document.querySelector('main').offsetWidth"), 720);
      assert.ok(!(await visible("#right-sidebar-container")));
      assert.ok(
        await reddit(
          'Math.abs(document.querySelector("main").getBoundingClientRect().x + 360 - innerWidth / 2) <= 1',
        ),
        "Reading column centered under Search",
      );
    }
    async function checkCommunity() {
      await until(() => visible("#nd-reddit-community"), "Community information button");
      await checkColumn();
      await reddit('document.querySelector("#nd-reddit-community").click()');
      assert.ok(await visible("#right-sidebar-container"));
      assert.ok(await visible("#right-sidebar-contents shreddit-subreddit-header"));
      await reddit('document.querySelector("#nd-reddit-community").click()');
    }
    const filtered = () =>
      reddit(`![...document.querySelectorAll(
      'shreddit-ad-post, shreddit-sidebar-ad, shreddit-comments-page-ad, #popular-communities-list, #answers-suggested-queries-pdp, reddit-pdp-right-rail-post'
    )].some(node => node.checkVisibility())`);
    const hiddenScore = (host) =>
      reddit(`[...document.querySelectorAll('${host}')].some(node => {
      const row = node.shadowRoot;
      const score = row?.querySelector("shreddit-vote-animations faceplate-number");
      return score && getComputedStyle(score).opacity === "0" &&
        row.querySelector("[upvote]")?.checkVisibility() && row.querySelector("[downvote]")?.checkVisibility();
    })`);
    await send("browsingContext.setViewport", {
      context: page,
      viewport: { width: 1440, height: 900 },
    });
    for (const path of ["/", "/r/firefox/"]) {
      await visit(path);
      // A fresh profile can get an intermediate page before the signed-out feed.
      await until(
        async () =>
          (await reddit(`location.pathname === "${path}" && document.readyState === "complete"`)) &&
          (await hiddenScore("shreddit-post")),
        `Post controls with a hidden score on ${path}`,
      );
      assert.ok(await visible("reddit-search-large"));
      assert.ok(await visible("shreddit-sort-dropdown"));
      assert.ok(await filtered());
      assert.equal(await reddit('new URLSearchParams(location.search).has("feed")'), false);
      if (path === "/") {
        await checkColumn();
      } else {
        await checkCommunity();
        assert.ok(!(await visible("#subreddit-banner-img")));
        assert.ok(await visible(".subreddit-feed-masthead h1"));
      }
    }
    await visit("/r/firefox/comments/1xsnvnd/firefox_free_vpn_is_unlimited_for_the_holiday/");
    await checkCommunity();
    assert.ok(await visible("#pdp-credit-bar pdp-back-button"));
    assert.ok(await visible("#pdp-credit-bar shreddit-post-overflow-menu"));
    // Reddit loads the action rows on scroll and may reset scroll during startup.
    await until(async () => {
      await reddit("document.querySelector('shreddit-comment-tree')?.scrollIntoView()");
      return hiddenScore("shreddit-comment-action-row");
    }, "Comment votes and score");
    assert.ok(await visible("shreddit-comment-tree"));
    assert.ok(await filtered());
    await visit("/search/?q=firefox");
    await until(
      () => visible('[data-testid="search-counter-row"]'),
      "Search results with metadata",
    );
    assert.ok(await visible("reddit-search-large"));
  });
}
