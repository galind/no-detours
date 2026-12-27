export function visible(node: Element) {
  return (
    !node.closest('[hidden], [inert], [aria-hidden="true"]') &&
    node.checkVisibility({ visibilityProperty: true })
  );
}

// Both X and Instagram can collapse the sidebar while leaving its links mounted.
// Watch only the shortcuts and their ancestors, never style changes across the feed.
export function navigationLinks(refresh: () => void) {
  let watched: Element[] = [];
  let current: Element | undefined;
  const size = new ResizeObserver(check);
  const state = new MutationObserver(check);

  function available() {
    return watched.find((link) => !link.closest('[aria-disabled="true"]') && visible(link));
  }

  function check() {
    if (available() !== current) refresh();
  }

  function disconnect() {
    size.disconnect();
    state.disconnect();
    watched = [];
    current = undefined;
  }

  function find(links: Element[]) {
    if (links.length !== watched.length || links.some((link, index) => link !== watched[index])) {
      disconnect();
      watched = links;
      for (const link of links) {
        size.observe(link);
        for (let node: Element | null = link; node; node = node.parentElement) {
          state.observe(node, {
            attributeFilter: ["hidden", "inert", "aria-hidden", "aria-disabled", "class", "style"],
          });
        }
      }
    }
    current = available();
    return current;
  }

  return { find, disconnect };
}
