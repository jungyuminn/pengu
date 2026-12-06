// Only point the local resolver at a new generation once production actually serves it.
const fs = require("node:fs");
const { homedir } = require("node:os");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

async function main() {
  const root = path.join(process.env.LOCALAPPDATA || homedir(), "PenguCollector");
  const output = path.resolve(process.env.PENGU_MMR_DATA || path.join(root, "mmr-public"));
  const built = JSON.parse(fs.readFileSync(path.join(__dirname, "../site/dist/mmr-data/s3/index.json"), "utf8"));
  const url = new URL("/mmr-data/s3/index.json", "https://pengu-site.pages.dev");
  url.searchParams.set("release", randomUUID());
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw Error(`운영 MMR 색인 확인 실패 (${response.status})`);
  const live = await response.json();
  if (live.generation !== built.generation || live.season !== 3) {
    throw Error("운영 사이트가 아직 새 검색 자료를 제공하지 않아 조회기는 이전 자료를 유지합니다.");
  }
  if (!/^[\w-]+$/.test(built.generation) ||
      !fs.existsSync(path.join(output, "..", "mmr-private", `${built.generation}.sqlite`))) {
    console.warn("운영 배포는 확인했습니다. 이 PC에는 해당 시즌 점수 DB가 없어 로컬 조회 설정을 유지합니다.");
    return;
  }
  const dir = path.join(output, "s3");
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `${randomUUID()}.tmp`);
  try {
    fs.writeFileSync(tmp, JSON.stringify(built));
    fs.renameSync(tmp, path.join(dir, "index.json"));
  } finally { fs.rmSync(tmp, { force: true }); }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
