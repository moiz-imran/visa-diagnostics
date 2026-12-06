// Build and zip dist/ for the Chrome Web Store (manifest.json at the zip root).
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { zipSync } from "fflate";

execSync("node build.mjs", { stdio: "inherit" });

const files = {};
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else files[relative("dist", path).split("\\").join("/")] = readFileSync(path);
  }
})("dist");

const { version } = JSON.parse(readFileSync("dist/manifest.json", "utf8"));
mkdirSync("release", { recursive: true });
const out = `release/visa-diagnostics-${version}.zip`;
writeFileSync(out, zipSync(files, { level: 9 }));
console.log(`${out} (${Object.keys(files).length} files)`);
