import { preferences } from "../settings";

// Reddit's native grid has no single fixed width.
export const widths = [0, 600, 720, 840] as const;
type Width = (typeof widths)[number];

export const settings = preferences(
  "reddit",
  { enabled: true, width: 720 as Width, counts: true },
  {
    normalize(values) {
      if (!widths.some((width) => width === values["reddit.width"])) delete values["reddit.width"];
    },
  },
);
