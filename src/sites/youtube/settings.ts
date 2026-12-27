import { preferences } from "../settings";

export const { defaults, save, watchSettings, watchSite } = preferences("youtube", {
  enabled: true,
  foldComments: true,
  counts: true,
});
