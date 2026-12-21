ALTER TABLE score_sessions ADD COLUMN started_turn TEXT REFERENCES members(id);
ALTER TABLE score_sessions ADD COLUMN turn_blocked INTEGER NOT NULL DEFAULT 0 CHECK(turn_blocked IN (0,1));
ALTER TABLE score_entries ADD COLUMN comment TEXT NOT NULL DEFAULT '' CHECK(length(comment)<=1000);
UPDATE score_sessions SET started_turn=turn WHERE published IS NULL AND turn IS NOT NULL;
CREATE TRIGGER score_turn_reset AFTER UPDATE OF turn ON score_sessions
WHEN OLD.turn IS NOT NEW.turn AND NEW.published IS NULL BEGIN
  UPDATE score_sessions SET started_turn=CASE WHEN NEW.started_turn=NEW.turn THEN NEW.started_turn END,turn_blocked=0 WHERE meeting=NEW.meeting;
END;

DROP TRIGGER official_meeting_confirmation;
CREATE TRIGGER official_meeting_confirmation AFTER UPDATE OF phase,starts,title,location ON meetings
WHEN NEW.phase='scheduled' AND (OLD.phase IS NOT NEW.phase OR OLD.starts IS NOT NEW.starts OR OLD.title IS NOT NEW.title OR OLD.location IS NOT NEW.location) BEGIN
  UPDATE posts SET body='O encontro "'||NEW.title||'" foi confirmado para '||strftime('%d/%m/%Y às %H:%M',NEW.starts,'unixepoch','-3 hours')||' em '||NEW.location||'.',activity_title=NEW.title
    WHERE activity_ref='meeting-confirmed:'||NEW.id AND activity_kind='meeting.confirmed';
  INSERT INTO posts(author,body,meeting,activity_kind,activity_ref,activity_title)
    SELECT id,'O encontro "'||NEW.title||'" foi confirmado para '||strftime('%d/%m/%Y às %H:%M',NEW.starts,'unixepoch','-3 hours')||' em '||NEW.location||'.',NEW.id,'meeting.confirmed','meeting-confirmed:'||NEW.id,NEW.title
    FROM members WHERE role='admin' AND status='active'
    AND NOT EXISTS(SELECT 1 FROM posts WHERE activity_ref='meeting-confirmed:'||NEW.id AND activity_kind='meeting.confirmed')
    ORDER BY id LIMIT 1;
END;

-- Reuse the meeting revision for the reception counters.
CREATE TRIGGER meeting_sync_intention_insert AFTER INSERT ON attendance BEGIN
  UPDATE meetings SET attendance_revision=attendance_revision+1 WHERE id=NEW.meeting;
END;
CREATE TRIGGER meeting_sync_intention_update AFTER UPDATE OF status ON attendance WHEN OLD.status<>NEW.status BEGIN
  UPDATE meetings SET attendance_revision=attendance_revision+1 WHERE id=NEW.meeting;
END;
CREATE TRIGGER meeting_sync_intention_delete AFTER DELETE ON attendance BEGIN
  UPDATE meetings SET attendance_revision=attendance_revision+1 WHERE id=OLD.meeting;
END;
CREATE TRIGGER meeting_sync_contribution_insert AFTER INSERT ON contributions BEGIN
  UPDATE meetings SET attendance_revision=attendance_revision+1 WHERE id=NEW.meeting;
END;
CREATE TRIGGER meeting_sync_contribution_update AFTER UPDATE OF validator ON contributions WHEN OLD.validator IS NOT NEW.validator BEGIN
  UPDATE meetings SET attendance_revision=attendance_revision+1 WHERE id=NEW.meeting;
END;
CREATE TRIGGER meeting_sync_contribution_delete AFTER DELETE ON contributions BEGIN
  UPDATE meetings SET attendance_revision=attendance_revision+1 WHERE id=OLD.meeting;
END;

-- Correct existing official announcements in place, preserving IDs and interactions.
UPDATE posts SET body=(SELECT 'O encontro "'||m.title||'" foi confirmado para '||
  strftime('%d/%m/%Y às %H:%M',m.starts,'unixepoch','-3 hours')||' em '||m.location||'.'
  FROM meetings m WHERE m.id=posts.meeting)
WHERE activity_kind='meeting.confirmed' AND EXISTS(SELECT 1 FROM meetings WHERE id=posts.meeting AND starts>0);
