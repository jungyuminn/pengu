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
if (tsc.status) process.exit(tsc.status);

for (const name of ["index.html", "chrome.css", "styles.css", "board.css", "theme-boot.js", "_headers"]) {
  fs.copyFileSync(path.join(root, "site", name), path.join(dist, name));
}
fs.copyFileSync(path.join(root, "assets", "icons", "pengu_icon.png"), path.join(dist, "pengu.png"));
