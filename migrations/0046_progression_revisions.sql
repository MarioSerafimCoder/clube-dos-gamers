-- Mark the eligibility facts that previously depended on an unconditional manual sync.
CREATE TRIGGER queue_playing_insert AFTER INSERT ON progress WHEN NEW.status='playing' BEGIN
  INSERT INTO progression_queue(member) VALUES(NEW.member)
  ON CONFLICT(member) DO UPDATE SET revision=revision+1,available=0,attempts=0,failed=0,updated=unixepoch()
  WHERE progression_queue.locked_until>0 OR progression_queue.available>0 OR progression_queue.failed=1;
END;
CREATE TRIGGER queue_playing_update AFTER UPDATE OF status ON progress
WHEN NEW.status='playing' AND OLD.status IN ('new','skip') BEGIN
  INSERT INTO progression_queue(member) VALUES(NEW.member)
  ON CONFLICT(member) DO UPDATE SET revision=revision+1,available=0,attempts=0,failed=0,updated=unixepoch()
  WHERE progression_queue.locked_until>0 OR progression_queue.available>0 OR progression_queue.failed=1;
END;
CREATE TRIGGER queue_source_link AFTER INSERT ON game_sources WHEN NEW.provider='igdb' BEGIN
  INSERT INTO progression_queue(member)
  SELECT member FROM (
    SELECT a.member FROM member_activity a WHERE a.subject=NEW.external_id
      AND a.kind IN ('catalog.played','catalog.finished','catalog.reviewed')
    UNION SELECT r.member FROM game_ratings r WHERE r.provider=NEW.provider AND r.external_id=NEW.external_id
  ) WHERE 1
  ON CONFLICT(member) DO UPDATE SET revision=revision+1,available=0,attempts=0,failed=0,updated=unixepoch()
  WHERE progression_queue.locked_until>0 OR progression_queue.available>0 OR progression_queue.failed=1;
END;
CREATE TRIGGER queue_game_classification AFTER UPDATE OF platform,genre ON games
WHEN lower(trim(NEW.genre))<>lower(trim(OLD.genre)) OR lower(trim(NEW.platform))<>lower(trim(OLD.platform)) BEGIN
  INSERT INTO progression_queue(member)
  SELECT member FROM (
    SELECT p.member FROM cycles c JOIN progress p ON p.cycle=c.id
      WHERE c.game=NEW.id AND p.status IN ('tried','finished')
    UNION SELECT a.member FROM cycles c JOIN member_activity a ON a.subject=c.id
      WHERE c.game=NEW.id AND a.kind IN ('cycle.played','cycle.finished')
    UNION SELECT a.member FROM game_sources s JOIN member_activity a ON a.subject=s.external_id
      WHERE s.game=NEW.id AND s.provider='igdb' AND a.kind IN ('catalog.played','catalog.finished')
  ) WHERE 1
  ON CONFLICT(member) DO UPDATE SET revision=revision+1,available=0,attempts=0,failed=0,updated=unixepoch()
  WHERE progression_queue.locked_until>0 OR progression_queue.available>0 OR progression_queue.failed=1;
END;
INSERT INTO progression_queue(member) SELECT id FROM members WHERE status='active' ON CONFLICT(member) DO NOTHING;
