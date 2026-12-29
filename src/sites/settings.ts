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

  async function watchSettings(
    apply: (settings: T, ready: boolean) => void,
    readFailed?: () => void,
  ) {
    let snapshot: Record<string, unknown> = {};
    let state: "reading" | "ready" | "failed" = "reading";

    function render() {
      // Normalize a copy so deleting a preset can still reveal its legacy fallback.
      const values = { ...snapshot };
      options?.normalize(values);
      const settings = { ...defaults };
      for (const key of keys) {
        const value: unknown = values[`${site}.${key}`];
        if (typeof value === typeof defaults[key]) settings[key] = value as T[typeof key];
      }
      apply(settings, state === "ready");
    }

    async function load(retry = false): Promise<void> {
      state = "reading";
      try {
        // Changes received during startup win over a stale read, including
        // deletions (kept as undefined). Subsequent events need no extra read.
        const stored = await browser.storage.local.get(names);
        snapshot = { ...stored, ...snapshot };
      } catch {
        if (retry) return load();
        state = "failed";
        readFailed?.();
        return;
      }
      state = "ready";
      render();
    }

    browser.storage.local.onChanged.addListener((changes) => {
      if (!names.some((name) => name in changes)) return;
      for (const name of names) {
        if (changes[name]) snapshot[name] = changes[name].newValue;
      }
      // Never enable a site from a partial snapshot. An explicit Off is safe
      // immediately, even when the initial read is still pending or failed.
      if (state === "ready" || changes[`${site}.enabled`]?.newValue === false) render();
      if (state === "failed") void load();
    });
    // Retry a transient startup failure once. After that, wait for a site change.
    await load(true);
  }

  // Only content scripts answer the popup, even when the site is switched off.
  function watchSite(apply: (settings: T) => void) {
    browser.runtime.onMessage.addListener((message) => {
      if (message === "active-site") return Promise.resolve(site);
    });
    void watchSettings(apply);
  }

  return { defaults, save, watchSettings, watchSite };
}
