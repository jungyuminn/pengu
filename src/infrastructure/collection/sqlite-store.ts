import { randomUUID } from "crypto";
import { SqliteCollectionConnection } from "./sqlite-collection-connection";
import type { CollectionStore, WorkItem, WorkResult } from "../../application/collect-matches";
import type { CollectionRates } from "../../domain/collection-rates";
import { COLLECTION_PLATFORM, comparePatches, InvalidSample, samplePatch, type MatchSample } from "../../domain/collection-match";
import { accountRef } from "./lcu-sample";
import { saveAccountLinks } from "./mmr-account-links";
import { saveMmrAliases } from "./mmr-aliases";
import { queueListedGames } from "./sqlite-history-page";
import { DEFAULT_SCOPE_INTERVAL_MS } from "../../domain/collection-scope";
import { importNewMatches, type MatchImportResult } from "./sqlite-merge";
import { addMatchRates, latestPatch, patchCounts, readRates } from "./sqlite-rates";
import { recordCount, recordMs, timed } from "./collect-timings";
import { prepareChampionBags, readChampionBuildRates } from "./sqlite-item-bags";
import { readBuildOutcomes, syncBuildOutcomes } from "./sqlite-build-outcomes";
import { ggqSample } from "./ggq-sample";
import {
  completeGqJob, coolGqParked, ensureGqQueue, gqTakeAlpha, hasGqPending,
  listPeerPuuids, parkGqDeepJobs, releaseGqClaims, releaseGqJob, seedGqHot,
  seedGqHotFromPatch as fillGqHotFromPatch, seedGqQueue, takeGqDeepJob, takeGqJob,
} from "./sqlite-ggq";
import { seedGqLinkBridges } from "./ggq-link-bridges";
import { seedLinkedGqHistory } from "./ggq-link-history";

export interface CollectionRun {
  id: string;
  source: "archive" | "current" | "chain";
  location: string;
  seed: string;
  active: number;
}

export class SqliteCollectionStore extends SqliteCollectionConnection implements CollectionStore {
  importNewMatches(sourceFile: string): MatchImportResult {
    return importNewMatches(this.db, sourceFile);
  }

  addMatch(game: MatchSample, patch: string): boolean {
    return this.transaction(() => this.save(game, patch));
  }

  ingestGqPage(rows: readonly unknown[]): { added: MatchSample[]; live: number } {
    const added: MatchSample[] = [];
    let live = 0;
    const floor = this.latestPatch();
    this.transaction(() => {
      ensureGqQueue(this.db);
      const peer = this.db.prepare("INSERT OR IGNORE INTO chain_peers(ref,puuid) VALUES(?,?)");
      const stored = this.db.prepare("SELECT 1 FROM matches WHERE platform=? AND game_id=?");
      const hot: string[] = [];
      for (const raw of rows) {
        try {
          const mapped = ggqSample(raw);
          const patch = samplePatch(mapped.sample, mapped.sample.gameId);
          if (floor && comparePatches(patch, floor) < 0) {
            recordCount("ggq-old-patch");
            if (stored.get(mapped.sample.platform, mapped.sample.gameId)) {
              saveAccountLinks(this.db, mapped.sample);
              saveMmrAliases(this.db, mapped.sample);
              for (const [ref, puuid] of mapped.peers) peer.run(ref, puuid);
            }
            continue;
          }
          live += 1;
          recordCount("ggq-live");
          if (this.save(mapped.sample, patch)) {
            added.push(mapped.sample);
            recordCount("ggq-added");
            for (const [ref, puuid] of mapped.peers) {
              peer.run(ref, puuid);
              if (puuid) hot.push(puuid);
            }
          } else {
            recordCount("ggq-duplicate");
            for (const [ref, puuid] of mapped.peers) peer.run(ref, puuid);
          }
        } catch (error) {
          if (error instanceof InvalidSample) recordCount("ggq-invalid");
          else throw error;
        }
      }
      if (!gqTakeAlpha()) seedGqHot(this.db, hot);
    });
    return { added, live };
  }

  rememberPeers(entries: ReadonlyArray<readonly [ref: string, puuid: string]>) {
    if (!entries.length) return;
    timed("sqlite-peers", () => this.transaction(() => {
      const insert = this.db.prepare("INSERT OR IGNORE INTO chain_peers(ref,puuid) VALUES(?,?)");
      for (const [ref, puuid] of entries) {
        if (ref && puuid) insert.run(ref, puuid);
      }
    }));
  }

  lookupPuuid(ref: string): string | undefined {
    const row = this.db.prepare("SELECT puuid FROM chain_peers WHERE ref=?").get(ref) as { puuid?: string } | undefined;
    return row?.puuid;
  }

  seedGq(puuids: readonly string[]): void {
    if (!puuids.length) return;
    this.transaction(() => seedGqQueue(this.db, puuids));
  }

  seedGqHot(puuids: readonly string[]): void {
    if (!puuids.length) return;
    this.transaction(() => seedGqHot(this.db, puuids));
  }

  seedGqFromPeers(): void {
    this.transaction(() => seedGqQueue(this.db, listPeerPuuids(this.db)));
  }

  seedGqHotFromPatch(patch: string): void {
    this.transaction(() => fillGqHotFromPatch(this.db, patch));
  }

  coolGqParked(): number {
    return this.transaction(() => coolGqParked(this.db));
  }

  parkGqDeepJobs(): number {
    return this.transaction(() => parkGqDeepJobs(this.db));
  }

  seedLinkedGqHistory(): number {
    return seedLinkedGqHistory(this.db);
  }

  seedGqLinkBridges(): number {
    return seedGqLinkBridges(this.db);
  }

  takeGqJob(): { puuid: string; page: number } | null {
    return timed("ggq-take", () => this.transaction(() => takeGqJob(this.db)));
  }

  takeGqDeepJob(): { puuid: string; page: number } | null {
    return timed("ggq-take", () => this.transaction(() => takeGqDeepJob(this.db)));
  }

  completeGqJob(puuid: string, nextPage: number | null): void {
    this.transaction(() => completeGqJob(this.db, puuid, nextPage));
  }

  releaseGqJob(puuid: string): void {
    this.transaction(() => releaseGqJob(this.db, puuid));
  }

  hasGqPending(): boolean {
    return this.transaction(() => hasGqPending(this.db));
  }

  releaseGqClaims(): void {
    this.transaction(() => releaseGqClaims(this.db));
  }

  queueAccountHistory(puuid: string): "queued" | "moved" | "in-flight" {
    const ref = accountRef(puuid);
    return this.transaction(() => {
      this.db.prepare("INSERT OR IGNORE INTO chain_peers(ref,puuid) VALUES(?,?)").run(ref, puuid);
      const row = this.db.prepare("SELECT id, done FROM jobs WHERE kind='history' AND ref=? AND page=0")
        .get(ref) as { id: number; done: number } | undefined;
      if (row && Number(row.done) === 2) return "in-flight";
      if (row) this.db.prepare("DELETE FROM jobs WHERE id=?").run(row.id);
      this.enqueue("history", ref, 0);
      return row ? "moved" : "queued";
    });
  }

  current(): CollectionRun | undefined {
    return this.db.prepare("SELECT * FROM run").get() as unknown as CollectionRun | undefined;
  }

  start(source: CollectionRun["source"], location: string, seed: string): string {
    return this.transaction(() => {
      if (this.current()?.active) throw new Error("미완료 수집이 있습니다. resume으로 이어서 실행하세요.");
      this.db.exec("DELETE FROM run; DELETE FROM rejections; DELETE FROM chain_peers");
      const id = randomUUID();
      this.db.prepare("INSERT INTO run(id,source,location,seed,active) VALUES(?,?,?,?,1)").run(id,source,location,seed);
      this.enqueue("history", seed, 0);
      return id;
    });
  }

  private enqueue(kind: WorkItem["kind"], ref: string, page: number) {
    return this.db.prepare("INSERT INTO jobs(kind,ref,page) VALUES(?,?,?) ON CONFLICT DO NOTHING").run(kind,ref,page).changes;
  }

  next(run: string): WorkItem | null {
    return timed("sqlite-next", () => this.transaction(() => {
      const pick = (kind: WorkItem["kind"], newest: boolean) => this.db.prepare(`SELECT jobs.id,run.id AS run,kind,ref,page FROM jobs,run
        WHERE run.id=? AND active=1 AND done=0 AND kind=?
        ORDER BY jobs.id ${newest ? "DESC" : "ASC"} LIMIT 1`).get(run, kind) as unknown as WorkItem | undefined;
      const job = pick("detail", false) ?? pick("history", true) ?? null;
      if (job) this.db.prepare("UPDATE jobs SET done=2 WHERE id=? AND done=0").run(job.id);
      return job;
    }));
  }

  release(job: WorkItem): void {
    this.db.prepare("UPDATE jobs SET done=0 WHERE id=? AND done=2").run(job.id);
  }

  complete(job: WorkItem, result: WorkResult) {
    timed("sqlite-complete", () => this.transaction(() => {
      if (this.current()?.id !== job.run) return;
      if (!this.db.prepare("UPDATE jobs SET done=1 WHERE id=? AND done!=1").run(job.id).changes) return;
      let counter: "duplicates" | "added" | "invalid" | "missing" | undefined;
      switch (result.type) {
        case "page": {
          recordCount("job-history");
          const { repeated, fresh, live } = queueListedGames(
            this.db, COLLECTION_PLATFORM, result.page, this.latestPatch(),
            id => Boolean(this.enqueue("detail", String(id), 0)),
          );
          this.db.prepare("UPDATE run SET repeated_refs=repeated_refs+?").run(repeated);
          if (result.page.nextPage !== null && (fresh > 0 || live > 0)) {
            this.enqueue("history", job.ref, result.page.nextPage);
          }
          break;
        }
        case "match":
          counter = this.save(result.sample, result.patch) ? "added" : "duplicates";
          recordCount(counter === "added" ? "job-added" : "job-duplicate");
          for (const account of result.accounts) this.enqueue("history", account, 0);
          break;
        case "invalid":
          counter = "invalid";
          recordCount("job-invalid");
          this.db.prepare(`INSERT INTO rejections VALUES(?,1)
            ON CONFLICT(reason) DO UPDATE SET total=total+1`).run(result.reason);
          break;
        case "missing":
          counter = "missing";
          recordCount("job-missing");
          break;
      }
      this.db.exec("UPDATE run SET processed=processed+1" + (counter ? `, ${counter}=${counter}+1` : ""));
    }));
  }

  private save(game: MatchSample, patch: string): boolean {
    const { platform, gameId } = game;
    const inserted = this.db.prepare("INSERT INTO matches VALUES(?,?,?,?) ON CONFLICT DO NOTHING")
      .run(platform, gameId, game.version, patch);
    if (!inserted.changes) {
      saveAccountLinks(this.db, game);
      saveMmrAliases(this.db, game);
      return false;
    }
    const player = this.db.prepare(
      "INSERT INTO players(platform,game_id,participant,team,champion,win,account_ref) VALUES(?,?,?,?,?,?,?)",
    );
    const augment = this.db.prepare("INSERT INTO augments VALUES(?,?,?,?,?)");
    const item = this.db.prepare("INSERT INTO items VALUES(?,?,?,?,?)");
    const spell = this.db.prepare("INSERT INTO spells VALUES(?,?,?,?,?)");
    const rowsAt = Date.now();
    for (const p of game.players) {
      player.run(platform, gameId, p.participantId, p.teamId, p.championId, Number(p.win), p.account);
      p.augments.forEach((id, index) => {
        if (id !== null) augment.run(platform, gameId, p.participantId, index + 1, id);
      });
      p.items.forEach((id, index) => {
        if (id !== null) item.run(platform, gameId, p.participantId, index + 1, id);
      });
      p.spells.forEach((id, index) => {
        if (id !== null) spell.run(platform, gameId, p.participantId, index + 1, id);
      });
    }
    saveMmrAliases(this.db, game);
    recordMs("sqlite-rows", Date.now() - rowsAt);
    timed("sqlite-rates", () => addMatchRates(this.db, game, patch));
    return true;
  }

  finish(run: string) {
    this.transaction(() => {
      if (this.current()?.id !== run) return;
      if (this.db.prepare("SELECT 1 FROM jobs WHERE done!=1 LIMIT 1").get()) return;
      this.db.exec(`DELETE FROM jobs; DELETE FROM chain_peers; UPDATE run SET active=0,seed='',state='completed',
        location=CASE WHEN source='chain' THEN '' ELSE location END WHERE active=1`);
    });
  }

  progress() {
    const run = this.db.prepare("SELECT source,state,active,processed,added,duplicates,repeated_refs,missing,invalid FROM run").get();
    const pendingKinds = this.db.prepare("SELECT kind, COUNT(*) AS n FROM jobs WHERE done!=1 GROUP BY kind").all() as Array<{ kind: string; n: number }>;
    const next = this.db.prepare(`SELECT kind FROM jobs WHERE done!=1
      ORDER BY CASE kind WHEN 'detail' THEN 0 ELSE 1 END, id LIMIT 1`).get() as { kind?: string } | undefined;
    const current = next?.kind
      ? { kind: next.kind, remaining: Number(pendingKinds.find((row) => row.kind === next.kind)?.n ?? 0) }
      : null;
    return {
      run: run ?? null,
      pending: this.db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE done!=1").get()?.n,
      pendingKinds: Object.fromEntries(pendingKinds.map((row) => [row.kind, Number(row.n)])),
      current,
      patches: this.patches(),
      rejections: this.db.prepare("SELECT * FROM rejections ORDER BY reason").all(),
      blockedUntil: this.db.prepare("SELECT blocked_until FROM lcu_limit WHERE blocked_until > ?").get(Date.now())?.blocked_until ?? null,
      intervalMs: Number(this.db.prepare("SELECT interval_ms FROM lcu_limit WHERE id=1").get()?.interval_ms ?? DEFAULT_SCOPE_INTERVAL_MS),
    };
  }

  abandon() {
    this.transaction(() => {
      this.db.exec(`DELETE FROM jobs; DELETE FROM chain_peers; UPDATE run SET active=0,seed='',state='abandoned',
        location=CASE WHEN source='chain' THEN '' ELSE location END WHERE active=1`);
    });
  }

  setState(run: string, state: string) {
    this.db.prepare("UPDATE run SET state=? WHERE id=? AND active=1").run(state, run);
  }

  patches() {
    return patchCounts(this.db);
  }

  latestPatch(): string | null {
    return process.env.PENGU_GGQ_FLOOR?.trim() || latestPatch(this.db);
  }

  patchGames(patch: string): number {
    const row = this.db.prepare("SELECT games FROM rate_patches WHERE patch=?").get(patch) as { games?: number } | undefined;
    return Number(row?.games ?? 0);
  }

  rates(patch: string): CollectionRates {
    if (!this.readOnly && this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='items'").get()) {
      prepareChampionBags(this.db, patch);
      syncBuildOutcomes(this.db, patch);
    }
    return this.readPatchRates(patch, !this.readOnly);
  }

  peekRates(patch: string): CollectionRates {
    return this.readPatchRates(patch, false);
  }

  private readPatchRates(patch: string, includeLate: boolean): CollectionRates {
    if (!this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='items'").get()) return readRates(this.db, patch);
    this.db.exec("BEGIN");
    try {
      const rates = readRates(this.db, patch);
      return {
        ...rates,
        championBuilds: readChampionBuildRates(this.db, patch, readBuildOutcomes(this.db, patch, includeLate)),
      };
    } finally { this.db.exec("ROLLBACK"); }
  }

  stats(patch: string) {
    return {
      patch,
      games: this.db.prepare("SELECT COUNT(*) AS n FROM matches WHERE patch=?").get(patch)?.n,
      champions: this.db.prepare(`SELECT champion, COUNT(*) AS appearances, SUM(win) AS wins FROM players
        JOIN matches USING(platform,game_id) WHERE patch=? GROUP BY champion ORDER BY champion`).all(patch),
      augments: this.db.prepare(`SELECT champion, augment, COUNT(*) AS holders FROM (
        SELECT DISTINCT platform,game_id,participant,champion,augment FROM augments
        JOIN players USING(platform,game_id,participant) JOIN matches USING(platform,game_id) WHERE patch=?
        ) GROUP BY champion,augment ORDER BY champion,augment`).all(patch),
      items: this.db.prepare(`SELECT champion, item, COUNT(*) AS holders FROM (
        SELECT DISTINCT platform,game_id,participant,champion,item FROM items
        JOIN players USING(platform,game_id,participant) JOIN matches USING(platform,game_id) WHERE patch=?
        ) GROUP BY champion,item ORDER BY champion,item`).all(patch),
      spells: this.db.prepare(`SELECT champion, spell, COUNT(*) AS holders FROM (
        SELECT DISTINCT platform,game_id,participant,champion,spell FROM spells
        JOIN players USING(platform,game_id,participant) JOIN matches USING(platform,game_id) WHERE patch=?
        ) GROUP BY champion,spell ORDER BY champion,spell`).all(patch),
    };
  }

  reserveRequest(minIntervalMs = DEFAULT_SCOPE_INTERVAL_MS): number {
    return this.transaction(() => {
      const row = this.db.prepare("SELECT next_call,blocked_until,interval_ms FROM lcu_limit WHERE id=1").get()!;
      const now = Date.now();
      const blocked = Number(row.blocked_until) - now;
      if (blocked > 0) return blocked;
      const delay = Number(row.next_call) - now;
      if (delay > 0) return delay;
      const stored = Number(row.interval_ms);
      const interval = Number.isFinite(stored) && stored >= 0 ? stored : minIntervalMs;
      this.db.prepare("UPDATE lcu_limit SET next_call=? WHERE id=1").run(now + interval);
      return 0;
    });
  }

  relaxInterval(ms: number): boolean {
    return this.transaction(() => {
      const current = Number(this.db.prepare("SELECT interval_ms FROM lcu_limit WHERE id=1").get()?.interval_ms ?? 0);
      if (current >= ms) return false;
      this.db.prepare("UPDATE lcu_limit SET interval_ms=? WHERE id=1").run(ms);
      return true;
    });
  }

  blockUntil(time: number) {
    this.db.prepare("UPDATE lcu_limit SET blocked_until=MAX(blocked_until,?) WHERE id=1").run(time);
  }
}
