export const defaults = {
  enabled: true,
  following: true,
  recent: true,
  forYou: true,
  suggestions: true,
  promoted: true,
  whoToFollow: true,
  trends: true,
  grok: true,
  premium: true,
  navigation: true,
  counts: true,
};

export type Settings = typeof defaults;
export type Preference = keyof Settings;
const keys = Object.keys(defaults) as Preference[];

// Store switches separately so a stale popup cannot overwrite unrelated choices.
export function save(key: Preference, value: boolean) {
  return browser.storage.local.set({ [`x.${key}`]: value });
}

export async function watchSettings(apply: (settings: Settings) => void) {
  let revision = 0;
  async function load() {
    const current = ++revision;
    const values = await browser.storage.local.get(keys.map((key) => `x.${key}`));
    if (revision !== current) return;
    const settings = { ...defaults };
    for (const key of keys) {
      const value: unknown = values[`x.${key}`];
      if (typeof value === "boolean") settings[key] = value;
    }
    apply(settings);
  }
  browser.storage.local.onChanged.addListener((changes) => {
    if (keys.some((key) => `x.${key}` in changes)) void load().catch(() => {});
  });
  await load();
}
