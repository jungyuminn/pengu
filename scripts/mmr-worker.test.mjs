// node --test scripts/mmr-worker.test.mjs (Node 22.13+ or 24; no external services)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import worker from "./mmr-worker.mjs";

const schema = readFileSync(new URL("./mmr-queue.sql", import.meta.url), "utf8");
const gen = "e2a883bf-66ca-4b16-a843-cb87fd5aeab1";
const nextGen = "fc1f8d3f-5cd8-4abd-96ee-36b33b6d0277";
const example = { riotId: " T1 Faker # KR1 ", season: 0, generation: gen };
const bearer = { authorization: "Bearer isolated-test-token" };

// Execute the worker's actual SQL. Model the D1 contract used here (not a SQL mock).
function fixture(t) {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  sql.exec(schema);
  sql.exec(schema);
  function prepare(query, args = []) {
    const statement = sql.prepare(query);
    return {
      bind: (...values) => prepare(query, values),
      first: () => statement.get(...args) ?? null,
      run: () => ({ meta: { changes: statement.run(...args).changes } }),
      all: () => ({ results: statement.all(...args) }),
    };
  }
  const env = {
    MMR_DB: { prepare, batch(statements) {
      sql.exec("BEGIN");
      try {
        const out = statements.map(s => s.all());
        sql.exec("COMMIT");
        return out;
      } catch (error) {
        sql.exec("ROLLBACK");
        throw error;
      }
    } },
    MMR_RESOLVER_TOKEN: "isolated-test-token",
    ASSETS: { fetch: req => new Response(new URL(req.url).pathname, { status: 201 }) },
  };
  async function raw(path, init) {
    return worker.fetch(new Request("https://example.test" + path, init), env);
  }
  async function post(name, data, headers) {
    const res = await raw("/api/mmr/" + name, { method: "POST",
      headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(data) });
    assert.equal(res.headers.get("cache-control"), "no-store");
    return { status: res.status, data: await res.json() };
  }
  return { sql, env, raw, post,
    lookup: (overrides = {}) => post("lookup", { ...example, ...overrides }),
    claim: (online = true, generation = gen) => post("claim", { online, generation }, bearer),
    finish: (job, fields) => post("finish", { id: job.id, lease: job.lease, ...fields }, bearer),
  };
}
const pending = { status: 202, data: { state: "pending" } };
const missing = { status: 200, data: { state: "missing" } };
const unavailable = { status: 503, data: { state: "unavailable" } };
const idle = { status: 200, data: { job: null } };

test("only exact API routes are intercepted; private routes require a configured bearer", async t => {
  const { raw, post, env, claim, lookup } = fixture(t);
  for (const path of ["/", "/mmr-data/index.json", "/api/mmr/unknown"]) {
    const asset = await raw(path);
    assert.equal(asset.status, 201);
    assert.equal(await asset.text(), path);
  }
  const get = await raw("/api/mmr/lookup");
  assert.equal(get.status, 405);
  assert.equal(get.headers.get("allow"), "POST");
  assert.equal(get.headers.get("cache-control"), "no-store");
  for (const endpoint of ["claim", "finish"]) {
    assert.equal((await post(endpoint, {})).status, 401);
    assert.equal((await post(endpoint, {}, { authorization: "Bearer wrong" })).status, 401);
  }
  delete env.MMR_RESOLVER_TOKEN;
  assert.deepEqual(await claim(), unavailable);
  delete env.MMR_DB;
  assert.deepEqual(await lookup(), unavailable);
  env.MMR_DB = { prepare() { throw new Error("sensitive D1 diagnostic"); } };
  assert.deepEqual(await lookup(), unavailable);
});

test("rejects malformed, oversized and extra fields before accepting work", async t => {
  const { raw, lookup, claim, sql, post } = fixture(t);
  await claim();
  for (const riotId of ["", "Riot", "A#", "#KR", "A#K#R", "x".repeat(17) + "#K", "A#123456",
    "A#K R", "A/#KR", "A\nB#KR", "A\u200bB#KR", "A#KR\0", { name: "A" }]) {
    assert.equal((await lookup({ riotId })).status, 400, JSON.stringify(riotId));
  }
  for (const fields of [{ season: 4 }, { season: -1 }, { season: 0.3 }, { season: "0" },
    { generation: "invalid" }, { generation: null }, { lease: gen }, { puuid: "unexpected" }]) {
    assert.equal((await lookup(fields)).status, 400);
  }
  assert.equal((await post("claim", { online: 1, generation: gen }, bearer)).status, 400);
  const request = (body, extra = {}) => raw("/api/mmr/lookup", {
    method: "POST", headers: { "content-type": "application/json", ...extra }, body,
  });
  assert.equal((await request("{")).status, 400);
  assert.equal((await request("[]")).status, 400);
  assert.equal((await request(new Uint8Array([0xff]))).status, 400);
  assert.equal((await request("{}", { "content-type": "text/plain" })).status, 415);
  assert.equal((await request("{}", { "content-length": "999999999" })).status, 413);
  const stream = new ReadableStream({ start(c) {
    c.enqueue(new Uint8Array(512)); c.enqueue(new Uint8Array(513)); c.close();
  } });
  assert.equal((await raw("/api/mmr/lookup", { method: "POST", headers: {
    "content-type": "application/json",
  }, body: stream, duplex: "half" })).status, 413);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM mmr_jobs").get().n, 0);
  assert.deepEqual(await lookup({ riotId: "한#1" }), pending);
});

test("never enqueues when offline, stale, future-dated or on a different generation", async t => {
  const { sql, claim, lookup } = fixture(t);
  assert.deepEqual(await lookup(), unavailable);
  assert.deepEqual(await claim(false), idle);
  assert.deepEqual(await lookup(), unavailable);
  assert.deepEqual(await claim(true, nextGen), idle);
  assert.deepEqual(await lookup(), unavailable);
  await claim();
  for (const seconds of [-76, 120]) {
    sql.prepare("UPDATE mmr_resolver SET seen_at=unixepoch()+?").run(seconds);
    assert.deepEqual(await lookup(), unavailable);
  }
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM mmr_jobs").get().n, 0);
  await claim();
  assert.deepEqual(await lookup(), pending);
  assert.deepEqual(await claim(true, nextGen), idle);
  assert.deepEqual(await lookup(), unavailable);
  assert.deepEqual(await lookup({ generation: nextGen }), pending);
  const { data: { job } } = await claim(true, nextGen);
  assert.equal(job.generation, nextGen);
});

test("deduplicates seasons and normalized variants; leases one preserved name, then drops it", async t => {
  const { sql, claim, lookup, finish } = fixture(t);
  assert.deepEqual(await claim(), idle);
  assert.deepEqual(await lookup(), pending);
  const polls = await Promise.all([0, 1, 2, 3].map(season => lookup({
    riotId: "ｔ１FAKER＃kr1", generation: gen.toUpperCase(), season,
  })));
  assert.deepEqual(polls, Array(4).fill(pending));
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM mmr_jobs").get().n, 1);
  const claims = await Promise.all([claim(), claim()]);
  const jobs = claims.map(res => res.data.job).filter(Boolean);
  assert.equal(jobs.length, 1);
  const [job] = jobs;
  assert.deepEqual(Object.keys(job).sort(), ["generation", "id", "lease", "riotId"]);
  assert.equal(job.riotId, "T1 Faker#KR1");
  assert.equal(job.generation, gen);
  const results = { 0: [1550, 20, 12], 2: [-4, 17, 0], 3: [1800, 30, 30] };
  assert.deepEqual(await finish(job, { state: "found", results }), { status: 200, data: { ok: true } });
  assert.equal((await finish(job, { state: "missing" })).status, 409);
  for (const [season, [score, games, wins]] of Object.entries(results)) {
    assert.deepEqual(await lookup({ season: Number(season) }), { status: 200, data: { state: "found", score, games, wins } });
  }
  assert.deepEqual(await lookup({ season: 1 }), missing);
  const stored = sql.prepare("SELECT * FROM mmr_jobs").get();
  assert.equal(stored.riot_id, null);
  assert.equal(stored.lease, null);
  assert.match(stored.name_hash, /^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(stored).includes("Faker"));
  await claim(false);
  assert.deepEqual(await lookup(), unavailable);
  await claim();
  sql.exec("UPDATE mmr_jobs SET expires_at=unixepoch()");
  assert.deepEqual(await lookup(), pending);
  assert.notEqual((await claim()).data.job.id, job.id);
});

test("only an unexpired matching lease can finish; unknown results back off and never become missing", async t => {
  const { sql, claim, lookup, finish } = fixture(t);
  await claim(); await lookup();
  const first = (await claim()).data.job;
  assert.equal((await finish({ ...first, lease: gen }, { state: "missing" })).status, 409);
  for (const results of [null, {}, { 4: [2, 1, 1] }, { 0: [2, 1, 2] }, { 0: [-0.5, 0, 0] },
    { 0: [1, -1, 0] }, { 0: [1, 1, "1"] }, { 0: [2, 1, 0, "private"] }]) {
    assert.equal((await finish(first, { state: "found", results })).status, 400);
  }
  assert.equal((await finish(first, { state: "missing", results: { 0: [1, 1, 1] } })).status, 400);
  sql.exec("UPDATE mmr_jobs SET ready_at=unixepoch()");
  assert.equal((await finish(first, { state: "missing" })).status, 409);
  const second = (await claim()).data.job;
  assert.equal(second.id, first.id);
  assert.notEqual(second.lease, first.lease);
  assert.equal((await finish(first, { state: "missing" })).status, 409);
  assert.equal((await finish(second, { state: "retry" })).status, 200);
  assert.deepEqual(await lookup(), pending);
  assert.deepEqual(await claim(), idle);
  const backedOff = sql.prepare("SELECT ready_at-unixepoch() AS delay, results, lease FROM mmr_jobs").get();
  assert.ok(backedOff.delay >= 2 && backedOff.delay <= 4);
  assert.equal(backedOff.results, null);
  assert.equal(backedOff.lease, null);
  sql.exec("UPDATE mmr_jobs SET ready_at=unixepoch()");
  const third = (await claim()).data.job;
  assert.equal((await finish(third, { state: "missing", results: {} })).status, 200);
  assert.deepEqual(await lookup({ season: 3 }), missing);
  assert.ok(sql.prepare("SELECT expires_at-unixepoch() AS ttl FROM mmr_jobs").get().ttl <= 60);
});

test("bounds pending work and terminal records, purges expired names on heartbeat", async t => {
  const { sql, claim, lookup, finish } = fixture(t);
  await claim();
  const responses = await Promise.all(Array.from({ length: 68 }, (_, i) => lookup({ riotId: `Queue${i}#KR` })));
  assert.equal(responses.filter(res => res.status === 202).length, 64);
  assert.equal(responses.filter(res => res.status === 503).length, 4);
  const size = () => sql.prepare("SELECT COUNT(*) AS n FROM mmr_jobs").get().n;
  assert.equal(size(), 64);
  sql.exec("UPDATE mmr_jobs SET expires_at=unixepoch()-1");
  assert.deepEqual(await claim(false), idle);
  assert.equal(size(), 0);
  await claim();
  for (let i = 0; i < 258; i++) {
    const name = `Cache${i}#KR`;
    assert.deepEqual(await lookup({ riotId: name }), pending);
    assert.equal((await finish((await claim()).data.job, { state: "missing" })).status, 200);
    assert.deepEqual(await lookup({ riotId: name }), missing);
  }
  assert.equal(size(), 256);
  assert.equal(sql.prepare("SELECT count(riot_id) AS n FROM mmr_jobs").get().n, 0);
});

test("best-effort edge burst limit activates before D1 without storing client addresses", async t => {
  const { post, env, sql } = fixture(t);
  const headers = { "cf-connecting-ip": "203.0.113.71" };
  let queries = 0;
  env.MMR_DB = { prepare: () => { queries++; throw new Error(); } };
  let limited = false;
  for (let i = 0; i < 242; i++) { // covers one possible minute rollover
    const before = queries, res = await post("lookup", example, headers);
    if (res.status === 429) { assert.equal(queries, before); limited = true; break; }
    assert.deepEqual(res, unavailable);
  }
  assert.ok(limited);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM mmr_jobs").get().n, 0);
});
