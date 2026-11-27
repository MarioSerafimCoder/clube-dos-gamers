ALTER TABLE posts ADD COLUMN game_provider TEXT CHECK(game_provider IS NULL OR game_provider='igdb');
ALTER TABLE posts ADD COLUMN external_game_id INTEGER;
CREATE INDEX posts_external_game ON posts(game_provider,external_game_id,id DESC);

CREATE TABLE personal_games(
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider='igdb'),
  external_id INTEGER NOT NULL CHECK(external_id>0),
  status TEXT CHECK(status IN ('want','playing','played','finished','paused','abandoned')),
  wishlist INTEGER NOT NULL DEFAULT 0 CHECK(wishlist IN (0,1)),
  favorite INTEGER NOT NULL DEFAULT 0 CHECK(favorite IN (0,1)),
  updated INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(member,provider,external_id)
);
CREATE INDEX personal_games_catalog ON personal_games(provider,external_id,member);
CREATE INDEX personal_games_favorites ON personal_games(member,updated DESC) WHERE favorite=1;
CREATE INDEX personal_games_wishlist ON personal_games(member,updated DESC) WHERE wishlist=1;

CREATE TABLE game_experiences(
  id INTEGER PRIMARY KEY,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider='igdb'),
  external_id INTEGER NOT NULL CHECK(external_id>0),
  status TEXT NOT NULL CHECK(status IN ('played','finished')),
  occurred INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE INDEX game_experiences_member ON game_experiences(member,provider,external_id,occurred DESC,id DESC);

CREATE TABLE game_ratings(
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider='igdb'),
  external_id INTEGER NOT NULL CHECK(external_id>0),
  score INTEGER NOT NULL CHECK(score BETWEEN 1 AND 5),
  updated INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(member,provider,external_id)
);
CREATE INDEX game_ratings_catalog ON game_ratings(provider,external_id,score);

CREATE TABLE game_reviews(
  id INTEGER PRIMARY KEY,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider='igdb'),
  external_id INTEGER NOT NULL CHECK(external_id>0),
  post INTEGER NOT NULL UNIQUE REFERENCES posts(id) ON DELETE CASCADE,
  score INTEGER CHECK(score BETWEEN 1 AND 5),
  created INTEGER NOT NULL DEFAULT(unixepoch()),
  updated INTEGER NOT NULL DEFAULT(unixepoch()),
  UNIQUE(member,provider,external_id)
);
CREATE INDEX game_reviews_catalog ON game_reviews(provider,external_id,created DESC,id DESC);
