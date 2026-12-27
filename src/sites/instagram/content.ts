import { inspect, updateRows } from "./feed";
import { openHome, preferFollowing } from "./following";
import { clearLayout, updateLayout } from "./layout";
import { watchSettings } from "./settings";

browser.runtime.onMessage.addListener((message) => {
  if (message === "active-site") return Promise.resolve("instagram");
});

function navigate(event?: Event | MutationRecord[]) {
  const root = document.documentElement;
  const home = location.pathname === "/";
  const view = home ? "home" : "browse";
  if (root.dataset.ndInstagram !== view) {
    root.dataset.ndInstagram = view;
    // Older Firefox releases signal in-page navigation through DOM changes.
    // Watch for disclosure edits only while the Home feed is active.
    observer.observe(document, {
      childList: true,
      subtree: true,
      characterData: home,
      attributeFilter: home
        ? [
            "href",
            "aria-label",
            "hidden",
            "role",
            "aria-hidden",
            "aria-disabled",
            "aria-selected",
            "aria-pressed",
            "aria-current",
            "aria-expanded",
            "inert",
          ]
        : ["href"],
    });
    if (home) inspect(root);
    else clearLayout();
  }
  preferFollowing();
  if (!home) return;
  if (Array.isArray(event)) {
    updateRows(event);
    if (
      event.every(({ target }) => {
        const el = target instanceof Element ? target : target.parentElement;
        return el?.closest('article, [role="article"], [role="dialog"]');
      })
    )
      return;
  }
  updateLayout();
}

const observer = new MutationObserver(navigate);

let events: AbortController | undefined;
watchSettings(({ enabled, width }) => {
  if (!enabled) {
    events?.abort();
    events = undefined;
    observer.disconnect();
    clearLayout();
    delete document.documentElement.dataset.ndInstagram;
    delete document.documentElement.dataset.ndInstagramWidth;
    return;
  }
  document.documentElement.dataset.ndInstagramWidth = String(width);
  if (events) return;
  events = new AbortController();
  const { signal } = events;
  document.addEventListener("DOMContentLoaded", navigate, { signal });
  document.addEventListener("visibilitychange", navigate, { signal });
  window.addEventListener("click", openHome, { capture: true, signal });
  window.addEventListener("popstate", navigate, { signal });
  window.addEventListener("pageshow", navigate, { signal });
  window.addEventListener("focus", updateLayout, { signal });
  window.addEventListener("resize", updateLayout, { signal });
  window.navigation?.addEventListener("currententrychange", navigate, { signal });
  navigate();
}).catch(() => {
  /* Keep the native interface if storage is unavailable. */
});
