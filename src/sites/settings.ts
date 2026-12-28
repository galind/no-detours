// Store preferences separately so a stale popup cannot overwrite unrelated choices.
export function preferences<T extends object>(
  site: string,
  defaults: T,
  options?: { legacyKeys?: string[]; normalize(values: Record<string, unknown>): void },
) {
  const keys = Object.keys(defaults) as (keyof T & string)[];
  const names = [...keys, ...(options?.legacyKeys ?? [])].map((key) => `${site}.${key}`);

  function save<K extends keyof T & string>(key: K, value: T[K]) {
    return browser.storage.local.set({ [`${site}.${key}`]: value });
  }

  async function watchSettings(apply: (settings: T) => void) {
    let revision = 0;
    async function load() {
      const current = ++revision;
      const values = await browser.storage.local.get(names);
      if (revision !== current) return;
      options?.normalize(values);
      const settings = { ...defaults };
      for (const key of keys) {
        const value: unknown = values[`${site}.${key}`];
        if (typeof value === typeof defaults[key]) settings[key] = value as T[typeof key];
      }
      apply(settings);
    }
    browser.storage.local.onChanged.addListener((changes) => {
      if (names.some((name) => name in changes)) void load().catch(() => {});
    });
    await load();
  }

  // Only content scripts answer the popup, even when the site is switched off.
  function watchSite(apply: (settings: T) => void) {
    browser.runtime.onMessage.addListener((message) => {
      if (message === "active-site") return Promise.resolve(site);
    });
    watchSettings(apply).catch(() => {
      /* Keep the native interface if storage is unavailable. */
    });
  }

  return { defaults, save, watchSettings, watchSite };
}
