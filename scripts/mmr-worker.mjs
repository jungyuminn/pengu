// Standalone Cloudflare Pages advanced-mode Worker (also exercised with node:sqlite).
const prefix = "/api/mmr/";
const routes = new Set(["lookup", "claim", "finish"].map(name => prefix + name));
const bodyLimit = 1024;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const isUuid = value => typeof value === "string" && value.length === 36 && uuid.test(value);
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const only = (obj, ...keys) => Object.keys(obj).every(key => keys.includes(key));
const encoder = new TextEncoder();

function json(status, data, headers) {
  return new Response(JSON.stringify(data), { status, headers: {
    "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff", ...headers,
  } });
}
const unavailable = () => json(503, { state: "unavailable" }, { "Retry-After": "5" });
const invalid = () => json(400, { error: "invalid_request" });

async function readObject(request) {
  const mediaType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (mediaType !== "application/json") throw json(415, { error: "json_required" });
  const tooLarge = () => json(413, { error: "body_too_large" });
  if (Number(request.headers.get("content-length")) > bodyLimit) throw tooLarge();
  if (!request.body) throw invalid();
  const reader = request.body.getReader(), buffer = new Uint8Array(bodyLimit);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.byteLength > bodyLimit) {
        void reader.cancel().catch(() => {});
        throw tooLarge();
      }
      buffer.set(value, length);
      length += value.byteLength;
    }
    const body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, length)));
    if (!object(body)) throw invalid();
    return body;
  } catch (error) {
    throw error instanceof Response ? error : invalid();
  } finally {
    reader.releaseLock();
  }
}

async function hash(value) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

async function authorized(request, token) {
  if (typeof token !== "string" || !token) throw unavailable();
  const auth = request.headers.get("authorization") ?? "";
  if (auth.length > 1024 || !/^Bearer [^\s]+$/i.test(auth)) return false;
  // Compare fixed-length digests, never prefixes of the configured secret.
  const [presented, expected] = await Promise.all([hash(auth.slice(7)), hash(token)]);
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= presented[i] ^ expected[i];
  return diff === 0;
}

// Best-effort burst control before D1. Fixed memory per warm isolate, no IP storage.
const quotas = new Uint32Array(2 * 2048);
function withinQuota(request) {
  const ip = request.headers.get("cf-connecting-ip");
  if (!ip) return true; // Local tests, non-Cloudflare hosts.
  let key = 2166136261;
  for (let i = 0; i < ip.length; i++) key = Math.imul(key ^ ip.charCodeAt(i), 16777619);
  const slot = (key & 2047) * 2, minute = Math.floor(Date.now() / 60000);
  if (quotas[slot] !== minute) {
    quotas[slot] = minute;
    quotas[slot + 1] = 0;
  }
  if (quotas[slot + 1] >= 120) return false;
  quotas[slot + 1]++;
  return true;
}

function riotIdentity(raw) {
  if (typeof raw !== "string" || raw.length > 96 || /\p{C}/u.test(raw)) return null;
  const parts = raw.normalize("NFKC").split("#");
  if (parts.length !== 2) return null;
  const [name, tag] = parts.map(part => part.trim());
  // Match observed legacy IDs (including one-character names/tags).
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ]{0,15}$/u.test(name)
    || !/^[\p{L}\p{N}][\p{L}\p{M}\p{N}]{0,4}$/u.test(tag)) return null;
  const display = `${name}#${tag}`;
  // Deduplicate using the published MMR index's normalization. Send the original
  // capitalization and internal spaces, not this compact key, to the resolver.
  return { display, key: display.toLowerCase().replace(/ /g, "") };
}

const healthy = `online = 1 AND seen_at BETWEEN unixepoch()-75 AND unixepoch()`;
const view = `SELECT j.state, j.results FROM mmr_resolver AS r
  LEFT JOIN mmr_jobs AS j ON j.generation = r.generation AND j.name_hash = ? AND j.expires_at > unixepoch()
  WHERE r.singleton = 1 AND r.generation = ? AND ${healthy}`;
const prune = "DELETE FROM mmr_jobs WHERE expires_at <= unixepoch()";
const enqueue = `INSERT INTO mmr_jobs(id,generation,name_hash,riot_id,state,ready_at,expires_at)
  SELECT ?,?,?,?,'pending',unixepoch(),unixepoch()+300
  WHERE EXISTS (SELECT 1 FROM mmr_resolver WHERE singleton=1 AND generation=? AND ${healthy})
    AND (SELECT COUNT(*) FROM mmr_jobs WHERE state='pending') < 64
  ON CONFLICT(generation,name_hash) DO NOTHING`;

function validResults(value) {
  if (!object(value)) return false;
  const entries = Object.entries(value);
  return entries.length > 0 && entries.every(([season, tuple]) => {
    if (!["0", "1", "2", "3"].includes(season) || !Array.isArray(tuple) || tuple.length !== 3) return false;
    const [, games, wins] = tuple;
    return tuple.every(Number.isSafeInteger) && games >= 0 && wins >= 0 && wins <= games;
  });
}

function result(row, season) {
  if (row?.state === "pending") return json(202, { state: "pending" }, { "Retry-After": "2" });
  if (row?.state === "missing") return json(200, { state: "missing" });
  if (row?.state !== "found" || typeof row.results !== "string" || row.results.length > bodyLimit) return unavailable();
  const results = JSON.parse(row.results);
  if (!validResults(results)) return unavailable();
  if (!Object.hasOwn(results, season)) return json(200, { state: "missing" });
  const [score, games, wins] = results[season];
  return json(200, { state: "found", score, games, wins });
}

async function lookup(db, body) {
  const identity = riotIdentity(body.riotId);
  if (!only(body, "riotId", "season", "generation") || !identity || !Number.isInteger(body.season)
    || body.season < 0 || body.season > 3 || !isUuid(body.generation)) return invalid();
  const generation = body.generation.toLowerCase();
  const digest = Array.from(await hash(identity.key), byte => byte.toString(16).padStart(2, "0")).join("");
  const read = db.prepare(view).bind(digest, generation);
  const row = await read.first();
  if (!row) return unavailable(); // No matching, live resolver; do not create work.
  if (row.state) return result(row, body.season);
  // D1 batches are transactional. Recheck heartbeat, dedup and bound capacity
  // inside the write, then return the winning row (including a concurrent finish).
  const [, , after] = await db.batch([
    db.prepare(prune),
    db.prepare(enqueue).bind(crypto.randomUUID(), generation, digest, identity.display, generation),
    read,
  ]);
  return result(after.results[0], body.season);
}

const beat = `INSERT INTO mmr_resolver(singleton,generation,online,seen_at)
  VALUES(1,?,?,unixepoch()) ON CONFLICT(singleton) DO UPDATE SET
    generation=excluded.generation, online=excluded.online, seen_at=excluded.seen_at`;
const take = `UPDATE mmr_jobs SET lease=?, ready_at=unixepoch()+60, attempts=attempts+1
  WHERE id=(SELECT id FROM mmr_jobs WHERE generation=? AND state='pending'
    AND ready_at <= unixepoch() AND expires_at > unixepoch()
    ORDER BY ready_at,id LIMIT 1)
  RETURNING id,riot_id AS riotId,generation,lease`;

async function claim(db, body) {
  if (!only(body, "online", "generation") || typeof body.online !== "boolean" || !isUuid(body.generation)) return invalid();
  const generation = body.generation.toLowerCase();
  const statements = [db.prepare(beat).bind(generation, Number(body.online)), db.prepare(prune)];
  if (body.online) statements.push(db.prepare(take).bind(crypto.randomUUID(), generation));
  const batch = await db.batch(statements);
  return json(200, { job: batch[2]?.results[0] ?? null });
}

const leased = `id=? AND lease=? AND state='pending' AND ready_at > unixepoch() AND expires_at > unixepoch()`;
const retry = `UPDATE mmr_jobs SET lease=NULL,
  ready_at=unixepoch()+MIN(30, 2 << MIN(attempts-1,4)) WHERE ${leased}`;
const complete = `UPDATE mmr_jobs SET state=?, results=?, riot_id=NULL, lease=NULL,
  expires_at=unixepoch()+? WHERE ${leased}`;

async function finish(db, body) {
  const { id, lease, state, results } = body;
  if (!only(body, "id", "lease", "state", "results") || !isUuid(id) || !isUuid(lease)
    || !["found", "missing", "retry"].includes(state)) return invalid();
  if (state === "found" ? !validResults(results) : results !== undefined && (!object(results) || Object.keys(results).length)) {
    return invalid();
  }
  const statement = state === "retry" ? db.prepare(retry).bind(id, lease)
    : db.prepare(complete).bind(state, state === "found" ? JSON.stringify(results) : null,
      state === "found" ? 300 : 60, id, lease);
  const { meta } = await statement.run();
  return meta.changes ? json(200, { ok: true }) : json(409, { error: "stale_lease" });
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (!routes.has(path)) return env.ASSETS.fetch(request);
    if (request.method !== "POST") return json(405, { error: "method_not_allowed" }, { Allow: "POST" });
    try {
      if (path === prefix + "lookup") {
        if (!withinQuota(request)) return json(429, { state: "unavailable" }, { "Retry-After": "60" });
      } else if (!await authorized(request, env.MMR_RESOLVER_TOKEN)) {
        return json(401, { error: "unauthorized" }, { "WWW-Authenticate": "Bearer" });
      }
      const body = await readObject(request);
      if (!env.MMR_DB) return unavailable();
      if (path === prefix + "lookup") return await lookup(env.MMR_DB, body);
      if (path === prefix + "claim") return await claim(env.MMR_DB, body);
      return await finish(env.MMR_DB, body);
    } catch (error) {
      // Do not surface or log request values, credentials, or D1 internals.
      return error instanceof Response ? error : unavailable();
    }
  },
};
