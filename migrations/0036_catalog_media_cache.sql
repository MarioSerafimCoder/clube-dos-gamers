CREATE TABLE catalog_metadata (
  igdb_id INTEGER PRIMARY KEY,
  schema_version INTEGER NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  updated INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  accessed INTEGER NOT NULL
);
CREATE INDEX catalog_metadata_lru ON catalog_metadata(accessed);
CREATE TABLE catalog_resolution (
  igdb_id INTEGER PRIMARY KEY,
  lease_until INTEGER NOT NULL DEFAULT 0,
  retry_at INTEGER NOT NULL DEFAULT 0,
  failures INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE catalog_provider_budget (
  provider TEXT NOT NULL,
  day TEXT NOT NULL,
  units INTEGER NOT NULL,
  searches INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(provider,day)
);
