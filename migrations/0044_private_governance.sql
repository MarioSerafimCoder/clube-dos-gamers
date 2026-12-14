-- Keep ownership bound to the existing verified administrator's member ID.
CREATE TABLE club_owner (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  member TEXT NOT NULL UNIQUE REFERENCES members(id) ON DELETE RESTRICT
);
INSERT INTO club_owner(singleton,member)
SELECT 1,min(m.id) FROM members m JOIN user u ON u.id=m.id
WHERE m.role='admin' AND m.status='active' AND u.emailVerified=1
HAVING count(*)=1;

DROP TRIGGER register_member;
CREATE TRIGGER register_member AFTER INSERT ON user BEGIN
  INSERT INTO members(id,role,status) VALUES(NEW.id,'member','pending');
END;

CREATE VIEW member_authority AS
SELECT m.id,m.status,
  CASE WHEN m.role='admin' AND m.status='active' AND u.emailVerified=1
    THEN 'admin' ELSE 'member' END role
FROM members m JOIN user u ON u.id=m.id;

-- Missing settings are the initial defaults. Malformed settings pause optional effects.
CREATE VIEW paused_club_features AS
WITH config AS (
  SELECT CASE WHEN json_valid(value) THEN value ELSE 'null' END value
  FROM settings WHERE key='disabled_features'
)
SELECT flag.value feature FROM config,json_each(config.value) flag WHERE json_type(config.value)='array'
UNION ALL
SELECT optional.value FROM config,json_each('["social","webPush"]') optional
WHERE json_type(config.value)<>'array'
   OR EXISTS(SELECT 1 FROM json_each(config.value)
     WHERE type<>'text' OR value NOT IN ('journey','personal','social','memories','webPush','characters'));

CREATE TRIGGER pause_social_posts BEFORE INSERT ON posts
WHEN NEW.activity_kind IN ('catalog.playing','catalog.finished','cycle.played','cycle.finished',
  'achievement','mission','challenge','level','list','meeting','recommendation')
  AND EXISTS(SELECT 1 FROM paused_club_features WHERE feature='social')
BEGIN SELECT raise(IGNORE); END;

DROP TRIGGER enqueue_browser_push;
CREATE TRIGGER enqueue_browser_push AFTER INSERT ON notices
WHEN NEW.kind IN ('polls','cycles','meetings','achievement','mission','challenge','admin','mention','comment')
  AND NOT EXISTS(SELECT 1 FROM paused_club_features WHERE feature='webPush')
BEGIN
  INSERT INTO push_deliveries(notice,subscription)
  SELECT NEW.id,id FROM push_subscriptions WHERE member=NEW.member
  AND NOT EXISTS(SELECT 1 FROM notices old WHERE old.member=NEW.member AND old.kind=NEW.kind AND old.ref=NEW.ref
    AND old.id<>NEW.id AND old.created>=NEW.created-600);
END;

DELETE FROM push_deliveries WHERE EXISTS(SELECT 1 FROM paused_club_features WHERE feature='webPush');

ALTER TABLE comments ADD COLUMN xp_fingerprint TEXT;
CREATE TRIGGER award_inserted_comment AFTER INSERT ON comments
WHEN NEW.xp_fingerprint IS NOT NULL
  AND EXISTS(SELECT 1 FROM posts WHERE id=NEW.post AND author<>NEW.author)
BEGIN
  INSERT INTO xp_award(member,kind,ref) VALUES(NEW.author,'comment',NEW.xp_fingerprint);
END;
