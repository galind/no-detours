import { preferences } from "../settings";

export const { defaults, save, watchSettings } = preferences("youtube", {
  enabled: true,
  foldComments: true,
});
