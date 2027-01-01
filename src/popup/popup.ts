import { settings as instagram, widths as instagramWidths } from "../sites/instagram/settings";
import { settings as reddit, widths as redditWidths } from "../sites/reddit/settings";
import type { preferences } from "../sites/settings";
import { settings as x, widths as xWidths } from "../sites/x/settings";
import { settings as youtube } from "../sites/youtube/settings";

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

const guide = element<HTMLSelectElement>("#guide");
const error = element('[role="alert"]');
const ids = ["x", "youtube", "instagram", "reddit"] as const;
type Site = (typeof ids)[number];

function showTopic() {
  element("#overview").hidden = guide.value !== "overview";
  for (const id of ids) element(`#${id}-info`).hidden = id !== guide.value;
}

function showDetails(open: boolean) {
  if (open) showTopic();
  settings.hidden = open;
  info.hidden = open;
  details.hidden = !open;
  back.hidden = !open;
  (open ? back : info).focus();
}
guide.addEventListener("change", showTopic);
info.addEventListener("click", () => showDetails(true));
back.addEventListener("click", () => showDetails(false));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !details.hidden && !event.defaultPrevented) {
    event.preventDefault();
    showDetails(false);
  }
});

const errors = new Map<Site, string>();
function setError(id: Site, message?: string) {
  if (message) errors.set(id, message);
  else if (!errors.delete(id)) return;
  error.textContent = [...errors.values()].join(" ");
  error.hidden = !errors.size;
}

type Store<T extends object> = ReturnType<typeof preferences<T>>;

function sitePanel<T extends { enabled: boolean; counts: boolean }>(
  id: Site,
  name: string,
  host: string,
  store: Store<T>,
) {
  const button = element<HTMLButtonElement>(`#${id}`);
  const toggle = element<HTMLInputElement>(`#${id}-enabled`);
  toggle.role = "switch";
  const panel = element(`#${id}-panel`);
  const fields = element<HTMLFieldSetElement>(`#${id}-panel fieldset`);
  const access = element(`#${id}-panel .access`);
  const status = element(`#${id}-panel [role=status]`);
  const caption = element(`#${id}-summary`);
  const summary = caption.textContent;
  const permission = { origins: [`https://${host}/*`] };
  const controls = new Map<keyof T, HTMLSelectElement>();
  let allowed = false;
  let saved = store.defaults;

  // Keep the original value types when saving native select options.
  function choice<K extends keyof T & string>(
    key: K,
    title: string,
    options: readonly (readonly [T[K], string])[],
  ) {
    const row = document.createElement("label");
    const wrap = document.createElement("span");
    wrap.className = "wrap";
    const select = document.createElement("select");
    select.id = `${id}-${key}`;
    for (const [value, label] of options) select.add(new Option(label, String(value)));
    select.addEventListener("change", () => {
      const option = options[select.selectedIndex];
      if (!option || select.matches(":disabled")) return;
      guide.value = id;
      setError(id);
      store.save(key, option[0]).catch(saveFailed);
    });
    controls.set(key, select);
    wrap.append(select);
    row.append(title, wrap);
    fields.append(row);
  }

  function render() {
    toggle.disabled = !allowed;
    toggle.checked = allowed && saved.enabled;
    fields.disabled = !toggle.checked;
    fields.hidden = !allowed;
    access.hidden = allowed;
    caption.classList.toggle("warning", !allowed);
    caption.textContent = !allowed
      ? "Access needed"
      : saved.enabled
        ? summary
        : "Off · Settings saved";
    for (const [key, select] of controls) select.value = String(saved[key]);
  }

  function saveFailed() {
    render();
    setError(id, `Couldn’t save your ${name} settings. Please try again.`);
  }

  function loadFailed() {
    toggle.disabled = true;
    fields.disabled = true;
    caption.textContent = "Settings unavailable";
    caption.classList.add("warning");
    setError(id, `Couldn’t load your ${name} settings. Reopen No Detours to retry.`);
  }

  function expand(open: boolean) {
    panel.hidden = !open;
    button.ariaExpanded = String(open);
    settings.classList.toggle(
      "compact",
      settings.querySelectorAll(".panel:not([hidden])").length >= 3,
    );
    guide.value = open
      ? id
      : (ids.find((other) => !element(`#${other}-panel`).hidden) ?? "overview");
    if (!details.hidden) showTopic();
  }

  button.addEventListener("click", () => expand(Boolean(panel.hidden)));
  toggle.addEventListener("change", () => {
    setError(id);
    store.save("enabled", toggle.checked).catch(saveFailed);
  });
  element(`#${id}-panel .access p`).textContent =
    `Allow ${host} and reload ${name}. You can also use about:addons → No Detours → Permissions.`;
  element(`#${id}-panel .access button`).addEventListener("click", async () => {
    setError(id);
    try {
      if (await browser.permissions.request(permission)) {
        allowed = true;
        render();
        status.hidden = false;
        status.textContent = `Access granted. Reload ${name} to apply your settings.`;
        if (!panel.hidden && !settings.hidden) toggle.focus();
        return;
      }
    } catch {
      // Firefox also supports restoring access from the add-on's Permissions page.
    }
    setError(id, `Access to ${name} is still off. Try again or use about:addons.`);
  });

  return {
    choice,
    async load() {
      choice("counts", "Engagement counts", [
        [false, "Show"],
        [true, "Hide"],
      ]);
      try {
        allowed = await browser.permissions.contains(permission);
      } catch {
        return loadFailed();
      }
      await store.watchSettings((values, ready) => {
        // A switch-off can arrive before the rest of the saved options.
        // Keep the controls disabled until those options are known.
        if (!ready) {
          caption.textContent = "Off";
          return;
        }
        saved = values;
        if (button.disabled) setError(id);
        button.disabled = false;
        render();
      }, loadFailed);
    },
    activate() {
      button.setAttribute("aria-current", "page");
      element(`#${id} .current`).hidden = false;
      if (!button.disabled) expand(true);
    },
  };
}

const sites = {
  x: sitePanel("x", "X", "x.com", x),
  youtube: sitePanel("youtube", "YouTube", "www.youtube.com", youtube),
  instagram: sitePanel("instagram", "Instagram", "www.instagram.com", instagram),
  reddit: sitePanel("reddit", "Reddit", "www.reddit.com", reddit),
};

function widthOptions<T extends number>(values: readonly T[]) {
  return values.map((value) => [value, value === 0 ? "Native" : `${value} px`] as const);
}

sites.x.choice("width", "Feed width", widthOptions(xWidths));
sites.x.choice("navigation", "Navigation", [
  ["standard", "Standard"],
  ["simple", "Simple"],
  ["minimal", "Minimal"],
]);
sites.youtube.choice("foldComments", "Comments", [
  [false, "Open"],
  [true, "Collapsed"],
]);
sites.instagram.choice("width", "Feed width", widthOptions(instagramWidths));
sites.reddit.choice("width", "Feed width", widthOptions(redditWidths));

// Asking the active tab for its site needs neither the tabs permission nor its URL.
async function activeSite(): Promise<Site | undefined> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  const active = tab?.id && (await browser.tabs.sendMessage(tab.id, "active-site"));
  return ids.find((id) => id === active);
}

Promise.all([activeSite().catch(() => undefined), ...ids.map((id) => sites[id].load())])
  .then(([active]) => {
    if (active) sites[active].activate();
  })
  .finally(() => {
    settings.ariaBusy = "false";
  });
