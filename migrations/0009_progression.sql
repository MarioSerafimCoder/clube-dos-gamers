ALTER TABLE badges ADD COLUMN xp INTEGER NOT NULL DEFAULT 0 CHECK(xp BETWEEN 0 AND 150);

CREATE TABLE featured_badges(
  member TEXT NOT NULL,
  code TEXT NOT NULL,
  slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 2),
  PRIMARY KEY(member,slot),
  UNIQUE(member,code),
  FOREIGN KEY(member,code) REFERENCES badges(member,code) ON DELETE CASCADE
) WITHOUT ROWID;

CREATE INDEX progress_member ON progress(member,cycle);
CREATE INDEX ratings_member ON ratings(member,cycle);
CREATE INDEX votes_member ON votes(member,poll);
CREATE INDEX contributions_member_meeting ON contributions(member,meeting);

CREATE TRIGGER notify_badge_unlock AFTER INSERT ON badges WHEN NEW.xp>0 BEGIN
  INSERT INTO notices(member,kind,ref,message)
  SELECT NEW.member,'achievement',NEW.code,'Conquista desbloqueada: '||title FROM achievements WHERE code=NEW.code;
END;
