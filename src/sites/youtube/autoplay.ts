const playlist = "ytd-playlist-panel-renderer:not([hidden]), ytd-queue-renderer:not([hidden])";
const ad = ".ad-showing, .ad-interrupting";

function standalone() {
  return (
    location.pathname === "/watch" &&
    !new URLSearchParams(location.search).get("list") &&
    !document.querySelector(playlist)
  );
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
      if (!player || player.matches(ad) || !standalone()) return;

      pending?.abort();
      const countdown = new AbortController();
      pending = countdown;
      const stop = () => countdown.abort();
      const options = { signal: countdown.signal };

      // YouTube can reveal an existing overlay or build it after the media event.
      const cancel = () => {
        const button = player.querySelector<HTMLButtonElement>(
          ".ytp-autonav-endscreen-countdown-overlay .ytp-autonav-endscreen-upnext-cancel-button",
        );
        if (
          !button ||
          button.closest("[hidden], [inert], [aria-hidden=true]") ||
          button.matches(":disabled, [aria-disabled=true]") ||
          !button.checkVisibility({ visibilityProperty: true, opacityProperty: true })
        )
          return;
        stop();
        if (standalone() && !player.matches(ad)) button.click();
      };
      const observer = new MutationObserver(cancel);
      const timeout = window.setTimeout(stop, 8000);
      countdown.signal.addEventListener("abort", () => {
        observer.disconnect();
        window.clearTimeout(timeout);
      });
      player.addEventListener("transitionend", cancel, options);
      video.addEventListener("play", stop, options);
      document.addEventListener("yt-navigate-start", stop, options);
      window.addEventListener("popstate", stop, options);
      observer.observe(player, {
        childList: true,
        subtree: true,
        attributeFilter: [
          "style",
          "class",
          "aria-hidden",
          "hidden",
          "disabled",
          "aria-disabled",
          "inert",
        ],
      });
      cancel();
    },
    { capture: true, signal },
  );
}
