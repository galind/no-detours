const article = 'article, [role="article"]';
const excluded = 'dialog, [role="dialog"], [role="alertdialog"], [contenteditable="true"]';
const disclosure =
  /^(sponsored|suggested for you|recommended for you|publicidad|patrocinado|sugerencias para ti|sugerencia para ti|publicitat|suggeriments per a tu|suggeriment per a tu)$/i;

// Without a semantic header, only recognize the two-part label and More button.
// The first wrapper can also contain a photo, caption or comments.
const compactLabel = `:scope > div > div:first-child:not(:only-child)
  > span:first-child:has(+ :is(button, [role="button"]):last-child
    svg:is([aria-label="More options"], [aria-label="Más opciones"], [aria-label="Més opcions"]))`;

function hasDisclosure(post: Element) {
  const header = post.querySelector("header");
  const labels = header
    ? header.querySelectorAll("span, [aria-label]")
    : post.querySelectorAll(compactLabel);
  for (const node of labels) {
    if (node.closest(article) !== post) continue;
    if (
      node.closest("a, time, button, [role=button], [role=link], [contenteditable], p, figcaption")
    )
      continue;
    const label = node.ariaLabel ?? (node.childElementCount === 0 ? node.textContent : "");
    if (disclosure.test(label?.trim() ?? "")) return true;
  }
  return false;
}

function classify(post: Element) {
  const hide =
    post.closest('main, [role="main"]') && !post.closest(excluded) && hasDisclosure(post);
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
