import { label, ui } from "./selectors";

// Text is inspected only on UI labels in newly rendered rows, never on post bodies.
function classify(node: Element) {
  // Legacy actions mix text labels and counts in otherwise identical spans.
  if (node.matches("span")) {
    node.toggleAttribute(
      "data-nd-count",
      node.childElementCount === 0 &&
        node.matches(ui.legacyCount) &&
        !node.closest(ui.text) &&
        /^\p{Nd}[\p{Nd}\s.,]*[KMB]?$/iu.test(node.textContent?.trim() ?? ""),
    );
  }
  const inRow = !!node.closest(ui.row) && !node.closest(ui.text);
  if (node.matches("a")) {
    // A disclosure links to the advertiser just before the post's More menu.
    node.toggleAttribute(
      "data-nd-ad",
      inRow &&
        node.matches(ui.disclosure) &&
        /^\/[a-z_0-9]{1,20}$/i.test(node.getAttribute("href") ?? "") &&
        /^(ad|promoted|anuncio|publicidad|publicitat|sponsorisé|anzeige|patrocinado|広告)$/.test(
          label(node),
        ),
    );
  }
  if (node.matches(ui.heading)) {
    const text = inRow && !node.closest(ui.post) ? label(node) : "";
    node.toggleAttribute(
      "data-nd-people",
      /^(who to follow|you might like|a quién seguir|a qui seguir)$/.test(text),
    );
    node.toggleAttribute(
      "data-nd-discover",
      /^(discover more|more posts|explore more|suggested posts|recommended for you|descubre más|descobreix més)$/.test(
        text,
      ),
    );
  }
  const social = node.matches(ui.social);
  if (social || node.hasAttribute("data-nd-suggested")) {
    node.toggleAttribute(
      "data-nd-suggested",
      inRow &&
        social &&
        /^(suggested (post|for you)|recommended for you|you might like|because you follow .+|te puede gustar)$/.test(
          label(node),
        ),
    );
  }
}

export function inspect(node: Element) {
  if (node.matches(ui.marker)) classify(node);
  for (const marker of node.querySelectorAll(ui.marker)) classify(marker);
}

export const labelAttributes = [
  "href",
  "role",
  "data-testid",
  "data-slot",
  "data-icon",
  "aria-label",
  "data-index",
];

export function updateRows(records: MutationRecord[]) {
  const changed = new Set<Element>();
  for (const record of records) {
    if (record.attributeName && !labelAttributes.includes(record.attributeName)) continue;
    const parent = record.target instanceof Element ? record.target : record.target.parentElement;
    if (!parent?.isConnected) continue;
    if (record.type === "characterData" || record.attributeName === "aria-label") {
      const marker = parent.closest(ui.marker);
      if (marker) classify(marker);
      continue;
    }
    // A disclosure depends on a sibling button. Batch structural changes to the
    // same virtual row instead of scanning the feed or each newly added child.
    const row = parent.closest(ui.row);
    if (row) {
      changed.add(row);
    } else if (record.attributeName || parent.matches("span")) {
      // Recycled rows and action labels can also change outside a timeline.
      changed.add(parent);
    } else {
      for (const node of record.addedNodes) {
        if (node instanceof Element) changed.add(node);
      }
    }
  }
  for (const node of changed) inspect(node);
}
