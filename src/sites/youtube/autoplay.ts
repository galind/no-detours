import { usable, visibilityAttributes } from "../visibility";

const playlist = "ytd-playlist-panel-renderer:not([hidden]), ytd-queue-renderer:not([hidden])";
const ad = ".ad-showing, .ad-interrupting";
const cancelButton =
  ".ytp-autonav-endscreen-countdown-overlay .ytp-autonav-endscreen-upnext-cancel-button";

function standaloneVideo() {
  const query = new URLSearchParams(location.search);
  if (location.pathname !== "/watch" || query.has("list") || document.querySelector(playlist))
    return null;
  return query.get("v");
}

// Use the one-off Cancel action. The player's autoplay switch persists across visits.
export function watchAutoplay(signal: AbortSignal) {
  let pending: AbortController | undefined;
  signal.addEventListener("abort", () => pending?.abort());
  document.addEventListener(
    "ended",
    (event) => {
      const video = event.target;
      if (!(video instanceof HTMLVideoElement)) return;
      const player = video.closest("ytd-watch-flexy #movie_player");
      if (!player) return;
      pending?.abort();
      const id = standaloneVideo();
      if (!id || player.matches(ad)) return;

      const countdown = new AbortController();
      pending = countdown;
      const stop = () => countdown.abort();
      const options = { signal: countdown.signal };

      // The player can survive a video change, as can old hidden countdowns.
      const cancel = () => {
        if (!player.contains(video) || player.matches(ad)) return stop();
        const button = [...player.querySelectorAll<HTMLElement>(cancelButton)].find(usable);
        if (!button) return;
        stop();
        if (standaloneVideo() === id) button.click();
      };
      const observer = new MutationObserver(cancel);
      const timeout = window.setTimeout(stop, 8000);
      countdown.signal.addEventListener("abort", () => {
        observer.disconnect();
        window.clearTimeout(timeout);
      });
      player.addEventListener("transitionend", cancel, options);
      video.addEventListener("play", stop, options);
      video.addEventListener("emptied", stop, options);
      document.addEventListener("yt-navigate-start", stop, options);
      window.addEventListener("popstate", stop, options);
      observer.observe(player, {
        childList: true,
        subtree: true,
        attributeFilter: visibilityAttributes,
      });
      cancel();
    },
    { capture: true, signal },
  );
}
