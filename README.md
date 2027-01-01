# <img src="src/icon.svg" width="32" height="32" alt=""> No Detours

**Browse what you came for.**

[**Add No Detours to Firefox**](https://addons.mozilla.org/en-US/firefox/addon/no-detours/) · Desktop Firefox 140 or newer

Search YouTube without a wall of recommendations. Open X on Following with Recent selected when available. Catch up on Instagram through Following and Messages.

Choose **Add to Firefox** on the listing, confirm the permissions and reload any open tabs on those sites. Open **No Detours** from the extensions menu to change your settings. Firefox keeps the extension installed across restarts and updates it automatically by default.

**Reddit support starts in 0.7.0.** This README shows the latest code. Check the [Firefox Add-ons version history](https://addons.mozilla.org/en-US/firefox/addon/no-detours/versions/) to see which version is available.

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/popup-dark.png">
    <img
      src="docs/popup-light.png"
      width="24%"
      align="top"
      alt="X settings with a 720 px feed, simple navigation and hidden engagement counts"
    >
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/popup-dark-youtube.png">
    <img
      src="docs/popup-light-youtube.png"
      width="24%"
      align="top"
      alt="YouTube settings with comments collapsed and engagement counts hidden"
    >
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/popup-dark-instagram.png">
    <img
      src="docs/popup-light-instagram.png"
      width="24%"
      align="top"
      alt="Instagram settings with a 720 px feed and hidden engagement counts"
    >
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/popup-dark-reddit.png">
    <img
      src="docs/popup-light-reddit.png"
      width="24%"
      align="top"
      alt="Reddit settings with a 720 px feed and hidden engagement counts"
    >
  </picture>
</p>

## Toolbar popup

The popup keeps **X**, **YouTube**, **Instagram** and **Reddit** together. All four start enabled. Use the switch on the right to turn No Detours on or off for one site. Turning it off keeps its saved settings visible but dimmed.

Select a site name or its arrow to show or hide its settings. Open several sections to compare them. On a supported page, the popup opens that site’s settings and marks it **This tab**. On other pages, it opens with the four switches and a summary for each site. Changing a switch leaves all sections as they were.

Changes apply to open tabs. Each site starts with **Engagement counts** set to **Hide**. Select **Show** to bring back that site’s numbers. The buttons keep their accessible names either way.

| Site      | Home                                  | Hidden engagement counts                                                                                                               |
| --------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| X         | Following, with Recent when available | Numbers beside post actions such as replies, reposts and likes                                                                         |
| YouTube   | Search and library shortcuts          | Like counts on videos and comments. Views and upload dates stay visible.                                                               |
| Instagram | Following when available              | Like and comment counts beside post actions on Home and individual posts or Reels. Hover over a dash or focus it to reveal the number. |
| Reddit    | Following when available              | Post and comment scores, comment counts, reposts and awards. Search metadata and community statistics stay visible.                    |

**Feed width** starts at **720 px** on X, Instagram and Reddit. Each site remembers its own width. YouTube sizes the player around the available space and open panels.

The popup follows Firefox’s light or dark theme. Select **Help** and choose a site or the overview to see what changes automatically. **Back** or **Escape** returns to your choices. The maker and version links in Help open the source and release history.

## What changes on YouTube

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/youtube-home-dark.png">
  <img
    src="docs/youtube-home.png"
    width="720"
    alt="Signed-out YouTube Home with native search and four shortcuts"
  >
</picture>

- **Home** keeps YouTube’s search box and adds shortcuts to Subscriptions, Watch later, Playlists and History. Home stays at the same address, so Back works and you can search even when signed out or following no channels. YouTube may ask you to sign in to use your library.
- **Subscriptions** hides the “Most relevant” shelf once the regular uploads appear. Wider grids fit four to eight videos per row, depending on available space. The upload order, All subscriptions link and narrow layouts stay native.
- **Search** keeps results, channels, playlists and filters in YouTube’s order. No Detours hides recognized sponsored results, related search shelves and Shorts promotions. You can still open individual Shorts and channel pages directly.
- **Watching** hides the recommendation rail and suggested video tiles. The player can use the space when no playlist, chat or other panel needs it. Descriptions, chapters, transcripts and playback controls stay available.
- **Comments** start **Collapsed**. Select **Show comments** below a video to read or reply, then **Hide comments** to close the thread. Choose **Open** in the popup for the usual layout. Direct comment links open the thread.
- **Autoplay** stays under your control. After a standalone video ends, No Detours looks briefly for YouTube’s [one-time Cancel button](https://support.google.com/youtube/answer/6327615?hl=en) and presses it if available. It leaves the autoplay switch alone, skips playlists and queues, and never pauses, skips or blocks video ads.

## What changes on X

X still loads and orders every post. No Detours hides For You, recognizable ads and suggested posts, Who to Follow, trends, news, Grok and Premium offers. These filters and the Home timeline choices work automatically.

On desktop Home, Following aligns to the start when it’s the only tab. Pin a list and X’s tab indicator returns. The empty composer takes one line. Focus it to show the posting tools. They stay visible while you have a draft or attachment.

- **Feed width** sets the maximum desktop width. Choose **600** for X’s usual layout, **720** (default), **840** or **960**. The column shrinks to leave room for navigation and search. Wider presets add line spacing and limit single-photo previews to 38% of the window height. Open a photo to see it full size.
- **Navigation** defaults to **Simple**. It removes shortcuts such as History, Calls, Jobs and Creator Studio. On desktop it outlines Post, hides the duplicate Chat launcher when the sidebar has a visible Chat link and moves legal links to the bottom of the search column. **Minimal** centers the shortcut icons vertically along the left edge and hides the legal footer and the timeline’s side borders. The timeline stays centered when there’s room for search. Choose **Standard** for X’s usual navigation.
- **Switching off** restores the original interface and stops automation. X keeps any tab or sort choice already made.

## What changes on Instagram

- **Home** opens [Following](https://www.instagram.com/?variant=following) when No Detours recognizes the signed-in layout. The For you tab disappears when Following is active. Instagram loads and orders the posts. No Detours hides the Stories tray, recognizable sponsored posts and suggestions.
- **Feed width** sets the maximum width of desktop posts. Choose **470** for Instagram’s usual width, **600**, **720** (default) or **840**. Home hides the account and footer panel on the right and centers the feed. Photos, carousels and Reels keep their proportions. Narrow windows keep Instagram’s layout.
- **Messages** stays in the navigation alongside search, notifications, creation tools and your profile. Home hides the floating Messages button when the inbox link is available. No Detours hides Reels and recognized Explore shortcuts. When Search and Explore share an address, shortcuts with unfamiliar labels stay visible. You can still open shared posts, Stories and Reels, including from a conversation.
- **Switching off** restores hidden controls and stops automatic navigation. It leaves the feed you’re reading in place. Select Home again for Instagram’s default feed.

## What changes on Reddit

- **Home** selects [Following](https://support.reddithelp.com/hc/en-us/articles/4402284777364-What-are-feed-recommendations) once on a plain Home visit when Reddit shows a recognized feed picker. For You disappears only while Following is active. When Following is the only tab, it lines up with the posts and loses its underline. Direct links, Back, sorting and signed-out Home keep Reddit’s feed.
- **Navigation** keeps Home, custom feeds, communities, search, chat and the Create button. The signed-in sidebar hides Popular, News, Explore, Start a community, games, recent communities and Resources. On desktop, the sidebar uses a lighter Home highlight and simpler section headings without divider lines.
- **Subreddits** use a compact header on desktop. Select **Community information** beside the sort controls to open the original sidebar with rules, bookmarks and community details. **Community highlights** starts folded when Reddit offers its toggle. Open it to see pinned posts and interactive cards. Your choice stays in place while you read.
- **Reading** hides Recent Posts, recognizable ads, popular community suggestions, related posts and suggested questions. Voting, replies and comment navigation stay available. Hiding engagement counts also hides vote and comment totals on pinned cards.
- **Posts** keep the title, media and comments together in one column. Use **Community information** beside the post menu to reopen the sidebar without leaving the thread.
- **Feed width** limits the desktop column on Home, Popular, subreddit feeds and individual posts. With **600**, **720** (default) or **840**, Home, subreddits and posts center under Search when there’s room and the right sidebar is closed. Choose **Native** for Reddit’s usual width, banner and sidebar. Search results and narrow windows keep their usual layout.

## Site access and privacy

No Detours runs on HTTPS pages at `x.com`, `www.youtube.com`, `www.instagram.com` and `www.reddit.com`. It excludes embedded YouTube players and Instagram posts and leaves YouTube Music, Studio, old.reddit.com and other domains alone. Only preferences are stored locally. [Privacy policy](PRIVACY.md)

**Upgrading?** [Updates can leave new site access ungranted](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/host_permissions#requested_permissions_and_user_prompts). If a site shows **Access needed**, select the site and choose **Request access**. Allow the host in Firefox and reload that site. You can also restore access from `about:addons` under **No Detours → Permissions**. You can keep using the other sites independently.

## Development

Use Node.js 24 (see `.nvmrc`), npm and a current desktop Firefox. Set `FIREFOX_BIN` if Firefox is outside the standard macOS location or missing from your PATH.

```sh
npm ci
npm run check
```

| Command                              | Result                                                                      |
| ------------------------------------ | --------------------------------------------------------------------------- |
| `npm run dev`                        | Unpacked build with source maps in `dist/`                                  |
| `npm run watch`                      | Rebuild the development version on source changes                           |
| `npm run preview`                    | Capture the overview and each site in both themes in `artifacts/`           |
| `npm run preview -- --amo`           | Capture the Firefox Add-ons popup screenshots and 128 px icon locally       |
| `npm run preview -- --live`          | Also check a public X profile at five widths and save screenshots           |
| `npm run preview -- --youtube`       | Also check public YouTube Home, search and watch layouts                    |
| `npm run preview -- --instagram`     | Also check Instagram sign-in and a public profile                           |
| `npm run preview -- --reddit`        | Also check public Reddit Home, a community, a thread and search             |
| `npm run build`                      | Unpacked production build and reproducible `artifacts/no-detours-X.Y.Z.zip` |
| `npm run format`                     | Format source and test files                                                |
| `npm run lint` / `npm run typecheck` | Run Biome or TypeScript                                                     |
| `npm test`                           | Build and test the extension in headless Firefox on local fixtures          |
| `npm run test:playback`              | Compare signed-out YouTube playback with and without the extension          |
| `npm run check`                      | Check formatting, lint, imports, types, build and run the tests             |

Tests and previews run in headless Firefox with temporary profiles. Only the optional `--live`, `--youtube`, `--instagram` and `--reddit` previews and `test:playback` visit public pages. All run signed out. See [Contributing](CONTRIBUTING.md) for browser checks and signing.

Before merging a PR into `main`, [choose a release](CONTRIBUTING.md#releasing-an-unsigned-preview). Apply one GitHub label (`patch`, `minor` or `major`) or check **No release** in the PR description and leave all three labels off. Adding a label after merge has no effect.

### Testing unsigned previews

Use a separate Firefox profile for temporary builds. For everyday use, [install the signed version from Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/no-detours/).

1. Download `no-detours-X.Y.Z.zip` and its matching `.zip.sha256` file from [GitHub Releases](https://github.com/galind/no-detours/releases). In the download folder, run `shasum -a 256 -c no-detours-X.Y.Z.zip.sha256` with the actual version, then extract the verified ZIP. For a local build, run `npm run dev` instead.
2. Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on…** and select the extracted `manifest.json` or your local `dist/manifest.json`.
3. Open or reload the site you want to test. [Temporary installs](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) last until Firefox restarts.

To try an unreleased change, extract the **development snapshot** named `no-detours-dev-<short-sha>.zip` from a successful [CI run](https://github.com/galind/no-detours/actions/workflows/ci.yml) and follow steps 2 and 3. Include the 12-character commit ID when reporting a problem. The manifest may still show the last release version.

GitHub releases and [submissions to Mozilla](CONTRIBUTING.md#submitting-to-firefox-add-ons) are separate. A maintainer can verify and submit a published release from GitHub Actions, then [preview and sync the public listing](CONTRIBUTING.md#syncing-the-firefox-add-ons-listing) after Mozilla approval.

## Limits

Reddit’s feed picker varies by account and language. No Detours recognizes English, Spanish and Catalan tab labels. It leaves unfamiliar controls alone and skips switching if you start interacting first. Some recommendations and counts may remain in other layouts.

Instagram can change or ignore the Following address. No Detours requests it once on a plain Home visit or when you select a recognized Home shortcut. If you start interacting before Home finishes loading, the automatic switch is canceled. While an editor you’ve typed in remains on the page, Instagram handles Home so it can protect your draft. No Detours leaves explicit feed choices such as Favorites alone. If Instagram serves a different feed, some suggested posts can still appear. The extension never builds a list of people you follow.

YouTube tests different layouts. Unrecognized shelves may remain. If the countdown lacks a recognizable Cancel button or the player advances immediately, the next video may still play. YouTube also controls what happens after the last item in a playlist or queue and may play a recommendation. The extension leaves YouTube’s ranking, player settings, network requests and video streams alone. The extra shortcut and comment labels support English, Spanish and Catalan, with English as the fallback.

X varies its UI by language, account and rollout. No Detours uses native controls and recognized labels in the current and older layouts. It leaves unfamiliar controls alone. It cannot identify every unlabelled ad or recommendation. Reposts and replies from followed accounts may still introduce other authors. Recent is X’s own sort, so pinned posts and conversations may appear out of sequence.

If you're already using a control or a dialog is open, No Detours may skip switching feeds or sorting to preserve your focus. If X cannot switch from For You, the active tab stays visible so you can tell which feed you're reading.

Licensed under the [MIT License](LICENSE).
