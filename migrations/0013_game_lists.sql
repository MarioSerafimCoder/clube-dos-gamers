CREATE TABLE game_lists(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 80),
  description TEXT NOT NULL DEFAULT '' CHECK(length(description)<=400),
  ordered INTEGER NOT NULL DEFAULT 1 CHECK(ordered IN (0,1)),
  shared INTEGER NOT NULL DEFAULT 0 CHECK(shared IN (0,1)),
  created INTEGER NOT NULL DEFAULT(unixepoch()),
  revision INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX game_lists_owner ON game_lists(owner,id DESC);
CREATE INDEX game_lists_club ON game_lists(id DESC) WHERE shared=1;
CREATE TABLE game_list_items(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  list INTEGER NOT NULL REFERENCES game_lists(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider IN ('club','igdb')),
  game INTEGER NOT NULL CHECK(game>0),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
  cover TEXT,
  position INTEGER NOT NULL CHECK(position>0),
  UNIQUE(list,provider,game)
);
CREATE INDEX list_items_position ON game_list_items(list,position,id);
