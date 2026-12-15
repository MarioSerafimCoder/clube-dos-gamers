-- Um QR identifica a carta; a posse é individual por conta e edição.
-- Códigos antigos e suas posses são preservados. Novas edições emitem um único código.
CREATE TABLE collectible_claims (
  edition INTEGER NOT NULL REFERENCES collectible_editions(edition),
  member TEXT NOT NULL,
  claimed_at INTEGER NOT NULL CHECK(typeof(claimed_at)='integer' AND claimed_at>0),
  PRIMARY KEY(edition,member)
) WITHOUT ROWID;
CREATE INDEX collectible_claims_member ON collectible_claims(member,edition);
INSERT INTO collectible_claims(edition,member,claimed_at)
  SELECT edition,claimed_by,min(claimed_at) FROM collectible_copies
  WHERE claimed_by IS NOT NULL GROUP BY edition,claimed_by;
CREATE TRIGGER collectible_claim_insert BEFORE INSERT ON collectible_claims
WHEN EXISTS(SELECT 1 FROM collectible_claims WHERE edition=NEW.edition AND member=NEW.member)
 OR NOT EXISTS(SELECT 1 FROM members WHERE id=NEW.member AND status='active')
 OR NOT EXISTS(SELECT 1 FROM collectible_editions WHERE edition=NEW.edition AND released_at IS NOT NULL)
BEGIN SELECT raise(ABORT,'invalid collectible claim'); END;
CREATE TRIGGER collectible_claim_immutable BEFORE UPDATE ON collectible_claims
BEGIN SELECT raise(ABORT,'immutable collectible claim'); END;
CREATE TRIGGER collectible_claim_no_delete BEFORE DELETE ON collectible_claims
BEGIN SELECT raise(ABORT,'permanent collectible claim'); END;
CREATE TRIGGER collectible_claim_count AFTER INSERT ON collectible_claims
BEGIN
  INSERT INTO collectible_progress(member,collected) VALUES(NEW.member,1)
  ON CONFLICT(member) DO UPDATE SET collected=collected+1;
END;
CREATE TRIGGER collectible_one_code_per_new_edition BEFORE INSERT ON collectible_editions
WHEN NEW.print_run<>1
BEGIN SELECT raise(ABORT,'one permanent QR per card'); END;
