CREATE TABLE member_credentials (
  number INTEGER PRIMARY KEY AUTOINCREMENT,
  member TEXT NOT NULL UNIQUE REFERENCES members(id) ON DELETE CASCADE,
  joined INTEGER NOT NULL
);

-- Existing approvals have no timestamp. Use the original account creation date.
INSERT INTO member_credentials(member,joined)
SELECT m.id, u.createdAt / 1000
FROM members m JOIN user u ON u.id=m.id
WHERE m.status='active'
ORDER BY u.createdAt, m.id;

CREATE TRIGGER credential_for_active_member AFTER INSERT ON members
WHEN NEW.status='active' BEGIN
  INSERT INTO member_credentials(member,joined) VALUES(NEW.id,unixepoch());
END;

CREATE TRIGGER credential_on_first_approval AFTER UPDATE OF status ON members
WHEN NEW.status='active' AND OLD.status<>'active'
  AND NOT EXISTS(SELECT 1 FROM member_credentials WHERE member=NEW.id) BEGIN
  INSERT INTO member_credentials(member,joined) VALUES(NEW.id,unixepoch());
END;
