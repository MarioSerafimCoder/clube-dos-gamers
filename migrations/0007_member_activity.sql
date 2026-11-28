CREATE TABLE member_activity(
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN (
    'catalog.played','catalog.finished','catalog.reviewed',
    'cycle.played','cycle.finished','poll.voted','avatar.created'
  )),
  subject INTEGER NOT NULL CHECK(subject>0),
  occurred INTEGER NOT NULL DEFAULT(unixepoch()) CHECK(occurred>0),
  PRIMARY KEY(member,kind,subject)
) WITHOUT ROWID;
CREATE INDEX member_activity_period ON member_activity(member,occurred,kind);

CREATE TRIGGER record_catalog_experience AFTER INSERT ON game_experiences BEGIN
  INSERT INTO member_activity(member,kind,subject,occurred)
  VALUES(NEW.member,CASE NEW.status WHEN 'finished' THEN 'catalog.finished' ELSE 'catalog.played' END,NEW.external_id,NEW.occurred)
  ON CONFLICT(member,kind,subject) DO NOTHING;
END;

CREATE TRIGGER record_catalog_review AFTER INSERT ON game_reviews BEGIN
  INSERT INTO member_activity(member,kind,subject,occurred)
  VALUES(NEW.member,'catalog.reviewed',NEW.external_id,NEW.created)
  ON CONFLICT(member,kind,subject) DO NOTHING;
END;

CREATE TRIGGER record_vote AFTER INSERT ON votes BEGIN
  INSERT INTO member_activity(member,kind,subject)
  VALUES(NEW.member,'poll.voted',NEW.poll)
  ON CONFLICT(member,kind,subject) DO NOTHING;
END;

CREATE TRIGGER record_cycle_start AFTER INSERT ON progress
WHEN NEW.status IN ('tried','finished') BEGIN
  INSERT INTO member_activity(member,kind,subject)
  VALUES(NEW.member,CASE NEW.status WHEN 'finished' THEN 'cycle.finished' ELSE 'cycle.played' END,NEW.cycle)
  ON CONFLICT(member,kind,subject) DO NOTHING;
END;

CREATE TRIGGER record_cycle_change AFTER UPDATE OF status ON progress
WHEN OLD.status<>NEW.status AND NEW.status IN ('tried','finished') BEGIN
  INSERT INTO member_activity(member,kind,subject)
  VALUES(NEW.member,CASE NEW.status WHEN 'finished' THEN 'cycle.finished' ELSE 'cycle.played' END,NEW.cycle)
  ON CONFLICT(member,kind,subject) DO NOTHING;
END;
