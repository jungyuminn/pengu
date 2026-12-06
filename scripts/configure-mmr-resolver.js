// Provision the private resolver credential once. The secret never goes into
// the repository, site bundle, terminal output, or command-line arguments.
const { randomBytes } = require("node:crypto");
const { mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { homedir } = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const dir = path.join(process.env.LOCALAPPDATA || homedir(), "PenguCollector");
mkdirSync(dir, { recursive: true });
const filename = path.join(dir, "mmr-resolver.token");
try {
  writeFileSync(filename, randomBytes(32).toString("hex"), { flag: "wx", mode: 0o600 });
} catch (error) { if (error.code !== "EEXIST") throw error; }
const token = readFileSync(filename, "utf8").trim();
if (!token) throw new Error("MMR 조회 서비스 인증 파일이 비어 있습니다.");
const result = spawnSync("npx", ["wrangler", "pages", "secret", "put", "MMR_RESOLVER_TOKEN", "--project-name", "pengu-site"], {
  cwd: path.join(__dirname, "..", "site"), shell: process.platform === "win32",
  input: token, stdio: ["pipe", "inherit", "inherit"],
});
process.exitCode = result.status ?? 1;
