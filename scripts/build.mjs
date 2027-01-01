import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { build } from "esbuild";
import { zipSync } from "fflate";
import { versionFiles } from "./version.mjs";

const dev = process.argv.includes("--dev");
const { version } = versionFiles();
const files = [
  "manifest.json",
  "icon-16.svg",
  "icon.svg",
  "popup/popup.css",
  "popup/popup.html",
  "sites/instagram/instagram.css",
  "sites/reddit/reddit.css",
  "sites/x/x.css",
  "sites/youtube/youtube.css",
];
const entryPoints = {
  popup: "src/popup/popup.ts",
  instagram: "src/sites/instagram/content.ts",
  reddit: "src/sites/reddit/content.ts",
  x: "src/sites/x/content.ts",
  youtube: "src/sites/youtube/content.ts",
};

await rm("dist", { recursive: true, force: true });
await mkdir("dist");
for (const file of files) {
  await copyFile(`src/${file}`, `dist/${basename(file)}`);
}
await build({
  entryPoints,
  outdir: "dist",
  bundle: true,
  target: "firefox140",
  sourcemap: dev,
  legalComments: "inline",
});

if (!dev) {
  const outputs = [
    ...files.map((file) => basename(file)),
    ...Object.keys(entryPoints).map((name) => `${name}.js`),
  ];
  const entries = {};
  for (const name of outputs.sort()) entries[name] = await readFile(`dist/${name}`);

  // A fixed local calendar date also produces the same ZIP headers across time zones.
  await mkdir("artifacts", { recursive: true });
  const path = `artifacts/no-detours-${version}.zip`;
  await writeFile(path, zipSync(entries, { mtime: new Date(2000, 0, 1), level: 9 }));
  console.log(path);
}
