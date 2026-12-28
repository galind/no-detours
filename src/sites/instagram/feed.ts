const article = 'article, [role="article"]';
const excluded = 'dialog, [role="dialog"], [role="alertdialog"], [contenteditable="true"]';
const disclosure =
  /^(sponsored|suggested for you|recommended for you|publicidad|patrocinado|sugerencias para ti|sugerencia para ti|publicitat|suggeriments per a tu|suggeriment per a tu)$/i;

// Only inspect disclosure labels in a post header. Leave captions, comments, usernames
// and posts with unfamiliar markup alone.
function classify(post: Element) {
  const header =
    post.querySelector("header") ??
    post.querySelector(
      `:scope > div > div:first-child:not(:only-child):has(
        svg:is([aria-label="More options"], [aria-label="Más opciones"], [aria-label="Més opcions"])
      ):not(:has(video, section, textarea, ul))`,
    );
  const hide =
    header &&
    post.closest('main, [role="main"]') &&
    !post.closest(excluded) &&
    [...header.querySelectorAll("span, [aria-label]")].some((node) => {
      if (node.closest(article) !== post) return false;
      if (node.closest("a, time, button, [role=button], [role=link], [contenteditable=true]"))
        return false;
      const label = node.ariaLabel ?? (node.childElementCount === 0 ? node.textContent : "");
      return disclosure.test(label?.trim() ?? "");
    });
  post.toggleAttribute("data-nd-instagram-skip", !!hide);
}

export function inspect(node: Element) {
  if (node.matches(article)) classify(node);
  for (const post of node.querySelectorAll(article)) classify(post);
}

export function updateRows(records: MutationRecord[]) {
  const changed = new Set<Element>();
  for (const record of records) {
    const parent = record.target instanceof Element ? record.target : record.target.parentElement;
    if (!parent?.isConnected) continue;
    const post = parent.closest(article);
    if (post) changed.add(post);
    else if (record.attributeName === "role") changed.add(parent);
    else {
      for (const node of record.addedNodes) {
        if (node instanceof Element) changed.add(node);
      }
    }
  }
  for (const node of changed) inspect(node);
}
