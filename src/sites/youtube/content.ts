import { watchAutoplay } from "./autoplay";
import { watchSettings } from "./settings";

// Let the popup identify its active tab even when filtering is switched off.
browser.runtime.onMessage.addListener((message) => {
  if (message === "active-site") return Promise.resolve("youtube");
});

const links = [
  ["/feed/subscriptions", "M6 3h12M4 6h16M3 9h18v12H3zM10 12l5 3-5 3z"],
  ["/playlist?list=WL", "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2"],
  ["/feed/playlists", "M3 5h16M3 10h16M3 15h8M15 14l6 3.5-6 3.5z"],
  ["/feed/history", "M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l4 2"],
] as const;

function labels() {
  switch (document.documentElement.lang.split("-")[0]) {
    case "ca":
      return ["Subscripcions", "Mira més tard", "Llistes", "Historial", "Comentaris"];
    case "es":
      return ["Suscripciones", "Ver más tarde", "Listas", "Historial", "Comentarios"];
    default:
      return ["Subscriptions", "Watch later", "Playlists", "History", "Comments"];
  }
}

function shortcuts() {
  const nav = document.createElement("nav");
  nav.id = "nd-shortcuts";
  nav.ariaLabel = "YouTube";
  const names = labels();
  links.forEach(([href, path], index) => {
    const link = document.createElement("a");
    link.href = href;
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("aria-hidden", "true");
    const shape = document.createElementNS(icon.namespaceURI, "path");
    shape.setAttribute("d", path);
    icon.append(shape);
    link.append(icon, names[index] ?? "");
    nav.append(link);
  });
  return nav;
}

function disclosure() {
  const button = document.createElement("button");
  button.type = "button";
  button.id = "nd-comments";
  button.textContent = labels()[4] ?? "Comments";
  button.setAttribute("aria-controls", "comments");
  button.ariaExpanded = "false";
  button.addEventListener("click", () => {
    button.ariaExpanded = String(button.ariaExpanded !== "true");
  });
  return button;
}

let folded = false;
let currentVideo: string | null = null;
let control: HTMLElement | undefined;
const mounts = new MutationObserver(navigate);

function navigate() {
  mounts.disconnect();
  const root = document.documentElement;
  const path = location.pathname;
  const query = new URLSearchParams(location.search);
  const watch = path === "/watch" || path.startsWith("/live/");
  const video = watch ? (query.get("v") ?? path) : null;
  const home = path === "/";
  root.dataset.ndYoutube = home ? "home" : watch ? "watch" : "browse";
  const comments = watch && folded && !query.has("lc") && !location.hash;
  const id = home ? "nd-shortcuts" : comments ? "nd-comments" : "";
  if (control && (control.id !== id || video !== currentVideo)) {
    control.remove();
    control = undefined;
  }
  currentVideo = video;
  if (!id || document.readyState === "loading") return;

  // Watch only direct mount points. Feed rows, comments and player updates are irrelevant.
  const manager = document.querySelector("ytd-page-manager");
  if (manager) {
    mounts.observe(manager, { childList: true });
    for (const page of manager.children) {
      if (page.matches("ytd-browse, ytd-watch-flexy")) {
        mounts.observe(page, { attributeFilter: ["page-subtype", "hidden"], childList: true });
      }
    }
  }
  if (home) {
    const page = document.querySelector('ytd-browse[page-subtype="home"]:not([hidden])');
    if (!page) return control?.remove();
    control ??= shortcuts();
    if (control.parentElement !== page) page.prepend(control);
  } else {
    const below = document.querySelector("ytd-watch-flexy:not([hidden]) #below");
    if (!below) return control?.remove();
    mounts.observe(below, { childList: true });
    const section = below.querySelector("ytd-comments#comments");
    if (!section) return control?.remove();
    if (section.contains(document.activeElement)) return;
    control ??= disclosure();
    if (section.previousElementSibling !== control) section.before(control);
  }
}

let events: AbortController | undefined;
watchSettings(({ enabled, foldComments }) => {
  if (!enabled) {
    events?.abort();
    events = undefined;
    mounts.disconnect();
    control?.remove();
    control = undefined;
    delete document.documentElement.dataset.ndYoutube;
    return;
  }
  folded = foldComments;
  if (!events) {
    events = new AbortController();
    const { signal } = events;
    for (const name of ["DOMContentLoaded", "yt-navigate-finish", "yt-page-data-updated"]) {
      document.addEventListener(name, navigate, { signal });
    }
    window.addEventListener("popstate", navigate, { signal });
    window.addEventListener("pageshow", navigate, { signal });
    window.addEventListener("hashchange", navigate, { signal });
    watchAutoplay(signal);
  }
  navigate();
}).catch(() => {
  /* Keep the native interface if storage is unavailable. */
});
