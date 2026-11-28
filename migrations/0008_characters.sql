ALTER TABLE members ADD COLUMN character TEXT
  CHECK(character IS NULL OR (length(character)<=512 AND json_valid(character)));

CREATE TRIGGER record_character_creation AFTER UPDATE OF character ON members
WHEN NEW.character IS NOT NULL AND OLD.character IS NULL BEGIN
  INSERT INTO member_activity(member,kind,subject)
  VALUES(NEW.id,'avatar.created',1)
  ON CONFLICT(member,kind,subject) DO NOTHING;
END;
