# Working on No Detours

No Detours is a Firefox Manifest V3 extension for X, desktop YouTube and Instagram. Preserve native navigation, reading, search and interactions. Each site must work even when the others are disabled or lack access.

## Architecture

- `src/manifest.json` declares a document-start content script per supported HTTPS host and the toolbar action. Keep permissions narrow. No background service, remote code, analytics or browsing logs.
- Each site defines defaults in its own `settings.ts`. `src/sites/settings.ts` stores separate `x.`, `youtube.` and `instagram.` keys. Write only the changed preference so a stale popup cannot overwrite other choices. `src/popup/` renders site switches and appearance preferences. Keep timeline behavior and distraction filters automatic.
- `src/sites/x/x.css` owns visual selectors. Scope core filters to `[data-nd]` and use tokens for width, navigation and counts. Keep native controls and the timeline structure intact. Prefer X's layout variables over JavaScript measurements.
- `src/sites/x/selectors.ts` owns behavioral selectors and localized tab and menu labels. `content.ts` observes new content and routes. `timeline.ts` selects native controls on Home. Avoid polling, generated classes, network interception, post-text matching and manual reordering.
- `src/sites/youtube/youtube.css` scopes visual changes to `[data-nd-youtube]`. Keep native search and panels intact. `content.ts` manages Home links and folded comments. `autoplay.ts` may only cancel a visible suggestion after a standalone video ends. Leave the autoplay switch, queues, playlists, video ads and network requests alone.
- `src/sites/instagram/following.ts` can request Following once on a plain signed-in Home load. Respect explicit feed choices, Back and drafts even after focus leaves the editor. Scope visual changes to `[data-nd-instagram]`. Keep Messages and shared Reels reachable.
- Keep new integrations under their own site directories. Add a shared abstraction only after two sites need it.
- `scripts/build.mjs` bundles TypeScript and copies an explicit file list. Never edit generated output. `tests/` drives headless Firefox with disposable profiles.

## Workflow

Read the [README](README.md) and check Git status. Preserve unrelated work. Delegate only on request. For behavior changes, state the expected result and any assumption that could change it. Make the smallest fix and cover it with a fixture.

For selectors, reproduce the route, language and layout. Pair the element to hide with a similar control that must stay. In the [Instagram test](tests/instagram.test.mjs), Search and Explore can both point to `/explore/`. Hide only the recognized Explore shortcut.

Use Node from `.nvmrc`, then `npm ci`, `npm run format` and `npm run check`. The check runs local Firefox fixtures. Follow [Contributing](CONTRIBUTING.md) for additional Firefox validation.

Keep development and testing headless unless the user explicitly requests interactive testing. Never attach to a personal browser session or copy its profile or cookies. Use `npm run preview` for popup screenshots. For signed-out checks, append `-- --live` for X, `-- --youtube` for YouTube or `-- --instagram` for Instagram login and a public profile. Checking Following and Messages on Instagram requires a separate signed-in test.

Review the diff and untracked files. Report fixture, public and signed-in results separately, including gaps. If work pauses, name the checkout or branch, uncommitted changes, last verified result and next step.

Use local Git and the configured SSH remote for branches, staging, commits and pushes. Use the connected GitHub app for all GitHub API actions, including PRs and checks. Never use the GitHub CLI or request its authentication. If SSH push or app access fails, report the exact blocker. Leave pull requests open for review unless the user specifically asks to merge.

## Release decision for every PR into main

1. Review the full diff and the [release guide](CONTRIBUTING.md#releasing-an-unsigned-preview). Default to `patch` for user-visible fixes, `minor` for new features or settings and `major` for breaking changes. When releasing, choose the highest bump warranted by all changes since the previous version, including any deferred features.
2. Use the [PR template](.github/pull_request_template.md) and a title suitable for release notes. For a release, **apply the actual GitHub label** with the connected app as soon as the PR opens. Writing the label in the description or recommending it in chat cannot trigger a release. Leave version changes and tags to the Release workflow.
3. For docs, tests or maintenance alone, or when the user explicitly defers publication, leave all three release labels off. Check `- [x] No release` in the description and explain why. Never select this to clear a failing check or work around missing label access.
4. Before handoff and again immediately before an authorized merge, fetch the PR from GitHub. Verify the decision against the latest diff, actual labels and description. Check that the latest `release-label` run and both Firefox jobs passed for the current head. Report the verified label and expected version or the reason for skipping. If the decision is missing, conflicting or unverifiable, resolve it before merging.
5. After an authorized merge, check the Release run for that merge SHA. Verify the tag, GitHub Release, ZIP and checksum or confirm that publication was skipped as intended. A green run alone can mean a skip. Report any mismatch. Labels added after merge cannot fix a missed release.
