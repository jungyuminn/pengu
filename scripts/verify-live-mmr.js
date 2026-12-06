// End-to-end smoke: use an existing KR match to pick a real player outside the
// public nickname shard, and compare the site's answer with the private snapshot.
// Only aggregate results are printed. No accounts or matches are fabricated.
const { DatabaseSync } = require("node:sqlite");
const { createHash } = require("node:crypto");
const { homedir } = require("node:os");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { readLockfile } = require("../dist/infrastructure/lcu/lockfile");
const { lcuRequest } = require("../dist/infrastructure/lcu/request");
const { observedRiotId } = require("../dist/domain/mmr-aliases");
const hash = text => createHash("sha256").update(text).digest("hex");
const base = "https://pengu-site.pages.dev";
const root = path.join(process.env.LOCALAPPDATA || homedir(), "PenguCollector");

async function main() {
  const index = await (await fetch(`${base}/mmr-data/s3/index.json`, { cache: "no-store" })).json();
  if (index.season !== 3 || !/^[a-f0-9-]{36}$/.test(index.generation)) throw Error("시즌3 운영 데이터가 없습니다.");
  const db = new DatabaseSync(path.join(root, "matches.sqlite"), { readOnly: true });
  const privateDb = new DatabaseSync(path.join(root, "mmr-private",`${index.generation}.sqlite`), { readOnly: true });
  try {
    const lock = await readLockfile();
    if (!lock) throw Error("로컬 클라이언트가 필요합니다.");
    const games = db.prepare("SELECT game_id FROM matches WHERE platform='KR' AND patch='16.23' ORDER BY game_id DESC LIMIT 3").all();
    for (const { game_id } of games) {
      const raw = await lcuRequest(lock, `/lol-match-history/v1/games/${game_id}`, { timeoutMs: 12000 });
      for (const { player } of raw.participantIdentities || []) {
        const id = observedRiotId(player);
        if (!id) continue;
        const riotId = `${id.gameName}#${id.tagLine}`, ref = hash(player.puuid);
        const expected = privateDb.prepare("SELECT score,games,wins FROM ratings WHERE account_ref=? AND season=3").get(ref);
        if (!expected) continue;
        const key = hash(riotId.normalize("NFKC").toLowerCase().replace(/\s+/gu, ""));
        const prefix = key.slice(0, 2);
        if (index.buckets.includes(parseInt(prefix, 16))) {
          const shard = await (await fetch(`${base}/mmr-data/s3/${index.generation}/${prefix}.json`)).json();
          if (shard[key]) continue;
        }
        let last = "";
        for (let n = 0; n < 16; n++) {
          const res = await fetch(`${base}/api/mmr/lookup`, { method: "POST",
            headers: { "Content-Type":"application/json", Origin: base }, body: JSON.stringify({ riotId, season: 3, generation: index.generation }) });
          const answer = await res.json();
          if (answer.state !== last) { last = answer.state; console.log("운영 조회 상태:", last); }
          if (answer.state === "found") {
            if (!["score","games","wins"].every(k => answer[k] === expected[k])) throw Error("저장된 전적과 결과가 다릅니다.");
            console.log("기존 닉네임 색인에 없던 실제 계정: 시즌3 점수·판수·승수 일치");
            return;
          }
          if (!["pending","unavailable"].includes(answer.state)) throw Error(`조회 실패 (${res.status})`);
          await delay(3500);
        }
        throw Error(`계정 연결을 확인하지 못했습니다: ${last}`);
      }
    }
    throw Error("검증 대상 계정을 찾지 못했습니다.");
  } finally { db.close(); privateDb.close(); }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
