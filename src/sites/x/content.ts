import { label, ui } from "./selectors";
import { watchSettings } from "./settings";
import { timeline } from "./timeline";

const home = timeline();

// Text is inspected only on UI labels in newly rendered rows, never on post bodies.
function classify(node: Element) {
  const row = node.closest<HTMLElement>(ui.row);
  if (!row || node.closest(ui.text)) return;
  const text = label(node);
  if (node.matches("a")) {
    // A disclosure links to the advertiser just before the post's More menu.
    node.toggleAttribute(
      "data-nd-ad",
      /^\/[a-z_0-9]{1,20}$/i.test(node.getAttribute("href") ?? "") &&
        /^(ad|promoted|anuncio|publicidad|publicitat|sponsorisé|anzeige|patrocinado|広告)$/.test(
          text,
        ),
    );
  } else if (node.matches(ui.heading) && !node.closest(ui.post)) {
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
  } else if (node.matches(ui.social)) {
    node.toggleAttribute(
      "data-nd-suggested",
      /^(suggested (post|for you)|recommended for you|you might like|because you follow .+|te puede gustar)$/.test(
        text,
      ),
    );
  }
}

function inspect(node: Element) {
  if (node.matches(ui.marker)) classify(node);
  for (const marker of node.querySelectorAll(ui.marker)) classify(marker);
}

const observer = new MutationObserver((records) => {
  navigate(records);
  for (const record of records) {
    if (record.type === "attributes") continue;
    const parent = record.target instanceof Element ? record.target : record.target.parentElement;
    const labelNode = parent?.closest(ui.marker);
    if (labelNode) classify(labelNode);
    for (const node of record.addedNodes) {
      if (node instanceof Element) inspect(node);
    }
  }
});

// During hydration X can strip extension attributes from <html> after document_start.
// Watch just those attributes. Reapply them without restarting the Home automation.
let active = "";
function applyAppearance() {
  const root = document.documentElement;
  if (root.getAttribute("data-nd") !== active) root.setAttribute("data-nd", active);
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
watchSettings((settings) => {
  const root = document.documentElement;
  if (!settings.enabled) {
    appearance.disconnect();
    observer.disconnect();
    document.removeEventListener("visibilitychange", navigate);
    window.removeEventListener("popstate", navigate);
    window.removeEventListener("pageshow", navigate);
    active = "";
    path = "";
    root.removeAttribute("data-nd-thread");
    root.removeAttribute("data-nd");
    home.stop();
    return;
  }
  const starting = !active;
  active = Object.entries(settings)
    .filter(([, on]) => on)
    .map(([key]) => key)
    .join(" ");
  applyAppearance();
  if (starting) {
    appearance.observe(root, { attributeFilter: ["data-nd", "data-nd-thread"] });
    document.addEventListener("visibilitychange", navigate);
    window.addEventListener("popstate", navigate);
    window.addEventListener("pageshow", navigate);
    observer.observe(document, {
      childList: true,
      subtree: true,
      characterData: true,
      attributeFilter: [
        "aria-selected",
        "aria-disabled",
        "disabled",
        "aria-haspopup",
        "data-active",
        "data-pinned-timeline",
      ],
    });
    inspect(root);
    navigate();
  }
}).catch(() => {
  /* Keep the native interface if storage is unavailable. */
});
