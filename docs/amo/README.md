# Firefox Add-ons listing

[No Detours is listed on Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/no-detours/). Use the [Firefox Add-ons workflow](../../CONTRIBUTING.md#submitting-to-firefox-add-ons) to submit updates under the existing ID `no-detours@galind.github.io`. Nothing in this folder runs in the extension.

## Submission

For a manual update, use the [verified package and matching source ZIP](../../CONTRIBUTING.md#manual-mozilla-signing).

1. Open [My Add-ons](https://addons.mozilla.org/developers/addons) and choose **No Detours → Manage Status & Versions → Upload a New Version**. Use a newer version than previous uploads. [Listed and unlisted versions share the same numbers](https://blog.mozilla.org/addons/2017/01/26/mixing-listed-and-unlisted-on-amo/).
2. Upload `no-detours-X.Y.Z.zip` as the extension. Choose **Yes** for source code and upload `no-detours-X.Y.Z-source.zip` separately. Inspect Mozilla’s validation results and enter the release notes.
3. Add any required reviewer information privately, then submit. Monitor the submission email and Developer Hub for review requests.

For either route, supply required test access privately in Developer Hub under Mozilla’s [submission policy](https://extensionworkshop.com/documentation/publish/add-on-policies/). Use dedicated, permitted test accounts. Keep personal credentials, cookies and recovery codes out of submissions, workflow inputs, files and issues.

After approval, check the version, restart persistence, site permissions and settings in a clean desktop Firefox profile. Android testing is still pending.

## Public details

Edit the following files in a PR, then [preview and sync the listing](../../CONTRIBUTING.md#syncing-the-firefox-add-ons-listing) after Mozilla approves the matching version. The sync reads only these public sources.

| Source                                                                                                             | Managed content                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [listing.json](listing.json)                                                                                       | Exact public version required for sync, English (US) name, summary, homepage and support URL, Firefox categories, tags, icon filename and ordered screenshot filenames and captions |
| [description.txt](description.txt)                                                                                 | English (US) description                                                                                                                                                            |
| [Privacy policy](../../PRIVACY.md)                                                                                 | English (US) policy with Markdown headings and links converted to plain text, including link destinations                                                                           |
| [Icon](icon-128.png), [Overview](overview.png), [Settings](settings.png), [YouTube](youtube.png), [Help](help.png) | Public PNG artwork                                                                                                                                                                  |

Set `publicVersion` to the version the copy describes. The Canyon menu and tabbed Help require **0.8.0**. Review the copy and advance the value when targeting a newer approved release. This field never changes an extension version. For listing-only PRs, select **No release**.

Categories and tags are complete sets. Changing their order has no effect. Use Mozilla’s [category slugs](https://mozilla.github.io/addons-server/topics/api/categories.html) and [available tags](https://mozilla.github.io/addons-server/topics/api/tags.html) and keep unrelated entries you want to retain. The support email stays untouched unless you explicitly add a public `support_email` to the JSON. Other languages, the slug, default locale, license, EULA, payment and experimental flags, release notes and reviewer information stay outside the sync.

## Artwork and captions

Use a 128 × 128 PNG for the listing icon. The [64 px](icon-64.png) and [32 px](icon-32.png) variants are references. All three use the popup’s [Canyon icon](../../src/icon.svg).

Run `npm run preview -- --amo` to capture the built popup in two disposable Firefox profiles. The preview uses the listing’s target version in those profiles so the release link in Help matches the intended listing. The [landscape](canyon.svg) and [gallery layout](../../tests/amo-artwork.mjs) are only used for artwork.

Review `artifacts/amo-overview.png`, `artifacts/amo-settings.png`, `artifacts/amo-help.png` and all three `artifacts/amo-icon-*.png` files. Copy them here without the `amo-` prefix. The README uses the same overview. Capture the signed-out YouTube screenshot separately.

Use distinct 1280 × 800 PNGs and captions. Set their order in the `screenshots` array. The [AMO API](https://mozilla.github.io/addons-server/topics/api/addons.html#preview-create) accepts new images separately from translated captions. Sync compares decoded full-size pixels to reuse existing screenshots even after PNG recompression. It puts the managed screenshots first in array order and moves displaced images behind them in their existing order.

**Sync never deletes a screenshot.** Removing a file from the list keeps its existing preview and captions on AMO. Check unmatched images in Developer Hub, including the original three-site Settings image. Retire obsolete artwork there after checking its replacement. If different artwork already uses a desired caption, resolve that conflict in Developer Hub or give the new image a distinct caption first. Keep other locales intact.

## Private notes for reviewers

This desktop Firefox extension bundles TypeScript with esbuild. From the source archive root, use the Node.js version in .nvmrc and its bundled npm on Linux or macOS. Run npm ci and then npm run build. Compare dist/ or the ZIP in artifacts/ with the unsigned submission. BUILD.md includes optional headless tests.

The four content scripts adjust the rendered interface on x.com, www.youtube.com, www.instagram.com and www.reddit.com. Storage saves local preferences. The popup identifies the active site by messaging its content script and can request restoration of access to a declared host. There is no background script, remote code, analytics or network interception.

Open www.youtube.com signed out. Check search, the four Home shortcuts, a watch page with comments and Back. Switch YouTube off and on in the popup. Other sites keep their choices. On signed-in X Home, check Following and Recent when offered. On signed-in Instagram Home, check the Following request and open Messages. On Reddit, compare a public community and a thread with the switch on and off. Check Following on a fresh signed-in Home visit. Site layouts can vary. The optional fixtures reproduce these controls without real accounts. Loopback permissions and the test launcher exist only in disposable test copies.
