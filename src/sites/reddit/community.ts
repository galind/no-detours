import { usable } from "../visibility";

const desktop = matchMedia("(min-width: 960px)");
const highlights = "community-highlight-carousel";
const visited = new WeakSet<Element>();
let toggle: HTMLButtonElement | undefined;

// An expanded carousel also contains full-size interactive pinned posts. Let
// Reddit fold them once, then leave the native disclosure entirely to the reader.
function foldHighlights(carousel: Element) {
  if (visited.has(carousel)) return;
  const shadow = carousel.shadowRoot;
  const button = shadow?.querySelector<HTMLButtonElement>('button:has(> slot[name="title"])');
  if (!button) return;
  visited.add(carousel);
  if (
    shadow?.querySelector('slot[name="content"]') &&
    carousel.querySelector(':scope > [slot="content"]') &&
    !carousel.contains(document.activeElement) &&
    !location.hash &&
    !navigator.userActivation.hasBeenActive &&
    usable(button)
  ) {
    button.click();
  }
}

function followFragment() {
  if (toggle && location.hash === "#right-sidebar-container") toggle.ariaExpanded = "true";
}

// Reddit cancels the link's default navigation and focuses the first item in
// the rail. Reveal it in capture so the native handler can find that item.
function skipToSidebar(event: MouseEvent) {
  if (
    !toggle ||
    !(event.target instanceof Element) ||
    !event.target.matches("reddit-skip-to-sidebar")
  )
    return;
  const [link] = event.composedPath();
  if (link instanceof Element && link.matches('a[href="#right-sidebar-container"]')) {
    toggle.ariaExpanded = "true";
  }
}

function removeToggle() {
  if (!toggle) return;
  document.removeEventListener("click", skipToSidebar, true);
  window.removeEventListener("hashchange", followFragment);
  toggle.remove();
  toggle = undefined;
}

// Reuse the community's localized label and keep the original rail in place,
// including its rules, flair controls and the keyboard skip link.
export function updateCommunity() {
  const width = document.documentElement.dataset.ndReddit;
  const main =
    width && width !== "native" && desktop.matches ? document.getElementById("main-content") : null;
  if (
    !main?.matches(
      'shreddit-app[routename="subreddit"] #subgrid-container > .main-container.fixed-sidebar > main',
    )
  )
    return removeToggle();
  // Don't search through the growing list of posts on each update.
  for (const child of main.children) {
    if (child.localName === highlights) foldHighlights(child);
  }
  const rail = document.getElementById("right-sidebar-container");
  if (!rail || rail.parentElement !== main.parentElement) return removeToggle();
  const label = rail.querySelector(".subreddit-right-rail-community-info")?.ariaLabel?.trim();
  if (!label) return removeToggle();
  if (toggle && main.contains(toggle) && toggle.textContent === label) return;
  removeToggle();
  const toolbar = Array.from(main.children).find((child) =>
    child.matches('div:has(> shreddit-async-loader[bundlename="shreddit_sort_dropdown"])'),
  );
  if (!toolbar || !usable(toolbar)) return;
  const button = document.createElement("button");
  button.type = "button";
  button.id = "nd-reddit-community";
  button.textContent = label;
  button.setAttribute("aria-controls", rail.id);
  button.ariaExpanded = String(rail.contains(document.activeElement));
  button.addEventListener("click", () => {
    button.ariaExpanded = String(button.ariaExpanded !== "true");
  });
  toggle = button;
  followFragment();
  window.addEventListener("hashchange", followFragment);
  document.addEventListener("click", skipToSidebar, true);
  toolbar.append(button);
}

desktop.addEventListener("change", updateCommunity);
void customElements.whenDefined(highlights).then(() => requestAnimationFrame(updateCommunity));
