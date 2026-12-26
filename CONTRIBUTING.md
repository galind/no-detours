# Contributing to No Detours

Start with the [development setup](README.md#development). Keep changes small and include a reproduction for any selector fix. Describe the affected route, language, layout and expected behavior. Use made-up posts and accounts in examples. Omit private screenshots, cookies, account identifiers and network captures.

## Before opening a pull request

Run `npm run check` and `npx --yes web-ext@10.10.0 lint --source-dir=dist --warnings-as-errors`.

CI runs the local fixtures on the oldest supported desktop Firefox (140.0) and the current release. The current release job also validates the package and checks that rebuilding in another time zone produces the same ZIP.

Use headless Firefox for development. Each run starts a separate process with a disposable profile. Local tests add a loopback host match in a copy of the build and open the popup document in its own tab. Firefox needs WebDriver access to that extension page, so the runner sets `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS` only for those processes. Keep test permissions and fixture code out of the shipping package.

`npm run preview` builds the extension and saves both sites’ settings and info views in both themes as PNGs in `artifacts/`. For a layout check, `npm run preview -- --live` also installs the unchanged build in a fresh headless profile and visits [Firefox on X](https://x.com/Firefox) signed out. It measures the reading area and saves screenshots at five viewport widths from 390 to 1440 pixels. This check depends on public posts being available, so it stays out of CI.

Use `npm run preview -- --youtube` for signed-out YouTube screenshots of Home in both themes, a public search and a public watch page at three widths. It checks layout and visible controls only. Combine both public layout checks with `npm run preview -- --live --youtube`.

### Optional public playback check

Run `npm run test:playback` to let a short public clip finish in four separate headless Firefox profiles. Stock YouTube should advance automatically. With No Detours, the standalone video should stay ended after one Cancel, the autoplay switch should stay on, and Replay and Next should still work. A public playlist and a queue built from search results should each play their expected second video with the panel visible.

The public YouTube checks decline optional cookies when the English consent dialog appears. The playback check makes real requests and can play ads. It silences audio in the disposable profiles, leaves player settings alone and requires autoplay to be on by default. It stays out of CI because videos, sign-in requirements and menus can change.

## Optional signed-in checks

Report fixture, public and signed-in checks separately. Use a dedicated test profile for signed-in checks. Leave personal browser sessions and cookies alone.

### YouTube

- Compare Home, search, watch and Back with the YouTube switch on and off. Check a narrow window, both themes, the search shortcut and keyboard navigation. Visit Subscriptions, Watch later, History and a channel. Open a Short directly.
- Switch YouTube’s theme independently of Firefox. Check the Home shortcut labels, icons, focus rings and Comments button. On Subscriptions, check that Latest and All subscriptions remain visible when “Most relevant” disappears. Resize the window and toggle the guide. Check the order of the uploads and load another batch.
- Play a standalone video to the end. With autoplay already on, check that Cancel dismisses the countdown without changing the saved switch. Verify Next and Replay. Then check an explicit playlist, a queue and a live stream with chat.
- Try captions, chapters, the transcript, theater mode, fullscreen and picture-in-picture. Open folded comments with Tab and Enter and check a direct comment link. Leave the comment editor focused during a layout update.
- On an upgrade from 0.1.0, verify that X retains its settings. Check the YouTube access message with the host permission off and reload YouTube after granting access.

### X

- On Home, confirm Following opens and Recent is checked when available. Try a pinned list and return. Confirm that the reply sort menu stays untouched.
- Check that Following stays selected without keeping keyboard focus after load. Reach it with Tab, open the menu with Arrow Down, then press Escape. Focus should return to Following after this manual interaction.
- Scroll through several new batches. Check ordinary posts, reposts and replies remain readable and actions still work.
- Navigate to a profile and back without reloading. Check search, bookmarks, lists, notifications, chat and the composer. Opening a composer is enough. No need to send anything.
- Toggle each appearance preference and verify ads, trends and recommendations stay hidden. Check that the wider column leaves room for search. Reopen the popup, then disable and re-enable X. Check a narrow window and both color schemes.

## Preparing a Firefox release

Keep the versions in `package.json`, `package-lock.json` and `src/manifest.json` aligned. Build from a clean checkout with the Node version in `.nvmrc`, `npm ci` and `npm run build`. The output contains only the nine files in `dist/`. The extension ID must remain stable across releases.

A maintainer can submit the ZIP to the [Mozilla developer hub](https://addons.mozilla.org/developers/) for listing or [unlisted signing](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/). Provide the matching source archive, for example `git archive --format=zip -o artifacts/source.zip HEAD`, and the build steps above for review. Keep credentials outside the repository. Distribute the signed XPI returned by Mozilla. CI builds unsigned previews only.
