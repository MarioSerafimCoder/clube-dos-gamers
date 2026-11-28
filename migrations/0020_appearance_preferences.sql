CREATE TABLE appearance_preferences(
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  data TEXT NOT NULL CHECK(json_valid(data))
) WITHOUT ROWID;
