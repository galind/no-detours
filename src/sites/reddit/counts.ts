// Firefox 140 content scripts can't use array methods on adoptedStyleSheets.
// Add our own style inside each open shadow root, leaving Reddit's sheets alone.
const tags = ["shreddit-post", "shreddit-comment-action-row"];
const hosts = tags.join(", ");
const styles = new WeakMap<Element, HTMLStyleElement>();
let hiding = false;

function styleRow(host: Element) {
  const current = styles.get(host);
  if (!hiding || !host.isConnected) {
    current?.remove();
    styles.delete(host);
    return;
  }
  const shadow = host.shadowRoot;
  if (!shadow || current?.parentNode === shadow) return;
  const style = document.createElement("style");
  // Keep the original label, hit area and pressed state of every button.
  style.textContent = `
    shreddit-vote-animations faceplate-number,
    [data-action-bar-action="comments"] faceplate-number {
      opacity: 0 !important;
    }`;
  shadow.append(style);
  styles.set(host, style);
}

function updateRows(nodes: NodeList) {
  for (const node of nodes) {
    if (!(node instanceof Element)) continue;
    if (node.matches(hosts)) styleRow(node);
    for (const host of node.querySelectorAll(hosts)) styleRow(host);
  }
}

const observer = new MutationObserver((changes) => {
  for (const { addedNodes, removedNodes } of changes) {
    // A row detached now can be reused after the site has been switched off.
    updateRows(removedNodes);
    updateRows(addedNodes);
  }
});

// Server-rendered rows may be upgraded long after they were inserted.
for (const tag of tags) {
  void customElements.whenDefined(tag).then(() => {
    if (hiding) for (const host of document.querySelectorAll(tag)) styleRow(host);
  });
}

export function hideCounts(hide: boolean) {
  if (hiding === hide) return;
  hiding = hide;
  if (hide) observer.observe(document, { childList: true, subtree: true });
  else observer.disconnect();
  for (const host of document.querySelectorAll(hosts)) styleRow(host);
}
