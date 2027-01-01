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

const { version } = browser.runtime.getManifest();
element("#version").textContent = `v${version}`;
element("#releases").ariaLabel = `Version ${version}, view releases on GitHub (opens in a new tab)`;

const settings = element("#settings");
const details = element("#details");
const info = element("#info");
const back = element("#back");

const ids = ["x", "youtube", "instagram", "reddit"] as const;
type Site = (typeof ids)[number];

const topics = (["overview", ...ids] as const).map((id) => {
  const tab = element<HTMLButtonElement>(`#${id}-tab`);
  const panel = element(`#${tab.getAttribute("aria-controls")}`);
  // The text-only panel needs a focus stop between its tab and the footer links.
  panel.tabIndex = 0;
  return { id, tab, panel };
});

function selectTopic(id: Site | "overview") {
  for (const { id: topic, tab, panel } of topics) {
    const active = id === topic;
    tab.ariaSelected = String(active);
    tab.tabIndex = active ? 0 : -1;
    panel.hidden = !active;
  }
}

// Only the selected tab belongs to the Tab sequence. Arrow keys move within the list.
topics.forEach(({ id, tab }, index) => {
  tab.addEventListener("click", () => selectTopic(id));
  tab.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const count = topics.length;
    const next = {
      ArrowLeft: (index + count - 1) % count,
      ArrowRight: (index + 1) % count,
      Home: 0,
      End: count - 1,
    }[event.key];
    if (next === undefined) return;
    const target = topics[next];
    if (!target) return;
    event.preventDefault();
    selectTopic(target.id);
    target.tab.focus();
  });
});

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
  if (event.key === "Escape" && !details.hidden && !event.defaultPrevented) {
    event.preventDefault();
    showDetails(false);
  }
});

type Store<T extends object> = ReturnType<typeof preferences<T>>;

function sitePanel<T extends { enabled: boolean; counts: boolean }>(
  id: Site,
  name: string,
  host: string,
  store: Store<T>,
  countsLabel: string,
) {
  const button = element<HTMLButtonElement>(`#${id}`);
  const toggle = element<HTMLInputElement>(`#${id}-enabled`);
  toggle.role = "switch";
  const panel = element(`#${id}-panel`);
  const fields = element<HTMLFieldSetElement>(`#${id}-panel fieldset`);
  const access = element(`#${id}-panel .access`);
  const instructions = element(`#${id}-panel .access p`);
  const status = element(`#${id}-panel [role=status]`);
  const caption = element(`#${id}-summary`);
  const error = element(`#${id}-panel + [role=alert]`);
  const permission = { origins: [`https://${host}/*`] };
  const controls = new Map<keyof T, HTMLSelectElement>();
  let allowed = false;
  let saved = store.defaults;

  function setError(message = "") {
    error.textContent = message;
    error.hidden = !message;
  }

  // Keep the original value types when saving native select options.
  function choice<K extends keyof T & string>(
    key: K,
    title: string,
    options: readonly (readonly [T[K], string])[],
  ) {
    const row = document.createElement("label");
    const select = document.createElement("select");
    select.id = `${id}-${key}`;
    for (const [value, label] of options) select.add(new Option(label, String(value)));
    select.addEventListener("change", () => {
      const option = options[select.selectedIndex];
      if (!option || select.matches(":disabled")) return;
      selectTopic(id);
      setError();
      store.save(key, option[0]).catch(saveFailed);
    });
    controls.set(key, select);
    row.append(title, select);
    fields.append(row);
  }

  function render() {
    toggle.disabled = !allowed;
    toggle.checked = allowed && saved.enabled;
    fields.disabled = !toggle.checked;
    fields.hidden = !allowed;
    access.hidden = allowed;
    caption.classList.toggle("warning", !allowed);
    caption.textContent = !allowed ? "Access needed" : saved.enabled ? "" : "Off · Settings saved";
    for (const [key, select] of controls) select.value = String(saved[key]);
  }

  function saveFailed() {
    render();
    setError(`Couldn’t save ${name} settings. Try again.`);
  }

  function loadFailed() {
    toggle.disabled = true;
    fields.disabled = true;
    caption.textContent = "Settings unavailable";
    caption.classList.add("warning");
    setError(`Couldn’t load ${name} settings. Reopen No Detours to retry.`);
  }

  function expand(open: boolean) {
    panel.hidden = !open;
    button.ariaExpanded = String(open);
    selectTopic(
      open ? id : (ids.find((other) => !element(`#${other}-panel`).hidden) ?? "overview"),
    );
  }

  button.addEventListener("click", () => expand(Boolean(panel.hidden)));
  toggle.addEventListener("change", () => {
    selectTopic(id);
    setError();
    store.save("enabled", toggle.checked).catch(saveFailed);
  });
  instructions.textContent = `Allow No Detours on ${host}, then reload the site.`;
  element(`#${id}-panel .access button`).addEventListener("click", async () => {
    selectTopic(id);
    try {
      if (await browser.permissions.request(permission)) {
        allowed = true;
        render();
        status.hidden = false;
        status.textContent = `Access granted. Reload ${name}.`;
        if (!panel.hidden && !settings.hidden) toggle.focus();
        return;
      }
    } catch {
      // Firefox also supports restoring access from the add-on's Permissions page.
    }
    instructions.classList.add("warning");
    instructions.textContent = `Try again or allow ${name} in about:addons → No Detours → Permissions.`;
  });

  return {
    choice,
    async load() {
      choice("counts", countsLabel, [
        [false, "Visible"],
        [true, "Hidden"],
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
        if (button.disabled) setError();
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
  x: sitePanel("x", "X", "x.com", x, "Engagement counts"),
  youtube: sitePanel("youtube", "YouTube", "www.youtube.com", youtube, "Like counts"),
  instagram: sitePanel(
    "instagram",
    "Instagram",
    "www.instagram.com",
    instagram,
    "Like & comment counts",
  ),
  reddit: sitePanel("reddit", "Reddit", "www.reddit.com", reddit, "Scores & counts"),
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
