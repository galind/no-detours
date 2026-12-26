import { setTimeout as delay } from "node:timers/promises";
import { firefox, until } from "./firefox.mjs";

export async function openYouTube(t, stock = false) {
  const { send, navigate, evaluate, press } = await firefox(t, undefined, { stock });
  const { context: page } = await send("browsingContext.create", { type: "tab" });
  const yt = (expression) => evaluate(page, expression);
  await send("browsingContext.setViewport", {
    context: page,
    viewport: { width: 1440, height: 900 },
  });
  await navigate(page, "https://www.youtube.com/?hl=en&gl=US");
  // Some regions show a consent dialog. Decline optional cookies in this disposable profile.
  await until(
    () =>
      yt(
        '!!document.querySelector("ytd-consent-bump-v2-lightbox button, ytd-browse[page-subtype=home]")',
      ),
    "YouTube Home",
  );
  await delay(1000);
  await yt(`Array.from(document.querySelectorAll("ytd-consent-bump-v2-lightbox button"))
      .find(button => button.innerText === "Reject all")?.click()`);
  await delay(1500);
  await until(
    () =>
      yt(
        'document.readyState==="complete" && document.querySelector("input[name=search_query]")?.checkVisibility() && !document.querySelector("tp-yt-iron-overlay-backdrop[opened], [aria-modal=true]")?.checkVisibility()',
      ),
    "YouTube Home ready",
  );
  return { send, navigate, page, yt, press };
}
