CREATE TABLE journal_sessions(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  game INTEGER REFERENCES games(id),
  external_id INTEGER CHECK(external_id IS NULL OR external_id>0),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
  platform TEXT NOT NULL DEFAULT '' CHECK(length(platform)<=120),
  genre TEXT NOT NULL DEFAULT '' CHECK(length(genre)<=120),
  started INTEGER NOT NULL CHECK(started>0),
  duration INTEGER CHECK(duration IS NULL OR duration BETWEEN 1 AND 86400),
  progress INTEGER CHECK(progress IS NULL OR progress BETWEEN 0 AND 100),
  objective TEXT NOT NULL DEFAULT '' CHECK(length(objective)<=120),
  experience TEXT NOT NULL DEFAULT '' CHECK(length(experience)<=3000),
  remarks TEXT NOT NULL DEFAULT '' CHECK(length(remarks)<=3000),
  rating INTEGER CHECK(rating IS NULL OR rating BETWEEN 1 AND 5),
  status TEXT NOT NULL CHECK(status IN ('want','playing','played','finished','paused','abandoned','replaying')),
  shared INTEGER NOT NULL DEFAULT 0 CHECK(shared IN (0,1)),
  revision INTEGER NOT NULL DEFAULT 1,
  operation TEXT NOT NULL UNIQUE,
  CHECK(game IS NULL OR external_id IS NULL),
  CHECK(duration IS NOT NULL OR shared=0)
);
CREATE INDEX journal_by_owner ON journal_sessions(owner,started DESC,id DESC);
CREATE UNIQUE INDEX journal_one_timer ON journal_sessions(owner) WHERE duration IS NULL;
CREATE INDEX journal_by_club ON journal_sessions(started DESC,id DESC) WHERE shared=1;
CREATE TABLE journal_images(
  session INTEGER NOT NULL REFERENCES journal_sessions(id) ON DELETE CASCADE,
  image INTEGER NOT NULL UNIQUE REFERENCES images(id) ON DELETE CASCADE,
  PRIMARY KEY(session,image)
) WITHOUT ROWID;

CREATE TRIGGER journal_image_ownership BEFORE INSERT ON journal_images
WHEN NOT EXISTS(
  SELECT 1 FROM images i JOIN journal_sessions j ON j.id=NEW.session AND j.owner=i.owner
  WHERE i.id=NEW.image AND i.post IS NULL
    AND NOT EXISTS(SELECT 1 FROM members WHERE avatar=i.id OR cover=i.id)
) BEGIN
  SELECT RAISE(ABORT,'journal image constraint');
END;
