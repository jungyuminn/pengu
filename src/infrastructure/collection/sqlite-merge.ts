import type { DatabaseSync } from "node:sqlite";
import { MAYHEM_QUEUE_ID } from "../../domain/mayhem";
import type { MatchSample, SamplePlayer } from "../../domain/collection-match";
import { importMmrAliases } from "./mmr-aliases";
import { addMatchRates } from "./sqlite-rates";

export interface MatchImportResult {
  added: number;
  skipped: number;
}

export function importNewMatches(dest: DatabaseSync, sourceFile: string): MatchImportResult {
  dest.prepare("ATTACH DATABASE ? AS src").run(sourceFile);
  try {
    dest.exec("BEGIN IMMEDIATE");
    try {
      dest.exec(`CREATE TEMP TABLE incoming(platform TEXT NOT NULL, game_id INTEGER NOT NULL,
        PRIMARY KEY(platform, game_id)) WITHOUT ROWID`);
      dest.exec(`INSERT INTO incoming SELECT platform, game_id FROM src.matches
        WHERE NOT EXISTS (
          SELECT 1 FROM matches m WHERE m.platform = src.matches.platform AND m.game_id = src.matches.game_id
        )`);
      const added = Number(dest.prepare("SELECT COUNT(*) AS n FROM incoming").get()?.n ?? 0);
      const sourceGames = Number(dest.prepare("SELECT COUNT(*) AS n FROM src.matches").get()?.n ?? 0);
      dest.exec(`INSERT INTO matches(platform, game_id, version, patch)
        SELECT m.platform, m.game_id, m.version, m.patch FROM src.matches m JOIN incoming USING(platform, game_id)`);
      dest.exec(`INSERT INTO players(platform, game_id, participant, team, champion, win, account_ref)
        SELECT p.platform, p.game_id, p.participant, p.team, p.champion, p.win, p.account_ref
        FROM src.players p JOIN incoming USING(platform, game_id)`);
      dest.exec(`INSERT INTO augments(platform, game_id, participant, slot, augment)
        SELECT a.platform, a.game_id, a.participant, a.slot, a.augment
        FROM src.augments a JOIN incoming USING(platform, game_id)`);
      dest.exec(`INSERT INTO items(platform, game_id, participant, slot, item)
        SELECT i.platform, i.game_id, i.participant, i.slot, i.item
        FROM src.items i JOIN incoming USING(platform, game_id)`);
      if (dest.prepare("SELECT 1 FROM src.sqlite_schema WHERE name='spells'").get()) {
        dest.exec(`INSERT INTO spells(platform, game_id, participant, slot, spell)
          SELECT s.platform, s.game_id, s.participant, s.slot, s.spell
          FROM src.spells s JOIN incoming USING(platform, game_id)`);
      }
      const rows = dest.prepare("SELECT m.platform, m.game_id, m.version, m.patch FROM matches m JOIN incoming USING(platform, game_id)")
        .all() as Array<{ platform: string; game_id: number; version: string; patch: string }>;
      for (const row of rows) {
        addMatchRates(dest, loadSample(dest, row.platform, Number(row.game_id), row.version), row.patch);
      }
      importMmrAliases(dest);
      dest.exec("DROP TABLE incoming");
      dest.exec("COMMIT");
      return { added, skipped: sourceGames - added };
    } catch (error) {
      dest.exec("ROLLBACK");
      throw locked(error);
    }
  } finally {
    dest.exec("DETACH DATABASE src");
  }
}

function loadSample(db: DatabaseSync, platform: string, gameId: number, version: string): MatchSample {
  const people = db.prepare(
    "SELECT participant, team, champion, win, account_ref FROM players WHERE platform=? AND game_id=? ORDER BY participant",
  ).all(platform, gameId) as Array<{
    participant: number; team: number; champion: number; win: number; account_ref: string | null;
  }>;
  const augments = db.prepare(
    "SELECT participant, slot, augment FROM augments WHERE platform=? AND game_id=?",
  ).all(platform, gameId) as Array<{ participant: number; slot: number; augment: number }>;
  const items = db.prepare(
    "SELECT participant, slot, item FROM items WHERE platform=? AND game_id=?",
  ).all(platform, gameId) as Array<{ participant: number; slot: number; item: number }>;
  const spells = db.prepare(
    "SELECT participant, slot, spell FROM spells WHERE platform=? AND game_id=?",
  ).all(platform, gameId) as Array<{ participant: number; slot: number; spell: number }>;
  return {
    platform,
    gameId,
    version,
    queueId: MAYHEM_QUEUE_ID,
    mode: "KIWI",
    players: people.map((row) => playerOf(row, augments, items, spells)),
  };
}

function playerOf(
  row: { participant: number; team: number; champion: number; win: number; account_ref: string | null },
  augments: Array<{ participant: number; slot: number; augment: number }>,
  items: Array<{ participant: number; slot: number; item: number }>,
  spells: Array<{ participant: number; slot: number; spell: number }>,
): SamplePlayer {
  const slots = Array<number | null>(6).fill(null);
  const bag = Array<number | null>(7).fill(null);
  const pair = Array<number | null>(2).fill(null);
  for (const hit of augments) {
    if (hit.participant === row.participant && hit.slot >= 1 && hit.slot <= 6) slots[hit.slot - 1] = hit.augment;
  }
  for (const hit of items) {
    if (hit.participant === row.participant && hit.slot >= 1 && hit.slot <= 7) bag[hit.slot - 1] = hit.item;
  }
  for (const hit of spells) {
    if (hit.participant === row.participant && hit.slot >= 1 && hit.slot <= 2) pair[hit.slot - 1] = hit.spell;
  }
  return {
    participantId: row.participant,
    teamId: row.team,
    championId: row.champion,
    win: Boolean(row.win),
    account: row.account_ref,
    augments: slots,
    items: bag,
    spells: pair,
  };
}

function locked(error: unknown): Error {
  const text = error instanceof Error ? error.message : String(error);
  if (/locked|BUSY/i.test(text)) {
    return new Error("수집기가 실행 중이면 끈 뒤 합치세요.");
  }
  return error instanceof Error ? error : new Error(text);
}
