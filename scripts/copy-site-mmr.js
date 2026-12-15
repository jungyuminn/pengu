const { createHash } = require("node:crypto");
const fs = require("node:fs");
const { homedir } = require("node:os");
const path = require("node:path");

function withShardIcons(board, shardDir) {
  if (!Array.isArray(board)) return board;
  const cache = new Map();
  return board.map((row) => {
    if (!row || typeof row !== "object" || !row.id || row.icon != null) return row;
    const digest = createHash("sha256").update(row.id).digest("hex");
    const name = `${digest.slice(0, 2)}.json`;
    let shard = cache.get(name);
    if (!shard) {
      const file = path.join(shardDir, name);
      shard = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
      cache.set(name, shard);
    }
    const rec = shard[digest];
    const icon = Array.isArray(rec) ? rec[3] : undefined;
    return typeof icon === "number" && Number.isInteger(icon) && icon >= 0 ? { ...row, icon } : row;
  });
}

module.exports = function copySiteMmr(dist, required) {
  const src = process.env.PENGU_MMR_DATA || path.join(process.env.LOCALAPPDATA || homedir(), "PenguCollector", "mmr-public");
  const staged = path.join(src, "staged.json");
  const manifest = fs.existsSync(staged) ? staged : path.join(src, "s3", "index.json");
  if (!fs.existsSync(manifest) && !required) return;
  if (!fs.existsSync(manifest)) throw new Error("MMR 검색 파일이 없습니다. npm run mmr:refresh 후 배포해 주세요.");
  const index = JSON.parse(fs.readFileSync(manifest, "utf8"));
  if (!/^[\w-]+$/.test(index.generation) || index.season !== 3) throw new Error("시즌별 MMR 검색 목록이 없습니다.");
  for (const season of [0, 1, 2, 3]) {
    const sub = `s${season}`;
    const source = path.join(src, "releases", index.generation, sub);
    const contents = fs.readFileSync(path.join(source, "index.json"));
    const part = JSON.parse(contents);
    if (part.generation !== index.generation || part.season !== season || !Array.isArray(part.buckets)) {
      throw new Error(`${sub} MMR 검색 목록이 불완전합니다.`);
    }
    const dest = path.join(dist, "mmr-data", sub);
    fs.mkdirSync(path.join(dest, index.generation), { recursive: true });
    for (const id of part.buckets) {
      const name = `${id.toString(16).padStart(2, "0")}.json`;
      fs.copyFileSync(path.join(source, name), path.join(dest, index.generation, name));
    }
    const board = JSON.parse(fs.readFileSync(path.join(source, "challenger.json"), "utf8"));
    fs.writeFileSync(
      path.join(dest, index.generation, "challenger.json"),
      JSON.stringify(withShardIcons(board, source)),
    );
    fs.writeFileSync(path.join(dest, "index.json"), contents);
  }
};
