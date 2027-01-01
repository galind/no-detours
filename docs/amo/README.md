# Firefox Add-ons listing

[No Detours is listed on Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/no-detours/). Use the [Firefox Add-ons workflow](../../CONTRIBUTING.md#submitting-to-firefox-add-ons) to submit updates under the existing ID `no-detours@galind.github.io`. Nothing in this folder runs in the extension.

## Submission

For a manual update, use the [verified package and matching source ZIP](../../CONTRIBUTING.md#manual-mozilla-signing).

1. Open [My Add-ons](https://addons.mozilla.org/developers/addons) and choose **No Detours → Manage Status & Versions → Upload a New Version**. Use a newer version than previous uploads. [Listed and unlisted versions share the same numbers](https://blog.mozilla.org/addons/2017/01/26/mixing-listed-and-unlisted-on-amo/).
2. Upload `no-detours-X.Y.Z.zip` as the extension. Choose **Yes** for source code and upload `no-detours-X.Y.Z-source.zip` separately. Inspect Mozilla’s validation results and enter the release notes.
3. Add any required reviewer information privately, then submit. Monitor the submission email and Developer Hub for review requests.

For either route, supply required test access privately in Developer Hub under Mozilla’s [submission policy](https://extensionworkshop.com/documentation/publish/add-on-policies/). Use dedicated, permitted test accounts. Keep personal credentials, cookies and recovery codes out of submissions, workflow inputs, files and issues.

After approval, check the version, restart persistence, site permissions and settings in a clean desktop Firefox profile. Use **Edit Listing** for the public copy and screenshots below. Match the features to the published version. Android testing is still pending.

## Public details

| Field            | Value                                                                  |
| ---------------- | ---------------------------------------------------------------------- |
| Name             | No Detours                                                             |
| URL slug         | `no-detours`                                                           |
| Default language | English (US)                                                           |
| Categories       | Appearance, Social & Communication                                     |
| License          | MIT                                                                    |
| Homepage         | https://github.com/galind/no-detours                                   |
| Support website  | https://github.com/galind/no-detours/issues                            |
| Privacy policy   | Paste the [privacy policy](../../PRIVACY.md) for the submitted version |
| Data collection  | None                                                                   |
| Payment required | No                                                                     |
| Experimental     | No                                                                     |

### Summary

Search YouTube without a wall of recommendations. Open X, Instagram and Reddit on Following when available. Hide engagement counts on each site.

### Description

Go straight to the video you wanted, the people you follow or the conversation you came back to. No Detours simplifies four sites in desktop Firefox.

YouTube

Home keeps search and adds shortcuts to Subscriptions, Watch later, Playlists and History. Watch without the recommendation rail and open comments when you want them. After a standalone video ends, No Detours uses YouTube’s one-time Cancel button when available. It leaves your autoplay preference, playlists, queues and video ads alone.

X

Home selects Following and Recent when available. Hide trends, suggested posts and promotions, choose a feed width and switch to a simpler sidebar. Search, bookmarks, lists and chat stay accessible.

Instagram

Open Following when available and keep Messages close. Home hides the Stories tray and recognized suggestions. Shared posts and Reels still open directly.

Reddit

Start on Following when available. Adjust the feed width and read threads without promoted posts or related post suggestions. Search, community rules, sorting and voting stay available.

Your settings

Turn each site on or off independently in the toolbar popup. Show or hide engagement counts without losing the buttons. Your preferences stay in Firefox on this device. No Detours has no analytics or browsing logs.

Some features need you to sign in to the site. Sites change their layouts and controls, so some suggestions may still appear.

## Artwork and captions

Use the [64 px icon](icon-64.png) or [32 px icon](icon-32.png). Both PNGs use the dark theme version of the popup’s [Canyon Road icon](../../src/icon.svg) so the gold outline stays visible on dark backgrounds. The [16 px toolbar icon](../../src/icon-16.svg) has narrower road edges and omits the centerline.

The screenshots are 1280 × 800 PNGs. The paired views show real popup states side by side for comparison.

1. [Settings](settings.png) — Choose feed widths, navigation, comments and engagement counts independently. The popup follows Firefox’s light or dark theme.
2. [YouTube](youtube.png) — Search YouTube or jump to your library from Home, shown here signed out.
3. [Help](help.png) — See what changes automatically on X and Instagram in the popup’s Help view.

## Private notes for reviewers

This desktop Firefox extension bundles TypeScript with esbuild. From the source archive root, use the Node.js version in .nvmrc and its bundled npm on Linux or macOS. Run npm ci and then npm run build. Compare dist/ or the ZIP in artifacts/ with the unsigned submission. BUILD.md includes optional headless tests.

The four content scripts adjust the rendered interface on x.com, www.youtube.com, www.instagram.com and www.reddit.com. Storage saves local preferences. The popup identifies the active site by messaging its content script and can request restoration of access to a declared host. There is no background script, remote code, analytics or network interception.

Open www.youtube.com signed out. Check search, the four Home shortcuts, a watch page with comments and Back. Switch YouTube off and on in the popup. Other sites keep their choices. On signed-in X Home, check Following and Recent when offered. On signed-in Instagram Home, check the Following request and open Messages. On Reddit, compare a public community and a thread with the switch on and off. Check Following on a fresh signed-in Home visit. Site layouts can vary. The optional fixtures reproduce these controls without real accounts. Loopback permissions and the test launcher exist only in disposable test copies.
