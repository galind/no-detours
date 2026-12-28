import { preferences } from "../settings";

export const widths = [470, 600, 720, 840] as const;
type Width = (typeof widths)[number];

export const settings = preferences(
  "instagram",
  { enabled: true, width: 720 as Width, counts: true },
  {
    normalize(values) {
      if (!widths.some((width) => width === values["instagram.width"]))
        delete values["instagram.width"];
    },
  },
);
