import * as esbuild from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const watch = process.argv.includes("--watch");
const outdir = "dist";

rmSync(outdir, { recursive: true, force: true });
mkdirSync(outdir, { recursive: true });
cpSync("static", outdir, { recursive: true });

// The panel is only exposed to the visa sites the content script runs on, and
// the version always comes from package.json.
const manifest = JSON.parse(readFileSync("static/manifest.json", "utf8"));
manifest.version = JSON.parse(readFileSync("package.json", "utf8")).version;
for (const war of manifest.web_accessible_resources) {
  const expanded = war.matches.flatMap((m) => (m === "__VISA_SITES__" ? manifest.content_scripts[0].matches : [m]));
  // Chrome rejects web_accessible_resources patterns whose path is not "/*", so keep only the origin.
  war.matches = [...new Set(expanded.map((m) => m.replace(/^([^:]+:\/\/[^/]+)\/.*$/, "$1/*")))];
}
writeFileSync(`${outdir}/manifest.json`, JSON.stringify(manifest, null, 2));
cpSync("src/panel/panel.html", `${outdir}/panel.html`);
cpSync("src/options/options.html", `${outdir}/options.html`);
cpSync("src/ui.css", `${outdir}/ui.css`);
cpSync("node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs", `${outdir}/pdf.worker.min.mjs`);

const options = {
  entryPoints: {
    background: "src/background.js",
    content: "src/content.js",
    panel: "src/panel/panel.js",
    options: "src/options/options.js",
  },
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome119", // pdf.js legacy build still needs native Promise.withResolvers (Chrome 119). Keep in step with minimum_chrome_version in static/manifest.json
  outdir,
  sourcemap: watch ? "inline" : false,
  minify: !watch,
  logLevel: "info",
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  await esbuild.build(options);
}
