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

let running = false;
document.addEventListener("DOMContentLoaded", navigate, { once: true });
let path = "";
function navigate(event?: Event | MutationRecord[]) {
  if (!running) return;
  if (path !== location.pathname) {
    path = location.pathname;
    document.documentElement.toggleAttribute("data-nd-thread", /\/status\/\d+/.test(path));
    home.update();
  } else {
    home.update(Array.isArray(event) ? event : undefined);
  }
}
watchSettings((settings) => {
  const root = document.documentElement;
  if (!settings.enabled) {
    observer.disconnect();
    document.removeEventListener("visibilitychange", navigate);
    window.removeEventListener("popstate", navigate);
    window.removeEventListener("pageshow", navigate);
    running = false;
    path = "";
    root.removeAttribute("data-nd-thread");
    root.removeAttribute("data-nd");
    home.configure(settings);
    return;
  }
  root.setAttribute(
    "data-nd",
    Object.keys(settings)
      .filter((key) => settings[key as keyof typeof settings])
      .join(" "),
  );
  if (!running) {
    running = true;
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
  home.configure(settings);
}).catch(() => {
  /* Keep the native interface if storage is unavailable. */
});
