import { homeTabs, label, popularLabels, recentLabels, ui } from "./selectors";
import type { Settings } from "./settings";

function press(target: HTMLElement, key: "Escape" | "ArrowDown") {
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true }),
  );
}

// Home may be mounted before its selected tab or sort menu is hydrated.
export function timeline() {
  let list: Element | undefined;
  let hidden: HTMLElement | null = null;
  let requested: HTMLElement | undefined;
  let sorted: HTMLElement | undefined;
  let retrySelection = 0;
  let waiting = 0;
  let opening = 0;
  let settings: Settings;
  let ownedMenu: HTMLElement | undefined;

  function clearMenu() {
    window.clearTimeout(opening);
    window.clearTimeout(waiting);
    waiting = 0;
    ownedMenu?.removeAttribute("data-nd-sort-menu");
    ownedMenu = undefined;
  }

  function markTab(next: HTMLElement | null) {
    if (hidden === next) return;
    hidden?.removeAttribute("data-nd-for-you");
    hidden = next;
    hidden?.setAttribute("data-nd-for-you", "");
  }

  function reset() {
    window.clearTimeout(retrySelection);
    clearMenu();
    markTab(null);
    list = requested = sorted = undefined;
  }

  function chooseRecent(tab: HTMLElement) {
    for (const menu of document.querySelectorAll<HTMLElement>(ui.menu)) {
      const owner = menu.getAttribute("aria-labelledby");
      if (owner && owner !== tab.id) continue;
      if (tab.dataset.pinnedTimeline && !owner) continue;
      if (owner) {
        ownedMenu = menu;
        menu.setAttribute("data-nd-sort-menu", "");
      }
      const options = Array.from(menu.querySelectorAll<HTMLElement>(ui.choice));
      const recent = options.find((item) => recentLabels.includes(label(item)));
      if (!recent || recent.matches(ui.unavailable)) continue;
      // Some legacy sheet dialogs have no association with the triggering tab.
      if (!owner && !options.some((item) => popularLabels.includes(label(item)))) continue;
      const checked = recent.matches(ui.checked);
      clearMenu();
      if (checked) press(recent, "Escape");
      else recent.click();
      return;
    }
  }

  function canAct(tab: HTMLElement) {
    return (
      tab.isConnected &&
      !document.hidden &&
      /^\/home\/?$/.test(location.pathname) &&
      !tab.matches(ui.unavailable) &&
      !document.querySelector(ui.menu) &&
      !document.activeElement?.matches(ui.editor)
    );
  }

  // X can paint an interactive-looking tab before attaching its event handlers.
  // Allow one retry only when the first event produced no menu at all.
  function openSort(tab: HTMLElement, retry: boolean) {
    if (!canAct(tab) || !tab.matches(ui.selected)) return;
    waiting = window.setTimeout(() => {
      const missed = !ownedMenu && !document.querySelector(ui.menu);
      if (ownedMenu?.isConnected) press(ownedMenu, "Escape");
      clearMenu();
      if (missed && retry) openSort(tab, false);
    }, 1500);
    if (tab.dataset.pinnedTimeline) press(tab, "ArrowDown");
    else tab.click();
  }

  function update(records?: MutationRecord[]) {
    if (!settings?.enabled || document.readyState === "loading" || document.hidden) return;
    if (!/^\/home\/?$/.test(location.pathname)) {
      if (list) reset();
      return;
    }
    if (!list?.isConnected) {
      reset();
      list = Array.from(document.querySelectorAll(ui.tabs)).find((node) => homeTabs(node));
      if (!list) return;
    } else if (records && !waiting && !records.some((record) => list?.contains(record.target))) {
      // Ignore scrolling and post updates while the header is stable.
      return;
    }
    const tabs = homeTabs(list);
    if (!tabs) {
      reset();
      return;
    }
    const { following, forYou } = tabs;
    const wrapper = forYou.parentElement;
    markTab(
      settings.forYou
        ? wrapper?.parentElement === list && wrapper.childElementCount === 1
          ? wrapper
          : forYou
        : null,
    );

    if (!following.matches(ui.selected)) {
      clearMenu();
      sorted = undefined;
      if (
        settings.following &&
        forYou.matches(ui.selected) &&
        requested !== following &&
        canAct(following)
      ) {
        requested = following;
        following.click();
        window.clearTimeout(retrySelection);
        retrySelection = window.setTimeout(() => {
          if (
            requested === following &&
            canAct(following) &&
            forYou.matches(ui.selected) &&
            !following.matches(ui.selected)
          )
            following.click();
        }, 1200);
      }
      return;
    }
    window.clearTimeout(retrySelection);
    requested = undefined;
    if (!settings.recent || following.matches(ui.unavailable)) return;
    if (waiting) return chooseRecent(following);
    if (sorted === following) return;
    if (!following.matches(ui.sortTrigger) && !following.querySelector(ui.chevron)) return;
    if (document.querySelector(ui.menu)) return;

    sorted = following;
    opening = window.setTimeout(() => openSort(following, true), 120);
  }

  return {
    update,
    configure(next: Settings) {
      if (!next.enabled || !next.recent) clearMenu();
      if (!next.enabled) reset();
      if (!next.recent) sorted = undefined;
      if (!next.following) requested = undefined;
      settings = next;
      update();
    },
  };
}
