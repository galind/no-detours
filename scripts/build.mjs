import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import { zipSync } from "fflate";
import pkg from "../package.json" with { type: "json" };
import manifest from "../src/manifest.json" with { type: "json" };

const dev = process.argv.includes("--dev");
if (manifest.version !== pkg.version) throw new Error("Update both package and manifest versions");

await rm("dist", { recursive: true, force: true });
await mkdir("dist");
for (const file of [
  "manifest.json",
  "icon.svg",
  "popup/popup.css",
  "popup/popup.html",
  "sites/x/x.css",
  "sites/youtube/youtube.css",
]) {
  await copyFile(`src/${file}`, `dist/${file.split("/").at(-1)}`);
}
await build({
  entryPoints: {
    popup: "src/popup/popup.ts",
    x: "src/sites/x/content.ts",
    youtube: "src/sites/youtube/content.ts",
  },
  outdir: "dist",
  bundle: true,
  target: "firefox140",
  sourcemap: dev,
  legalComments: "inline",
});

if (!dev) {
  // A fixed local calendar date also produces the same ZIP headers across time zones.
  const entries = {};
  for (const name of (await readdir("dist")).sort()) {
    entries[name] = await readFile(`dist/${name}`);
  }
  await mkdir("artifacts", { recursive: true });
  const path = `artifacts/no-detours-${manifest.version}.zip`;
  await writeFile(path, zipSync(entries, { mtime: new Date(2000, 0, 1), level: 9 }));
  console.log(path);
}
