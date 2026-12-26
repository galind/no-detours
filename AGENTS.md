# Working on No Detours

No Detours is a Firefox Manifest V3 extension. Keep the first integration focused on X. Preserve native navigation, reading, search and interactions.

## Architecture

- `src/manifest.json` declares a document-start content script for HTTPS x.com and the toolbar action. Keep permissions narrow. No background service, remote code, analytics or browsing logs.
- `src/sites/x/settings.ts` defines defaults and local preference updates. Keys use the `x.` prefix. `src/popup/` renders the site switch and appearance preferences. Keep timeline behavior and distraction filters automatic. Cover changes with fixtures.
- `src/sites/x/x.css` owns visual selectors. Scope core filters to `[data-nd]` and use tokens for width, navigation and counts. Keep native controls and the timeline structure intact. Prefer X's layout variables over JavaScript measurements.
- `src/sites/x/selectors.ts` owns behavioral selectors and localized tab and menu labels. `content.ts` observes new content and routes. `timeline.ts` selects native controls on Home. Avoid polling, generated classes, network interception, post-text matching and manual reordering.
- Keep new integrations under their own site directories. Add a shared abstraction only after two sites need it.
- `scripts/build.mjs` bundles TypeScript and copies an explicit file list. Never edit generated output. `tests/` drives headless Firefox with disposable profiles.

## Workflow

Use Node from `.nvmrc`, then `npm ci`, `npm run format` and `npm run check`. Review the diff and run Firefox validation as described in CONTRIBUTING.md.

Keep development and testing headless unless the user explicitly requests interactive testing. Never attach to a personal browser session or copy its profile or cookies. Use `npm run preview` for popup screenshots and `npm run preview -- --live` for a signed-out public X layout check. Distinguish fixtures, public pages and authenticated checks in reports.

Use local Git and the configured SSH remote for branches, staging, commits and pushes. Use the connected GitHub app for all GitHub API actions, including PRs and checks. Never use the GitHub CLI or request its authentication. If SSH push or app access fails, report the exact blocker. Leave pull requests open for review unless the user specifically asks to merge.
