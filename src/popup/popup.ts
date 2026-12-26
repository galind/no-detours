import { defaults, isWidth, type Settings, save, watchSettings } from "../sites/x/settings";

function element<T extends HTMLElement = HTMLElement>(selector: string) {
  const match = document.querySelector<T>(selector);
  if (!match) throw new Error(`Missing popup element ${selector}`);
  return match;
}

const settings = element("#settings");
const details = element("#details");
const info = element("#info");
const back = element("#back");

function showDetails(open: boolean) {
  settings.hidden = open;
  details.hidden = !open;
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
const controls = settings.querySelectorAll("input");
let saved = defaults;

function render(values: Settings) {
  saved = values;
  for (const input of controls) {
    const value = values[input.name as keyof Settings];
    input.checked = input === master ? values.enabled : String(value) === input.value;
  }
  master.disabled = false;
  features.disabled = !values.enabled;
  state.textContent = values.enabled ? "Enabled on X" : "Disabled on X";
}

function showError(message: string) {
  error.textContent = message;
  error.hidden = false;
}

for (const input of controls) {
  input.addEventListener("change", async () => {
    error.hidden = true;
    try {
      if (input === master) {
        await save("enabled", input.checked);
      } else if (input.name === "width") {
        const width = Number(input.value);
        if (!isWidth(width)) throw new Error("Invalid timeline width");
        await save("width", width);
      } else if (input.name === "navigation" || input.name === "counts") {
        await save(input.name, input.value === "true");
      }
    } catch {
      render(saved);
      showError("Couldn’t save that change. Please try again.");
    }
  });
}

watchSettings(render).catch(() =>
  showError("Couldn’t load your settings. Reopen No Detours to retry."),
);
