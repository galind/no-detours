# No Detours

**Browse what you came for.**

No Detours is a Firefox extension that trims distractions from X. It opens Home on Following and asks X for Recent when that option is available. X still loads and orders every post.

<p>
  <img src="docs/popup-light.png" width="300" alt="No Detours settings in light mode">
  <img src="docs/popup-dark.png" width="300" alt="No Detours settings in dark mode">
</p>

## What changes on X

- Hide For You, identifiable recommendations, promoted posts and Who to Follow.
- Keep search in the sidebar while hiding news, trends, Grok and Premium offers.
- Trim shortcuts such as History, Calls, Articles, Jobs and Creator Studio. Keep Home, Explore, notifications, chat, bookmarks, lists, profiles and posting.
- Hide visible engagement counts. Reply, repost, like, bookmark and share controls retain their accessible names.

All features start enabled. Use the toolbar popup to change them individually or turn No Detours off for X. Changes reach open X tabs automatically. Turning it off restores hidden UI and stops automation. X keeps any tab or sort choice already made.

No Detours only runs on `https://x.com/*`. It stores switches locally and sends no data anywhere. [Privacy policy](PRIVACY.md)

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
| `npm run build`                      | Unpacked production build and reproducible `artifacts/no-detours-0.1.0.zip` |
| `npm run format`                     | Format source and test files                                                |
| `npm run lint` / `npm run typecheck` | Run Biome or TypeScript                                                     |
| `npm test`                           | Build and test the extension in headless Firefox on local fixtures          |
| `npm run check`                      | Check formatting, lint, imports, types, build and run the tests             |

After rebuilding, click **Reload** in `about:debugging` and refresh X. See [Contributing](CONTRIBUTING.md) for browser checks and signing.

## Limits

X varies its UI by language, account and rollout. No Detours uses native controls and recognized labels in the current and older layouts. It leaves unfamiliar controls alone. It cannot identify every unlabelled ad or recommendation. Reposts and replies from followed accounts may still introduce other authors. Recent is X’s own sort, so pinned posts and conversations may appear out of sequence.

Licensed under the [MIT License](LICENSE).
