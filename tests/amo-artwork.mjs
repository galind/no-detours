import { writeFile } from "node:fs/promises";
import { firefox, until } from "./firefox.mjs";

// Run in a disposable extension tab. Both frames load the actual popup so each
// theme uses Firefox's own fonts, controls, icon and layout at screenshot size.
function layout() {
  document.body.style.cssText = `
    width:1280px; max-width:none; position:relative; height:800px;
    display:flex; align-items:center; justify-content:space-between; padding:0 62px;
    background:linear-gradient(#fff0cc,#ffce7e)`;
  document.body.innerHTML = `
    <svg viewBox="0 0 1280 800" style="position:absolute;inset:0">
      <circle cx="640" cy="228" r="77" fill="#e34923"/>
      <path d="M0 278 136 208 798 482V600H0Z" fill="#c65d2d"/>
      <path d="M508 502 1014 192 1280 264V600H508Z" fill="#873826"/>
      <path d="M0 433 640 504 1280 424V800H0Z" fill="#2b2521"/>
      <path fill="#fff1c8" d="M616 504H664L889 800H391Z"/>
      <path fill="#2b2521" d="M640 530L780 800H500Z"/>
      <path fill="#fff1c8" d="M636 565H644L648 596H632ZM629 623H651L658 672H622ZM615 718H665L677 800H603Z"/>
    </svg>
    <iframe src="popup.html" style="color-scheme:light"></iframe>
    <iframe src="popup.html" style="color-scheme:dark"></iframe>`;
  for (const frame of document.querySelectorAll("iframe")) {
    frame.style.cssText += `
      position:relative; width:344px; zoom:1.4; border:none; border-radius:12px;
      box-shadow:0 9px 23px #2b1d1440,0 1px 5px #2b1d1426`;
  }
}

async function show(help) {
  if (help) {
    document.querySelector("svg").remove();
    document.body.style.background = "linear-gradient(135deg,#f8ead0,#efe1c9)";
    document.body.style.padding = "0 120px";
  }
  const [light, dark] = document.querySelectorAll("iframe");
  for (const frame of [light, dark]) {
    const doc = frame.contentDocument;
    const click = (id) => doc.getElementById(id).click();
    await doc.fonts.ready;
    if (help) {
      frame.style.zoom = 4 / 3;
      if (frame === dark) click("instagram");
      click("info");
    } else if (frame === light) {
      click("x");
    } else {
      click("youtube");
      click("reddit");
    }
    doc.activeElement.blur();
    frame.style.height = `${doc.body.offsetHeight + 1}px`;
  }
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  for (const frame of [light, dark]) {
    const bounds = frame.getBoundingClientRect();
    if (
      bounds.top < 0 ||
      bounds.bottom > 800 ||
      frame.contentWindow.innerHeight < frame.contentDocument.body.offsetHeight
    )
      throw new Error("Popup does not fit the listing screenshot");
  }
}

export async function artwork(t) {
  const { popup, send, panel } = await firefox(t, "<!doctype html>", {
    dark: true,
    background: true,
  });
  const save = (name, data) => writeFile(`artifacts/amo-${name}.png`, Buffer.from(data, "base64"));
  const png = await panel(`(async () => {
    const logo = document.querySelector("h1 img");
    await logo.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    canvas.getContext("2d").drawImage(logo, 0, 0, 128, 128);
    return canvas.toDataURL();
  })()`);
  await save("icon-128", png.split(",")[1]);
  await panel(`(${layout})()`);
  await until(
    () =>
      panel(`Array.from(document.querySelectorAll("iframe"),
    frame => frame.contentDocument.querySelector("#settings")?.ariaBusy).join() === "false,false"`),
    "Listing popups loaded",
  );
  for (const name of ["settings", "help"]) {
    await panel(`(${show})(${name === "help"})`);
    const { data } = await send("browsingContext.captureScreenshot", {
      context: popup,
      origin: "document",
      clip: { type: "box", x: 0, y: 0, width: 1280, height: 800 },
    });
    await save(name, data);
  }
}
