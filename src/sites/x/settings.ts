import { preferences } from "../settings";

export const widths = [600, 720, 840, 960] as const;
type Width = (typeof widths)[number];
type Navigation = "standard" | "simple" | "minimal";

export function isWidth(value: unknown): value is Width {
  return widths.some((width) => value === width);
}

export function isNavigation(value: unknown): value is Navigation {
  return value === "standard" || value === "simple" || value === "minimal";
}

// Only user choices belong here. Older filter keys are deliberately ignored.
export const { defaults, save, watchSettings, watchSite } = preferences(
  "x",
  { enabled: true, width: 720 as Width, navigation: "simple" as Navigation, counts: true },
  {
    legacyKeys: ["wide"],
    normalize(values) {
      // Honor the previous Standard/Wide choice until a preset is selected.
      if (!isWidth(values["x.width"])) {
        values["x.width"] = values["x.wide"] === false ? 600 : undefined;
      }
      // Older versions saved false for Standard and true for Simple.
      if (!isNavigation(values["x.navigation"])) {
        values["x.navigation"] = values["x.navigation"] === false ? "standard" : "simple";
      }
    },
  },
);
