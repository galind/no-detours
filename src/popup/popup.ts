import { type Preference, save, watchSettings } from "../sites/x/settings";

function element<T extends HTMLElement = HTMLElement>(selector: string) {
  const match = document.querySelector<T>(selector);
  if (!match) throw new Error(`Missing popup element ${selector}`);
  return match;
}

const features = element<HTMLFieldSetElement>("fieldset");
const state = element("#state");
const error = element('[role="alert"]');
const master = element<HTMLInputElement>("#enabled");
const controls = new Map<Preference, HTMLInputElement>([["enabled", master]]);

const options = {
  wide: "Wider reading area",
  navigation: "Simplify navigation",
  counts: "Hide engagement counts",
} satisfies Record<Exclude<Preference, "enabled">, string>;

const appearance = element("#appearance");
for (const key of Object.keys(options) as (keyof typeof options)[]) {
  const label = document.createElement("label");
  label.textContent = options[key];
  const input = document.createElement("input");
  input.type = "checkbox";
  input.id = key;
  controls.set(key, input);
  label.append(input);
  appearance.append(label);
}

function showError(message: string) {
  error.textContent = message;
  error.hidden = false;
}

for (const [key, input] of controls) {
  input.role = "switch";
  input.addEventListener("change", async () => {
    error.hidden = true;
    const checked = input.checked;
    try {
      await save(key, checked);
    } catch {
      input.checked = !checked;
      showError("Couldn’t save that change. Please try again.");
    }
  });
}

watchSettings((settings) => {
  for (const [key, input] of controls) input.checked = settings[key];
  master.disabled = false;
  features.disabled = !settings.enabled;
  state.textContent = settings.enabled ? "Enabled on X" : "Disabled on X";
}).catch(() => showError("Couldn’t load your settings. Reopen No Detours to retry."));
