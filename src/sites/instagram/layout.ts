import { inbox, visible } from "./following";

const post = 'article, [role="article"]';
const excluded = `${post}, dialog, [role="dialog"], [role="alertdialog"], form, [contenteditable="true"]`;
const selected =
  '[aria-selected="true"], [aria-pressed="true"], [aria-current="page"], [aria-current="true"]';
const control =
  'button, [role="button"], [role="tab"], [role="link"], a[href="/"], a[href^="/?variant="]';
const messages = /^(messages|mensajes|missatges|messenger|direct)$/i;

function label(node: Element) {
  return (node.ariaLabel || node.textContent || "").trim();
}

// Only match a pair of feed controls, never post actions or profile tabs. An explicit
// selection takes precedence over the address if Instagram ignores the variant.
function forYouTab(main: Element) {
  const tabs = [...main.querySelectorAll(`${control}, h2, [role="heading"]`)].filter(
    (node) =>
      !node.closest(`${excluded}, aside, [role="complementary"]`) && !node.querySelector(post),
  );
  const following = tabs.find((node) => /^(following|siguiendo|seguint)$/i.test(label(node)));
  if (!following) return;
  const active = following.matches(selected);
  if (
    !active &&
    (following.matches('[aria-selected="false"], [aria-pressed="false"]') ||
      new URLSearchParams(location.search).get("variant") !== "following")
  )
    return;
  const forYou = tabs.find((node) => /^(for you|para ti|per a tu)$/i.test(label(node)));
  if (!forYou || forYou.matches(selected)) return;
  let target = forYou;
  for (let depth = 0; depth < 3; depth++) {
    const group = target.parentElement;
    if (!group || group === main || group.querySelector(post)) return;
    if (group.contains(following)) return target;
    if (group.childElementCount !== 1) return;
    target = group;
  }
}

// The account column has the legal footer and sits next to the feed. Stop climbing
// as soon as the two branches meet, so a footer cannot hide the feed itself.
function accountRail(main: Element) {
  for (const link of main.querySelectorAll(
    'a[href*="/legal/privacy"], a[href^="https://privacycenter.instagram.com/"]',
  )) {
    if (link.closest(excluded)) continue;
    let rail = link.parentElement;
    while (rail && rail !== main && !rail.querySelector(post)) {
      const row = rail.parentElement;
      if (row?.querySelector(post)) {
        if (
          rail.querySelector('a[href*="/legal/terms"]') &&
          rail.querySelector('button, [role="button"], a img') &&
          !rail.querySelector(`${inbox}, [role="dialog"], input, textarea`)
        )
          return rail;
        break;
      }
      rail = row;
    }
  }
}

// Recent chat avatars can sit beside the button. Only include their shared
// wrapper when the rest of it is just avatars, never the whole chat dock.
function floatingLauncher(button: Element) {
  let dock: Element | null = button;
  while (dock && dock !== document.body && getComputedStyle(dock).position !== "fixed") {
    dock = dock.parentElement;
  }
  if (!dock || dock === document.body) return;

  let branch = button;
  while (branch !== dock && branch.parentElement?.childElementCount === 1) {
    branch = branch.parentElement;
  }
  const group = branch.parentElement;
  const other = `${excluded}, textarea, input, nav, [role="navigation"], a[href]:not([href^="/direct/"])`;
  if (branch === dock || !group || group.querySelector(other)) return button;

  const avatar = "img, svg image, canvas";
  for (const sibling of group.children) {
    if (sibling === branch) continue;
    if (sibling.textContent?.trim() || !(sibling.matches(avatar) || sibling.querySelector(avatar)))
      return button;
  }
  if (!group.querySelector('[aria-expanded="true"]')) return group;
}

// Icon-only navigation may have no nav landmark. Require a Home link in the
// same branch, so the floating launcher can never count as its own fallback.
function inNavigation(link: Element) {
  if (link.closest(`${excluded}, main, [role="main"], [aria-disabled="true"]`)) return false;
  for (
    let group = link.parentElement;
    group && group !== document.body;
    group = group.parentElement
  ) {
    if (group.querySelector('main, [role="main"]')) return false;
    if (group.matches('nav, [role="navigation"]') || group.querySelector('a[href="/"]'))
      return true;
  }
  return false;
}

// Instagram can collapse the sidebar without removing its links from the DOM.
let watched: Element | undefined;
const size = new ResizeObserver(() => {
  if (watched) mark("data-nd-ig-launcher", duplicateMessages());
});

function duplicateMessages() {
  const links = [...document.querySelectorAll(inbox)].filter(inNavigation);
  const sidebar = links.find(visible);
  const next = sidebar ?? links[0];
  if (watched !== next) {
    size.disconnect();
    watched = next;
    if (watched) size.observe(watched);
  }
  if (!sidebar) return;
  for (const button of document.querySelectorAll(`button, [role="button"], ${inbox}`)) {
    if (
      button === sidebar ||
      sidebar.contains(button) ||
      button.contains(sidebar) ||
      button.closest(`${excluded}, nav, [role="navigation"], [aria-expanded="true"]`) ||
      button.querySelector(`${excluded}, textarea, input`)
    )
      continue;
    const icon = button.querySelector("svg[aria-label]");
    if (messages.test(label(button)) || (icon && messages.test(icon.ariaLabel ?? ""))) {
      const launcher = floatingLauncher(button);
      // Firefox can retain the active element without matching :focus-within
      // in an inactive window. Recheck when the window regains focus.
      if (!document.hasFocus() && launcher?.contains(document.activeElement)) return;
      if (launcher) return launcher;
    }
  }
}

const marked = new Map<string, Element>();
function mark(name: string, node?: Element) {
  const previous = marked.get(name);
  if (previous !== node) previous?.removeAttribute(name);
  if (node) {
    node.toggleAttribute(name, true);
    marked.set(name, node);
  } else marked.delete(name);
}

export function updateLayout() {
  const main = location.pathname === "/" && document.querySelector('main, [role="main"]');
  if (!main) return clearLayout();
  mark("data-nd-ig-for-you", forYouTab(main));
  mark("data-nd-ig-rail", accountRail(main));
  mark("data-nd-ig-launcher", duplicateMessages());
}

export function clearLayout() {
  size.disconnect();
  watched = undefined;
  for (const [name, node] of marked) node.removeAttribute(name);
  marked.clear();
}
