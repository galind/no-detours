import { inspect, updateRows } from "./feed";
import { openHome, preferFollowing } from "./following";
import { watchSettings } from "./settings";

browser.runtime.onMessage.addListener((message) => {
  if (message === "active-site") return Promise.resolve("instagram");
});

function navigate() {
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
      attributeFilter: home ? ["href", "aria-label", "hidden", "role", "aria-hidden"] : ["href"],
    });
    if (home) inspect(root);
  }
  preferFollowing();
}

const observer = new MutationObserver((records) => {
  navigate();
  if (location.pathname === "/") updateRows(records);
});

let events: AbortController | undefined;
watchSettings(({ enabled }) => {
  if (!enabled) {
    events?.abort();
    events = undefined;
    observer.disconnect();
    delete document.documentElement.dataset.ndInstagram;
    return;
  }
  if (events) return;
  events = new AbortController();
  const { signal } = events;
  document.addEventListener("DOMContentLoaded", navigate, { signal });
  document.addEventListener("visibilitychange", navigate, { signal });
  window.addEventListener("click", openHome, { capture: true, signal });
  window.addEventListener("popstate", navigate, { signal });
  window.addEventListener("pageshow", navigate, { signal });
  window.navigation?.addEventListener("currententrychange", navigate, { signal });
  navigate();
}).catch(() => {
  /* Keep the native interface if storage is unavailable. */
});
