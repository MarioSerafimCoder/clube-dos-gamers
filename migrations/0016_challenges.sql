CREATE TABLE challenges(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  game INTEGER REFERENCES games(id),
  kind TEXT NOT NULL CHECK(kind IN ('finish','try','score','stage','schedule','console')),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
  objective TEXT NOT NULL CHECK(length(objective) BETWEEN 1 AND 400),
  rules TEXT NOT NULL DEFAULT '' CHECK(length(rules)<=1200),
  starts INTEGER NOT NULL,
  ends INTEGER NOT NULL CHECK(ends>starts AND ends-starts<=7776000),
  cancelled INTEGER NOT NULL DEFAULT 0 CHECK(cancelled IN (0,1)),
  created INTEGER NOT NULL DEFAULT(unixepoch()),
  operation TEXT NOT NULL UNIQUE
);
CREATE INDEX challenges_owner_period ON challenges(owner,created DESC);
CREATE TABLE challenge_participants(
  challenge INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK(status IN ('invited','accepted','declined')),
  PRIMARY KEY(challenge,member)
) WITHOUT ROWID;
CREATE INDEX challenge_inbox ON challenge_participants(member,challenge DESC);
CREATE TABLE challenge_reports(
  challenge INTEGER NOT NULL,
  member TEXT NOT NULL,
  progress INTEGER NOT NULL CHECK(progress BETWEEN 0 AND 100),
  summary TEXT NOT NULL CHECK(length(summary)<=1200),
  evidence INTEGER REFERENCES journal_sessions(id) ON DELETE SET NULL,
  confirmed_by TEXT REFERENCES members(id) ON DELETE SET NULL,
  updated INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(challenge,member),
  FOREIGN KEY(challenge,member) REFERENCES challenge_participants(challenge,member) ON DELETE CASCADE,
  CHECK(confirmed_by IS NULL OR (confirmed_by<>member AND progress=100))
) WITHOUT ROWID;
CREATE TABLE challenge_rewards(
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  week INTEGER NOT NULL,
  challenge INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  earned INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(member,week),
  UNIQUE(member,challenge)
) WITHOUT ROWID;

CREATE TRIGGER notify_challenge_confirmation AFTER UPDATE OF confirmed_by ON challenge_reports
WHEN OLD.confirmed_by IS NULL AND NEW.confirmed_by IS NOT NULL BEGIN
  INSERT INTO notices(member,kind,ref,message)
  VALUES(NEW.member,'challenge',NEW.challenge,'O resultado do seu desafio foi confirmado.');
END;
