// Store switches separately so a stale popup cannot overwrite unrelated choices.
export function preferences<K extends string>(site: string, defaults: Record<K, boolean>) {
  const keys = Object.keys(defaults) as K[];
  const names = keys.map((key) => `${site}.${key}`);

  function save(key: K, value: boolean) {
    return browser.storage.local.set({ [`${site}.${key}`]: value });
  }

  async function watchSettings(apply: (settings: Record<K, boolean>) => void) {
    let revision = 0;
    async function load() {
      const current = ++revision;
      const values = await browser.storage.local.get(names);
      if (revision !== current) return;
      const settings = { ...defaults };
      for (const key of keys) {
        const value: unknown = values[`${site}.${key}`];
        if (typeof value === "boolean") settings[key] = value;
      }
      apply(settings);
    }
    browser.storage.local.onChanged.addListener((changes) => {
      if (names.some((name) => name in changes)) void load().catch(() => {});
    });
    await load();
  }

  return { defaults, save, watchSettings };
}
