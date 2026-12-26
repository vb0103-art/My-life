-- Preserve the pre-public shared state inside D1, never in the source repository.
-- This recovery snapshot is not exposed through any application endpoint.
CREATE TABLE IF NOT EXISTS life_public_baseline (
  user_id TEXT PRIMARY KEY NOT NULL,
  body TEXT NOT NULL,
  version INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  snapshot_at TEXT NOT NULL
);
INSERT OR IGNORE INTO life_public_baseline (user_id,body,version,updated_at,snapshot_at)
  SELECT user_id,body,version,updated_at,strftime('%Y-%m-%dT%H:%M:%fZ','now')
  FROM life_state WHERE user_id='shared';
