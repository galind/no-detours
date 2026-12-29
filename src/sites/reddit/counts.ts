// Reddit renders action rows in open shadow roots. Share one rule across posts
// and comments so Show and Off restore even detached rows without keeping them alive.
const tags = ["shreddit-post", "shreddit-comment-action-row"];
const hosts = tags.join(", ");
const sheet = new CSSStyleSheet();
let hiding = false;

function styleRow(host: Element) {
  const shadow = host.shadowRoot;
  if (shadow && !shadow.adoptedStyleSheets.includes(sheet)) shadow.adoptedStyleSheets.push(sheet);
}

const observer = new MutationObserver((changes) => {
  for (const { addedNodes } of changes) {
    for (const node of addedNodes) {
      if (!(node instanceof Element)) continue;
      if (node.matches(hosts)) styleRow(node);
      for (const host of node.querySelectorAll(hosts)) styleRow(host);
    }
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
  if (!hide) {
    observer.disconnect();
    sheet.replaceSync("");
    return;
  }
  // Keep the original label, hit area and pressed state of every button.
  sheet.replaceSync(`
    shreddit-vote-animations faceplate-number,
    [data-action-bar-action="comments"] faceplate-number {
      opacity: 0 !important;
    }`);
  observer.observe(document, { childList: true, subtree: true });
  for (const host of document.querySelectorAll(hosts)) styleRow(host);
}
