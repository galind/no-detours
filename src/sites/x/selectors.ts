// Behavioral selectors only. Purely visual rules live together in x.css.
const disclosure =
  'article a[href]:has(+ button :is(use[href="#icon-more-dots-hor"], [data-icon="icon-more-dots-hor"]))';
const social = '[data-testid="socialContext"]';
const cell = '[data-testid="cellInnerDiv"]';
const legacyCount = `[role="group"] :is(
  [data-testid="reply"], [data-testid="like"], [data-testid="unlike"],
  [data-testid="retweet"], [data-testid="unretweet"], [data-testid="bookmark"],
  [data-testid="removeBookmark"], a[href$="/analytics"]
) span`;

export const ui = {
  chat: '[data-app-frame-nav] a:is([href="/i/chat"], [href="/i/chat/"], [href="/messages"])',
  dock: '[data-slot="xds-dock-window"], [data-slot="xds-dock-item"], [data-slot="xds-dock-launcher"]',
  tabs: 'main header[data-page-header] [role="tablist"], :is([data-testid="primaryColumn"], [data-testid="TopNavBar"]) nav [role="tablist"]',
  tab: '[role="tab"]',
  selected: '[aria-selected="true"], [data-active]:not([aria-selected], [data-active="false"])',
  modal: 'dialog[open], [role="dialog"][aria-modal="true"], [role="alertdialog"]',
  unavailable: ':disabled, [aria-disabled="true"]',
  sortTrigger: '[aria-haspopup="menu"], [data-slot="xds-menu-trigger"], [aria-expanded]',
  chevron: '[data-icon^="icon-chevron-down"], svg',
  menu: '[data-slot="xds-menu-content"], [data-testid="Dropdown"], [data-testid="sheetDialog"], [role="menu"]',
  choice: '[role="menuitemradio"], [role="menuitem"], [role="radio"]',
  checked: '[aria-checked="true"], [aria-selected="true"]',
  // Include marked nodes so recycled labels are rechecked even after they change roles.
  marker: `h2, ${social}, ${disclosure}, ${legacyCount}, [data-nd-ad], [data-nd-suggested], [data-nd-count]`,
  legacyCount,
  social,
  disclosure,
  heading: "h2",
  row: `li[data-index], ${cell}`,
  cell,
  sectionRow: `${cell}, [data-nd-section]`,
  sectionHeading: 'h1, h2, h3, h4, h5, h6, [role="heading"]',
  user: '[data-testid="UserCell"]',
  post: 'article, [data-testid="tweet"]',
  text: '[data-testid="tweetText"], [data-slot="embedded-tweet-frame"]',
};

export function label(node: Element) {
  return (node.getAttribute("aria-label") || node.textContent || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

const followingLabels = [
  "following",
  "siguiendo",
  "seguint",
  "abonnements",
  "folge ich",
  "seguindo",
  "seguiti",
  "フォロー中",
];
const forYouLabels = [
  "for you",
  "para ti",
  "per a tu",
  "pour vous",
  "für dich",
  "para você",
  "per te",
  "おすすめ",
];
export const recentLabels = [
  "recent",
  "most recent",
  "latest",
  "reciente",
  "más recientes",
  "recientes",
  "més recents",
  "récent",
  "les plus récents",
  "neueste",
  "mais recentes",
  "più recenti",
  "最新",
];
export const popularLabels = [
  "popular",
  "most popular",
  "populares",
  "populaire",
  "beliebt",
  "popolari",
  "人気",
];

export function homeTabs(list: Element) {
  const tabs = Array.from(list.querySelectorAll<HTMLElement>(ui.tab));
  const following =
    tabs.find((tab) => tab.dataset.pinnedTimeline === "following") ??
    tabs.find(
      (tab) => !tab.hasAttribute("data-pinned-timeline") && followingLabels.includes(label(tab)),
    );
  const forYou =
    tabs.find((tab) => tab.dataset.pinnedTimeline === "for-you") ??
    tabs.find(
      (tab) => !tab.hasAttribute("data-pinned-timeline") && forYouLabels.includes(label(tab)),
    );
  if (!following || !forYou) return;
  const pinnedSelected = tabs.some(
    (tab) => tab !== following && tab !== forYou && tab.matches(ui.selected),
  );
  return { following, forYou, hasLists: tabs.length > 2, pinnedSelected };
}
