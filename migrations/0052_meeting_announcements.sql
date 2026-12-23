-- Reuse the reception revision for edits to the meeting itself.
CREATE TRIGGER meeting_sync_details AFTER UPDATE OF title,starts,location,address,maps,description,cycle ON meetings
WHEN OLD.title IS NOT NEW.title OR OLD.starts IS NOT NEW.starts OR OLD.location IS NOT NEW.location
  OR OLD.address IS NOT NEW.address OR OLD.maps IS NOT NEW.maps OR OLD.description IS NOT NEW.description
  OR OLD.cycle IS NOT NEW.cycle BEGIN
  UPDATE meetings SET attendance_revision=attendance_revision+1 WHERE id=NEW.id;
END;

DROP TRIGGER official_meeting_confirmation;
DROP TRIGGER official_meeting_plan;

CREATE VIEW meeting_announcement AS
SELECT id,title,phase,'meeting-confirmed:'||id ref,
  CASE phase
    WHEN 'scheduled' THEN 'O encontro "'||title||'" foi confirmado para '||
      strftime('%d/%m/%Y às %H:%M',starts,'unixepoch','-3 hours')||' em '||location||
      CASE WHEN trim(address)<>'' THEN ' ('||address||')' ELSE '' END||'.'
    WHEN 'postponed' THEN 'O encontro "'||title||'" foi adiado. Aguarde a nova data.'
    WHEN 'cancelled' THEN 'O encontro "'||title||'" foi cancelado.'
  END body
FROM meetings WHERE phase IN ('scheduled','postponed','cancelled');

CREATE TRIGGER official_meeting_plan AFTER INSERT ON meetings WHEN NEW.phase='planning' BEGIN
  INSERT INTO posts(author,body,meeting,activity_kind,activity_ref,activity_title)
  SELECT id,'A enquete de disponibilidade para o encontro de '||NEW.planning_month||' está aberta.',
    NEW.id,'meeting.plan','meeting-plan:'||NEW.id,NEW.title
  FROM member_authority WHERE role='admin'
  ORDER BY EXISTS(SELECT 1 FROM club_owner WHERE member=member_authority.id) DESC,id LIMIT 1;
END;

CREATE TRIGGER official_meeting_insert AFTER INSERT ON meetings WHEN NEW.phase='scheduled' BEGIN
  INSERT INTO posts(author,body,meeting,activity_kind,activity_ref,activity_title)
  SELECT a.id,m.body,m.id,'meeting.confirmed',m.ref,m.title
  FROM meeting_announcement m CROSS JOIN member_authority a
  WHERE m.id=NEW.id AND a.role='admin'
  ORDER BY EXISTS(SELECT 1 FROM club_owner WHERE member=a.id) DESC,a.id LIMIT 1;
END;

CREATE TRIGGER official_meeting_confirmation AFTER UPDATE OF phase,starts,title,location,address,maps,description,cycle ON meetings
WHEN NEW.phase IN ('scheduled','postponed','cancelled')
  AND (OLD.phase IS NOT NEW.phase OR OLD.starts IS NOT NEW.starts OR OLD.title IS NOT NEW.title
    OR OLD.location IS NOT NEW.location OR OLD.address IS NOT NEW.address OR OLD.maps IS NOT NEW.maps
    OR OLD.description IS NOT NEW.description OR OLD.cycle IS NOT NEW.cycle) BEGIN
  UPDATE posts SET body=(SELECT body FROM meeting_announcement WHERE id=NEW.id),activity_title=NEW.title
  WHERE meeting=NEW.id AND activity_kind='meeting.confirmed'
    AND (body IS NOT (SELECT body FROM meeting_announcement WHERE id=NEW.id) OR activity_title IS NOT NEW.title);
  UPDATE posts SET body=CASE NEW.phase
    WHEN 'scheduled' THEN 'A enquete de disponibilidade do encontro "'||NEW.title||'" foi encerrada. Consulte a data confirmada.'
    WHEN 'postponed' THEN 'O encontro "'||NEW.title||'" foi adiado. Aguarde a nova data.'
    ELSE 'O encontro "'||NEW.title||'" foi cancelado.' END,activity_title=NEW.title
  WHERE meeting=NEW.id AND activity_kind='meeting.plan'
    AND (OLD.phase IS NOT NEW.phase OR OLD.title IS NOT NEW.title);
  INSERT INTO posts(author,body,meeting,activity_kind,activity_ref,activity_title)
  SELECT a.id,m.body,m.id,'meeting.confirmed',m.ref,m.title
  FROM meeting_announcement m CROSS JOIN member_authority a
  WHERE m.id=NEW.id AND a.role='admin'
    AND NOT EXISTS(SELECT 1 FROM posts WHERE meeting=NEW.id AND activity_kind='meeting.confirmed')
    AND (NEW.phase='scheduled' OR NOT EXISTS(SELECT 1 FROM posts WHERE meeting=NEW.id AND activity_kind='meeting.plan'))
  ORDER BY EXISTS(SELECT 1 FROM club_owner WHERE member=a.id) DESC,a.id LIMIT 1;
END;

-- Repair existing announcements in place and create missing scheduled announcements.
UPDATE posts SET body=(SELECT body FROM meeting_announcement WHERE id=posts.meeting),
  activity_title=(SELECT title FROM meeting_announcement WHERE id=posts.meeting)
WHERE activity_kind='meeting.confirmed' AND meeting IN (SELECT id FROM meeting_announcement);
UPDATE posts SET body=CASE (SELECT phase FROM meetings WHERE id=posts.meeting)
  WHEN 'scheduled' THEN 'A enquete de disponibilidade foi encerrada. Consulte a data confirmada.'
  WHEN 'postponed' THEN 'O encontro foi adiado. Aguarde a nova data.'
  ELSE 'O encontro foi cancelado.' END
WHERE activity_kind='meeting.plan' AND meeting IN (SELECT id FROM meeting_announcement);
UPDATE posts SET body='A enquete de disponibilidade do encontro foi encerrada.'
WHERE activity_kind='meeting.plan' AND meeting IN (SELECT id FROM meetings WHERE phase IN ('in_progress','completed','historical'));
INSERT INTO posts(author,body,meeting,activity_kind,activity_ref,activity_title)
SELECT (SELECT id FROM member_authority WHERE role='admin'
    ORDER BY EXISTS(SELECT 1 FROM club_owner WHERE member=member_authority.id) DESC,id LIMIT 1),
  m.body,m.id,'meeting.confirmed',m.ref,m.title
FROM meeting_announcement m WHERE m.phase='scheduled'
  AND EXISTS(SELECT 1 FROM member_authority WHERE role='admin')
  AND NOT EXISTS(SELECT 1 FROM posts WHERE meeting=m.id AND activity_kind='meeting.confirmed');
UPDATE xp_rules SET title='Uso diário após dois minutos do primeiro acesso' WHERE kind='active';
