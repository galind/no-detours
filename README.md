# <img src="src/icon.svg" width="32" height="32" alt=""> No Detours

**A quick look shouldn’t cost you half an hour.**<br>
No Detours hides suggested posts, videos and trends on X, YouTube, Instagram and Reddit.

[**Add to Firefox**](https://addons.mozilla.org/en-US/firefox/addon/no-detours/) · Desktop Firefox 140 or newer

![Back to your day. The No Detours menu has one switch each for X, YouTube, Instagram and Reddit.](docs/amo/overview.png)

## Getting started

Allow access to the sites you use, then reload them. No Detours works automatically.

Open **No Detours** in Firefox’s extensions menu. Select a site’s name to change its settings or **Help** to see what’s hidden. You can switch any site off without losing your settings.

## What changes

<details>
<summary><strong>X</strong> · Following, trends and the sidebar</summary>

Home opens on **Following** with **Recent** selected when available. X still orders the posts. No Detours hides trends, suggested accounts, recognizable ads and the For You tab when Following is active.

- **Sidebar** — Choose **Standard** under **Navigation** to bring back shortcuts like Jobs. **Simple** hides less-used shortcuts. **Minimal** keeps just the icons.
- **Posts** — Click the composer to see the posting tools. You can still like, reply and repost while counts are hidden.
- **Feed width** — The default is 720 px. Choose 600 px for X’s usual width, or 840 or 960 px for more room.

If you’re already using a control, No Detours may leave the current feed alone. X can remember the tab and sort order after you turn the extension off.

</details>

<details>
<summary><strong>YouTube</strong> · Suggestions, comments and autoplay</summary>

No Detours hides suggested videos and Shorts shelves. Your subscriptions, playlists and history are still available.

- **Comments** — Select **Show comments** below a video to read or reply. To keep them open, set **Comments** to **Open**. A link to a comment opens the thread either way.
- **Likes** — Like counts are hidden by default. Views and upload dates stay visible.
- **Autoplay** — After a single video ends, No Detours clicks **Cancel** if it appears in time. Otherwise the next video may still play. Your autoplay setting, playlists, queues and video ads stay as they are.

</details>

<details>
<summary><strong>Instagram</strong> · Stories, Reels and Messages</summary>

When you’re signed in, Home opens on **Following** if available. No Detours hides the Stories tray, suggested posts and the Reels and Explore shortcuts it recognizes.

- **Shared links** — You can still open Stories, Reels and posts from **Messages**.
- **Likes and comments** — Hover over a dash or focus it with the keyboard to see the number.
- **Feed width** — Choose 470 px for Instagram’s usual width, 600 px, 720 px (the default) or 840 px.

Instagram may show a different feed. No Detours leaves your drafts and explicit feed choices alone. After you turn it off, select Home again for Instagram’s default feed.

</details>

<details>
<summary><strong>Reddit</strong> · Related posts, rules and voting</summary>

Home opens on **Following** when available. No Detours hides related posts, community suggestions and shortcuts such as Popular. You can still open direct links and sort posts.

- **Community rules** — Select **Community information** beside the sort controls or the post menu. Expand **Community highlights** to see pinned posts.
- **Voting** — You can still vote and reply while scores and comment counts are hidden.
- **Feed width** — Choose **Native** to restore Reddit’s usual layout and sidebar. The other widths are 600, 720 (the default) and 840 px.

Reddit’s feed picker varies by account. No Detours recognizes English, Spanish and Catalan labels and leaves unfamiliar controls alone.

</details>

## Privacy and site access

No Detours needs access to change the layout of each site. It saves only your settings in Firefox on this device. It doesn’t log your browsing or send personal data anywhere. [Privacy policy](PRIVACY.md)

<details>
<summary><strong>A site still looks the same</strong></summary>

1. Open **No Detours** in Firefox’s extensions menu. If you see **Access needed**, select the site’s name, choose **Request access** and allow it in Firefox.
2. Check that the site is switched on. You can also review access in `about:addons` under **No Detours → Permissions**.
3. Reload the page. Each site works independently, so you can leave the others off.

No Detours runs on HTTPS pages at `x.com`, `www.youtube.com`, `www.instagram.com` and `www.reddit.com`. It skips embedded YouTube players and Instagram posts. YouTube Music, Studio and old.reddit.com are outside its scope.

Sites try different layouts, so some suggestions may still appear. [Report a problem](https://github.com/galind/no-detours/issues) with the site, page type, language and what you expected to see. Leave out private account details.

</details>

## Development

Use Node.js 24, npm and desktop Firefox. The tests run in temporary Firefox profiles.

```sh
npm ci
npm run check
```

<details>
<summary><strong>Build, test and preview commands</strong></summary>

Use the Node.js version in [`.nvmrc`](.nvmrc). Set `FIREFOX_BIN` if Firefox is outside the standard macOS location or missing from your PATH.

| Command                              | Result                                                                      |
| ------------------------------------ | --------------------------------------------------------------------------- |
| `npm run dev`                        | Unpacked build with source maps in `dist/`                                  |
| `npm run watch`                      | Rebuild the development version on source changes                           |
| `npm run preview`                    | Capture the overview and each site in both themes in `artifacts/`           |
| `npm run preview -- --amo`           | Capture the Firefox Add-ons gallery and icons locally                       |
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

Tests and previews run in headless Firefox with temporary profiles. Only the optional `--live`, `--youtube`, `--instagram` and `--reddit` previews and `test:playback` visit public pages. All run signed out. See [Contributing](CONTRIBUTING.md) for browser checks and signing. Before merging, [choose a release](CONTRIBUTING.md#releasing-an-unsigned-preview).

</details>

<details>
<summary><strong>Testing unsigned previews</strong></summary>

Use a separate Firefox profile for temporary builds. For everyday use, [install the signed version from Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/no-detours/).

1. Download `no-detours-X.Y.Z.zip` and its matching `.zip.sha256` file from [GitHub Releases](https://github.com/galind/no-detours/releases). In the download folder, run `shasum -a 256 -c no-detours-X.Y.Z.zip.sha256` with the actual version, then extract the verified ZIP. For a local build, run `npm run dev` instead.
2. Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on…** and select the extracted `manifest.json` or your local `dist/manifest.json`.
3. Open or reload the site you want to test. [Temporary installs](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) last until Firefox restarts.

To try an unreleased change, extract the **development snapshot** named `no-detours-dev-<short-sha>.zip` from a successful [CI run](https://github.com/galind/no-detours/actions/workflows/ci.yml) and follow steps 2 and 3. Include the 12-character commit ID when reporting a problem. The manifest may still show the last release version.

GitHub previews and [submissions to Mozilla](CONTRIBUTING.md#submitting-to-firefox-add-ons) are separate. After Mozilla approves a release, a maintainer can [preview and sync the listing](CONTRIBUTING.md#syncing-the-firefox-add-ons-listing).

</details>

[Contributing](CONTRIBUTING.md) · [Releases](https://github.com/galind/no-detours/releases) · [Report a problem](https://github.com/galind/no-detours/issues) · [MIT License](LICENSE)
