CREATE TABLE push_preferences(
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  categories TEXT NOT NULL CHECK(json_valid(categories)),
  quiet_start INTEGER CHECK(quiet_start BETWEEN 0 AND 1439),
  quiet_end INTEGER CHECK(quiet_end BETWEEN 0 AND 1439),
  offset INTEGER NOT NULL DEFAULT -180 CHECK(offset BETWEEN -840 AND 840)
) WITHOUT ROWID;
CREATE TABLE push_subscriptions(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE INDEX push_subscriptions_member ON push_subscriptions(member);
CREATE TABLE push_deliveries(
  notice INTEGER NOT NULL REFERENCES notices(id) ON DELETE CASCADE,
  subscription INTEGER NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,
  available INTEGER NOT NULL DEFAULT(unixepoch()),
  attempts INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(notice,subscription)
) WITHOUT ROWID;
CREATE INDEX push_due ON push_deliveries(available);

CREATE TRIGGER enqueue_browser_push AFTER INSERT ON notices
WHEN NEW.kind IN ('polls','cycles','meetings','achievement','mission','challenge','admin','mention','comment') BEGIN
  INSERT INTO push_deliveries(notice,subscription)
  SELECT NEW.id,id FROM push_subscriptions WHERE member=NEW.member
  AND NOT EXISTS(SELECT 1 FROM notices old WHERE old.member=NEW.member AND old.kind=NEW.kind AND old.ref=NEW.ref
    AND old.id<>NEW.id AND old.created>=NEW.created-600);
END;

CREATE TRIGGER notify_special_mission AFTER INSERT ON special_missions BEGIN
  INSERT INTO notices(member,kind,ref,message)
  SELECT id,'mission',NEW.id,'Uma missão especial foi publicada.' FROM members WHERE status='active';
END;

CREATE TRIGGER notify_meeting_change AFTER UPDATE OF starts,location,address ON meetings
WHEN OLD.starts<>NEW.starts OR OLD.location<>NEW.location OR OLD.address<>NEW.address BEGIN
  INSERT INTO notices(member,kind,ref,message)
  SELECT id,'meetings',NEW.id,'Os detalhes de um encontro foram atualizados.' FROM members WHERE status='active';
END;
