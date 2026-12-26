import { preferences } from "../settings";

// Only user choices belong here. Older filter keys are deliberately ignored.
export const { defaults, save, watchSettings } = preferences("x", {
  enabled: true,
  wide: true,
  navigation: true,
  counts: true,
});
