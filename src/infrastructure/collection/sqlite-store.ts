import { randomUUID } from "crypto";
import type { DatabaseSync } from "node:sqlite";
import type { CollectionStore, WorkItem, WorkResult } from "../../application/collect-matches";
import type { CollectionRates } from "../../domain/collection-rates";
import type { MatchSample } from "../../domain/collection-match";
import { DEFAULT_SCOPE_INTERVAL_MS, FALLBACK_SCOPE_INTERVAL_MS } from "../../domain/collection-scope";
import { importNewMatches, type MatchImportResult } from "./sqlite-merge";
import {
  addMatchRates, backfillItemRates, backfillMatchClusters, backfillRates, backfillSpellRates,
  dropTrioRates, hasItemRates, hasMatchClusters, hasRateTables, hasSpellRates,
  latestPatch, patchCounts, RATE_TABLES, readRates,
} from "./sqlite-rates";

export interface CollectionRun {
  id: string;
  source: "archive" | "current" | "chain";
  location: string;
  seed: string;
  active: number;
}

const schema = `
  CREATE TABLE run(id TEXT PRIMARY KEY, source TEXT NOT NULL, location TEXT NOT NULL, seed TEXT NOT NULL,
    active INTEGER NOT NULL, state TEXT DEFAULT 'running', processed INTEGER DEFAULT 0, added INTEGER DEFAULT 0, duplicates INTEGER DEFAULT 0,
    missing INTEGER DEFAULT 0, invalid INTEGER DEFAULT 0, repeated_refs INTEGER DEFAULT 0);
  CREATE TABLE jobs(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, ref TEXT NOT NULL, page INTEGER NOT NULL,
    done INTEGER NOT NULL DEFAULT 0, UNIQUE(kind,ref,page));
  CREATE INDEX pending_jobs ON jobs(id) WHERE done=0;
  CREATE INDEX pending_kind ON jobs(kind, id) WHERE done=0;
  CREATE TABLE chain_peers(ref TEXT PRIMARY KEY, puuid TEXT NOT NULL) WITHOUT ROWID;
  CREATE TABLE rejections(reason TEXT PRIMARY KEY, total INTEGER NOT NULL);
  CREATE TABLE matches(platform TEXT NOT NULL, game_id INTEGER NOT NULL, version TEXT NOT NULL, patch TEXT NOT NULL,
    PRIMARY KEY(platform,game_id)) WITHOUT ROWID;
  CREATE INDEX patch_games ON matches(patch);
  CREATE TABLE players(platform TEXT NOT NULL, game_id INTEGER NOT NULL, participant INTEGER NOT NULL,
    team INTEGER NOT NULL, champion INTEGER NOT NULL, win INTEGER NOT NULL, account_ref TEXT,
    PRIMARY KEY(platform,game_id,participant),
    FOREIGN KEY(platform,game_id) REFERENCES matches) WITHOUT ROWID;
  CREATE INDEX player_accounts ON players(account_ref) WHERE account_ref IS NOT NULL;
  CREATE TABLE augments(platform TEXT NOT NULL, game_id INTEGER NOT NULL, participant INTEGER NOT NULL,
    slot INTEGER NOT NULL, augment INTEGER NOT NULL, PRIMARY KEY(platform,game_id,participant,slot),
    FOREIGN KEY(platform,game_id,participant) REFERENCES players) WITHOUT ROWID;
  CREATE TABLE items(platform TEXT NOT NULL, game_id INTEGER NOT NULL, participant INTEGER NOT NULL,
    slot INTEGER NOT NULL, item INTEGER NOT NULL, PRIMARY KEY(platform,game_id,participant,slot),
    FOREIGN KEY(platform,game_id,participant) REFERENCES players) WITHOUT ROWID;
  CREATE TABLE spells(platform TEXT NOT NULL, game_id INTEGER NOT NULL, participant INTEGER NOT NULL,
    slot INTEGER NOT NULL, spell INTEGER NOT NULL, PRIMARY KEY(platform,game_id,participant,slot),
    FOREIGN KEY(platform,game_id,participant) REFERENCES players) WITHOUT ROWID;
  CREATE TABLE lcu_limit(id INTEGER PRIMARY KEY, next_call INTEGER NOT NULL, blocked_until INTEGER NOT NULL,
    interval_ms INTEGER NOT NULL);
  INSERT INTO lcu_limit VALUES (1,0,0,${DEFAULT_SCOPE_INTERVAL_MS});
  ${RATE_TABLES}
  PRAGMA user_version=14;`;

export class SqliteCollectionStore implements CollectionStore {
  private readonly db: DatabaseSync;

  constructor(file: string, options: { migrate?: boolean } = {}) {
    const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;
    if (!sqlite) throw new Error("독립 수집기에는 node:sqlite를 지원하는 Node.js가 필요합니다 (검증 버전 24).");
    this.db = new sqlite.DatabaseSync(file);
    try {
      this.db.exec(
        "PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA cache_size=-131072; PRAGMA temp_store=MEMORY",
      );
      const hasInterval = this.hasColumn("lcu_limit", "interval_ms");
      const hasAccount = this.hasColumn("players", "account_ref");
      const hasKindIndex = this.hasIndex("pending_kind");
      const hasRates = hasRateTables(this.db);
      const hasClusters = hasMatchClusters(this.db);
      const hasSpells = Boolean(this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='spells'").get());
      const hasSpellsRates = hasSpellRates(this.db);
      const hasItemsRates = hasItemRates(this.db);
      const ready = Number(this.db.prepare("PRAGMA user_version").get()?.user_version) === 14
        && Boolean(this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='lcu_limit'").get())
        && Boolean(this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='chain_peers'").get())
        && Boolean(this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='items'").get())
        && hasSpells
        && hasSpellsRates
        && hasItemsRates
        && hasInterval
        && hasAccount
        && hasKindIndex
        && hasRates
        && hasClusters;
      if (ready) {
        this.adoptDefaultInterval();
        this.releaseClaims();
        return;
      }
      if (options.migrate === false) {
        if (!hasRates) throw new Error("지원하지 않는 수집 DB입니다.");
        this.adoptDefaultInterval();
        this.releaseClaims();
        return;
      }
      this.transaction(() => {
        let version = Number(this.db.prepare("PRAGMA user_version").get()?.user_version);
        const hasLimit = Boolean(this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='lcu_limit'").get());
        const empty = !this.db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table'").get();
        if (version === 0 && empty) {
          this.db.exec(schema);
        } else {
          if (version === 1 && hasLimit) {
            this.db.exec(`
              CREATE TABLE IF NOT EXISTS chain_peers(ref TEXT PRIMARY KEY, puuid TEXT NOT NULL) WITHOUT ROWID;
              PRAGMA user_version=2;
            `);
            version = 2;
          }
          const hasPeers = Boolean(this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='chain_peers'").get());
          if (version === 2 && hasLimit && hasPeers) {
            this.db.exec(`
              CREATE TABLE IF NOT EXISTS items(platform TEXT NOT NULL, game_id INTEGER NOT NULL, participant INTEGER NOT NULL,
                slot INTEGER NOT NULL, item INTEGER NOT NULL, PRIMARY KEY(platform,game_id,participant,slot),
                FOREIGN KEY(platform,game_id,participant) REFERENCES players) WITHOUT ROWID;
              PRAGMA user_version=3;
            `);
            version = 3;
          }
          const hasItems = Boolean(this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='items'").get());
          if (version === 3 && hasLimit && hasPeers && hasItems) {
            this.db.exec(`
              ALTER TABLE lcu_limit ADD COLUMN interval_ms INTEGER NOT NULL DEFAULT ${DEFAULT_SCOPE_INTERVAL_MS};
              PRAGMA user_version=4;
            `);
            version = 4;
          }
          if (version === 4 && hasLimit && hasPeers && hasItems && this.hasColumn("lcu_limit", "interval_ms")) {
            this.db.exec(`
              ALTER TABLE players ADD COLUMN account_ref TEXT;
              CREATE INDEX IF NOT EXISTS player_accounts ON players(account_ref) WHERE account_ref IS NOT NULL;
              PRAGMA user_version=5;
            `);
            version = 5;
          }
          if (version === 5 && hasLimit && hasPeers && hasItems
              && this.hasColumn("lcu_limit", "interval_ms") && this.hasColumn("players", "account_ref")) {
            this.db.exec(`
              CREATE INDEX IF NOT EXISTS pending_kind ON jobs(kind, id) WHERE done=0;
              PRAGMA user_version=6;
            `);
            version = 6;
          }
          if (version === 6 && hasLimit && hasPeers && hasItems
              && this.hasColumn("lcu_limit", "interval_ms") && this.hasColumn("players", "account_ref")
              && this.hasIndex("pending_kind")) {
            backfillRates(this.db);
            this.db.exec("PRAGMA user_version=8");
            version = 8;
          }
          if (version === 7 && hasLimit && hasPeers && hasItems
              && this.hasColumn("lcu_limit", "interval_ms") && this.hasColumn("players", "account_ref")
              && this.hasIndex("pending_kind") && hasRateTables(this.db)) {
            backfillMatchClusters(this.db);
            this.db.exec("PRAGMA user_version=8");
            version = 8;
          }
          if (version === 8 && hasLimit && hasPeers && hasItems
              && this.hasColumn("lcu_limit", "interval_ms") && this.hasColumn("players", "account_ref")
              && this.hasIndex("pending_kind") && hasRateTables(this.db) && hasMatchClusters(this.db)) {
            this.db.exec(`
              CREATE TABLE IF NOT EXISTS spells(platform TEXT NOT NULL, game_id INTEGER NOT NULL, participant INTEGER NOT NULL,
                slot INTEGER NOT NULL, spell INTEGER NOT NULL, PRIMARY KEY(platform,game_id,participant,slot),
                FOREIGN KEY(platform,game_id,participant) REFERENCES players) WITHOUT ROWID;
              PRAGMA user_version=9;
            `);
            version = 9;
          }
          if (version === 9 && hasLimit && hasPeers && hasItems
              && Boolean(this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='spells'").get())
              && this.hasColumn("lcu_limit", "interval_ms") && this.hasColumn("players", "account_ref")
              && this.hasIndex("pending_kind") && hasRateTables(this.db) && hasMatchClusters(this.db)) {
            backfillSpellRates(this.db);
            this.db.exec("PRAGMA user_version=10");
            version = 10;
          }
          if (version === 10 && hasLimit && hasPeers && hasItems
              && Boolean(this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='spells'").get())
              && this.hasColumn("lcu_limit", "interval_ms") && this.hasColumn("players", "account_ref")
              && this.hasIndex("pending_kind") && hasRateTables(this.db) && hasMatchClusters(this.db)
              && hasSpellRates(this.db)) {
            backfillItemRates(this.db);
            this.db.exec("PRAGMA user_version=11");
            version = 11;
          }
          if ((version === 11 || version === 12 || version === 13) && hasLimit && hasPeers && hasItems
              && Boolean(this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='spells'").get())
              && this.hasColumn("lcu_limit", "interval_ms") && this.hasColumn("players", "account_ref")
              && this.hasIndex("pending_kind") && hasRateTables(this.db) && hasMatchClusters(this.db)
              && hasSpellRates(this.db) && hasItemRates(this.db)) {
            dropTrioRates(this.db);
            this.db.exec("PRAGMA user_version=14");
            version = 14;
          }
          if (version !== 14 || !hasLimit || !hasPeers || !hasItems
              || !Boolean(this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='spells'").get())
              || !hasSpellRates(this.db) || !hasItemRates(this.db)
              || !this.hasColumn("lcu_limit", "interval_ms") || !this.hasColumn("players", "account_ref")
              || !this.hasIndex("pending_kind") || !hasRateTables(this.db) || !hasMatchClusters(this.db)) {
            throw new Error("지원하지 않는 수집 DB입니다.");
          }
        }
        this.adoptDefaultInterval();
        this.releaseClaims();
      });
    } catch (error) {
      this.db.close();
      throw error;
    }
  }

  close() { this.db.close(); }

  importNewMatches(sourceFile: string): MatchImportResult {
    return importNewMatches(this.db, sourceFile);
  }

  addMatch(game: MatchSample, patch: string): boolean {
    return this.transaction(() => this.save(game, patch));
  }

  private adoptDefaultInterval() {
    this.db.prepare(
      "UPDATE lcu_limit SET interval_ms=? WHERE id=1 AND interval_ms < ?",
    ).run(DEFAULT_SCOPE_INTERVAL_MS, FALLBACK_SCOPE_INTERVAL_MS);
  }

  private releaseClaims() {
    this.db.exec("UPDATE jobs SET done=0 WHERE done=2");
  }

  private hasColumn(table: string, column: string) {
    return (this.db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>)
      .some((row) => row.name === column);
  }

  private hasIndex(name: string) {
    return Boolean(this.db.prepare("SELECT 1 FROM sqlite_schema WHERE type='index' AND name=?").get(name));
  }

  private transaction<T>(work: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  rememberPeers(entries: ReadonlyArray<readonly [ref: string, puuid: string]>) {
    if (!entries.length) return;
    this.transaction(() => {
      const insert = this.db.prepare("INSERT OR IGNORE INTO chain_peers(ref,puuid) VALUES(?,?)");
      for (const [ref, puuid] of entries) {
        if (ref && puuid) insert.run(ref, puuid);
      }
    });
  }

  lookupPuuid(ref: string): string | undefined {
    const row = this.db.prepare("SELECT puuid FROM chain_peers WHERE ref=?").get(ref) as { puuid?: string } | undefined;
    return row?.puuid;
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

  private saved(gameId: number): boolean {
    return Boolean(this.db.prepare("SELECT 1 FROM matches WHERE game_id=?").get(gameId));
  }

  next(run: string): WorkItem | null {
    return this.transaction(() => {
      const pick = (kind: WorkItem["kind"]) => this.db.prepare(`SELECT jobs.id,run.id AS run,kind,ref,page FROM jobs,run
        WHERE run.id=? AND active=1 AND done=0 AND kind=?
        ORDER BY jobs.id LIMIT 1`).get(run, kind) as unknown as WorkItem | undefined;
      const job = pick("detail") ?? pick("history") ?? null;
      if (job) this.db.prepare("UPDATE jobs SET done=2 WHERE id=? AND done=0").run(job.id);
      return job;
    });
  }

  release(job: WorkItem): void {
    this.db.prepare("UPDATE jobs SET done=0 WHERE id=? AND done=2").run(job.id);
  }

  complete(job: WorkItem, result: WorkResult) {
    this.transaction(() => {
      if (this.current()?.id !== job.run) return;
      if (!this.db.prepare("UPDATE jobs SET done=1 WHERE id=? AND done!=1").run(job.id).changes) return;
      let counter: "duplicates" | "added" | "invalid" | "missing" | undefined;
      switch (result.type) {
        case "page": {
          let repeated = 0;
          for (const id of result.page.gameIds) {
            if (this.saved(id) || !this.enqueue("detail", String(id), 0)) repeated++;
          }
          this.db.prepare("UPDATE run SET repeated_refs=repeated_refs+?").run(repeated);
          if (result.page.nextPage !== null) this.enqueue("history", job.ref, result.page.nextPage);
          break;
        }
        case "match":
          counter = this.save(result.sample, result.patch) ? "added" : "duplicates";
          for (const account of result.accounts) this.enqueue("history", account, 0);
          break;
        case "invalid":
          counter = "invalid";
          this.db.prepare(`INSERT INTO rejections VALUES(?,1)
            ON CONFLICT(reason) DO UPDATE SET total=total+1`).run(result.reason);
          break;
        case "missing":
          counter = "missing";
          break;
      }
      this.db.exec("UPDATE run SET processed=processed+1" + (counter ? `, ${counter}=${counter}+1` : ""));
    });
  }

  private save(game: MatchSample, patch: string): boolean {
    const { platform, gameId } = game;
    const inserted = this.db.prepare("INSERT INTO matches VALUES(?,?,?,?) ON CONFLICT DO NOTHING")
      .run(platform, gameId, game.version, patch);
    if (!inserted.changes) return false;
    const player = this.db.prepare(
      "INSERT INTO players(platform,game_id,participant,team,champion,win,account_ref) VALUES(?,?,?,?,?,?,?)",
    );
    const augment = this.db.prepare("INSERT INTO augments VALUES(?,?,?,?,?)");
    const item = this.db.prepare("INSERT INTO items VALUES(?,?,?,?,?)");
    const spell = this.db.prepare("INSERT INTO spells VALUES(?,?,?,?,?)");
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
    addMatchRates(this.db, game, patch);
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
    return latestPatch(this.db);
  }

  patchGames(patch: string): number {
    const row = this.db.prepare("SELECT games FROM rate_patches WHERE patch=?").get(patch) as { games?: number } | undefined;
    return Number(row?.games ?? 0);
  }

  rates(patch: string): CollectionRates {
    return readRates(this.db, patch);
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
