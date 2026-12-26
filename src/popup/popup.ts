import * as x from "../sites/x/settings";
import * as youtube from "../sites/youtube/settings";

function element<T extends HTMLElement = HTMLElement>(selector: string) {
  const match = document.querySelector<T>(selector);
  if (!match) throw new Error(`Missing popup element ${selector}`);
  return match;
}

const { author = "No Detours contributors", version } = browser.runtime.getManifest();
element("#maker").textContent = author;
element("#project").ariaLabel = `Made by ${author}, view No Detours on GitHub (opens in a new tab)`;
element("#version").textContent = `v${version}`;
element("#releases").ariaLabel = `Version ${version}, view releases on GitHub (opens in a new tab)`;

const settings = element("#settings");
const details = element("#details");
const info = element("#info");
const back = element("#back");

function showDetails(open: boolean) {
  settings.hidden = open;
  info.hidden = open;
  details.hidden = !open;
  back.hidden = !open;
  (open ? back : info).focus();
}

info.addEventListener("click", () => showDetails(true));
back.addEventListener("click", () => showDetails(false));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !details.hidden) {
    event.preventDefault();
    showDetails(false);
  }
});

const features = element<HTMLFieldSetElement>("#features");
const watch = element<HTMLFieldSetElement>("#watch");
const state = element("#state");
const error = element('[role="alert"]');
const master = element<HTMLInputElement>("#enabled");
master.role = "switch";
const saved = { x: x.defaults, youtube: youtube.defaults };
type Site = keyof typeof saved;
let site: Site = "x";
let ready = false;
let access = true;

function render() {
  const onYouTube = site === "youtube";
  const needsAccess = onYouTube && !access;
  const name = onYouTube ? "YouTube" : "X";
  for (const id of ["x", "youtube"]) {
    element(`#${id}`).ariaPressed = String(site === id);
    element(`#${id}-info`).hidden = site !== id;
  }
  const topic = `What changes on ${name}`;
  element("#heading").textContent = topic;
  info.ariaLabel = info.title = topic;
  features.hidden = onYouTube;
  watch.hidden = !onYouTube;
  element("#access").hidden = !needsAccess;
  const enabled = saved[site].enabled;
  master.disabled = !ready || needsAccess;
  master.checked = enabled && !master.disabled;
  master.ariaLabel = `Enable No Detours on ${name}`;
  state.textContent = needsAccess ? "Access needed" : `${enabled ? "On" : "Off"} for ${name}`;
  features.disabled = !ready || !saved.x.enabled;
  watch.disabled = !ready || !access || !saved.youtube.enabled;
  for (const input of settings.querySelectorAll<HTMLInputElement>("input[type=radio]")) {
    const value =
      input.name === "foldComments"
        ? saved.youtube.foldComments
        : saved.x[input.name as keyof typeof saved.x];
    input.checked = String(value) === input.value;
  }
}

function showError(message: string) {
  error.textContent = message;
  error.hidden = false;
}

for (const id of ["x", "youtube"] as const) {
  element(`#${id}`).addEventListener("click", () => {
    site = id;
    render();
  });
}

settings.addEventListener("change", async (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  error.hidden = true;
  try {
    if (input === master) {
      await (site === "x"
        ? x.save("enabled", input.checked)
        : youtube.save("enabled", input.checked));
    } else if (input.name === "foldComments") {
      await youtube.save("foldComments", input.value === "true");
    } else if (input.name === "width") {
      const width = Number(input.value);
      if (!x.isWidth(width)) throw new Error("Invalid timeline width");
      await x.save("width", width);
    } else if (input.name === "navigation") {
      if (!x.isNavigation(input.value)) throw new Error("Invalid navigation mode");
      await x.save("navigation", input.value);
    } else if (input.name === "counts") {
      await x.save("counts", input.value === "true");
    }
  } catch {
    render();
    showError("Couldn’t save that change. Please try again.");
  }
});

// Asking the active tab for its site needs neither the tabs permission nor its URL.
async function activeSite(): Promise<Site> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id && (await browser.tabs.sendMessage(tab.id, "active-site")) === "youtube")
    return "youtube";
  return "x";
}

Promise.all([
  activeSite().catch(() => "x" as const),
  browser.permissions.contains({ origins: ["https://www.youtube.com/*"] }),
  x.watchSettings((values) => {
    saved.x = values;
    if (ready) render();
  }),
  youtube.watchSettings((values) => {
    saved.youtube = values;
    if (ready) render();
  }),
])
  .then(([active, allowed]) => {
    site = active;
    access = allowed;
    ready = true;
    render();
  })
  .catch(() => {
    state.textContent = "Unavailable";
    showError("Couldn’t load your settings. Reopen No Detours to retry.");
  });
