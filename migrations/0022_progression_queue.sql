CREATE TABLE progression_queue(
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL DEFAULT 1,
  available INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL DEFAULT(unixepoch())
) WITHOUT ROWID;
CREATE TRIGGER queue_new_active_member AFTER INSERT ON members WHEN NEW.status='active' BEGIN
  INSERT INTO progression_queue(member) VALUES(NEW.id);
END;
CREATE TRIGGER queue_approved_member AFTER UPDATE OF status ON members
WHEN NEW.status='active' AND OLD.status<>'active' BEGIN
  INSERT INTO progression_queue(member) VALUES(NEW.id)
  ON CONFLICT(member) DO UPDATE SET revision=revision+1,available=0,attempts=0,failed=0,updated=unixepoch()
  WHERE progression_queue.locked_until>0 OR progression_queue.available>0 OR progression_queue.failed=1;
END;
CREATE TRIGGER queue_activity_progress AFTER INSERT ON member_activity BEGIN
  INSERT INTO progression_queue(member) VALUES(NEW.member)
  ON CONFLICT(member) DO UPDATE SET revision=revision+1,available=0,attempts=0,failed=0,updated=unixepoch()
  WHERE progression_queue.locked_until>0 OR progression_queue.available>0 OR progression_queue.failed=1;
END;
CREATE TRIGGER queue_contribution_progress AFTER INSERT ON contributions BEGIN
  INSERT INTO progression_queue(member) VALUES(NEW.member)
  ON CONFLICT(member) DO UPDATE SET revision=revision+1,available=0,attempts=0,failed=0,updated=unixepoch()
  WHERE progression_queue.locked_until>0 OR progression_queue.available>0 OR progression_queue.failed=1;
END;
CREATE TRIGGER queue_rating_progress AFTER INSERT ON ratings BEGIN
  INSERT INTO progression_queue(member) VALUES(NEW.member)
  ON CONFLICT(member) DO UPDATE SET revision=revision+1,available=0,attempts=0,failed=0,updated=unixepoch()
  WHERE progression_queue.locked_until>0 OR progression_queue.available>0 OR progression_queue.failed=1;
END;
CREATE TRIGGER queue_game_rating_progress AFTER INSERT ON game_ratings BEGIN
  INSERT INTO progression_queue(member) VALUES(NEW.member)
  ON CONFLICT(member) DO UPDATE SET revision=revision+1,available=0,attempts=0,failed=0,updated=unixepoch()
  WHERE progression_queue.locked_until>0 OR progression_queue.available>0 OR progression_queue.failed=1;
END;
CREATE TRIGGER queue_special_progress AFTER INSERT ON special_missions BEGIN
  INSERT INTO progression_queue(member)
  SELECT id FROM members WHERE status='active'
  ON CONFLICT(member) DO UPDATE SET revision=revision+1,available=0,attempts=0,failed=0,updated=unixepoch()
  WHERE progression_queue.locked_until>0 OR progression_queue.available>0 OR progression_queue.failed=1;
END;
INSERT INTO progression_queue(member)
SELECT id FROM members WHERE status='active';
