# Rebuild No Detours

The archive contains the Git release tag and these instructions. The version is in `src/manifest.json`. Use a clean directory on Linux or macOS with [Node.js](https://nodejs.org/dist/) at the exact version in `.nvmrc` and its bundled npm. Firefox is only needed for browser tests.

From the directory containing `package-lock.json`, run

```sh
npm ci
npm run build
```

The install downloads locked dependencies from the npm registry. The build runs locally without Git, credentials or signing tools. `scripts/build.mjs` uses esbuild to bundle the TypeScript entry points and copies the manifest, CSS, popup HTML and icon. It packages the explicit file list with fflate.

Compare `dist/` with the unpacked submission or compare `artifacts/no-detours-<version>.zip` with the unsigned extension ZIP. Mozilla signing changes the resulting file.

## Optional Firefox checks

With desktop Firefox installed, set `FIREFOX_BIN` to its executable if outside the standard macOS location or missing from PATH. After building, run

```sh
node --test tests/home.test.mjs tests/instagram.test.mjs tests/reddit.test.mjs tests/youtube.test.mjs
```

These headless checks exercise X Home and sort controls, Instagram Following and Messages, Reddit feeds and voting controls, and YouTube navigation and playback controls using synthetic pages. They use disposable profiles. The loopback host, popup launcher and test background script are added only to temporary test copies. No account is needed for these fixtures.
