import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { firefox, until } from "./firefox.mjs";

async function capture(send, context, name, clip) {
  const { data } = await send("browsingContext.captureScreenshot", { context, clip });
  await writeFile(`artifacts/${name}.png`, Buffer.from(data, "base64"));
}

for (const dark of [false, true]) {
  const name = dark ? "popup-dark" : "popup-light";
  test(`artifacts/${name}.png`, { timeout: 30000 }, async (t) => {
    const { popup, send, evaluate } = await firefox(t, "<!doctype html>", {
      dark,
      background: true,
    });
    const panel = (expr) => evaluate(popup, expr);
    await until(
      () => panel('document.querySelector("#enabled")?.checked'),
      "Popup settings loaded",
    );
    await panel('document.fonts.ready.then(()=>document.querySelector("img").decode())');
    const width = await panel("document.body.offsetWidth");
    for (const site of ["x", "youtube"]) {
      const prefix = site === "x" ? name : `${name}-youtube`;
      await panel(`document.activeElement.blur(); document.getElementById("${site}").click()`);
      for (const info of [false, true]) {
        if (info) await panel('document.querySelector("#info").click()');
        await capture(send, popup, info ? `${prefix}-info` : prefix, {
          type: "box",
          x: 0,
          y: 0,
          width,
          height: await panel("document.body.offsetHeight"),
        });
      }
      await panel('document.querySelector("#back").click()');
    }
  });
}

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

if (process.argv.includes("--youtube")) {
  test("Public YouTube layout", { timeout: 60000 }, async (t) => {
    const { send, navigate, evaluate } = await firefox(t);
    const { context: page } = await send("browsingContext.create", { type: "tab" });
    const yt = (expression) => evaluate(page, expression);
    const visible = (selector) => yt(`document.querySelector('${selector}')?.checkVisibility()`);
    await send("browsingContext.setViewport", {
      context: page,
      viewport: { width: 1440, height: 900 },
    });
    await navigate(page, "https://www.youtube.com/?hl=en&gl=US");
    // Some regions show a consent dialog. Decline optional cookies in this disposable profile.
    await until(
      () => yt('!!document.querySelector("ytd-consent-bump-v2-lightbox button, #nd-shortcuts")'),
      "YouTube Home",
    );
    await delay(1000);
    await yt(`Array.from(document.querySelectorAll("ytd-consent-bump-v2-lightbox button"))
      .find(button => button.innerText === "Reject all")?.click()`);
    await delay(1500);
    await until(
      () =>
        yt(
          'document.readyState==="complete" && document.querySelector("#nd-shortcuts")?.checkVisibility() && !document.querySelector("tp-yt-iron-overlay-backdrop[opened], [aria-modal=true]")?.checkVisibility()',
        ),
      "YouTube Home ready",
    );
    assert.ok(await visible("input[name=search_query]"));
    await yt(
      "document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())))",
    );
    await capture(send, page, "youtube-home");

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
        `Array.from(document.querySelectorAll('ytd-search :is(ytd-ad-slot-renderer, grid-shelf-view-model:has(a[href^="/shorts/"]))')).some(n=>n.checkVisibility())`,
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
