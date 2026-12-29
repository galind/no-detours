import { visible } from "../visibility";

export const inbox = 'a:is([href="/direct/inbox/"], [href="/direct/inbox"])';
const following = 'a[href="/?variant=following"]';
const busy = 'dialog[open], [role="dialog"], [role="alertdialog"], input[type="password"]';
const homeLink = 'a[href="/"]:is(nav a, [role="navigation"] a, :has(svg[aria-label]))';
const editor =
  'textarea, [contenteditable]:not([contenteditable="false"]), [role="textbox"], input:not([type]), input[type="text"]';
const edited = new WeakSet<Element>();

function signedIn() {
  return (
    [...document.querySelectorAll(`${inbox}, ${following}`)].some(
      (link) => !link.closest("article, [role=article], dialog, [role=dialog]") && visible(link),
    ) && ![...document.querySelectorAll(busy)].some(visible)
  );
}

// A full load is needed on layouts without a feed picker. Limit automatic replacement
// to the initial Home visit, never a history traversal or a rejected variant.
const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
let start =
  location.pathname === "/" &&
  !location.hash &&
  (!location.search || /^\?hl=[\w-]+$/.test(location.search)) &&
  !entry?.redirectCount &&
  entry?.type !== "back_forward"
    ? location.href
    : null;

// Remember only the editor, never its contents. Blurring it doesn't discard a draft.
export function onInput(event: Event) {
  if (!event.isTrusted) return;
  start = null;
  if (event.target instanceof Element && event.target.matches(editor)) edited.add(event.target);
}

export function preferFollowing() {
  if (!start) return;
  // The sidebar can arrive after interaction, even while the site was switched off.
  if (location.href !== start || navigator.userActivation.hasBeenActive) {
    start = null;
    return;
  }
  if (document.readyState === "loading" || document.hidden) return;
  if (!document.querySelector("main, [role=main]") || !signedIn()) return;
  start = null;
  if (document.activeElement && !document.activeElement.matches("body, html")) return;
  const url = new URL(location.href);
  url.searchParams.set("variant", "following");
  location.replace(url.href);
}

// Go directly from Messages (or another page) to Following. Replacing a history
// entry *after* Instagram pushes Home can restore the wrong page on Back in Firefox.
export function openHome(event: MouseEvent) {
  if (
    !event.isTrusted ||
    event.defaultPrevented ||
    !event.cancelable ||
    event.button !== 0 ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.shiftKey
  )
    return;
  const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>(homeLink);
  if (
    !link ||
    link.closest("article, [role=article], main, [role=main], dialog, [role=dialog]") ||
    link.hasAttribute("download") ||
    (link.target && link.target !== "_self") ||
    link.origin !== location.origin ||
    !signedIn() ||
    [...document.querySelectorAll(editor)].some((node) => edited.has(node))
  )
    return;

  event.preventDefault();
  event.stopPropagation();
  location.assign("/?variant=following");
}
