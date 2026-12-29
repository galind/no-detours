import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { firefox, until } from "./firefox.mjs";

for (const [site, file, sidebar, shortcut] of [
  ["x", "fixture", "#sidebar", "#chat"],
  ["instagram", "instagram", "nav", "#messages"],
]) {
  test(`${site} keeps a reachable chat shortcut as navigation moves`, {
    timeout: 30000,
  }, async (t) => {
    const html = await readFile(new URL(`${file}.html`, import.meta.url), "utf8");
    const { page, tab, navigate, origin } = await firefox(t, html, { site });
    const { run, resize, visible } = tab(page);
    await resize(1440);
    if (site === "instagram") await navigate(page, `${origin}/?variant=following`);
    else await until(() => run("!!document.documentElement.dataset.closed"), "Home ready");
    const launcher = (expected, description) =>
      until(async () => (await visible("launcher")) === expected, description);
    await launcher(false, "Sidebar ready");
    await run(`const rail = document.querySelector("${sidebar}");
      const link = document.querySelector("${shortcut}");
      const floating = document.querySelector("#launcher");
      rail.style.transition = "transform 100ms linear";
      rail.style.transform = "translateX(-150vw)"`);
    await launcher(true, "Sidebar slid offscreen");
    await run('rail.style.transform = ""');
    await launcher(false, "Sidebar slid back onscreen");
    await run('rail.style.transform = "translateX(-150vw)"');
    await launcher(true, "Sidebar closed again");
    await run('floating.focus(); rail.style.transform = ""');
    await until(() => run('getComputedStyle(rail).transform === "none"'), "Sidebar returned");
    assert.equal(await run("document.activeElement === floating"), true);
    assert.equal(await visible("launcher"), true);
    // Headless Firefox can retain activeElement without dispatching focus events.
    await run(`floating.blur();
      if (!document.hasFocus()) window.dispatchEvent(new Event("focus"))`);
    await launcher(false, "Launcher released focus");

    await run(`const clip = document.createElement("div");
      link.replaceWith(clip); clip.append(link);
      link.style.cssText = "display:block;width:60px;height:30px";
      clip.style.cssText = "overflow:hidden;width:0;flex:none"`);
    await launcher(true, "Zero-width wrapper clips a nonempty link");
    await run('clip.style.width = "90px"');
    await launcher(false, "Wrapper reopened");
    await run('link.style.height = "0"');
    await launcher(true, "Empty link");
    await run(`link.style.height = "30px";
      clip.style.height = "40px";
      link.style.marginTop = "100px"`);
    await launcher(true, "Link clipped below the sidebar");
    await run('clip.style.overflowY = "auto"');
    await launcher(false, "Short scrollable sidebar still reaches the link");
    assert.equal(await run("clip.scrollTop"), 0);
    await run("link.focus()");
    await until(() => run("clip.scrollTop > 0"), "Keyboard focus scrolls to the link");
    assert.equal(await visible("launcher"), false);
  });
}
