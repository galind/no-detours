import assert from "node:assert/strict";
import test from "node:test";
import { firefox, until } from "./firefox.mjs";

for (const { site, embeds, regular } of [
  {
    site: "instagram",
    embeds: [
      "/p/abc/embed",
      "/p/abc/embed?hl=en",
      "/reel/abc/embed/?hl=en",
      "/p/abc/embed/captioned/?hl=en",
    ],
    regular: ["/p/abc/?hl=en", "/p/abc/embedded?hl=en", "/reel/embedder/"],
  },
  {
    site: "youtube",
    embeds: ["/embed", "/embed?list=demo", "/embed/", "/embed/demo?autoplay=1"],
    regular: ["/embedded?list=demo", "/watch?v=embed", "/@embed/videos"],
  },
]) {
  test(`${site} embeds have no content script or popup response`, { timeout: 30000 }, async (t) => {
    const { page, tab, panel, navigate, origin } = await firefox(t, "<main></main>", { site });
    const { run } = tab(page);
    await until(
      () => panel('document.querySelector("#settings")?.ariaBusy === "false"'),
      "Popup ready",
    );
    const marked = () => run(`document.documentElement.hasAttribute("data-nd-${site}")`);
    const activeSite = () =>
      panel(`browser.tabs.query({active:true,currentWindow:true}).then(([tab]) =>
        browser.tabs.sendMessage(tab.id, "active-site").catch(() => undefined))`);
    for (const path of embeds) {
      await navigate(page, origin + path);
      assert.equal(await activeSite(), undefined, path);
      assert.equal(await marked(), false, path);
    }
    for (const path of regular) {
      await navigate(page, origin + path);
      await until(marked, path);
      assert.equal(await activeSite(), site, path);
    }
  });
}
