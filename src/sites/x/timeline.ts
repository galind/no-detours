import { guardFocus } from "./focus";
import { homeTabs, label, popularLabels, recentLabels, ui } from "./selectors";

function press(target: HTMLElement, key: "Escape" | "ArrowDown") {
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true }),
  );
}

function visible(node: Element) {
  return (
    !node.closest('[inert], [aria-hidden="true"]') &&
    node.checkVisibility({ visibilityProperty: true })
  );
}

function openControls(selector: string) {
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(visible);
}

function pageHasFocus() {
  const active = document.activeElement;
  return !active || active === document.body || active === document.documentElement;
}

// Home may be mounted before its selected tab or sort menu is hydrated.
export function timeline() {
  let list: Element | undefined;
  let hidden: HTMLElement | null = null;
  let requested: HTMLElement | undefined;
  let sortTrigger: HTMLElement | undefined;
  let retrySelection = 0;
  let waiting = 0;
  let opening = 0;
  let ownedMenu: HTMLElement | undefined;
  let stopGuard: (() => void) | undefined;

  function selectFollowing(tab: HTMLElement) {
    stopGuard?.();
    stopGuard = guardFocus(tab);
    tab.click();
  }

  function yieldToUser(event: Event) {
    if (!event.isTrusted) return;
    ownedMenu?.removeAttribute("data-nd-sort-menu");
    ownedMenu = undefined;
    finishSort();
  }

  function finishSort(recent?: HTMLElement) {
    window.clearTimeout(opening);
    window.clearTimeout(waiting);
    window.removeEventListener("keydown", yieldToUser, true);
    window.removeEventListener("pointerdown", yieldToUser, true);
    waiting = 0;
    const menu = ownedMenu;
    ownedMenu = undefined;
    const target = recent ?? menu;
    if (!sortTrigger || !target?.isConnected) return;
    stopGuard?.();
    // Keep an automatically opened menu hidden during its closing animation.
    stopGuard = guardFocus(sortTrigger, menu);
    if (recent && !recent.matches(ui.checked)) recent.click();
    else press(target, "Escape");
  }

  function markTab(next: HTMLElement | null) {
    if (hidden !== next) hidden?.removeAttribute("data-nd-for-you");
    hidden = next;
    hidden?.toggleAttribute("data-nd-for-you", true);
  }

  function reset() {
    window.clearTimeout(retrySelection);
    stopGuard?.();
    finishSort();
    markTab(null);
    list?.removeAttribute("data-nd-single-tab");
    list = requested = sortTrigger = undefined;
  }

  function chooseRecent(tab: HTMLElement) {
    for (const menu of openControls(ui.menu)) {
      const owner = menu.getAttribute("aria-labelledby");
      const associated =
        (tab.id && owner?.split(/\s+/).includes(tab.id)) ||
        (menu.id && tab.getAttribute("aria-controls") === menu.id);
      if (!associated && (owner || tab.dataset.pinnedTimeline)) continue;
      if (associated) {
        ownedMenu = menu;
        menu.toggleAttribute("data-nd-sort-menu", true);
      }
      if (
        !pageHasFocus() &&
        !menu.contains(document.activeElement) &&
        document.activeElement !== tab
      )
        return finishSort();
      const options = Array.from(menu.querySelectorAll<HTMLElement>(ui.choice));
      const recent = options.find((item) => recentLabels.includes(label(item)) && visible(item));
      if (!recent || recent.matches(ui.unavailable)) continue;
      // Some legacy sheet dialogs have no association with the triggering tab.
      if (!associated && !options.some((item) => popularLabels.includes(label(item)))) continue;
      return finishSort(recent);
    }
  }

  function canAct(tab: HTMLElement) {
    return (
      tab.isConnected &&
      !document.hidden &&
      /^\/home\/?$/.test(location.pathname) &&
      !tab.matches(ui.unavailable) &&
      pageHasFocus() &&
      visible(tab) &&
      !openControls(ui.menu).length &&
      !openControls(ui.modal).length
    );
  }

  // X can paint an interactive-looking tab before attaching its event handlers.
  // Allow one retry only when the first event produced no menu at all.
  function openSort(tab: HTMLElement, retry: boolean) {
    if (!canAct(tab) || !tab.matches(ui.selected)) {
      sortTrigger = undefined;
      return;
    }
    window.addEventListener("keydown", yieldToUser, true);
    window.addEventListener("pointerdown", yieldToUser, true);
    waiting = window.setTimeout(() => {
      const missed = !ownedMenu && !openControls(ui.menu).length;
      finishSort();
      if (missed && retry) openSort(tab, false);
    }, 1500);
    stopGuard?.();
    stopGuard = guardFocus(tab);
    if (tab.dataset.pinnedTimeline) press(tab, "ArrowDown");
    else tab.click();
  }

  function update(records?: MutationRecord[]) {
    if (!/^\/home\/?$/.test(location.pathname)) {
      if (list) reset();
      return;
    }
    if (document.readyState === "loading" || document.hidden) return;
    if (!list?.isConnected) {
      reset();
      list = openControls(ui.tabs).find((node) => homeTabs(node));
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
    if (sortTrigger && sortTrigger !== following) {
      finishSort();
      sortTrigger = undefined;
    }
    const wrapper = forYou.parentElement;
    // Never leave an active For You feed behind a hidden tab if selection fails.
    const target =
      wrapper?.parentElement === list && wrapper.childElementCount === 1 ? wrapper : forYou;
    markTab(forYou.matches(ui.selected) ? null : target);
    list.toggleAttribute(
      "data-nd-single-tab",
      !!hidden && !tabs.hasLists && following.matches(ui.selected),
    );

    if (!following.matches(ui.selected)) {
      finishSort();
      sortTrigger = undefined;
      if (forYou.matches(ui.selected) && requested !== following && canAct(following)) {
        requested = following;
        selectFollowing(following);
        window.clearTimeout(retrySelection);
        retrySelection = window.setTimeout(() => {
          if (
            requested === following &&
            canAct(following) &&
            forYou.matches(ui.selected) &&
            !following.matches(ui.selected)
          )
            selectFollowing(following);
        }, 1200);
      }
      return;
    }
    window.clearTimeout(retrySelection);
    requested = undefined;
    if (following.matches(ui.unavailable)) return;
    if (waiting) return chooseRecent(following);
    if (sortTrigger === following) return;
    if (!following.matches(ui.sortTrigger) && !following.querySelector(ui.chevron)) return;
    sortTrigger = following;
    opening = window.setTimeout(() => openSort(following, true), 120);
  }

  return { update, stop: reset };
}
