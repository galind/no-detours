import { preferences } from "../settings";

const widths = [600, 720, 840, 960] as const;
type Width = (typeof widths)[number];

export function isWidth(value: unknown): value is Width {
  return widths.some((width) => value === width);
}

// Only user choices belong here. Older filter keys are deliberately ignored.
export const { defaults, save, watchSettings } = preferences(
  "x",
  { enabled: true, width: 720 as Width, navigation: true, counts: true },
  {
    legacyKeys: ["wide"],
    normalize(values) {
      // Honor the previous Standard/Wide choice until a preset is selected.
      if (!isWidth(values["x.width"])) {
        values["x.width"] = values["x.wide"] === false ? 600 : undefined;
      }
    },
  },
);
