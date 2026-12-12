-- D1 applies this file in one batch. Validate the entire copy before switching tables.
CREATE TABLE credential_copy (
  number INTEGER PRIMARY KEY AUTOINCREMENT CHECK(number>0),
  member TEXT NOT NULL UNIQUE CHECK(length(trim(member))>0),
  joined INTEGER NOT NULL CHECK(typeof(joined)='integer' AND joined>0),
  qr TEXT UNIQUE CHECK(qr IS NULL OR (
    typeof(qr)='text' AND length(qr)=36 AND length(CAST(qr AS BLOB))=36
    AND substr(qr,9,1)='-' AND substr(qr,14,1)='-' AND substr(qr,19,1)='-' AND substr(qr,24,1)='-'
    AND length(replace(qr,'-',''))=32 AND replace(qr,'-','') NOT GLOB '*[^0-9a-fA-F]*'
    AND substr(qr,15,1)='4' AND lower(substr(qr,20,1)) IN ('8','9','a','b')
  )),
  issued INTEGER CHECK(issued IS NULL OR (qr IS NOT NULL AND typeof(issued)='integer' AND issued>0))
);
-- An audited export proves a QR existed. Stop if its mapping is missing or inconsistent.
CREATE TABLE credential_preflight (conflicts INTEGER NOT NULL CHECK(conflicts=0));
INSERT INTO credential_preflight
SELECT count(*) FROM club_admin_audit a LEFT JOIN member_credentials mc ON mc.member=a.subject
WHERE a.action='member.qr.export' AND (mc.qr IS NULL OR mc.number IS NOT json_extract(a.detail,'$.number'));
DROP TABLE credential_preflight;
-- SQLite resolves the first issued column on replay. 0040 recorded no issuance timestamp.
INSERT INTO credential_copy(number,member,joined,qr,issued)
SELECT number,member,joined,qr,issued FROM (SELECT *,NULL AS issued FROM member_credentials);
INSERT INTO sqlite_sequence(name,seq)
SELECT 'credential_copy',seq FROM sqlite_sequence WHERE name='member_credentials'
  AND NOT EXISTS(SELECT 1 FROM sqlite_sequence WHERE name='credential_copy');
UPDATE sqlite_sequence SET seq=max(seq,coalesce((SELECT seq FROM sqlite_sequence WHERE name='member_credentials'),0))
WHERE name='credential_copy';
DROP TRIGGER IF EXISTS credential_for_active_member;
DROP TRIGGER IF EXISTS credential_on_first_approval;
DROP TRIGGER IF EXISTS protect_member_insert;
DROP TRIGGER IF EXISTS protect_user_insert;
DROP TRIGGER IF EXISTS protect_member_id;
DROP TRIGGER IF EXISTS protect_user_id;
DROP TRIGGER track_meeting_start;
DROP TABLE member_credentials;
ALTER TABLE credential_copy RENAME TO member_credentials;
CREATE TRIGGER track_meeting_start AFTER UPDATE OF phase ON meetings
WHEN OLD.phase='scheduled' AND NEW.phase='in_progress' BEGIN
  INSERT INTO meeting_roster(meeting,member)
  SELECT NEW.id,mc.member FROM member_credentials mc JOIN members p ON p.id=mc.member
  WHERE mc.joined<=NEW.starts AND coalesce((
    SELECT json_extract(a.detail,'$.from') FROM club_admin_audit a
    WHERE a.action='member.status' AND a.subject=mc.member AND a.created>NEW.starts ORDER BY a.id LIMIT 1
  ),p.status)='active';
  UPDATE cycles SET phase='meeting' WHERE id=NEW.cycle AND phase IN ('playing','awaiting_meeting');
END;
CREATE TRIGGER protect_user_insert BEFORE INSERT ON user
WHEN EXISTS(SELECT 1 FROM member_credentials WHERE member=NEW.id)
BEGIN SELECT raise(ABORT,'reserved user identity'); END;
CREATE TRIGGER protect_member_insert BEFORE INSERT ON members
WHEN EXISTS(SELECT 1 FROM member_credentials WHERE member=NEW.id)
BEGIN SELECT raise(ABORT,'reserved member identity'); END;
CREATE TRIGGER protect_user_id BEFORE UPDATE OF id ON user WHEN OLD.id IS NOT NEW.id
BEGIN SELECT raise(ABORT,'immutable user identity'); END;
CREATE TRIGGER protect_member_id BEFORE UPDATE OF id ON members WHEN OLD.id IS NOT NEW.id
BEGIN SELECT raise(ABORT,'immutable member identity'); END;
CREATE TRIGGER credential_no_delete BEFORE DELETE ON member_credentials
BEGIN SELECT raise(ABORT,'permanent credential'); END;
-- REPLACE can bypass delete triggers when recursive_triggers is off.
CREATE TRIGGER credential_no_replace BEFORE INSERT ON member_credentials
WHEN NEW.qr IS NULL OR NEW.issued IS NULL
  OR EXISTS(SELECT 1 FROM member_credentials WHERE member=NEW.member OR number=NEW.number OR qr=NEW.qr)
  OR NOT EXISTS(SELECT 1 FROM members WHERE id=NEW.member AND status='active')
BEGIN SELECT raise(ABORT,'invalid credential issuance'); END;
CREATE TRIGGER credential_no_change BEFORE UPDATE ON member_credentials
WHEN OLD.qr IS NOT NULL OR NEW.qr IS NULL OR NEW.issued IS NULL
  OR NEW.number IS NOT OLD.number OR NEW.member IS NOT OLD.member OR NEW.joined IS NOT OLD.joined
  OR EXISTS(SELECT 1 FROM member_credentials WHERE qr=NEW.qr)
  OR NOT EXISTS(SELECT 1 FROM members WHERE id=NEW.member AND status='active')
BEGIN SELECT raise(ABORT,'immutable credential'); END;
-- The Worker supplies a Web Crypto UUID within the approval batch. SQL-only
-- approvals and the one-time backfill use SQLite's randomblob UUIDv4.
CREATE TABLE IF NOT EXISTS credential_seed (
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  value TEXT NOT NULL
) WITHOUT ROWID;
CREATE VIEW IF NOT EXISTS credential_uuid AS
SELECT m.id,coalesce(s.value,lower(
  hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||
  substr('89ab',1+(random() & 3),1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))
)) AS value FROM members m LEFT JOIN credential_seed s ON s.member=m.id WHERE m.status='active';
CREATE TRIGGER credential_for_active_member AFTER INSERT ON members WHEN NEW.status='active' BEGIN
  INSERT INTO member_credentials(member,joined,qr,issued)
  VALUES(NEW.id,unixepoch(),(SELECT value FROM credential_uuid WHERE id=NEW.id),unixepoch());
END;
CREATE TRIGGER credential_on_first_approval AFTER UPDATE OF status ON members
WHEN NEW.status='active' AND OLD.status<>'active' BEGIN
  UPDATE member_credentials SET qr=(SELECT value FROM credential_uuid WHERE id=NEW.id),issued=unixepoch()
    WHERE member=NEW.id AND qr IS NULL;
  INSERT INTO member_credentials(member,joined,qr,issued)
    SELECT NEW.id,unixepoch(),(SELECT value FROM credential_uuid WHERE id=NEW.id),unixepoch()
    WHERE NOT EXISTS(SELECT 1 FROM member_credentials WHERE member=NEW.id);
  DELETE FROM credential_seed WHERE member=NEW.id;
END;
INSERT INTO member_credentials(member,joined,qr,issued)
SELECT id,unixepoch(),value,unixepoch() FROM credential_uuid
WHERE NOT EXISTS(SELECT 1 FROM member_credentials WHERE member=credential_uuid.id);
UPDATE member_credentials SET qr=(SELECT value FROM credential_uuid WHERE id=member_credentials.member),issued=unixepoch()
WHERE qr IS NULL AND member IN (SELECT id FROM members WHERE status='active');
