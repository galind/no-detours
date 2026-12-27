import { navigationLinks } from "../visibility";
import { label, ui } from "./selectors";
import { watchSite } from "./settings";
import { timeline } from "./timeline";

const home = timeline();
const shortcuts = navigationLinks(updateChat);

function updateChat() {
  const root = document.documentElement;
  const links = root.matches('[data-nd~="navigation"]')
    ? [...document.querySelectorAll(ui.chat)]
    : [];
  root.toggleAttribute("data-nd-chat", !!shortcuts.find(links));
}

// Text is inspected only on UI labels in newly rendered rows, never on post bodies.
function classify(node: Element) {
  const inRow = !!node.closest(ui.row) && !node.closest(ui.text);
  if (node.matches("a")) {
    // A disclosure links to the advertiser just before the post's More menu.
    node.toggleAttribute(
      "data-nd-ad",
      inRow &&
        node.matches(ui.disclosure) &&
        /^\/[a-z_0-9]{1,20}$/i.test(node.getAttribute("href") ?? "") &&
        /^(ad|promoted|anuncio|publicidad|publicitat|sponsorisé|anzeige|patrocinado|広告)$/.test(
          label(node),
        ),
    );
  }
  if (node.matches(ui.heading)) {
    const text = inRow && !node.closest(ui.post) ? label(node) : "";
    node.toggleAttribute(
      "data-nd-people",
      /^(who to follow|you might like|a quién seguir|a qui seguir)$/.test(text),
    );
    node.toggleAttribute(
      "data-nd-discover",
      /^(discover more|more posts|explore more|suggested posts|recommended for you|descubre más|descobreix més)$/.test(
        text,
      ),
    );
  }
  if (node.matches(ui.social) || node.hasAttribute("data-nd-suggested")) {
    node.toggleAttribute(
      "data-nd-suggested",
      inRow &&
        node.matches(ui.social) &&
        /^(suggested (post|for you)|recommended for you|you might like|because you follow .+|te puede gustar)$/.test(
          label(node),
        ),
    );
  }
}

function inspect(node: Element) {
  if (node.matches(ui.marker)) classify(node);
  for (const marker of node.querySelectorAll(ui.marker)) classify(marker);
}

const labelAttributes = ["href", "data-testid", "data-icon", "aria-label", "data-index"];
const observer = new MutationObserver((records) => {
  navigate(records);
  let navigationChanged = false;
  const changed = new Set<Element>();
  for (const record of records) {
    // The sidebar lives outside the reading columns. Ignore virtual row updates.
    if (
      !navigationChanged &&
      (record.type === "childList" ||
        record.attributeName === "href" ||
        record.attributeName === "data-app-frame-nav")
    ) {
      navigationChanged = !(
        record.target instanceof Element && record.target.closest("main, aside, article")
      );
    }
    if (record.attributeName && !labelAttributes.includes(record.attributeName)) continue;
    const parent = record.target instanceof Element ? record.target : record.target.parentElement;
    if (!parent?.isConnected) continue;
    if (record.type === "characterData" || record.attributeName === "aria-label") {
      const marker = parent.closest(ui.marker);
      if (marker) classify(marker);
      continue;
    }
    // A disclosure depends on a sibling button. Batch structural changes to the
    // same virtual row instead of scanning the feed or each newly added child.
    const row = parent.closest(ui.row);
    if (row) {
      changed.add(row);
    } else {
      for (const node of record.addedNodes) {
        if (node instanceof Element) changed.add(node);
      }
    }
  }
  if (navigationChanged) updateChat();
  for (const node of changed) inspect(node);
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
document.addEventListener("DOMContentLoaded", navigate, { once: true });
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
watchSite((settings) => {
  const root = document.documentElement;
  if (!settings.enabled) {
    appearance.disconnect();
    shortcuts.disconnect();
    observer.disconnect();
    document.removeEventListener("visibilitychange", navigate);
    window.removeEventListener("popstate", navigate);
    window.removeEventListener("pageshow", navigate);
    active = "";
    path = "";
    root.removeAttribute("data-nd-chat");
    root.removeAttribute("data-nd-home");
    root.removeAttribute("data-nd-thread");
    root.removeAttribute("data-nd");
    home.stop();
    return;
  }
  const starting = !active;
  active = [
    "enabled",
    settings.width > 600 && `wide width-${settings.width}`,
    settings.navigation !== "standard" && "navigation",
    settings.navigation === "minimal" && "minimal",
    settings.counts && "counts",
  ]
    .filter(Boolean)
    .join(" ");
  applyAppearance();
  if (starting) {
    appearance.observe(root, {
      attributeFilter: ["data-nd", "data-nd-home", "data-nd-thread", "data-nd-chat"],
    });
    document.addEventListener("visibilitychange", navigate);
    window.addEventListener("popstate", navigate);
    window.addEventListener("pageshow", navigate);
    observer.observe(document, {
      childList: true,
      subtree: true,
      characterData: true,
      attributeFilter: [
        ...labelAttributes,
        "data-app-frame-nav",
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
  }
});
