import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LcuHttpError } from "../lcu/request";
import { accountRef } from "./lcu-sample";
import { MMR_ALIAS_SCHEMA } from "./mmr-aliases";
import { LocalMmrResolver, resolverRiotId } from "./mmr-resolver-local";
import { currentGeneration, ResolverStore, seasonResults } from "./mmr-resolver-store";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;
const done: (() => void)[] = [];
afterEach(() => {
  while (done.length) done.pop()!();
  vi.restoreAllMocks();
});
const signal = new AbortController().signal;
const canonical = { gameName: "가 나", tagLine: "Kr1", puuid: "account-a" };
const asked = "가 나#kr1";
const a = accountRef(canonical.puuid), b = accountRef("another-owner");

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "pengu-mmr-resolver-"));
  done.push(() => rmSync(root, { force: true, recursive: true }));
  mkdirSync(join(root, "mmr-private"));
  mkdirSync(join(root, "mmr-public", "s3"), { recursive: true });
  const manifest = join(root, "mmr-public", "s3", "index.json");
  writeFileSync(manifest, JSON.stringify({ generation: "g1" }));
  const snapshot = new sqlite!.DatabaseSync(join(root, "mmr-private", "g1.sqlite"));
  snapshot.exec("CREATE TABLE ratings(account_ref TEXT,season INTEGER,score INTEGER,games INTEGER,wins INTEGER,PRIMARY KEY(account_ref,season))");
  const rate = snapshot.prepare("INSERT INTO ratings VALUES(?,?,?,?,?)");
  rate.run(a, 0, 1490, 10, 4);
  rate.run(a, 2, 1550, 3, 3);
  rate.run(b, 3, 2200, 100, 90);
  snapshot.close();
  const file = join(root, "matches.sqlite");
  const db = new sqlite!.DatabaseSync(file);
  done.push(() => db.close());
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE jobs(id INTEGER PRIMARY KEY,done INTEGER);
    INSERT INTO jobs VALUES(1,2);
    CREATE TABLE lcu_limit(id INTEGER PRIMARY KEY,next_call INTEGER,blocked_until INTEGER,interval_ms INTEGER);
    INSERT INTO lcu_limit VALUES(1,0,0,10);
    CREATE TABLE players(platform TEXT,game_id INTEGER,account_ref TEXT);
    ${MMR_ALIAS_SCHEMA}`);
  const played = db.prepare("INSERT INTO players VALUES(?,?,?)");
  played.run("KR", 50, a);
  played.run("JP", 100, a);
  played.run("KR", 87, b);
  const alias = db.prepare("INSERT INTO mmr_aliases(account_ref,game_name,tag_line,game_id) VALUES(?,?,?,?)");
  alias.run(a, "옛이름", "OLD", 50);
  alias.run(b, "가 나", "KR1", 87);
  const store = new ResolverStore(file);
  done.push(() => store.close());
  const lock = vi.fn(async () => ({ port: 1, password: "fixture" }));
  const request = vi.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(canonical);
  const local = new LocalMmrResolver(root, store, lock, request);
  return { root, manifest, file, db, store, request, lock, local };
}

describe.skipIf(!sqlite)("on-demand MMR identity resolution", () => {
  it("uses only the confirmed PUUID and its seasons; promotes a same-game rename and retires a reassigned name", async () => {
    const { db, request, local } = fixture();
    request.mockResolvedValue({ alias: { gameName: canonical.gameName, tagLine: canonical.tagLine }, puuid: canonical.puuid });
    const expected = { state: "found", results: { 0: [1490, 10, 4], 2: [1550, 3, 3] } };
    expect(await local.resolve(asked, "g1", signal)).toEqual(expected);
    expect(request.mock.calls).toEqual([[{ port: 1, password: "fixture" },
      "/lol-summoner/v1/alias/lookup?" + new URLSearchParams({ gameName: "가 나", tagLine: "kr1" }), { timeoutMs: 6_000 }]]);
    expect(db.prepare("SELECT * FROM mmr_aliases").all()).toEqual([
      { account_ref: a, game_name: "가 나", tag_line: "Kr1", game_id: 50, profile_icon: null },
    ]);
    db.exec(`CREATE TRIGGER forbid_rewrites BEFORE UPDATE ON mmr_aliases
      BEGIN SELECT RAISE(ABORT,'rewrote an identical alias'); END;`);
    expect(await local.resolve(asked, "g1", signal)).toEqual(expected);
    expect(db.prepare("SELECT done FROM jobs").get()?.done).toBe(2);
    expect(db.prepare("SELECT COUNT(*) AS n FROM players").get()?.n).toBe(3);
  });

  it("stores a summoner icon from the live LCU identity", async () => {
    const { db, request, local } = fixture();
    request.mockResolvedValue({ ...canonical, profileIconId: 29 });
    expect((await local.resolve(asked, "g1", signal)).state).toBe("found");
    expect(db.prepare("SELECT profile_icon FROM mmr_aliases WHERE account_ref=?").get(a)?.profile_icon).toBe(29);
  });

  it.each([
    null, [], {}, [canonical, canonical],
    { ...canonical, gameName: "가나" }, { ...canonical, tagLine: "KR2" },
    { displayName: "가 나", tagLine: "KR1", puuid: "account-a" },
    { ...canonical, puuid: ["account-a"] }, { ...canonical, puuid: "  " },
  ].map(raw => ({ raw })))("does not publish guessed, ambiguous or mismatched identities [%#]", async ({ raw }) => {
    const { db, request, local } = fixture();
    request.mockResolvedValue(raw);
    expect(await local.resolve(asked, "g1", signal)).toEqual({ state: "retry" });
    expect(db.prepare("SELECT game_name FROM mmr_aliases WHERE account_ref=?").get(a)?.game_name).toBe("옛이름");
  });

  it("treats a 404 as conclusive only with a working summoner session", async () => {
    const { request, local } = fixture();
    request.mockRejectedValueOnce(new LcuHttpError(404)).mockResolvedValueOnce(canonical);
    expect(await local.resolve(asked, "g1", signal)).toEqual({ state: "missing" });
    expect(request.mock.calls[1][1]).toBe("/lol-summoner/v1/current-summoner");
    request.mockRejectedValue(new LcuHttpError(404));
    expect(await local.resolve(asked, "g1", signal)).toEqual({ state: "retry" });
    expect(await local.online()).toBe(false);
  });

  it("only falls back to POST after 405 and budgets both requests", async () => {
    const { request, local, store } = fixture();
    const reserve = vi.spyOn(store, "reserve");
    request.mockRejectedValueOnce(new LcuHttpError(405)).mockResolvedValueOnce(canonical);
    expect((await local.resolve(asked, "g1", signal)).state).toBe("found");
    expect(request.mock.calls[1]).toEqual([{ port: 1, password: "fixture" }, "/lol-summoner/v1/alias/lookup",
      { method: "POST", body: { gameName: "가 나", tagLine: "kr1" }, timeoutMs: 6_000 }]);
    expect(reserve.mock.results.filter(r => r.value === 0)).toHaveLength(2);
  });

  it("does not attach a new account to historical data based on a reused alias alone", async () => {
    const { db, request, local } = fixture();
    request.mockResolvedValue({ ...canonical, puuid: "brand-new" });
    expect(await local.resolve(asked, "g1", signal)).toEqual({ state: "missing" });
    expect(db.prepare("SELECT COUNT(*) AS n FROM mmr_aliases").get()?.n).toBe(2);
  });

  it("honors the shared budget without changing the collector interval or releasing a claim", async () => {
    const { db, store, request, local } = fixture();
    const now = Date.now();
    db.prepare("UPDATE lcu_limit SET next_call=?,interval_ms=1234").run(now + 31_000);
    expect(store.reserve(() => now)).toBe(31_000);
    expect(await local.resolve(asked, "g1", signal)).toEqual({ state: "retry" });
    expect(request).not.toHaveBeenCalled();
    expect(store.reserve(() => now + 31_000)).toBe(0);
    expect(db.prepare("SELECT next_call FROM lcu_limit").get()?.next_call).toBe(now + 32_234);
    expect(db.prepare("SELECT done FROM jobs").get()?.done).toBe(2);
  });

  it("persists LCU Retry-After in the same DB and quarantines the lockfile without probing", async () => {
    const { db, lock, request, local } = fixture();
    expect(await local.online()).toBe(true);
    expect(request).not.toHaveBeenCalled();
    const before = Date.now();
    request.mockRejectedValue(new LcuHttpError(429, "120"));
    expect(await local.resolve(asked, "g1", signal)).toEqual({ state: "retry" });
    expect(Number(db.prepare("SELECT blocked_until FROM lcu_limit").get()?.blocked_until)).toBeGreaterThanOrEqual(before + 120_000);
    expect(await local.online()).toBe(false);
    expect(await local.resolve(asked, "g1", signal)).toEqual({ state: "retry" });
    expect(lock).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("handles absent clients, transport errors, busy databases and aborted calls without negatives", async () => {
    const { root, db, store, request, local } = fixture();
    const offline = new LocalMmrResolver(root, store, async () => null, request);
    expect(await offline.resolve(asked, "g1", signal)).toEqual({ state: "retry" });
    expect(await local.resolve(asked, "g1", AbortSignal.abort())).toEqual({ state: "retry" });
    db.exec("BEGIN IMMEDIATE");
    expect(await local.resolve(asked, "g1", signal)).toEqual({ state: "retry" });
    db.exec("ROLLBACK");
    expect(request).not.toHaveBeenCalled();
    const stale = new LocalMmrResolver(root, store, async () => ({ port: 1, password: "fixture" }), request);
    request.mockRejectedValue(new Error("ECONNREFUSED"));
    expect(await stale.resolve(asked, "g1", signal)).toEqual({ state: "retry" });
    expect(await stale.online()).toBe(false);
  });

  it("pins the job's immutable snapshot and refuses paths or absent snapshots", async () => {
    const { root, manifest, local } = fixture();
    expect(currentGeneration(root)).toBe("g1");
    writeFileSync(manifest, JSON.stringify({ generation: "g2" }));
    expect(() => currentGeneration(root)).toThrow();
    expect((await local.resolve(asked, "g1", signal)).state).toBe("found");
    expect(await local.resolve(asked, "g2", signal)).toEqual({ state: "retry" });
    expect(() => seasonResults(root, "../matches", a)).toThrow();
    for (const raw of ["nickname", "안녕#KR#1", "#KR1", "이름#A B"]) expect(() => resolverRiotId(raw)).toThrow();
  });
});
