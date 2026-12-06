-- Apply once to MMR_DB before serving the Pages Worker; safe to reapply.
-- All times are Unix seconds from D1's clock. No collector IDs or IP addresses.
CREATE TABLE IF NOT EXISTS mmr_resolver (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  generation TEXT NOT NULL,
  online INTEGER NOT NULL CHECK (online IN (0, 1)),
  seen_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS mmr_jobs (
  id TEXT PRIMARY KEY NOT NULL,
  generation TEXT NOT NULL,
  name_hash TEXT NOT NULL,
  riot_id TEXT,
  state TEXT NOT NULL CHECK (state IN ('pending', 'found', 'missing')),
  ready_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  lease TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  results TEXT,
  UNIQUE (generation, name_hash),
  CHECK ((state = 'pending') = (riot_id IS NOT NULL)),
  CHECK ((state = 'found') = (results IS NOT NULL)),
  CHECK (lease IS NULL OR state = 'pending')
);

CREATE INDEX IF NOT EXISTS mmr_jobs_ready
  ON mmr_jobs(generation, ready_at, id) WHERE state = 'pending';
CREATE INDEX IF NOT EXISTS mmr_jobs_expiry ON mmr_jobs(expires_at);
CREATE INDEX IF NOT EXISTS mmr_jobs_cache
  ON mmr_jobs(expires_at DESC, id DESC) WHERE state <> 'pending';

-- Keep the newly finished response plus at most 255 other cached responses.
-- This bounds storage independently of the pending-work admission limit.
CREATE TRIGGER IF NOT EXISTS mmr_jobs_trim_cache
AFTER UPDATE OF state ON mmr_jobs WHEN NEW.state <> 'pending'
BEGIN
  DELETE FROM mmr_jobs WHERE id IN (
    SELECT id FROM mmr_jobs WHERE state <> 'pending' AND id <> NEW.id
    ORDER BY expires_at DESC, id DESC LIMIT -1 OFFSET 255
  );
END;
