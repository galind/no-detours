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

## Releasing an unsigned preview

Write a PR title that describes the change to a Firefox user. Before merging into `main`, choose at most one release label. Leave the version files alone.

| Label   | Use for                                                    | Next version from 0.2.0 |
| ------- | ---------------------------------------------------------- | ----------------------- |
| None    | Documentation, maintenance or any change to hold for later | No release              |
| `patch` | Fix                                                        | `v0.2.1`                |
| `minor` | New feature                                                | `v0.3.0`                |
| `major` | Breaking change                                            | `v1.0.0`                |

Merge normally, including squash merge. The [Release workflow](https://github.com/galind/no-detours/actions/workflows/release.yml) checks the pushed SHA against GitHub's merged PRs and reads label events up to the merge. Closing without merging, pushing directly or changing labels later doesn't request a release. Avoid CI skip directives on release merges.

Both Firefox jobs check the exact versioned source. After they pass, the workflow pushes the version commit and tag together. If another PR landed during testing, a merge commit carries only the version change onto the newer `main`. The tag still contains just the tested source. The draft includes PR titles since the previous release, the tested ZIP and its SHA-256 file. Both uploads must verify before publication.

### Setup and recovery

- Merging the labels workflow creates missing labels with `issues: write`. The `release-label` check reports conflicts. Make it required to enforce this before merge. The release job also rejects conflicting labels.
- The built-in token needs permission to push the version commit to `main`, create tags and publish releases (`contents: write`). Rules that disallow those pushes stop publication. The workflow never force-pushes or bypasses protection.
- For a transient failure, rerun **all jobs** for the original push. Finish earlier failed releases first. The workflow checks the existing tag and reuses matching draft assets. Investigate conflicting tags or digests before retrying. Never move a published tag.
- `npm test` exercises the release logic with temporary Git repositories and simulated GitHub responses. It publishes nothing.

### Initial releases

After merging the automation without a release label, open **Actions → Release → Run workflow** on `main`. Select `0.1.0` (X only, [#1](https://github.com/galind/no-detours/commit/6fcc04a014f033c3698cc10a832ebaa7006f4273)) or `0.2.0` (adds YouTube, [#2](https://github.com/galind/no-detours/commit/66d98e815e89e4811657faa777ec865391c9dfd7)). Leave **Publish** off to inspect the proposed notes, run the full checks and download the ZIP.

To publish the originals, repeat with **Publish** on, oldest first. These runs only tag and release the pinned commits. They never bump the version or change `main`. If GitHub blocks the token from tagging an older workflow revision, a maintainer can push the corresponding missing tag over SSH and rerun that milestone.

```sh
git push origin 6fcc04a014f033c3698cc10a832ebaa7006f4273:refs/tags/v0.1.0
git push origin 66d98e815e89e4811657faa777ec865391c9dfd7:refs/tags/v0.2.0
```

## Manual Mozilla signing

Build from a clean checkout of the release tag with the Node version in `.nvmrc`, `npm ci` and `npm run build`. The build checks the Firefox ID and versions in `package.json`, `package-lock.json` and `src/manifest.json`. Compare the ZIP with the release checksum.

A maintainer can submit the ZIP to the [Mozilla developer hub](https://addons.mozilla.org/developers/) for listing or [unlisted signing](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/). Provide the matching source archive, for example `git archive --format=zip -o artifacts/source.zip HEAD`, and the build steps above for review. Keep credentials outside the repository. Distribute the signed XPI returned by Mozilla. CI builds unsigned previews only.
