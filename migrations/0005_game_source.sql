CREATE TABLE IF NOT EXISTS game_sources (
  provider TEXT NOT NULL,
  external_id INTEGER NOT NULL,
  game INTEGER NOT NULL UNIQUE REFERENCES games(id) ON DELETE CASCADE,
  PRIMARY KEY(provider,external_id)
);
CREATE TABLE IF NOT EXISTS provider_limits (
  provider TEXT PRIMARY KEY,
  window INTEGER NOT NULL,
  hits INTEGER NOT NULL
);
