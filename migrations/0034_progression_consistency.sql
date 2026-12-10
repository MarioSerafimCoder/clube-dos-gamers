ALTER TABLE images ADD COLUMN xp_fingerprint TEXT;

CREATE TABLE verified_attendance(
  meeting INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  verified_at INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(meeting,member)
) WITHOUT ROWID;
INSERT INTO verified_attendance(meeting,member,verified_at)
  SELECT m.id,e.member,e.earned FROM xp_events e JOIN meetings m ON e.ref=CAST(m.id AS TEXT)
  WHERE e.kind='attend';

DROP TRIGGER xp_award_write;
CREATE TRIGGER xp_award_write INSTEAD OF INSERT ON xp_award BEGIN
  INSERT INTO xp_events(member,kind,ref,period,quota,base,multiplier,xp)
  SELECT NEW.member,r.kind,NEW.ref,
    CASE r.scope WHEN 'daily' THEN date('now','-3 hours') WHEN 'cycle' THEN NEW.scope_ref ELSE '' END,
    r.quota,r.base,
    1-r.decay*((SELECT max(level) FROM xp_curve WHERE threshold<=t.xp)-1)/99.0,
    max(1,round(r.base*(1-r.decay*((SELECT max(level) FROM xp_curve WHERE threshold<=t.xp)-1)/99.0))
      - coalesce((SELECT sum(xp) FROM xp_events WHERE member=NEW.member
        AND kind=CASE r.kind WHEN 'cycle_try' THEN 'try' WHEN 'cycle_finish' THEN 'finish' END AND ref=NEW.replaces),0))
  FROM xp_rules r JOIN members m ON m.id=NEW.member AND m.status='active' JOIN xp_totals t ON t.member=m.id
  WHERE r.kind=NEW.kind
    AND NOT EXISTS(SELECT 1 FROM settings s,
      json_each(CASE WHEN json_valid(s.value) THEN s.value ELSE '[]' END) flag
      WHERE s.key='disabled_features' AND flag.value='journey')
    AND (r.scope='once' OR (SELECT count(*) FROM xp_events
      WHERE member=NEW.member AND quota=r.quota AND period=CASE r.scope WHEN 'daily' THEN date('now','-3 hours') ELSE NEW.scope_ref END)<r.cap)
    AND NOT EXISTS(SELECT 1 FROM xp_events WHERE member=NEW.member AND (kind=r.kind OR (r.quota='publication' AND quota=r.quota)) AND ref=NEW.ref)
    AND NOT (r.kind IN ('try','finish') AND EXISTS(
      SELECT 1 FROM xp_events WHERE member=NEW.member AND kind=CASE r.kind WHEN 'try' THEN 'cycle_try' ELSE 'cycle_finish' END AND substr(ref,-length(NEW.ref)-1)=':'||NEW.ref))
  ON CONFLICT(member,kind,ref) DO NOTHING;
END;
CREATE TRIGGER xp_verified_attendance AFTER INSERT ON verified_attendance BEGIN
  INSERT INTO xp_award(member,kind,ref) VALUES(NEW.member,'attend',CAST(NEW.meeting AS TEXT));
END;
