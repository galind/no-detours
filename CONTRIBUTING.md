# Contributing to No Detours

Start with the [development setup](README.md#development). Keep changes small and include a reproduction for any selector fix. Describe the affected route, language, layout and expected behavior. Use made-up posts and accounts in examples. Omit private screenshots, cookies, account identifiers and network captures.

## Matching behavior across sites

Keep Home and distraction filters automatic. On X, Instagram and Reddit, use each site’s Following feed when available. YouTube Home keeps search and library links because visitors can search without signing in or subscribing. Keep explicit destinations, native ordering, drafts and keyboard focus intact.

- Reuse the same popup row when a choice has the same effect. Store it separately for each site. Keep each switch independent of the open sections. Turning a site off dims its saved options. Flag missing host access on the row and show recovery steps when selected.
- Feed width applies to a single reading column. Keep the 720 px default and offer each site’s native width. YouTube needs room for its player, playlists and chat. Let it size those surfaces.
- The count setting names the actions on each site. Keep the buttons usable and preserve accessible names. If a number is itself a control, retain its target and reveal it on hover and focus. Leave titles, dates, view metadata and profile statistics alone.
- Hide a duplicate chat launcher only while an alternative link is usable. Check a collapsed sidebar, an open conversation and a focused launcher.
- Keep site-specific choices where the interaction differs. X has sidebar modes and YouTube has a comment disclosure. Match the native layout on each site and leave unfamiliar controls alone.

## Before opening a pull request

Choose the [release decision](#releasing-an-unsigned-preview) for the full change. Give the PR a title that describes the result for a Firefox user. The title appears in release notes.

Run `npm run check` and `npx --yes web-ext@10.10.0 lint --source-dir=dist --warnings-as-errors`.

CI runs the local fixtures on the oldest supported desktop Firefox (140.0) and the current release. The current release job also validates the package and checks that rebuilding in another time zone produces the same ZIP. Ordinary CI uploads a development snapshot named `no-detours-dev-<short-sha>.zip` using the first 12 characters of the tested commit, which can be a PR test merge. Release validation keeps `no-detours-X.Y.Z.zip` for publication.

Use headless Firefox for development. Each run starts a separate process with a disposable profile. Local tests add a loopback host match in a copy of the build and open the popup document in its own tab. The sizing test opens the toolbar popup from that tab to check Firefox’s automatic resizing. Firefox needs WebDriver access to the extension page, so the runner sets `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS` only for those processes. Keep test permissions and fixture code out of the shipping package.

`npm run preview` builds the extension and saves the overview and each site’s settings, plus the corresponding Help views, in both themes as PNGs in `artifacts/`. For popup changes, review all twenty views. Check that you can open any combination of sites, each switch stays usable and the source and release links appear in Help. Refresh the ten menu screenshots for review with `cp artifacts/popup-{light,dark}{,-overview,-youtube,-instagram,-reddit}.png docs/` in Bash or Zsh. Use the [Firefox Add-ons artwork guide](docs/amo/README.md#artwork-and-captions) to refresh the README overview, gallery and icons.

For a layout check, `npm run preview -- --live` also installs the unchanged build in a fresh headless profile and visits [Firefox on X](https://x.com/Firefox) signed out. It measures the reading area and saves screenshots at five viewport widths from 390 to 1440 pixels. This check depends on public posts being available, so it stays out of CI.

Use `npm run preview -- --youtube` for signed-out YouTube screenshots of Home in both themes, a public search and a public watch page at three widths. It checks layout and visible controls only.

Use `npm run preview -- --instagram` to check the signed-out login form and a public profile. Following and Messages require a signed-in account. Use `npm run preview -- --reddit` for signed-out Reddit Home, r/firefox, a thread with comments and search. Combine the public checks with `npm run preview -- --live --youtube --instagram --reddit`.

### Optional public playback check

Run `npm run test:playback` to let a short public clip finish in four separate headless Firefox profiles. Stock YouTube should advance automatically. With No Detours, the standalone video should stay ended after one Cancel, the autoplay switch should stay on, and Replay and Next should still work. A public playlist and a queue built from search results should each play their expected second video with the panel visible.

The public YouTube checks decline optional cookies when the English consent dialog appears. The playback check makes real requests and can play ads. It silences audio in the disposable profiles, leaves player settings alone and requires autoplay to be on by default. It stays out of CI because videos, sign-in requirements and menus can change.

## Optional signed-in checks

Report fixture, public and signed-in checks separately. Use a dedicated test profile for signed-in checks. Leave personal browser sessions and cookies alone.

For each site, change **Engagement counts** in an open tab and verify that the other sites keep their choices. Check the Like or vote buttons and their accessible names. On Instagram try the count with a pointer and a keyboard. On YouTube check video and comment likes with a thread open.

### YouTube

- Compare Home, search, watch and Back with the YouTube switch on and off. Check a narrow window, both themes, the search shortcut and keyboard navigation. Visit Subscriptions, Watch later, History and a channel. Open a Short directly.
- Switch YouTube’s theme independently of Firefox. Check the Home shortcut labels, icons, focus rings and Comments button. On Subscriptions, check that Latest and All subscriptions remain visible when “Most relevant” disappears. Resize the window and toggle the guide. Check the order of the uploads and load another batch.
- Play a standalone video to the end. With autoplay already on, check that Cancel dismisses the countdown without changing the saved switch. Verify Next and Replay. Then check an explicit playlist, a queue and a live stream with chat.
- Try captions, chapters, the transcript, theater mode, fullscreen and picture-in-picture. Focus **Show comments** with Tab, then open and close the thread with Enter and Space. Check that playback stays unchanged and try a direct comment link. Leave the comment editor focused during a layout update.
- On an upgrade from 0.1.0, verify that X retains its settings. Check the YouTube access message with the host permission off and reload YouTube after granting access.

### Instagram

- Compare plain Home with [Following](https://www.instagram.com/?variant=following) in the same account. Verify the feed order, scroll through another batch and open a post. Check that the Stories tray, Explore and Reels shortcuts and recognizable suggestions disappear.
- On Following, check that For you and the right account panel disappear. Try each feed width and resize the window. On desktop, check that photos and videos fill their frames without extra black bars. Advance a carousel, change the width again and check that the selected slide stays centered and keeps its proportions. Check the mute and arrow controls. Verify that X retains its own width.
- Open Messages and a conversation, then use Home and Back. Check that the floating button and its avatars disappear together only when the navigation has a visible inbox link. Try the keyboard and a narrow window. Open a shared Reel, a profile and search. Leave the editor focused during a layout update. No need to send anything.
- Disable Instagram and confirm Home and the hidden controls return to normal. Re-enable it and check the other sites’ preferences. On upgrade, try with Instagram access off and again after granting access and reloading the tab.

### Reddit

- Visit plain Home with For You selected. Check that Following opens once if offered and For You disappears only when Following is active. Check for a centered feed without Recent Posts. Expand and collapse the sidebar, open a custom feed or community and try chat. Check sorting, Back from a thread, a direct feed URL and search. Leave a draft in the reply editor while changing settings.
- On desktop, check that a lone Following tab aligns with the posts and has no underline. Check that Start a community is hidden in the sidebar while Create stays in the header. Try the section toggles with the keyboard.
- On a subreddit with pinned posts, check that the compact header and feed line up under Search. Open **Community highlights** and confirm the pinned cards stay open after changing counts. Use **Community information** to reach rules, bookmarks and flair. Try the keyboard skip link, Create Post, Joined and notifications. Choose **Native** and check that the banner and sidebar return.
- Open a gallery post, advance to another photo and change the feed width. Check that the selected photo stays centered above the comments. Toggle **Community information** beside the post menu. Check Back, a direct comment link, comment search and a draft reply.
- Choose **Show** for counts and check scores, comments, reposts and awards. The navigation should stay simplified. Turn Reddit off to restore For You, Recent Posts and the full navigation.
- Check card and compact views, narrow and wide layouts, and another batch of posts and comments. Keep community rules, highlights, vote buttons, reply controls and links to more comments accessible. Check that the site switch restores promoted cards, related posts and the native grid. Test an upgrade with Reddit access off, then grant access and reload.

### X

- On Home, confirm Following opens and Recent is checked when available. Try a pinned list and return. Confirm that the reply sort menu stays untouched.
- Check that Following stays selected without keeping keyboard focus after load. Reach it with Tab, open the menu with Arrow Down, then press Escape. Focus should return to Following after this manual interaction.
- Scroll through several new batches. Check ordinary posts, reposts and replies remain readable and actions still work.
- Navigate to a profile and back without reloading. Check search, bookmarks, lists, notifications, chat and the composer. Opening a composer is enough. No need to send anything.
- Toggle each appearance preference and verify ads, trends and recommendations stay hidden. Check that the wider column leaves room for search. Reopen the popup, then disable and re-enable X. Check a narrow window and both color schemes.

## Releasing an unsigned preview

Every PR into `main` needs an explicit decision. For a release, apply **one GitHub label** in the PR sidebar and leave **No release** unchecked. If you cannot apply labels, name the intended bump in the description so a maintainer can apply it before merge. Leave version numbers to the workflow.

| Decision       | Example                                                      | From 0.2.0 |
| -------------- | ------------------------------------------------------------ | ---------- |
| `patch`        | Fix a broken filter or restore a control                     | `v0.2.1`   |
| `minor`        | Add a feature, setting or layout option                      | `v0.3.0`   |
| `major`        | Make an incompatible change to existing behavior             | `v1.0.0`   |
| **No release** | Documentation, tests, maintenance or an intentional deferral | No bump    |

Choose the highest applicable bump for mixed changes. To skip publication, remove all three release labels and check the single **No release** box under **Release** in the [PR template](.github/pull_request_template.md). Explain the reason. For older descriptions without a Release section, put `- [x] No release` on its own line. Fenced examples and HTML comments don't count. Remove duplicate boxes, including unchecked copies.

### Merge checklist

- Confirm the actual labels and checkbox agree with the final diff. Wait for the latest `release-label` check and both Firefox jobs to pass. If you edit the description or labels, wait for the new check.
- Merge normally, including squash merge. Avoid CI skip directives. The [Release workflow](https://github.com/galind/no-detours/actions/workflows/release.yml) uses the labels present **at merge time**. The checkbox records intent for review and cannot override a release label.
- Open the Release run for the merge commit. For a release, verify the expected tag, release title, ZIP and checksum. For a deliberate skip, check that `plan` names the PR and reports no release label at merge. Direct pushes have a separate message. Both skip `publish`.

Both Firefox jobs check the exact versioned source. After they pass, the workflow pushes the version commit and tag together. If another PR landed during testing, a merge commit carries only the version change onto the newer `main`. The tag still contains just the tested source. The draft includes PR titles since the previous release, the tested ZIP and its SHA-256 file. Both uploads must verify before publication.

### Setup and recovery

- Merging the labels workflow creates missing labels with `issues: write`. The `release-label` check fails for missing or conflicting decisions. GitHub only blocks a merge on this check if the repository requires it. Check the version commit permissions below before changing branch rules.
- The built-in token needs permission to push the version commit to `main`, create tags and publish releases (`contents: write`). Rules that disallow those pushes stop publication. The workflow never force-pushes or bypasses protection.
- **Unresolved merge association** means the planner could not confirm a likely merge. It retries missing matches after 5, 10 and 20 seconds, then checks closed PRs into `main` for the exact merge SHA. This also covers earlier commits since the last release. Check the SHA against the merged PR, then rerun all jobs for the original push once GitHub shows the association. A commit title cannot authorize publication.
- For a transient failure, rerun **all jobs** for the original push. Finish earlier failed releases first. The workflow checks the existing tag and reuses matching draft assets. Investigate conflicting tags or digests before retrying. Never move a published tag.
- **Unexpected draft notes** can follow a PR title edit. Compare the draft with the original publish log and check the title history of each listed PR. If title edits fully explain the difference, restore the original PR titles, rerun all jobs for the original push and verify publication before reapplying the edits. Otherwise stop and investigate. Keep the draft, assets and tag intact.
- A failed publication check can occur after GitHub has made the release public. Check the tag and title, confirm the release is public and marked as a full release, and verify both asset digests. A retry verifies an existing publication without modifying it.
- **Missed a label?** Relabelling a merged PR or rerunning its workflow keeps the original decision. The next labelled merge includes intervening changes. Choose a bump that covers those changes too. Closing an unmerged PR or pushing directly never requests a release.
- `npm test` exercises the release logic with temporary Git repositories and simulated GitHub responses. It publishes nothing.

### Initial releases

Open **Actions → Release → Run workflow** on `main`. Select `0.1.0` (X only, [#1](https://github.com/galind/no-detours/commit/6fcc04a014f033c3698cc10a832ebaa7006f4273)) or `0.2.0` (adds YouTube, [#2](https://github.com/galind/no-detours/commit/66d98e815e89e4811657faa777ec865391c9dfd7)). Leave **Publish** off to inspect the proposed notes, run the full checks and download the ZIP.

To publish the originals, repeat with **Publish** on, oldest first. These runs only tag and release the pinned commits. They never bump the version or change `main`. If GitHub blocks the token from tagging an older workflow revision, a maintainer can push the corresponding missing tag over SSH and rerun that milestone.

```sh
git push origin 6fcc04a014f033c3698cc10a832ebaa7006f4273:refs/tags/v0.1.0
git push origin 66d98e815e89e4811657faa777ec865391c9dfd7:refs/tags/v0.2.0
```

## Submitting to Firefox Add-ons

Merging a labelled PR publishes an unsigned GitHub preview. To send a release to the [existing No Detours listing](https://addons.mozilla.org/en-US/firefox/addon/no-detours/), use the separate [Firefox Add-ons workflow](https://github.com/galind/no-detours/actions/workflows/amo.yml) on `main`.

### One-time setup

Create an [environment](https://github.com/galind/no-detours/settings/environments) named `amo`. Restrict deployments to the `main` branch. Generate [Mozilla API credentials](https://addons.mozilla.org/en-US/developers/addon/api/key/) with the publishing account and save the JWT issuer as `AMO_JWT_ISSUER` and JWT secret as `AMO_JWT_SECRET` in that environment. Keep both out of workflow inputs, commits and logs. Only the protected submission and listing sync steps use them. Configure required reviewers for `amo` where available.

### Verify or submit a release

1. Choose **Run workflow** on `main` and enter a published version such as `0.7.0`, without the `v`. Leave **Submit** off for a dry run. This works without Mozilla credentials and makes no requests to Mozilla.
2. The workflow checks the tag against the history of `main`, the add-on ID, the version files and GitHub’s digests for the ZIP and checksum. It puts the tag’s build instructions at the root of the source archive, rebuilds with the tag’s Node version and compares the ZIPs byte for byte. Download the `amo-X.Y.Z` artifact for both files.
3. To submit, run with **Submit** checked. Include optional public English release notes covering changes since the last Mozilla version. Keep any [private reviewer information](docs/amo/README.md#private-notes-for-reviewers) in Developer Hub. The workflow repeats verification, then a separate runner checks both files, checks for previous submissions, and waits for Mozilla’s validation before creating the listed version with source attached.
4. Check [Developer Hub](https://addons.mozilla.org/developers/addons) for review requests. A successful submission can still be awaiting review. Confirm the new version on the public listing before announcing it. Update the [listing text and artwork](#syncing-the-firefox-add-ons-listing) separately when features change.

**If a run fails**, check Developer Hub before trying again. A duplicate or older version, including an unlisted one, or a listed version still in review stops the upload. A timeout during validation leaves the version unsubmitted. If creation succeeded but the separate release notes update failed, edit the existing version in Developer Hub. Never resubmit the same version to repair its notes.

### Manual Mozilla signing

For a manual upload, use the two ZIPs from a successful dry run and follow the [listing guide](docs/amo/README.md#submission). To prepare both files locally, follow the steps below.

Download the ZIP and its `.zip.sha256` from the same [release](https://github.com/galind/no-detours/releases) into a fresh folder under `artifacts/`. Use the version in the tag name without the leading `v`. Keep CI snapshots and local builds separate from signing downloads.

From the project root, check the download and create a [source archive](https://extensionworkshop.com/documentation/publish/source-code-submission/) from that tag. The extra `BUILD.md` at the archive root explains how to reproduce the bundle. Check its instructions against the chosen tag.

```sh
version=0.7.0
folder="artifacts/amo-$version"
git fetch origin --tags
(cd "$folder" && shasum -a 256 -c "no-detours-$version.zip.sha256")
git show "refs/tags/v$version:docs/amo/BUILD.md" > "$folder/BUILD.md"
git archive --format=zip --add-file="$folder/BUILD.md" \
  -o "$folder/no-detours-$version-source.zip" "refs/tags/v$version"
```

Extract the source ZIP into an empty directory. Follow the included `BUILD.md` and compare the rebuilt ZIP byte for byte with the verified download. Stop if either comparison fails. Keep credentials out of the repository and both archives.

For private testing, Mozilla also supports [unlisted signing](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/). Distribute the signed XPI returned by Mozilla.

## Syncing the Firefox Add-ons listing

The [Sync Firefox Add-ons listing workflow](https://github.com/galind/no-detours/actions/workflows/amo-listing.yml) edits the existing public listing. It runs only by manual dispatch on `main` in `galind/no-detours`. It never uploads a build, submits a version or changes release notes.

1. Review the [public sources and artwork rules](docs/amo/README.md#public-details) in a PR. From a checkout with the pinned Node version and `npm ci`, run `node scripts/amo-listing.mjs` for a local preview. It uses only public Mozilla GETs.
2. After merge, choose **Actions → Sync Firefox Add-ons listing → Run workflow** on `main`. Leave **Apply** off. Check the run summary for differences, unmatched screenshots and blockers. The preview needs no Mozilla credentials and can run while a version is in review.
3. Confirm the [public listing](https://addons.mozilla.org/en-US/firefox/addon/no-detours/) matches `publicVersion` exactly. A GitHub release or a pending AMO submission cannot satisfy this check. For example, the four-site listing must wait while AMO serves 0.6.2.
4. To apply, run the workflow again with **Apply** checked. A blocked preview fails before the protected job. The job uses the [same amo environment](#one-time-setup) and concurrency group as submissions. It rechecks the approved version, reads the latest source text and updates only differences. Public previews can show formatting differences because Mozilla renders Markdown and wraps links.
5. Check the public copy, links, policy, icon and screenshot order after processing. Mozilla may review changes. Keep private instructions and test access in Developer Hub.

**If a run fails**, check Developer Hub before trying again. Changes can succeed independently. Sync waits briefly for image processing and retries verification reads only. If an image is unavailable, duplicated or ambiguous, wait for processing or resolve the conflict, then run a fresh preview. A retry can finish an interrupted caption update without uploading the same image again. For manual edits, reconcile the repository sources before the next sync.
