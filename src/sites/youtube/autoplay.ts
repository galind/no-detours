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

function rendered(node: Element) {
  if (!usable(node)) return false;
  const { width, height } = node.getBoundingClientRect();
  return width > 0 && height > 0;
}

function activeEnd(player: Element, video: HTMLVideoElement, id: string) {
  const page = player.closest("ytd-watch-flexy");
  if (!video.ended || !page?.isConnected || player.id !== "movie_player" || player.matches(ad))
    return false;
  const current = page.getAttribute("video-id");
  if (current && current !== id) return false;
  // A second stream can finish under the same player. Leave ambiguous players alone.
  const main = [...player.querySelectorAll("video.html5-main-video")].filter(rendered);
  return main.length === 1 && main[0] === video;
}

// Use the one-off Cancel action. The player's autoplay switch persists across visits.
export function watchAutoplay(signal: AbortSignal) {
  let pending: AbortController | undefined;
  signal.addEventListener("abort", () => pending?.abort());
  document.addEventListener(
    "ended",
    (event) => {
      const video = event.target;
      if (!event.isTrusted || !(video instanceof HTMLVideoElement)) return;
      const player = video.closest("ytd-watch-flexy #movie_player");
      if (!player) return;
      const id = standaloneVideo();
      if (!id || !activeEnd(player, video, id)) return;
      pending?.abort();

      const countdown = new AbortController();
      pending = countdown;
      const stop = () => countdown.abort();
      const options = { signal: countdown.signal };

      // The player can survive a video change, as can old hidden countdowns.
      const cancel = () => {
        if (!activeEnd(player, video, id)) return stop();
        const button = [...player.querySelectorAll<HTMLElement>(cancelButton)].find(
          (node) => rendered(node) && getComputedStyle(node).pointerEvents !== "none",
        );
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
