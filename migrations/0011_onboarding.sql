CREATE TABLE member_onboarding(
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  step INTEGER NOT NULL DEFAULT 0 CHECK(step BETWEEN 0 AND 10)
) WITHOUT ROWID;

CREATE TRIGGER onboarding_for_new_members AFTER INSERT ON members BEGIN
  INSERT INTO member_onboarding(member) VALUES(NEW.id);
END;
