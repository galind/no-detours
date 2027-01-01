import { filterControls } from "./controls";
import { preferFollowing } from "./following";
import { settings } from "./settings";

settings.watchSite(({ enabled, width, counts }) => {
  const root = document.documentElement;
  if (enabled) {
    root.dataset.ndReddit = width ? String(width) : "native";
  } else {
    delete root.dataset.ndReddit;
  }
  root.toggleAttribute("data-nd-reddit-counts", enabled && counts);
  filterControls(enabled, counts);
  preferFollowing(enabled);
});
