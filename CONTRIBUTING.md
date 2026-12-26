# Contributing to No Detours

Start with the [development setup](README.md#development). Keep changes small and include a reproduction for any selector fix. Describe the affected route, language, layout and expected behavior. Use made-up posts and accounts in examples. Omit private screenshots, cookies, account identifiers and network captures.

## Before opening a pull request

Run `npm run check` and `npx --yes web-ext@10.10.0 lint --source-dir=dist --warnings-as-errors`.

The tests start local Firefox processes with temporary profiles. They change the host match in a disposable copy to loopback and open the real popup document in its own tab. Firefox needs WebDriver access to that extension page, so the runner sets `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS` only for the test process. No X account is used. Keep test permissions and fixture code out of the shipping package.

For a live check, temporarily load `dist/manifest.json` and refresh a signed-in X tab. Report automated and live results separately.

- On Home, confirm Following opens and Recent is checked when available. Try a pinned list and return. Confirm that the reply sort menu stays untouched.
- Scroll through several new batches. Check ordinary posts, reposts and replies remain readable and actions still work.
- Navigate to a profile and back without reloading. Check search, bookmarks, lists, notifications, chat and the composer. Opening a composer is enough. No need to send anything.
- Toggle each feature, close and reopen the popup, then disable and re-enable X. Check a narrow window and both color schemes.

## Preparing a Firefox release

Keep the versions in `package.json`, `package-lock.json` and `src/manifest.json` aligned. Build from a clean checkout with the Node version in `.nvmrc`, `npm ci` and `npm run build`. The output contains only the seven files in `dist/`. The extension ID must remain stable across releases.

A maintainer can submit the ZIP to the [Mozilla developer hub](https://addons.mozilla.org/developers/) for listing or [unlisted signing](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/). Provide the matching source archive, for example `git archive --format=zip -o artifacts/source.zip HEAD`, and the build steps above for review. Keep credentials outside the repository. Distribute the signed XPI returned by Mozilla. CI builds unsigned previews only.
