import { navigationLinks } from "../visibility";
import { inspect, labelAttributes, updateRows } from "./feed";
import { ui } from "./selectors";
import { settings } from "./settings";
import { timeline } from "./timeline";

const home = timeline();
const shortcuts = navigationLinks(updateChat);

function updateChat() {
  const root = document.documentElement;
  const links = root.matches('[data-nd~="navigation"]')
    ? [...document.querySelectorAll(ui.chat)]
    : [];
  // An inactive Firefox window can retain focus without matching :focus-within.
  const focused = !document.hasFocus() && document.activeElement?.closest(ui.dock);
  root.toggleAttribute("data-nd-chat", !!shortcuts.find(links) && !focused);
}

function sidebarChanged({ type, attributeName, target }: MutationRecord) {
  // The sidebar lives outside the reading columns. Ignore virtual row updates.
  if (type !== "childList" && attributeName !== "href" && attributeName !== "data-app-frame-nav")
    return false;
  return !(target instanceof Element && target.closest("main, aside, article"));
}

const observer = new MutationObserver((records) => {
  navigate(records);
  if (records.some(sidebarChanged)) updateChat();
  updateRows(records);
});

// During hydration X can strip extension attributes from <html> after document_start.
// Watch just those attributes. Reapply them without restarting the Home automation.
let active = "";
function applyAppearance() {
  const root = document.documentElement;
  if (root.getAttribute("data-nd") !== active) root.setAttribute("data-nd", active);
  updateChat();
  root.toggleAttribute("data-nd-home", /^\/home\/?$/.test(location.pathname));
  root.toggleAttribute("data-nd-thread", /\/status\/\d+/.test(location.pathname));
}
const appearance = new MutationObserver(applyAppearance);
let path = "";
function navigate(event?: Event | MutationRecord[]) {
  if (!active) return;
  if (path !== location.pathname) {
    path = location.pathname;
    applyAppearance();
    home.update();
  } else {
    home.update(Array.isArray(event) ? event : undefined);
  }
}

let events: AbortController | undefined;
settings.watchSite(({ enabled, width, navigation, counts }) => {
  const root = document.documentElement;
  if (!enabled) {
    events?.abort();
    events = undefined;
    appearance.disconnect();
    shortcuts.disconnect();
    observer.disconnect();
    active = "";
    path = "";
    root.removeAttribute("data-nd-chat");
    root.removeAttribute("data-nd-home");
    root.removeAttribute("data-nd-thread");
    root.removeAttribute("data-nd");
    home.stop();
    return;
  }
  active = [
    "enabled",
    width > 600 && `wide width-${width}`,
    navigation !== "standard" && "navigation",
    navigation === "minimal" && "minimal",
    counts && "counts",
  ]
    .filter(Boolean)
    .join(" ");
  if (events) return applyAppearance();

  events = new AbortController();
  const { signal } = events;
  document.addEventListener("DOMContentLoaded", navigate, { signal });
  document.addEventListener("visibilitychange", navigate, { signal });
  window.addEventListener("popstate", navigate, { signal });
  window.addEventListener("pageshow", navigate, { signal });
  window.addEventListener("focus", updateChat, { signal });
  appearance.observe(root, {
    attributeFilter: ["data-nd", "data-nd-home", "data-nd-thread", "data-nd-chat"],
  });
  observer.observe(document, {
    childList: true,
    subtree: true,
    characterData: true,
    attributeFilter: [
      ...labelAttributes,
      "data-app-frame-nav",
      "data-page-header",
      "aria-selected",
      "aria-disabled",
      "disabled",
      "aria-haspopup",
      "aria-labelledby",
      "aria-controls",
      "data-nd-for-you",
      "data-nd-single-tab",
      "data-active",
      "data-pinned-timeline",
    ],
  });
  inspect(root);
  navigate();
});
