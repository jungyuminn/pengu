import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ingestMatchSample } from "../../application/ingest-match-sample";
import { parseMatchSample } from "../../application/parse-match-sample";
import { accountRef, lcuSample } from "./lcu-sample";
import { prepareMmrAliasWriter } from "./mmr-aliases";
import { SqliteCollectionStore } from "./sqlite-store";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;
const cleanup: Array<() => void> = [];
afterEach(() => {
  while (cleanup.length) cleanup.pop()!();
});

function database() {
  const dir = mkdtempSync(path.join(tmpdir(), "pengu-alias-test-"));
  cleanup.push(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "test.sqlite");
  const store = new SqliteCollectionStore(file);
  cleanup.push(() => store.close());
  const db = new sqlite!.DatabaseSync(file);
  cleanup.push(() => db.close());
  return { file, store, db };
}

function sample(gameId: number, identities: Array<Record<string, unknown>>) {
  return lcuSample({
    platformId: "KR", queueId: 2400, gameMode: "KIWI", gameId, gameVersion: "16.23.1",
    participants: Array.from({ length: 10 }, (_, i) => ({
      participantId: i + 1, teamId: i < 5 ? 100 : 200, championId: i + 1,
      stats: { win: i < 5, playerAugment1: 0 },
    })),
    participantIdentities: identities.map((player, i) => ({ participantId: i + 1, player })).reverse(),
  }).sample;
}

describe("LCU public Riot IDs", () => {
  it("binds the explicit pair to the participant with that PUUID, never to a display name or a guessed tag", () => {
    const game = sample(10, [
      { puuid: " a ", gameName: "  새 이름  ", tagLine: " ABC ", summonerName: "" },
      { puuid: "b", gameName: "태그 없음", currentPlatformId: "KR" },
      { puuid: "c", summonerName: "레거시", tagLine: "KR1" },
      { gameName: "계정 없음", tagLine: "KR1" },
      { puuid: "d", gameName: ["문자열 아님"], tagLine: "KR1" },
      { puuid: "e", gameName: "태그 오류", tagLine: "#KR1" },
    ]);
    expect(game.players[0]).toMatchObject({ account: accountRef("a"), riotId: { gameName: "새 이름", tagLine: "ABC" } });
    expect(game.players[1].account).toBe(accountRef("b"));
    expect(game.players[3].account).toBeNull();
    expect(game.players.slice(1).every(p => p.riotId === undefined)).toBe(true);

    const payload = JSON.parse(JSON.stringify(game));
    payload.players[1].riotId = { gameName: "보존", tagLine: null };
    expect(parseMatchSample(payload)).toEqual(game);
  });

  it("keeps a summoner icon from the identity or participant", () => {
    const named = sample(11, [{ puuid: "a", gameName: "펭구", tagLine: "KR1", profileIconId: 29 }]);
    expect(named.players[0].profileIconId).toBe(29);
    expect(parseMatchSample(JSON.parse(JSON.stringify(named))).players[0].profileIconId).toBe(29);
    const fromRow = lcuSample({
      platformId: "KR", queueId: 2400, gameMode: "KIWI", gameId: 12, gameVersion: "16.23.1",
      participants: Array.from({ length: 10 }, (_, i) => ({
        participantId: i + 1, teamId: i < 5 ? 100 : 200, championId: i + 1, profileIcon: i === 0 ? 7 : undefined,
        stats: { win: i < 5, playerAugment1: 0 },
      })),
      participantIdentities: [{ participantId: 1, player: { puuid: "a", gameName: "펭구", tagLine: "KR1" } }],
    }).sample;
    expect(fromRow.players[0].profileIconId).toBe(7);
  });
});

describe.skipIf(!sqlite)("persistent MMR aliases", () => {
  it("lazily enriches legacy matches through hub duplicates without changing v14 or counting games twice", () => {
    const { store, db } = database();
    const bare = sample(100, [{ puuid: "a" }]);
    expect(ingestMatchSample(store, bare)).toBe("added");
    db.exec("DROP TABLE mmr_aliases");
    const named = sample(100, [
      { puuid: "a", gameName: "가 나", tagLine: "사용자" },
      { puuid: "unrelated", gameName: "다른 사람", tagLine: "KR1" },
    ]);
    expect(ingestMatchSample(store, named)).toBe("duplicate");
    expect(db.prepare("SELECT * FROM mmr_aliases").all()).toEqual([{
      account_ref: accountRef("a"), game_name: "가 나", tag_line: "사용자", game_id: 100, profile_icon: null,
    }]);
    expect(db.prepare("PRAGMA user_version").get()?.user_version).toBe(14);
    expect(store.patchGames("16.23")).toBe(1);
  });

  it("keeps the newest named game per account, including when a second account reuses the same Riot ID", () => {
    const { store, db } = database();
    for (const [game, puuid, gameName] of [
      [10, "a", "옛이름"], [30, "a", "New Name"], [20, "a", "순서 뒤바뀜"], [35, "a", "New Name"],
      [40, "b", "new name"], [45, "a", ""],
    ] as const) {
      store.addMatch(sample(game, [{ puuid, gameName, tagLine: "펭구" }]), "16.23");
    }
    expect(db.prepare("SELECT 1 FROM mmr_aliases WHERE game_name='옛이름'").get()).toBeUndefined();
    expect(db.prepare(`SELECT account_ref, game_id FROM mmr_aliases
      WHERE game_name=? COLLATE NOCASE AND tag_line=? COLLATE NOCASE ORDER BY game_id DESC`)
      .all("NEW NAME", "펭구")).toEqual([
      { account_ref: accountRef("b"), game_id: 40 }, { account_ref: accountRef("a"), game_id: 35 },
    ]);
  });

  it("backfills only valid KR observations without touching claims, and survives run cleanup", () => {
    const { store, db } = database();
    const ref = accountRef("a");
    const bare = sample(100, [{ puuid: "a" }]);
    store.addMatch(bare, "16.23");
    store.addMatch({ ...bare, platform: "JP1", gameId: 101 }, "16.23");
    const run = store.start("chain", "test", ref);
    const claimed = store.next(run)!;
    db.exec("DROP TABLE mmr_aliases");
    const write = prepareMmrAliasWriter(db);
    expect(write(ref, "펭 구", "KR2", 100)).toBe(true);
    expect(write(ref, "동일 경기", "ABC", 100)).toBe(false);
    expect(write(ref, "해외경기", "ABC", 101)).toBe(false);
    expect(write(ref, "없는경기", "ABC", 102)).toBe(false);
    expect(write(accountRef("b"), "다른 계정", "ABC", 100)).toBe(false);
    expect(db.prepare("SELECT done FROM jobs WHERE id=?").get(claimed.id)?.done).toBe(2);
    store.complete(claimed, { type: "missing" });
    store.finish(run);
    store.start("current", "", ref);
    store.abandon();
    expect(db.prepare("SELECT game_name, tag_line, game_id FROM mmr_aliases").all()).toEqual([
      { game_name: "펭 구", tag_line: "KR2", game_id: 100 },
    ]);
  });

  it("validates direct backfill input and rolls alias writes back with the transaction", () => {
    const { store, db } = database();
    const ref = accountRef("a");
    store.addMatch(sample(10, [{ puuid: "a" }]), "16.23");
    const write = prepareMmrAliasWriter(db);
    for (const [account, name, tag, game] of [
      ["raw-puuid", "닉네임", "KR1", 10], [ref, 123, "KR1", 10], [ref, "공백", " ", 10],
      [ref, "이름#태그", "KR1", 10], [ref, "이름\u0000", "KR1", 10], [ref, "긴태그", "123456", 10],
      [ref, "닉네임", "KR1", Infinity],
    ] as const) expect(write(account, name, tag, game)).toBe(false);
    db.exec("BEGIN");
    expect(write(ref, "닉네임", "KR1", 10)).toBe(true);
    db.exec("ROLLBACK");
    expect(db.prepare("SELECT * FROM mmr_aliases").all()).toEqual([]);
  });

  it("does not partially initialize an empty collector file or an old DB lacking account references", () => {
    const db = new sqlite!.DatabaseSync(":memory:");
    try {
      expect(() => prepareMmrAliasWriter(db)).toThrow();
      expect(db.prepare("SELECT name FROM sqlite_schema").all()).toEqual([]);
      db.exec("CREATE TABLE players(platform TEXT, game_id INTEGER)");
      expect(() => prepareMmrAliasWriter(db)).toThrow();
      expect(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='mmr_aliases'").get()).toBeUndefined();
    } finally { db.close(); }
  });

  it("merges aliases from overlapping games without regressing newer names and accepts sources without the table", () => {
    const dest = database(), source = database();
    dest.store.addMatch(sample(20, [{ puuid: "a", gameName: "지금", tagLine: "ABC" }]), "16.23");
    const bare = sample(10, [{ puuid: "a" }, { puuid: "b" }]);
    dest.store.addMatch(bare, "16.23");
    source.store.addMatch(sample(10, [
      { puuid: "a", gameName: "예전", tagLine: "KR1" }, { puuid: "b", gameName: "새 유저", tagLine: "XYZ" },
    ]), "16.23");
    expect(dest.store.importNewMatches(source.file)).toEqual({ added: 0, skipped: 1 });
    expect(dest.db.prepare("SELECT game_name FROM mmr_aliases ORDER BY game_id").all())
      .toEqual([{ game_name: "새 유저" }, { game_name: "지금" }]);
    source.db.exec("DROP TABLE mmr_aliases");
    source.store.addMatch(sample(30, [{ puuid: "a" }]), "16.23");
    expect(dest.store.importNewMatches(source.file)).toEqual({ added: 1, skipped: 1 });
    expect(dest.db.prepare("SELECT COUNT(*) AS n FROM mmr_aliases").get()?.n).toBe(2);
  });

  it("stores a summoner icon and fills a missing one on the same game without renaming", () => {
    const { store, db } = database();
    store.addMatch(sample(10, [{ puuid: "a", gameName: "펭구", tagLine: "KR1" }]), "16.23");
    expect(db.prepare("SELECT profile_icon FROM mmr_aliases").get()?.profile_icon).toBeNull();
    const named = sample(10, [{ puuid: "a", gameName: "다른이름", tagLine: "XYZ", profileIconId: 29 }]);
    expect(ingestMatchSample(store, named)).toBe("duplicate");
    expect(db.prepare("SELECT game_name, tag_line, profile_icon FROM mmr_aliases").all()).toEqual([{
      game_name: "펭구", tag_line: "KR1", profile_icon: 29,
    }]);
    store.addMatch(sample(20, [{ puuid: "a", gameName: "새이름", tagLine: "ABC", profileIconId: 7 }]), "16.23");
    expect(db.prepare("SELECT game_name, profile_icon FROM mmr_aliases").get())
      .toEqual({ game_name: "새이름", profile_icon: 7 });
  });
});
