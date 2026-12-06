const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = process.cwd();
const dist = path.join(root, "site", "dist");
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

const tsc = spawnSync("npx", ["tsc", "-p", "site/tsconfig.json"], {
  stdio: "inherit",
  shell: true,
  cwd: root,
});
if (tsc.status !== 0) process.exit(tsc.status ?? 1);

for (const name of [
  "index.html",
  "chrome.css",
  "styles.css",
  "board.css",
  "mmr.css",
  "overlay-demo.css",
  "overlay-demo-motion.css",
  "theme-boot.js",
  "locale-boot.js",
  "_headers",
  "_routes.json",
  "riot.txt",
  "legal.css",
  "privacy.html",
  "terms.html",
]) {
  fs.copyFileSync(path.join(root, "site", name), path.join(dist, name));
}
fs.copyFileSync(path.join(root, "assets", "icons", "pengu_icon.png"), path.join(dist, "pengu.png"));
fs.copyFileSync(path.join(root, "assets", "images", "select_image.gif"), path.join(dist, "select_image.gif"));
fs.copyFileSync(path.join(root, "assets", "images", "brand-logo.png"), path.join(dist, "brand-logo.png"));
fs.copyFileSync(path.join(root, "assets", "images", "brand_logo.gif"), path.join(dist, "brand-logo.gif"));

const descriptions = path.join(root, "assets", "augments", "descriptions.json");
if (!fs.existsSync(descriptions)) {
  const bundled = spawnSync("node", ["scripts/bundle-augment-descriptions.js"], {
    stdio: "inherit",
    cwd: root,
  });
  if (bundled.status) process.exit(bundled.status);
}
if (fs.existsSync(descriptions)) {
  fs.copyFileSync(descriptions, path.join(dist, "augment-descriptions.json"));
}
require("./copy-site-mmr")(dist, process.argv.includes("--release"));
fs.copyFileSync(path.join(root, "scripts", "mmr-worker.mjs"), path.join(dist, "_worker.js"));
