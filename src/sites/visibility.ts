const hidden = '[hidden], [inert], [aria-hidden="true"]';
export const visibilityAttributes = [
  "hidden",
  "inert",
  "disabled",
  "aria-hidden",
  "aria-disabled",
  "class",
  "style",
];

export function visible(node: Element) {
  return !node.closest(hidden) && node.checkVisibility({ visibilityProperty: true });
}

// Ignore transparent links and countdown actions. X's automatic sort menu
// deliberately has zero opacity, so it uses visible() instead.
export function usable(node: Element) {
  return (
    !node.closest(`${hidden}, :disabled, [aria-disabled="true"]`) &&
    node.checkVisibility({ visibilityProperty: true, opacityProperty: true })
  );
}

// A transformed link can still have a layout box. Clip it at each wrapper,
// allowing for the distance a user can scroll inside a short sidebar.
function reachable(link: Element) {
  if (!usable(link)) return false;
  let { left, right, top, bottom } = link.getBoundingClientRect();
  if (right <= left || bottom <= top) return false;
  let fixed = getComputedStyle(link).position === "fixed";
  for (let node = link.parentElement; node && node !== document.body; node = node.parentElement) {
    const { overflowX, overflowY, position } = getComputedStyle(node);
    if (position === "fixed") fixed = true;
    if (overflowX === "visible" && overflowY === "visible") continue;
    const box = node.getBoundingClientRect();
    if (overflowX !== "visible") {
      if (!node.clientWidth) return false;
      left = Math.max(left, box.left);
      right = Math.min(right, box.right);
    }
    if (overflowY !== "visible") {
      if (!node.clientHeight) return false;
      if (overflowY === "auto" || overflowY === "scroll") {
        top -= node.scrollHeight - node.clientHeight - node.scrollTop;
        bottom += node.scrollTop;
      }
      top = Math.max(top, box.top);
      bottom = Math.min(bottom, box.bottom);
    }
    if (right <= left || bottom <= top) return false;
  }
  // A normal page scroll can put Instagram's navigation above the viewport.
  return right > 0 && left < innerWidth && bottom + (fixed ? 0 : scrollY) > 0 && top < innerHeight;
}

// Both X and Instagram can collapse the sidebar while leaving its links mounted.
// Watch only the shortcuts and their ancestors, never style changes across the feed.
export function navigationLinks(refresh: () => void) {
  let links: Element[] = [];
  let watched: Element[] = [];
  let current: Element | undefined;
  const size = new ResizeObserver(check);
  const state = new MutationObserver(check);
  // Edge contact alone has no usable area.
  const position = new IntersectionObserver(check, { threshold: Number.EPSILON });

  function check() {
    if (links.find(reachable) !== current) refresh();
  }

  function transitioned(event: Event) {
    if (event.target instanceof Element && watched.includes(event.target)) check();
  }

  function disconnect() {
    size.disconnect();
    state.disconnect();
    position.disconnect();
    document.removeEventListener("transitionend", transitioned);
    document.removeEventListener("transitioncancel", transitioned);
    links = [];
    watched = [];
    current = undefined;
  }

  function find(candidates: Element[]) {
    // A layout change may move the same link under a new, collapsible wrapper.
    const nodes: Element[] = [];
    for (const link of candidates) {
      for (let node: Element | null = link; node; node = node.parentElement) nodes.push(node);
    }
    if (nodes.length !== watched.length || nodes.some((node, index) => node !== watched[index])) {
      disconnect();
      links = candidates;
      watched = nodes;
      for (const node of watched) {
        state.observe(node, { attributeFilter: visibilityAttributes });
        if (node === document.body || node === document.documentElement) continue;
        size.observe(node);
        position.observe(node);
      }
      if (links.length) {
        document.addEventListener("transitionend", transitioned);
        document.addEventListener("transitioncancel", transitioned);
      }
    }
    current = links.find(reachable);
    return current;
  }

  return { find, disconnect };
}
