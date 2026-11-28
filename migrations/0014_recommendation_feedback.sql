CREATE TABLE recommendation_feedback(
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider IN ('club','igdb')),
  game INTEGER NOT NULL CHECK(game>0),
  choice TEXT NOT NULL CHECK(choice IN ('like','hide')),
  updated INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(member,provider,game)
) WITHOUT ROWID;
