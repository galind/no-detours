# Firefox Add-ons listing

Use the [verified package and matching source ZIP](../../CONTRIBUTING.md#manual-mozilla-signing). Keep the existing ID `no-detours@galind.github.io` for updates. Nothing in this folder runs in the extension.

## Submission

1. Sign in with the publishing Mozilla account. Enable [two-step authentication](https://blog.mozilla.org/addons/2021/03/11/two-factor-authentication-required-for-extension-developers/), save recovery codes privately and check the public developer name. Review the [distribution agreement](https://extensionworkshop.com/documentation/publish/firefox-add-on-distribution-agreement/).
2. Check [My Add-ons](https://addons.mozilla.org/developers/addons) first. If No Detours is there, including as an unlisted add-on, choose **Manage Status & Versions → Upload a New Version**. Use a release newer than previous uploads. [Listed and unlisted versions share the same numbers](https://blog.mozilla.org/addons/2017/01/26/mixing-listed-and-unlisted-on-amo/). Only [submit a new add-on](https://addons.mozilla.org/developers/addon/submit/) for a previously unused ID. Choose **On this site** for public distribution.
3. Upload `no-detours-X.Y.Z.zip` as the extension. Select **Firefox for desktop** for the initial listing. Android testing is still pending. Choose **Yes** for source code and upload `no-detours-X.Y.Z-source.zip` separately. Inspect Mozilla's validation results.
4. Enter the listing details below. Add the reviewer notes and any required test access privately. Mozilla's [submission policy](https://extensionworkshop.com/documentation/publish/add-on-policies/) requires testing credentials for functionality that needs an account. Use dedicated, permitted test accounts for signed-in checks. Keep personal credentials, cookies and recovery codes out of all submissions, files and issues.
5. Review and submit. Add the artwork and captions in **Edit Listing** if the initial form omits them. Monitor the submission email and Developer Hub for review requests.
6. Once listed, install from the public page in a clean desktop profile. Check the version, restart persistence, site permissions and settings. Link the confirmed listing in the project README. Keep GitHub ZIPs identified as unsigned previews.

## Public details

| Field              | Value                                                                  |
| ------------------ | ---------------------------------------------------------------------- |
| Name               | No Detours                                                             |
| Preferred URL slug | `no-detours` if available                                              |
| Default language   | English (US)                                                           |
| Categories         | Appearance, Social & Communication                                     |
| License            | MIT                                                                    |
| Homepage           | https://github.com/galind/no-detours                                   |
| Support website    | https://github.com/galind/no-detours/issues                            |
| Privacy policy     | Paste the [privacy policy](../../PRIVACY.md) for the submitted version |
| Data collection    | None                                                                   |
| Payment required   | No                                                                     |
| Experimental       | No                                                                     |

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
