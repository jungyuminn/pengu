import type { DatabaseSync } from "node:sqlite";
import { DEFAULT_SCOPE_INTERVAL_MS, FALLBACK_SCOPE_INTERVAL_MS } from "../../domain/collection-scope";
import { MMR_ACCOUNT_LINK_SCHEMA } from "./mmr-account-links";
import { ensureMmrAliasColumns, MMR_ALIAS_SCHEMA } from "./mmr-aliases";
import {
  backfillItemRates, backfillMatchClusters, backfillRates, backfillSpellRates,
  dropTrioRates, hasItemRates, hasMatchClusters, hasRateTables, hasSpellRates,
  RATE_TABLES,
} from "./sqlite-rates";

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
  ${MMR_ALIAS_SCHEMA}
  ${MMR_ACCOUNT_LINK_SCHEMA}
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

export abstract class SqliteCollectionConnection {
  protected readonly db: DatabaseSync;
  protected readonly readOnly: boolean;

  constructor(file: string, options: { migrate?: boolean; releaseClaims?: boolean; readOnly?: boolean } = {}) {
    const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;
    if (!sqlite) throw new Error("독립 수집기에는 node:sqlite를 지원하는 Node.js가 필요합니다 (검증 버전 24).");
    this.readOnly = Boolean(options.readOnly);
    this.db = this.readOnly
      ? new sqlite.DatabaseSync(file, { readOnly: true })
      : new sqlite.DatabaseSync(file);
    try {
      if (this.readOnly) {
        this.db.exec("PRAGMA busy_timeout=15000");
        return;
      }
      this.db.exec(
        "PRAGMA busy_timeout=180000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA cache_size=-131072; PRAGMA temp_store=MEMORY",
      );
      ensureMmrAliasColumns(this.db);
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
        if (options.releaseClaims !== false) this.releaseClaims();
        return;
      }
      if (options.migrate === false) {
        if (!hasRates) throw new Error("지원하지 않는 수집 DB입니다.");
        this.adoptDefaultInterval();
        if (options.releaseClaims !== false) this.releaseClaims();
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

  protected transaction<T>(work: () => T): T {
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
}
