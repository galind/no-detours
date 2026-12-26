// Only user choices belong here. Older filter keys are deliberately ignored.
const switches = {
  enabled: true,
  navigation: true,
  counts: true,
};

const widths = [600, 720, 840, 960] as const;
export type Settings = typeof switches & { width: (typeof widths)[number] };
export const defaults: Settings = { ...switches, width: 720 };
const keys = Object.keys(switches) as (keyof typeof switches)[];
const storageKeys = [...keys.map((key) => `x.${key}`), "x.width", "x.wide"];

export function isWidth(value: unknown): value is Settings["width"] {
  return widths.some((width) => value === width);
}

// Store preferences separately so a stale popup cannot overwrite unrelated choices.
export function save<K extends keyof Settings>(key: K, value: Settings[K]) {
  return browser.storage.local.set({ [`x.${key}`]: value });
}

export async function watchSettings(apply: (settings: Settings) => void) {
  let revision = 0;
  async function load() {
    const current = ++revision;
    const values = await browser.storage.local.get(storageKeys);
    if (revision !== current) return;
    const settings = { ...defaults };
    for (const key of keys) {
      const value: unknown = values[`x.${key}`];
      if (typeof value === "boolean") settings[key] = value;
    }
    // Honor the previous Standard/Wide choice until a preset is selected.
    const width: unknown = values["x.width"];
    if (isWidth(width)) settings.width = width;
    else if (values["x.wide"] === false) settings.width = 600;
    apply(settings);
  }
  browser.storage.local.onChanged.addListener((changes) => {
    if (storageKeys.some((key) => key in changes)) void load().catch(() => {});
  });
  await load();
}
