import { mkdir } from "fs/promises";
import { homedir } from "os";
import path from "path";
import { parseArgs } from "util";
import { collectorStopAlert } from "../application/collector-stop-alert";
import { COLLECT_CONCURRENCY, collectMatches } from "../application/collect-matches";
import { mergeCollectedMatches } from "../application/merge-collected-matches";
import { queueHistorySeeds } from "../application/queue-history-seeds";
import { PublishLocalStats } from "../application/publish-local-stats";
import { repeatAfter } from "../application/repeat-after";
import { STATS_PUBLISH_INTERVAL_MS } from "../domain/stats-publish-interval";
import { FileChampionDetailCache } from "../infrastructure/cache/champion-detail-cache";
import { FileStatsCache } from "../infrastructure/cache/file-cache";
import { RiotGameCatalog } from "../infrastructure/game-catalog";
import { BundledSkillOrders } from "../infrastructure/skills/bundled-orders";
import { lookupAlias } from "../infrastructure/collection/lcu-alias";
import { ArchiveSource } from "../infrastructure/collection/archive";
import { CurrentSource } from "../infrastructure/collection/current-source";
import { LcuChainSource } from "../infrastructure/collection/lcu-chain";
import { LcuHttpError } from "../infrastructure/lcu/request";
import { loadCollectorMail, notifyCollectorStop } from "../infrastructure/collection/notify-stop";
import { sendCollectorMail } from "../infrastructure/collection/smtp-alert";
import { writeTimings } from "../infrastructure/collection/collect-timings";
import { SqliteCollectionStore } from "../infrastructure/collection/sqlite-store";
import { HubMatchRelay } from "../infrastructure/collection/hub-client";
import { loadHubConfig } from "../infrastructure/collection/hub-config";
import { RelayCollectionStore } from "../application/relay-collection-store";
import { copyPublishedStats, writeChampionBundle } from "../application/copy-published-stats";
import { publishPatchArchives } from "../application/publish-patch-archives";
import { patchListings } from "../domain/published-patches";
import { UploadPublishedStats } from "../infrastructure/collection/upload-published-stats";
import { runGqCollector } from "./ggq-cli";
import { runHub } from "./hub-cli";
import { runScopeCommand } from "./scope-cli";

const usage = `Pengu 통계 수집기
  current                     현재 로그인 계정의 최근 전적 수집
  chain [범위.json]           로그인 계정에서 시작해 참가자의 LCU 전적 연쇄 탐색
  ggq                         같은 DB에서 GGQ 아수라장 목록 연쇄 (별도 터미널)
  ggq-front                   패치 후 대기열 명단은 두고 1페이지부터 다시 봄
  seed <닉#태그...>           대기열을 유지한 채 그 계정 전적 0페이지를 맨 앞에 넣음
  scope <범위.json> add <닉#태그...>
                              닉네임#태그로 LCU PUUID를 확인해 허용 계정 등록
  scope <범위.json> list      등록된 허용 계정 목록
  scope <범위.json> remove <닉#태그...>
                              허용 계정 삭제
  archive <폴더> <시드 해시>  로컬 자료에서 참가자 연결 탐색
  resume                      저장된 대기 작업 재개
  status                      진행 상황과 제외 사유
  stats [패치]                패치 목록 또는 해당 패치의 경기·챔피언·증강 집계
  publish [패치]              수집 승률을 Pengu 통계 캐시에 덮어씀
  abandon                     남은 대기 작업 폐기 (완료한 경기는 보존)
  merge <다른.sqlite>         다른 수집 DB의 새 경기만 중복 없이 합침
  hub                         다른 수집기가 경기를 올리는 허브
  alert-test                  알림 메일 시험 발송
  --db <파일>                 SQLite 경로 지정
  --pengu <폴더>              Pengu userData (기본 %APPDATA%\\Pengu)
  --out <폴더>                publish 승률 JSON을 Cloudflare 배포 폴더에도 복사
  --read-only                 publish가 수집 DB를 읽기만 함 (수집기와 동시에)`;

let mailFile = path.join(process.env.LOCALAPPDATA ?? homedir(), "PenguCollector", "alert.json");
let alertKind = "";

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true, options: {
      db: { type: "string" },
      help: { type: "boolean" },
      pengu: { type: "string" },
      out: { type: "string" },
      "read-only": { type: "boolean" },
    },
  });
  const [command, ...args] = positionals;
  alertKind = command ?? "";
  if (values.help || !command) { console.log(usage); return; }
  const print = (value: unknown) => console.log(JSON.stringify(value, null, 2));
  if (command === "scope") {
    const [file, action, ...ids] = args;
    if (!file || !action) throw new Error(usage);
    const result = await runScopeCommand(file, action, ids);
    print(result);
    if (result.results?.some(row => row.status === "missing")) process.exitCode = 1;
    return;
  }
  const counts: Record<string, number> = { current: 0, chain: 1, archive: 2, resume: 0, ggq: 0, "ggq-front": 0, status: 0, stats: 1, publish: 1, abandon: 0, merge: 1, hub: 0, "alert-test": 0, seed: 1 };
  const validArgs = Object.hasOwn(counts, command) && (
    command === "stats" || command === "publish" ? args.length <= 1
      : command === "chain" ? args.length <= 1
        : command === "seed" ? args.length >= 1
        : args.length === counts[command]
  );
  if (!validArgs) {
    throw new Error(usage);
  }
  if (command === "archive" && !/^[a-f0-9]{64}$/.test(args[1])) throw new Error("64자리 시드 해시가 필요합니다.");
  const file = path.resolve(values.db ?? path.join(process.env.LOCALAPPDATA ?? homedir(), "PenguCollector", "matches.sqlite"));
  mailFile = path.join(path.dirname(file), "alert.json");
  await mkdir(path.dirname(file), { recursive: true });
  if (command === "alert-test") {
    const config = await loadCollectorMail(mailFile);
    if (!config) {
      throw new Error(`알림 메일이 없습니다. ${mailFile}에 to와 지메일 앱 비밀번호 pass를 넣으세요.`);
    }
    await sendCollectorMail(config, "Pengu 수집기", "수집기 알림 테스트입니다. 이 메일이 오면 설정이 된 것입니다.");
    print({ sent: true, to: config.to });
    return;
  }
  const store = new SqliteCollectionStore(file, {
    migrate: command !== "publish" && command !== "seed" && command !== "ggq-front",
    releaseClaims: command !== "seed" && command !== "ggq" && command !== "ggq-front" && command !== "publish" && command !== "stats",
    readOnly: command === "publish" && Boolean(values["read-only"]),
  });
  let storeOpen = true;
  const interrupt = new AbortController();
  const stop = () => interrupt.abort();
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  try {
    const hub = await loadHubConfig(path.dirname(file));
    if (command === "hub") {
      if (!hub?.listen) throw new Error(`${path.dirname(file)}\\hub.json에 token과 listen을 넣으세요.`);
      const penguDir = path.resolve(values.pengu ?? path.join(process.env.APPDATA ?? homedir(), "Pengu"));
      await runHub(store, hub, penguDir, interrupt.signal);
      return;
    }
    if (command === "ggq") {
      try {
        await runGqCollector(store, file, hub, interrupt.signal, values.pengu);
      } catch (error) {
        if (interrupt.signal.aborted) return;
        throw error;
      }
      return;
    }
    if (command === "ggq-front") {
      print({ reset: store.resetGqFront() });
      return;
    }
    if (command === "status") { print(store.progress()); return; }
    if (command === "seed") {
      if (!store.current()?.active) throw new Error("진행 중인 수집이 없습니다. chain 또는 resume 상태에서만 시드를 넣을 수 있습니다.");
      const result = await queueHistorySeeds(store, args, { lookup: lookupAlias });
      print(result);
      if (result.results.some(row => row.status === "missing")) process.exitCode = 1;
      return;
    }
    if (command === "stats") { print(args[0] ? store.stats(args[0]) : store.patches()); return; }
    if (command === "publish") {
      const penguDir = path.resolve(values.pengu ?? path.join(process.env.APPDATA ?? homedir(), "Pengu"));
      const listings = patchListings(store.patches());
      const chosen = args[0] ?? store.latestPatch();
      const rates = chosen
        ? store.rates(chosen)
        : { patch: "", games: 0, champions: [], augments: [], championAugments: [], championSpells: [], championItems: [] };
      const otherRates = chosen
        ? listings.filter((row) => row.patch !== chosen).map((row) => store.peekRates(row.patch))
        : [];
      store.close();
      storeOpen = false;
      const skillOrders = new BundledSkillOrders().orders();
      const details = new FileChampionDetailCache(path.join(penguDir, "champions"));
      const snapshot = await new PublishLocalStats(
        { latestPatch: () => chosen, rates: () => rates },
        new FileStatsCache(path.join(penguDir, "stats.json")),
        details,
        new RiotGameCatalog(),
        skillOrders,
      ).execute(args[0]);
      await writeChampionBundle(path.join(penguDir, "champions"), path.join(penguDir, "champions.json"));
      const archives = await publishPatchArchives({
        penguDir,
        currentPatch: snapshot.patch,
        snapshot,
        listings,
        otherRates,
        details,
        skillOrders,
      });
      if (values.out) await copyPublishedStats(penguDir, path.resolve(values.out));
      print({
        patch: snapshot.patch,
        source: snapshot.source,
        champions: snapshot.champions.length,
        augments: snapshot.augments.length,
        patches: archives.patches.map((row) => row.patch),
        ...(values.out ? { out: path.resolve(values.out) } : {}),
      });
      return;
    }
    if (command === "abandon") { store.abandon(); print(store.progress()); return; }
    if (command === "merge") {
      print(mergeCollectedMatches(store, path.resolve(args[0])));
      return;
    }
    const previous = store.current();
    const resume = command === "resume";
    if (resume && !previous?.active) throw new Error("재개할 작업이 없습니다.");
    if (!resume && previous?.active) throw new Error("진행 중인 작업이 있습니다. resume 또는 abandon을 사용하세요.");
    const kind = resume ? previous!.source : command;
    let source;
    let location = "";
    let seed;
    if (kind === "archive") {
      location = resume ? previous!.location : path.resolve(args[0]);
      seed = resume ? previous!.seed : args[1];
      source = new ArchiveSource(location);
      await source.checkSeed(seed, resume);
    } else if (kind === "chain") {
      source = resume ? await LcuChainSource.resume(store, previous!.location, interrupt.signal, store)
        : await LcuChainSource.connect(store, args[0], interrupt.signal, undefined, store);
      seed = source.owner;
      location = source.location;
    } else {
      source = await CurrentSource.connect(store);
      seed = source.owner;
    }
    if (resume && seed !== previous!.seed) throw new Error("시작 계정으로 로그인한 뒤 재개하세요.");
    const run = resume ? previous!.id : store.start(kind === "archive" || kind === "chain" ? kind : "current", location, seed);
    store.setState(run, "running");
    try {
      const jobs = hub?.url && !hub.listen
        ? new RelayCollectionStore(store, new HubMatchRelay(hub.url, hub.token, path.join(path.dirname(file), "hub-outbox.jsonl")))
        : store;
      const upload = new UploadPublishedStats(
        path.resolve(__dirname, "..", ".."),
        path.join(__dirname, "index.js"),
        { db: file, pengu: values.pengu },
      );
      const timingsFile = path.join(path.dirname(file), "timings.json");
      repeatAfter(15_000, async () => { writeTimings(timingsFile); }, interrupt.signal);
      repeatAfter(
        STATS_PUBLISH_INTERVAL_MS,
        async () => {
          await upload.execute();
          console.log("통계를 Cloudflare에 올렸습니다.");
        },
        interrupt.signal,
        (error) => {
          console.error(error instanceof Error ? `통계 올리기에 실패했습니다. ${error.message}` : "통계 올리기에 실패했습니다.");
        },
      );
      await collectMatches(source, jobs, run, () => interrupt.signal.aborted, COLLECT_CONCURRENCY);
      if (interrupt.signal.aborted) store.setState(run, "paused");
    } catch (error) {
      if (interrupt.signal.aborted && error instanceof Error && error.name === "AbortError") {
        store.setState(run, "paused");
        print(store.progress());
        return;
      }
      interrupt.abort();
      store.setState(run, error instanceof LcuHttpError ? "HTTP " + error.status : "interrupted");
      throw error;
    }
    print(store.progress());
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
    if (storeOpen) store.close();
  }
}

void main().catch(async error => {
  console.error(error instanceof Error ? error.message : "수집에 실패했습니다.");
  const alert = collectorStopAlert(error, false, alertKind);
  if (alert) await notifyCollectorStop(mailFile, alert);
  process.exit(1);
});
