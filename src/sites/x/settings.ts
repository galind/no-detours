import { preferences } from "../settings";

export const widths = [600, 720, 840, 960] as const;
type Width = (typeof widths)[number];
const modes = ["standard", "simple", "minimal"] as const;
type Navigation = (typeof modes)[number];

// Only user choices belong here. Older filter keys are deliberately ignored.
export const settings = preferences(
  "x",
  { enabled: true, width: 720 as Width, navigation: "simple" as Navigation, counts: true },
  {
    legacyKeys: ["wide"],
    normalize(values) {
      // Honor the previous Standard/Wide choice until a preset is selected.
      if (!widths.some((width) => width === values["x.width"])) {
        values["x.width"] = values["x.wide"] === false ? 600 : undefined;
      }
      // Older versions saved false for Standard and true for Simple.
      if (!modes.some((mode) => mode === values["x.navigation"])) {
        values["x.navigation"] = values["x.navigation"] === false ? "standard" : "simple";
      }
    },
  },
);
