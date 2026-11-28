CREATE TABLE social_audit(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  detail TEXT NOT NULL CHECK(json_valid(detail)),
  created INTEGER NOT NULL DEFAULT(unixepoch())
);
