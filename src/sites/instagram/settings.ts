import { preferences } from "../settings";

const widths = [470, 600, 720, 840] as const;
type Width = (typeof widths)[number];

export function isWidth(value: unknown): value is Width {
  return widths.some((width) => value === width);
}

export const { defaults, save, watchSettings } = preferences(
  "instagram",
  { enabled: true, width: 720 as Width },
  {
    legacyKeys: [],
    normalize(values) {
      if (!isWidth(values["instagram.width"])) delete values["instagram.width"];
    },
  },
);
