import { usable, visible } from "../visibility";

const recommendations =
  /^(For you|Discover|Explore|Para ti|Descubrir|Explorar|Per a tu|Descobreix|Explora)$/i;
const subscriptions = /^(Following|Siguiendo|Seguint)$/i;
const dialogs = 'dialog[open], [role="dialog"], [role="alertdialog"]';
// Exclude the scroll arrows that Reddit slots beside its feed choices.
const feedButtons = ':scope > button:not([slot="back-button"], [slot="forward-button"])';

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
let picker: HTMLElement | null = null;
let hiddenTab: HTMLButtonElement | undefined;
const observer = new MutationObserver(findPicker);
const tabChanges = new MutationObserver(updateTabs);

function findPicker() {
  const group = document.getElementById("feed-tab-group");
  if (picker === group) return;
  tabChanges.disconnect();
  picker = group;
  if (picker) {
    tabChanges.observe(picker, {
      childList: true,
      subtree: true,
      characterData: true,
      attributeFilter: [
        "aria-selected",
        "aria-label",
        "class",
        "hidden",
        "disabled",
        "aria-disabled",
      ],
    });
  }
  updateTabs();
}

function stop() {
  pending = false;
  events?.abort();
}

function label(tab: Element) {
  return (tab.ariaLabel || tab.textContent).trim();
}

function updateTabs() {
  const tabs = picker?.matches("faceplate-tabgroup:defined") ? picker : null;
  const buttons = [...(tabs?.querySelectorAll<HTMLButtonElement>(feedButtons) ?? [])];
  const selected = buttons.find((button) =>
    button.matches('[aria-selected="true"], .tab-selected'),
  );
  const following = buttons.find((button) => subscriptions.test(label(button)));
  // Keep the active feed visible even if Reddit ignores the click or restores another tab.
  const onFollowing = !!following && selected === following && usable(following);
  const forYou = onFollowing
    ? buttons.find((button) => recommendations.test(label(button)))
    : undefined;
  document.documentElement.toggleAttribute(
    "data-nd-reddit-single-tab",
    onFollowing && buttons.length === (forYou ? 2 : 1) && !tabs?.querySelector(":scope > a"),
  );
  if (hiddenTab !== forYou) {
    hiddenTab?.removeAttribute("data-nd-reddit-for-you");
    forYou?.setAttribute("data-nd-reddit-for-you", "");
    hiddenTab = forYou;
  }
  if (!pending) return;
  if (location.href !== start || navigator.userActivation.hasBeenActive) return stop();
  if (document.readyState === "loading" || document.hidden) return;
  if (document.activeElement && !document.activeElement.matches("body, html")) return stop();
  const login = document.getElementById("login-button");
  if (login && visible(login)) return stop();
  if (!tabs) return;
  if ([...document.querySelectorAll(dialogs)].some(visible)) return stop();
  if (!selected || !following || !visible(selected) || !usable(following)) return;
  stop();
  if (recommendations.test(label(selected))) following.click();
}

export function preferFollowing(enabled: boolean) {
  if (!enabled) {
    observer.disconnect();
    tabChanges.disconnect();
    picker = null;
    stop();
    events = undefined;
    updateTabs();
    return;
  }
  if (events) return;
  events = new AbortController();
  observer.observe(document, { childList: true, subtree: true });
  findPicker();
  void customElements.whenDefined("faceplate-tabgroup").then(updateTabs);
  if (!pending) return;
  const { signal } = events;
  document.addEventListener("DOMContentLoaded", updateTabs, { signal });
  document.addEventListener("visibilitychange", updateTabs, { signal });
  window.addEventListener("pagehide", stop, { signal });
  window.addEventListener("popstate", stop, { signal });
  window.addEventListener("wheel", stop, { passive: true, signal });
  window.addEventListener("input", stop, { capture: true, signal });
  updateTabs();
}
