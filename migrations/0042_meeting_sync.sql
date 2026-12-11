ALTER TABLE meetings ADD COLUMN attendance_revision INTEGER NOT NULL DEFAULT 0;

CREATE TRIGGER meeting_sync_arrival AFTER INSERT ON verified_attendance BEGIN
  UPDATE meetings SET attendance_revision=attendance_revision+1 WHERE id=NEW.meeting;
END;
CREATE TRIGGER meeting_sync_departure AFTER DELETE ON verified_attendance BEGIN
  UPDATE meetings SET attendance_revision=attendance_revision+1 WHERE id=OLD.meeting;
END;
CREATE TRIGGER meeting_sync_role AFTER UPDATE OF mode ON verified_attendance WHEN OLD.mode<>NEW.mode BEGIN
  UPDATE meetings SET attendance_revision=attendance_revision+1 WHERE id=NEW.meeting;
END;
CREATE TRIGGER meeting_sync_membership AFTER UPDATE OF status ON members
WHEN (OLD.status='active')<>(NEW.status='active') BEGIN
  UPDATE meetings SET attendance_revision=attendance_revision+1
  WHERE id IN (SELECT meeting FROM verified_attendance WHERE member=NEW.id)
    AND (phase='in_progress' OR (phase='completed' AND EXISTS(
      SELECT 1 FROM score_sessions WHERE meeting=meetings.id AND published IS NULL)));
  UPDATE score_sessions SET revision=revision+1
  WHERE meeting IN (SELECT meeting FROM verified_attendance WHERE member=NEW.id) AND published IS NULL;
END;

DROP TRIGGER score_progress_insert;
DROP TRIGGER score_progress_update;
CREATE TRIGGER score_progress_insert AFTER INSERT ON progress WHEN NEW.status IN ('playing','tried','finished') BEGIN
  UPDATE verified_attendance SET mode='player' WHERE member=NEW.member AND mode<>'player' AND meeting IN
    (SELECT m.id FROM meetings m WHERE m.cycle=NEW.cycle AND m.phase='in_progress'
      AND NOT EXISTS(SELECT 1 FROM score_sessions WHERE meeting=m.id AND published IS NOT NULL));
END;
CREATE TRIGGER score_progress_update AFTER UPDATE OF status ON progress BEGIN
  UPDATE verified_attendance SET mode=CASE WHEN NEW.status IN ('playing','tried','finished') THEN 'player' ELSE 'listener' END
  WHERE member=NEW.member AND mode<>CASE WHEN NEW.status IN ('playing','tried','finished') THEN 'player' ELSE 'listener' END
    AND meeting IN (SELECT m.id FROM meetings m WHERE m.cycle=NEW.cycle AND m.phase='in_progress'
      AND NOT EXISTS(SELECT 1 FROM score_sessions WHERE meeting=m.id AND published IS NOT NULL));
END;
