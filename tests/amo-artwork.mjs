import { readFile, writeFile } from "node:fs/promises";
import listing from "../docs/amo/listing.json" with { type: "json" };
import { firefox, until } from "./firefox.mjs";

async function capture({ popup, send }, width, height) {
  const { data } = await send("browsingContext.captureScreenshot", {
    context: popup,
    origin: "document",
    clip: { type: "box", x: 0, y: 0, width, height },
  });
  return data;
}

async function save(name, data) {
  await writeFile(`artifacts/amo-${name}.png`, Buffer.from(data, "base64"));
}

// Capture the built popup at twice its normal size before composing the gallery.
async function snapshot(session) {
  const height = await session.panel(`(async () => {
    document.activeElement.blur();
    document.body.style.zoom = "2";
    await document.fonts.ready;
    await document.querySelector("h1 img").decode();
    const box = document.body.getBoundingClientRect();
    if (box.width !== 688) throw new Error("Unexpected popup width");
    return Math.ceil(box.height);
  })()`);
  return capture(session, 688, height);
}

// This runs in the disposable preview tab after all popup captures are complete.
async function layout(name, landscape, images) {
  const overview = name === "overview";
  const help = name === "help";
  document.body.style.cssText = `
    width:1280px; max-width:none; position:relative; height:800px; isolation:isolate;
    display:flex; align-items:center; justify-content:space-between; padding:0 52px`;
  document.body.innerHTML = landscape;
  const art = document.querySelector("svg");
  art.style.cssText = "position:absolute;inset:0;z-index:-1;width:100%;height:100%;stroke:none";
  art.classList.toggle("pair", !overview);
  art.classList.toggle("dusk", help);
  if (overview) {
    const title = document.createElement("h1");
    title.style.cssText = `
      display:block;position:absolute;left:64px;top:148px;
      font:700 106px/.98 Georgia,serif;letter-spacing:-.059em;color:#152f2c`;
    title.innerHTML = 'Back to<br><em style="color:#aa391a">your day.</em>';
    document.body.append(title);
  }
  for (const data of images) {
    const img = document.createElement("img");
    img.src = `data:image/png;base64,${data}`;
    img.style.cssText = `
      width:${overview ? 599 : help ? 523 : 533}px; border-radius:22px;
      box-shadow:0 20px 50px -12px #29182e55,0 2px 6px #34192416,0 0 0 1px #19233524`;
    if (overview) img.style.cssText += "position:absolute;right:62px;top:150px";
    document.body.append(img);
    await img.decode();
  }
  await document.fonts.ready;
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  for (const image of document.images) {
    const bounds = image.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > 800 || bounds.right > 1280)
      throw new Error("Popup does not fit the listing screenshot");
  }
}

export async function artwork(t) {
  // Use separate profiles so each example has its own active tab and saved switches.
  const fixtureVersion = listing.publicVersion;
  const light = await firefox(t, "<!doctype html>", {
    site: "youtube",
    background: true,
    fixtureVersion,
  });
  const dark = await firefox(t, "<!doctype html>", { site: "x", dark: true, fixtureVersion });
  const ready = ({ panel }) =>
    until(() => panel('document.querySelector("#settings")?.ariaBusy === "false"'), "Popup ready");
  await ready(light);
  for (const size of [32, 64, 128]) {
    const png = await light.panel(`(async () => {
      const logo = document.querySelector("h1 img");
      await logo.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = ${size};
      canvas.getContext("2d").drawImage(logo, 0, 0, ${size}, ${size});
      return canvas.toDataURL();
    })()`);
    await save(`icon-${size}`, png.split(",")[1]);
  }
  const overview = [await snapshot(light)];
  await light.send("browsingContext.activate", { context: light.page });
  await dark.panel('browser.storage.local.set({"instagram.enabled":false})');
  for (const [session, site] of [
    [light, "youtube"],
    [dark, "x"],
  ]) {
    await session.openPopup();
    await ready(session);
    await until(
      () => session.panel(`document.querySelector("[aria-current=page]")?.id === "${site}"`),
      "Site selected",
    );
  }
  const settings = [await snapshot(light), await snapshot(dark)];
  await light.panel(
    'document.querySelector("#info").click();document.querySelector("#reddit-tab").click()',
  );
  await dark.panel(
    'document.querySelector("#info").click();document.querySelector("#instagram-tab").click()',
  );
  const help = [await snapshot(light), await snapshot(dark)];
  const landscape = await readFile("docs/amo/canyon.svg", "utf8");
  // Keep the compositor in the foreground so Firefox doesn't throttle its frames.
  await light.panel(
    "browser.tabs.getCurrent().then(tab => browser.tabs.update(tab.id, {active: true}))",
  );
  for (const [name, images] of Object.entries({ overview, settings, help })) {
    await light.panel(
      `(${layout})("${name}", ${JSON.stringify(landscape)}, ${JSON.stringify(images)})`,
    );
    await save(name, await capture(light, 1280, 800));
  }
}
