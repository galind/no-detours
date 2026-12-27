import { preferences } from "../settings";

export const widths = [470, 600, 720, 840] as const;
type Width = (typeof widths)[number];

export function isWidth(value: unknown): value is Width {
  return widths.some((width) => value === width);
}

export const { defaults, save, watchSettings, watchSite } = preferences(
  "instagram",
  { enabled: true, width: 720 as Width, counts: true },
  {
    legacyKeys: [],
    normalize(values) {
      if (!isWidth(values["instagram.width"])) delete values["instagram.width"];
    },
  },
);
