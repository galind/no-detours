import { usable, visible } from "../visibility";

const recommendations =
  /^(For you|Discover|Explore|Para ti|Descubrir|Explorar|Per a tu|Descobreix|Explora)$/i;
const subscriptions = /^(Following|Siguiendo|Seguint)$/i;
const dialogs = 'dialog[open], [role="dialog"], [role="alertdialog"]';

const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
// Only a fresh, plain Home visit. Never override a feed URL, sort, Back or
// a later visit in the same document. Reddit remembers the chosen tab itself.
const start = location.href;
let pending =
  location.pathname === "/" &&
  !location.search &&
  !location.hash &&
  !entry?.redirectCount &&
  entry?.type !== "back_forward";
let events: AbortController | undefined;
const observer = new MutationObserver(selectFollowing);

function stop() {
  pending = false;
  observer.disconnect();
  events?.abort();
}

function label(tab: Element) {
  return (tab.ariaLabel || tab.textContent).trim();
}

function selectFollowing() {
  if (!pending) return;
  if (location.href !== start || navigator.userActivation.hasBeenActive) return stop();
  if (document.readyState === "loading" || document.hidden) return;
  if (document.activeElement && !document.activeElement.matches("body, html")) return stop();
  const login = document.getElementById("login-button");
  if (login && visible(login)) return stop();
  const tabs = document.getElementById("feed-tab-group");
  if (!tabs?.matches("faceplate-tabgroup:defined")) return;
  if ([...document.querySelectorAll(dialogs)].some(visible)) return stop();
  const selected = tabs.querySelector(':scope > button:is([aria-selected="true"], .tab-selected)');
  const following = [...tabs.querySelectorAll<HTMLButtonElement>(":scope > button")].find(
    (button) => subscriptions.test(label(button)),
  );
  if (!selected || !following || !visible(selected) || !usable(following)) return;
  stop();
  if (recommendations.test(label(selected))) following.click();
}

export function preferFollowing(enabled: boolean) {
  if (!enabled) return stop();
  if (!pending || events) return;
  events = new AbortController();
  const { signal } = events;
  document.addEventListener("DOMContentLoaded", selectFollowing, { signal });
  document.addEventListener("visibilitychange", selectFollowing, { signal });
  window.addEventListener("pagehide", stop, { signal });
  window.addEventListener("popstate", stop, { signal });
  window.addEventListener("wheel", stop, { passive: true, signal });
  window.addEventListener("input", stop, { capture: true, signal });
  observer.observe(document, {
    childList: true,
    subtree: true,
    attributeFilter: ["aria-selected", "hidden", "disabled"],
  });
  void customElements.whenDefined("faceplate-tabgroup").then(selectFollowing);
  selectFollowing();
}
