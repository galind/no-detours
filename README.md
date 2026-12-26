# <img src="src/icon.svg" width="30" height="30" alt=""> No Detours

**Browse what you came for.**

No Detours is a Firefox extension that trims distractions from X. It opens Home on Following and asks X for Recent when that option is available. X still loads and orders every post.

<p>
  <img src="docs/popup-light.png" width="300" alt="No Detours settings in light mode">
  <img src="docs/popup-dark.png" width="300" alt="No Detours settings in dark mode">
</p>

## What changes on X

While No Detours is on, it hides For You, recognizable ads and suggested posts, Who to Follow, trends, news, Grok and Premium offers. These filters and the Home timeline choices work automatically.

On desktop Home, Following aligns to the start when it’s the only tab. Pin a list and X’s tab indicator returns. The empty composer takes one line. Focus it to show the posting tools. They stay visible while you have a draft or attachment.

The toolbar popup has three appearance preferences. Select the info button to see what No Detours filters automatically.

- **Timeline (px)** sets the maximum desktop width. Choose **600** for X’s usual layout, **720** (default), **840** or **960**. The column shrinks to leave room for navigation and search. Wider presets add line spacing and limit single-photo previews to 38% of the window height. Open a photo to see it full size.
- **Navigation** defaults to **Simple**. It removes shortcuts such as History, Calls, Jobs and Creator Studio. On desktop it outlines the Post button, hides the duplicate Chat launcher when Chat is in the sidebar and moves legal links to the bottom of the search column. Search, bookmarks, lists and posting stay available. Choose **Standard** for X’s usual navigation.
- **Counts** defaults to **Hide**. Reply, repost, like, bookmark and share controls retain their accessible names. Choose **Show** to see engagement numbers beside the actions.

Changes apply to open X tabs. The site switch restores the original interface and stops automation without losing your preferences. X keeps any tab or sort choice already made.

No Detours only runs on `https://x.com/*`. It stores preferences locally and sends no data anywhere. [Privacy policy](PRIVACY.md)

## Try it in Firefox

1. Download the extension ZIP from a successful [CI run](https://github.com/galind/no-detours/actions/workflows/ci.yml), or build it below. Extract the ZIP into a folder.
2. In Firefox desktop 140 or newer, open `about:debugging#/runtime/this-firefox`. Choose **Load Temporary Add-on…** and select the extracted `manifest.json` or your local `dist/manifest.json`.
3. Open or reload [X Home](https://x.com/home). Allow access to x.com if prompted. Find **No Detours** in the extensions menu and pin it if you like.

This preview is unsigned. [Temporary installs](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) last until Firefox restarts. A persistent install in release Firefox requires a Mozilla-signed XPI.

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
| `npm run preview`                    | Capture light and dark popup screenshots in `artifacts/`                    |
| `npm run preview -- --live`          | Also check a public X profile at five widths and save screenshots           |
| `npm run build`                      | Unpacked production build and reproducible `artifacts/no-detours-0.1.0.zip` |
| `npm run format`                     | Format source and test files                                                |
| `npm run lint` / `npm run typecheck` | Run Biome or TypeScript                                                     |
| `npm test`                           | Build and test the extension in headless Firefox on local fixtures          |
| `npm run check`                      | Check formatting, lint, imports, types, build and run the tests             |

Tests and previews run in headless Firefox with temporary profiles. Only the optional `--live` preview visits X. It runs signed out. See [Contributing](CONTRIBUTING.md) for browser checks and signing.

## Limits

X varies its UI by language, account and rollout. No Detours uses native controls and recognized labels in the current and older layouts. It leaves unfamiliar controls alone. It cannot identify every unlabelled ad or recommendation. Reposts and replies from followed accounts may still introduce other authors. Recent is X’s own sort, so pinned posts and conversations may appear out of sequence.

If you're already using a control or a dialog is open, No Detours may skip switching feeds or sorting to preserve your focus. If X cannot switch from For You, the active tab stays visible so you can tell which feed you're reading.

Licensed under the [MIT License](LICENSE).
