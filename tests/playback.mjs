import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { until } from "./firefox.mjs";
import { openYouTube } from "./youtube-live.mjs";

// A 19-second public clip. Let the real player reach the end without seeking.
const first = "jNQXAC9IVRw";
const watch = `https://www.youtube.com/watch?v=${first}`;

async function queue({ navigate, page, yt }) {
  await navigate(page, "https://www.youtube.com/results?search_query=me+at+the+zoo+jawed");
  const results = `Array.from(document.querySelectorAll('ytd-search ytd-video-renderer a#video-title[href^="/watch?"]'))
    .filter(link => link.checkVisibility())
    .map(link => ({
      id: new URL(link.href).searchParams.get("v"),
      menu: link.closest("ytd-video-renderer").querySelector("ytd-menu-renderer button")
    })).filter(row => row.id && row.menu?.checkVisibility())`;
  let second;
  for (const match of [`id === "${first}"`, `id !== "${first}"`]) {
    const row = `${results}.find(({id}) => ${match})`;
    await until(() => yt(`!!${row}`), "Video menu");
    second = await yt(`(() => {
      const {id, menu} = ${row};
      menu.click();
      return id;
    })()`);
    const add = `Array.from(document.querySelectorAll("ytd-popup-container ytd-menu-service-item-renderer"))
      .find(item => item.checkVisibility() && item.innerText.trim() === "Add to queue")`;
    await until(() => yt(`!!${add}`), "Add to queue menu item");
    await yt(`${add}.click()`);
    await until(() => yt(`!${add}`), "Menu closed");
  }
  const expand =
    'document.querySelector("ytd-miniplayer .ytp-miniplayer-expand-watch-page-button")';
  await until(() => yt(`${expand}?.checkVisibility()`), "Queue mini player");
  await yt(`${expand}.click()`);
  return second;
}

function playerState() {
  const player = document.querySelector("ytd-watch-flexy #movie_player");
  const video = player?.querySelector("video");
  const panel = document.querySelector("ytd-watch-flexy ytd-playlist-panel-renderer:not([hidden])");
  const ad = player?.matches(".ad-showing, .ad-interrupting");
  return JSON.stringify({
    id: new URLSearchParams(location.search).get("v"),
    panel: panel?.checkVisibility(),
    autoplay: player?.querySelector(".ytp-autonav-toggle-button")?.ariaChecked,
    time: video?.currentTime,
    ad,
    playing: !ad && video?.readyState >= 2 && !video.paused && video.currentTime > 0.3,
    ended: video?.ended,
    finished: window.ndFinished,
    cancels: window.ndCancels,
    error: video?.error?.code,
  });
}

for (const mode of ["stock", "standalone", "playlist", "queue"]) {
  test(`YouTube playback — ${mode}`, { timeout: 240000 }, async (t) => {
    const browser = await openYouTube(t, { stock: mode === "stock" });
    const { yt, press, navigate, page } = browser;
    let second;
    if (mode === "queue") second = await queue(browser);
    else await navigate(page, mode === "playlist" ? `${watch}&list=PLKT_OGlqzvdA` : watch);
    const player = 'document.querySelector("ytd-watch-flexy #movie_player")';
    await until(() => yt(`${player}?.querySelector("video")?.checkVisibility()`), "Watch player");
    assert.equal(
      await yt("document.documentElement.dataset.ndYoutube"),
      mode === "stock" ? undefined : "watch",
    );
    await yt(`window.ndCancels = 0;
      document.addEventListener("click", event => {
        if (event.target.closest(".ytp-autonav-endscreen-upnext-cancel-button")) window.ndCancels++;
      }, true);
      ${player}.focus()`);
    if (await yt(`${player}.querySelector("video").paused`)) await press(page, "k");

    const state = async () => JSON.parse(await yt(`(${playerState})()`));
    async function waitFor(check, description) {
      let current;
      // Allow a minute for the transition, excluding ads. The test timeout still applies.
      let remaining = 60000;
      while (remaining > 0) {
        current = await state();
        assert.equal(current.error, undefined, "MediaError during playback");
        if (check(current)) return current;
        if (!current.ad) remaining -= 250;
        await delay(250);
      }
      assert.fail(`${description} — ${JSON.stringify(current)}`);
    }

    const initial = await waitFor((s) => s.id === first && s.playing, "First video did not start");
    await yt(`${player}.querySelector("video").addEventListener("ended", () => {
      window.ndFinished = true;
    }, { once: true })`);
    if (mode === "playlist") {
      const href = await yt(
        `document.querySelector("ytd-watch-flexy ytd-playlist-panel-video-renderer:nth-of-type(2) a[href*='watch?']")?.href`,
      );
      assert.ok(href, "Second playlist entry");
      second = new URL(href).searchParams.get("v");
      assert.ok(second && second !== first);
    }
    if (second) assert.ok(initial.panel, "Visible playlist or queue");
    else assert.equal(initial.autoplay, "true", "Requires native autoplay already on");

    if (mode === "standalone") {
      await waitFor((s) => s.ended && s.cancels === 1, "Missing one-time Cancel");
      await delay(12000);
      const stopped = await state();
      assert.equal(stopped.id, first);
      assert.ok(stopped.ended);
      assert.equal(stopped.cancels, 1);
      assert.equal(stopped.autoplay, initial.autoplay);
      await yt(`${player}.querySelector(".ytp-play-button").click()`);
      await waitFor((s) => s.id === first && s.playing && s.time < 5, "Replay");
      const href = await yt(`${player}.querySelector(".ytp-next-button").href`);
      const expected = new URL(href).searchParams.get("v");
      await yt(`${player}.querySelector(".ytp-next-button").click()`);
      await waitFor((s) => s.id === expected, "Explicit Next");
    }
    const next = await waitFor(
      (s) => s.id && s.id !== first && s.playing,
      "Next video did not start",
    );
    assert.ok(next.finished, "The first video reached its natural end");
    await waitFor((s) => s.id === next.id && s.playing && s.time > next.time, "Next video stalled");
    assert.equal(next.cancels, mode === "standalone" ? 1 : 0);
    if (second) {
      assert.equal(next.id, second);
      assert.ok(next.panel, "Playlist or queue still visible");
    }
  });
}
