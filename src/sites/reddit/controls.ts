import { updateCommunity } from "./community";

// Firefox 140 content scripts can't use array methods on adoptedStyleSheets.
// Add our own style inside each open shadow root, leaving Reddit's sheets alone.
const navigation = "left-nav-top-section";
const tags = ["shreddit-post", "shreddit-comment-action-row", navigation];
const hosts = tags.join(", ");
const styles = new WeakMap<Element, HTMLStyleElement>();
let active = false;
let hideCounts = false;

// The signed-out drawer can consist entirely of discovery links.
const shortcuts = `
  :host([home]) :is(#popular-posts, #news-posts, #explore-communities, #games):not(:focus-within) {
    display: none !important;
  }
  @media (min-width: 1200px) {
    :host([home]) #home-posts[rpl-selected] > a:not(:hover, :focus-visible, :active) {
      background-color: color-mix(in srgb, currentColor 5%, transparent) !important;
    }
  }`;

// Take the number out of the layout without removing it from the accessible name.
const numbers = `
  shreddit-vote-animations :is(faceplate-number, rpl-number),
  [data-action-bar-action="comments"] :is(faceplate-number, rpl-number) {
    position: absolute !important;
    width: 1px !important;
    overflow: hidden !important;
    opacity: 0 !important;
    pointer-events: none !important;
  }
  [data-action-bar-action="comments"] .rpl-cab--leading-icon > span:has(> svg) {
    margin-inline-end: 0 !important;
  }`;

function styleRow(host: Element) {
  const nav = host.localName === navigation;
  const current = styles.get(host);
  if (!active || (!nav && !hideCounts) || !host.isConnected) {
    current?.remove();
    styles.delete(host);
    return;
  }
  const shadow = host.shadowRoot;
  if (!shadow || current?.parentNode === shadow) return;
  const style = document.createElement("style");
  style.textContent = nav ? shortcuts : numbers;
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
  updateCommunity();
});

// Server-rendered rows may be upgraded long after they were inserted.
for (const tag of tags) {
  void customElements.whenDefined(tag).then(() => {
    if (active) for (const host of document.querySelectorAll(tag)) styleRow(host);
  });
}

export function filterControls(enabled: boolean, counts: boolean) {
  updateCommunity();
  if (active === enabled && hideCounts === counts) return;
  active = enabled;
  hideCounts = counts;
  if (enabled)
    observer.observe(document, { childList: true, subtree: true, attributeFilter: ["routename"] });
  else observer.disconnect();
  for (const host of document.querySelectorAll(hosts)) styleRow(host);
}
