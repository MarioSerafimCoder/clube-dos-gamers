CREATE TABLE calendar_events(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
  starts INTEGER NOT NULL,
  ends INTEGER NOT NULL CHECK(ends>starts AND ends-starts<=604800),
  note TEXT NOT NULL DEFAULT '' CHECK(length(note)<=600),
  owner TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE
);
CREATE INDEX calendar_custom_start ON calendar_events(starts);
CREATE TABLE calendar_birthdays(
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL CHECK(enabled IN (0,1))
) WITHOUT ROWID;
