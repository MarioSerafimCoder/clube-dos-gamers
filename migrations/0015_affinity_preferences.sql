CREATE TABLE affinity_preferences(
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL CHECK(enabled IN (0,1))
) WITHOUT ROWID;
