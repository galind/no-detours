import * as instagram from "../sites/instagram/settings";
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
const state = element("#state");
const error = element('[role="alert"]');
const master = element<HTMLInputElement>("#enabled");
master.role = "switch";

function sitePanel<T extends { enabled: boolean; counts: boolean }>(
  name: string,
  host: string,
  store: {
    defaults: T;
    save(key: "enabled" | "counts", value: boolean): Promise<void>;
    watchSettings(apply: (values: T) => void): Promise<void>;
  },
) {
  return {
    name,
    host,
    allowed: false,
    saved: store.defaults,
    save: store.save,
    async load() {
      this.allowed = await browser.permissions.contains({ origins: [`https://${host}/*`] });
      await store.watchSettings((values) => {
        this.saved = values;
        if (ready) render();
      });
    },
  };
}

const sites = {
  x: sitePanel("X", "x.com", x),
  youtube: sitePanel("YouTube", "www.youtube.com", youtube),
  instagram: sitePanel("Instagram", "www.instagram.com", instagram),
};
type Site = keyof typeof sites;
const ids = Object.keys(sites) as Site[];
let site: Site = "x";
let ready = false;

function selectSite(next: Site) {
  site = next;
  const { name } = sites[site];
  for (const id of ids) {
    element(`#${id}`).ariaPressed = String(site === id);
    element(`#${id}-info`).hidden = site !== id;
  }
  const topic = `What changes on ${name}`;
  element("#heading").textContent = topic;
  info.ariaLabel = info.title = topic;
  features.ariaLabel = `${name} appearance`;
  element("#nav").hidden = site !== "x";
  element("#watch").hidden = site !== "youtube";
  element("#feed").hidden = site === "youtube";
  // Only rebuild the group on site changes. Storage updates must keep keyboard focus.
  const widths = site === "x" ? x.widths : site === "instagram" ? instagram.widths : [];
  element("#widths").replaceChildren(
    ...widths.map((width) => {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = "width";
      input.value = String(width);
      const text = document.createElement("span");
      text.textContent = input.value;
      label.append(input, text);
      return label;
    }),
  );
  render();
}

function render() {
  const { name, host, allowed, saved } = sites[site];
  const access = element("#access");
  access.hidden = allowed;
  access.textContent = `Open about:addons in Firefox. Under No Detours → Permissions, allow ${host} and reload ${name}.`;
  const { enabled } = saved;
  master.disabled = !ready || !allowed;
  master.checked = enabled && !master.disabled;
  master.ariaLabel = `Enable No Detours on ${name}`;
  state.textContent = allowed ? `${enabled ? "On" : "Off"} for ${name}` : "Access needed";
  features.hidden = !allowed;
  features.disabled = !master.checked;
  const values: Record<string, unknown> = saved;
  for (const input of features.querySelectorAll<HTMLInputElement>("input[type=radio]")) {
    input.checked = String(values[input.name]) === input.value;
  }
}

function showError(message: string) {
  error.textContent = message;
  error.hidden = false;
}

for (const id of ids) {
  element(`#${id}`).addEventListener("click", () => selectSite(id));
}

settings.addEventListener("change", async (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  error.hidden = true;
  try {
    if (input === master) {
      await sites[site].save("enabled", input.checked);
    } else if (input.name === "counts") {
      await sites[site].save("counts", input.value === "true");
    } else if (site === "youtube" && input.name === "foldComments") {
      await youtube.save("foldComments", input.value === "true");
    } else if (input.name === "width") {
      const width = Number(input.value);
      if (site === "instagram" && instagram.isWidth(width)) await instagram.save("width", width);
      else if (site === "x" && x.isWidth(width)) await x.save("width", width);
      else throw new Error("Invalid feed width");
    } else if (site === "x" && input.name === "navigation") {
      if (!x.isNavigation(input.value)) throw new Error("Invalid navigation mode");
      await x.save("navigation", input.value);
    }
  } catch {
    render();
    showError("Couldn’t save that change. Please try again.");
  }
});

// Asking the active tab for its site needs neither the tabs permission nor its URL.
async function activeSite(): Promise<Site> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  const active = tab?.id && (await browser.tabs.sendMessage(tab.id, "active-site"));
  return ids.find((id) => id === active) ?? "x";
}

Promise.all([activeSite().catch(() => "x" as const), ...ids.map((id) => sites[id].load())])
  .then(([active]) => {
    ready = true;
    selectSite(active);
  })
  .catch(() => {
    state.textContent = "Unavailable";
    showError("Couldn’t load your settings. Reopen No Detours to retry.");
  });
