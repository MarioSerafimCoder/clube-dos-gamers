ALTER TABLE member_credentials ADD COLUMN qr TEXT;
CREATE INDEX verified_history ON verified_attendance(member,meeting);
CREATE UNIQUE INDEX credential_qr ON member_credentials(qr) WHERE qr IS NOT NULL;
ALTER TABLE contributions ADD COLUMN validator TEXT REFERENCES members(id);
DROP TRIGGER xp_contribute;
DROP TRIGGER queue_contribution_progress;
INSERT INTO xp_rules VALUES
 ('attend','Presença validada',150,'once','attend',1,0.25),
 ('contribute','Contribuição validada',50,'once','contribute',1,0.25),
 ('final_score','Final Score publicado',75,'once','final_score',1,0.25)
 ON CONFLICT(kind) DO UPDATE SET title=excluded.title,base=excluded.base;
CREATE TRIGGER validated_contribution AFTER UPDATE OF validator ON contributions
WHEN OLD.validator IS NULL AND NEW.validator IS NOT NULL BEGIN
  INSERT INTO xp_award(member,kind,ref) VALUES(NEW.member,'contribute',CAST(NEW.meeting AS TEXT));
  INSERT INTO progression_queue(member) VALUES(NEW.member)
    ON CONFLICT(member) DO UPDATE SET revision=revision+1,available=0,attempts=0,failed=0,updated=unixepoch();
END;
CREATE TABLE attendance_adjustments(
 id INTEGER PRIMARY KEY, event INTEGER NOT NULL REFERENCES xp_events(id),
 delta INTEGER NOT NULL, created INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE INDEX adjustments_event ON attendance_adjustments(event);
DROP VIEW xp_totals;
CREATE VIEW xp_totals AS SELECT m.id member,
  (SELECT coalesce(sum(xp),0) FROM badges WHERE member=m.id) +
  (SELECT coalesce(sum(xp),0) FROM mission_rewards WHERE member=m.id) +
  (SELECT count(*)*20 FROM challenge_rewards WHERE member=m.id) +
  (SELECT coalesce(sum(xp),0) FROM xp_events WHERE member=m.id) +
  (SELECT coalesce(sum(a.delta),0) FROM xp_events e JOIN attendance_adjustments a ON a.event=e.id WHERE e.member=m.id) xp
  FROM members m;
CREATE TABLE score_sessions(
 meeting INTEGER PRIMARY KEY REFERENCES meetings(id),
 host TEXT NOT NULL REFERENCES members(id), revision INTEGER NOT NULL DEFAULT 1,
 turn TEXT REFERENCES members(id), lineup TEXT NOT NULL CHECK(json_valid(lineup)),
 published INTEGER, ballots TEXT CHECK(json_valid(ballots)), score REAL
);
CREATE INDEX score_open ON score_sessions(meeting) WHERE published IS NULL;
CREATE TABLE score_entries(
 meeting INTEGER NOT NULL REFERENCES score_sessions(meeting),
 member TEXT NOT NULL REFERENCES members(id),
 state TEXT NOT NULL CHECK(state IN ('draft','done','waived')),
 marks TEXT NOT NULL CHECK(json_valid(marks) AND json_array_length(marks)=5),
 PRIMARY KEY(meeting,member)
) WITHOUT ROWID;
CREATE VIEW score_players AS
 SELECT v.meeting,v.member,u.name,coalesce(e.state,'waiting') state,e.marks
 FROM official_verdict_eligibility v JOIN user u ON u.id=v.member
 LEFT JOIN score_entries e ON e.meeting=v.meeting AND e.member=v.member;
CREATE TRIGGER score_started AFTER INSERT ON score_sessions BEGIN
  UPDATE cycles SET phase='verdict' WHERE id=(SELECT cycle FROM meetings WHERE id=NEW.meeting) AND phase='meeting';
END;
CREATE TRIGGER score_final BEFORE UPDATE ON score_sessions WHEN OLD.published IS NOT NULL BEGIN
  SELECT raise(ABORT,'final score locked');
END;
CREATE TRIGGER score_publish AFTER UPDATE OF published ON score_sessions WHEN NEW.published IS NOT NULL BEGIN
  INSERT INTO posts(author,body,game,meeting,activity_kind,activity_ref,activity_title)
  SELECT NEW.host,'Final Score · '||g.title||' · '||
    CASE WHEN NEW.score IS NULL THEN 'Sem veredito' ELSE replace(printf('%.1f',NEW.score),'.',',')||'/10' END,
    c.game,m.id,'final.score','score:'||m.id,g.title
  FROM meetings m JOIN cycles c ON c.id=m.cycle JOIN games g ON g.id=c.game WHERE m.id=NEW.meeting;
  INSERT INTO xp_award(member,kind,ref)
    SELECT json_extract(value,'$.member'),'final_score',CAST(NEW.meeting AS TEXT) FROM json_each(NEW.ballots);
  UPDATE cycles SET phase='awaiting_close' WHERE id=(SELECT cycle FROM meetings WHERE id=NEW.meeting AND phase='completed');
END;
CREATE TRIGGER score_end AFTER UPDATE OF phase ON meetings WHEN NEW.phase='completed' BEGIN
  UPDATE score_sessions SET revision=revision+1 WHERE meeting=NEW.id AND published IS NULL;
  UPDATE cycles SET phase='awaiting_close' WHERE id=NEW.cycle AND EXISTS(
    SELECT 1 FROM score_sessions WHERE meeting=NEW.id AND published IS NOT NULL);
END;
CREATE TRIGGER score_cancel AFTER UPDATE OF phase ON meetings WHEN NEW.phase='cancelled' BEGIN
  UPDATE cycles SET phase='awaiting_meeting' WHERE id=NEW.cycle AND phase='verdict';
  DELETE FROM verified_attendance WHERE meeting=NEW.id;
END;
CREATE TRIGGER score_departure AFTER DELETE ON verified_attendance BEGIN
  INSERT INTO attendance_adjustments(event,delta)
    SELECT id,-xp FROM xp_events WHERE member=OLD.member AND kind IN ('attend','contribute') AND ref=CAST(OLD.meeting AS TEXT)
    AND coalesce((SELECT sum(delta) FROM attendance_adjustments WHERE event=xp_events.id),0)=0;
  UPDATE score_sessions SET revision=revision+1,turn=CASE WHEN turn<>OLD.member THEN turn END
    WHERE meeting=OLD.meeting AND published IS NULL;
END;
CREATE TRIGGER score_arrival AFTER INSERT ON verified_attendance BEGIN
  INSERT INTO attendance_adjustments(event,delta)
    SELECT id,xp FROM xp_events WHERE member=NEW.member AND kind IN ('attend','contribute') AND ref=CAST(NEW.meeting AS TEXT)
    AND (SELECT sum(delta) FROM attendance_adjustments WHERE event=xp_events.id)<0;
  UPDATE score_sessions SET revision=revision+1 WHERE meeting=NEW.meeting AND published IS NULL;
END;
CREATE TRIGGER score_progress_insert AFTER INSERT ON progress WHEN NEW.status IN ('playing','tried','finished') BEGIN
  UPDATE verified_attendance SET mode='player' WHERE member=NEW.member AND meeting IN
    (SELECT id FROM meetings WHERE cycle=NEW.cycle AND phase='in_progress');
END;
CREATE TRIGGER score_progress_update AFTER UPDATE OF status ON progress BEGIN
  UPDATE verified_attendance SET mode=CASE WHEN NEW.status IN ('playing','tried','finished') THEN 'player' ELSE 'listener' END
    WHERE member=NEW.member AND meeting IN (SELECT id FROM meetings WHERE cycle=NEW.cycle AND phase='in_progress');
END;
CREATE TRIGGER score_role AFTER UPDATE OF mode ON verified_attendance WHEN OLD.mode IS NOT NEW.mode BEGIN
  UPDATE score_sessions SET revision=revision+1,turn=CASE WHEN turn<>NEW.member OR NEW.mode='player' THEN turn END
    WHERE meeting=NEW.meeting AND published IS NULL;
END;
