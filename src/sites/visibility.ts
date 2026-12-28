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

// Both X and Instagram can collapse the sidebar while leaving its links mounted.
// Watch only the shortcuts and their ancestors, never style changes across the feed.
export function navigationLinks(refresh: () => void) {
  let links: Element[] = [];
  let watched: Element[] = [];
  let current: Element | undefined;
  const size = new ResizeObserver(check);
  const state = new MutationObserver(check);

  function check() {
    if (links.find(usable) !== current) refresh();
  }

  function disconnect() {
    size.disconnect();
    state.disconnect();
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
      for (const link of links) size.observe(link);
      for (const node of watched) state.observe(node, { attributeFilter: visibilityAttributes });
    }
    current = links.find(usable);
    return current;
  }

  return { find, disconnect };
}
