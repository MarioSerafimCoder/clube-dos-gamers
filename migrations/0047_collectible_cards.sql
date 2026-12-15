-- Independente das credenciais e da progressão.
CREATE TABLE collectible_editions (
  edition INTEGER PRIMARY KEY CHECK(edition BETWEEN 1 AND 9999),
  title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 100),
  game TEXT NOT NULL CHECK(length(trim(game)) BETWEEN 1 AND 100),
  meeting INTEGER NOT NULL REFERENCES meetings(id),
  print_run INTEGER NOT NULL CHECK(typeof(print_run)='integer' AND print_run BETWEEN 1 AND 50),
  front TEXT NOT NULL,
  back TEXT NOT NULL CHECK(back<>front),
  issued_at INTEGER CHECK(issued_at IS NULL OR (typeof(issued_at)='integer' AND issued_at>0)),
  released_at INTEGER CHECK(released_at IS NULL OR (
    typeof(released_at)='integer' AND issued_at IS NOT NULL AND released_at>=issued_at))
);
CREATE TABLE collectible_copies (
  edition INTEGER NOT NULL REFERENCES collectible_editions(edition),
  serial INTEGER NOT NULL CHECK(typeof(serial)='integer' AND serial>0),
  token TEXT NOT NULL UNIQUE CHECK(
    length(token)=36 AND length(CAST(token AS BLOB))=36
    AND substr(token,9,1)='-' AND substr(token,14,1)='-'
    AND substr(token,19,1)='-' AND substr(token,24,1)='-'
    AND length(replace(token,'-',''))=32 AND replace(token,'-','') NOT GLOB '*[^0-9a-f]*'
    AND substr(token,15,1)='4' AND substr(token,20,1) IN ('8','9','a','b')
  ),
  reserved_by TEXT REFERENCES members(id) ON DELETE SET NULL,
  -- ID interno reservado pelas regras de identidade existentes. Sobrevive à exclusão.
  claimed_by TEXT,
  claimed_at INTEGER CHECK(claimed_at IS NULL OR (typeof(claimed_at)='integer' AND claimed_at>0)),
  CHECK((claimed_by IS NULL)=(claimed_at IS NULL)),
  CHECK(claimed_by IS NULL OR reserved_by IS NULL),
  PRIMARY KEY(edition,serial)
) WITHOUT ROWID;
CREATE INDEX collectible_owner ON collectible_copies(claimed_by,edition) WHERE claimed_by IS NOT NULL;
CREATE INDEX collectible_recipient ON collectible_copies(reserved_by) WHERE reserved_by IS NOT NULL;
CREATE INDEX collectible_released ON collectible_editions(edition) WHERE released_at IS NOT NULL;
CREATE TABLE collectible_catalog_total (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  released INTEGER NOT NULL CHECK(released BETWEEN 0 AND 9999)
);
INSERT INTO collectible_catalog_total VALUES(1,0);
CREATE TABLE collectible_progress (
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  collected INTEGER NOT NULL CHECK(collected BETWEEN 1 AND 9999)
) WITHOUT ROWID;
CREATE TABLE collectible_quota (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  day INTEGER NOT NULL,
  used INTEGER NOT NULL CHECK(used BETWEEN 1 AND 768)
);
CREATE TRIGGER collectible_edition_insert BEFORE INSERT ON collectible_editions
WHEN NEW.issued_at IS NOT NULL OR NEW.released_at IS NOT NULL
  OR EXISTS(SELECT 1 FROM collectible_editions WHERE edition=NEW.edition)
BEGIN SELECT raise(ABORT,'invalid collectible edition'); END;
CREATE TRIGGER collectible_edition_update BEFORE UPDATE ON collectible_editions
WHEN NEW.edition IS NOT OLD.edition OR NEW.meeting IS NOT OLD.meeting OR NEW.print_run IS NOT OLD.print_run
 OR (OLD.issued_at IS NOT NULL AND NEW.issued_at IS NOT OLD.issued_at)
 OR (OLD.released_at IS NOT NULL AND NEW.released_at IS NOT OLD.released_at)
 OR (OLD.issued_at IS NULL AND NEW.issued_at IS NOT NULL AND (
   NEW.released_at IS NOT NULL OR NEW.issued_at<=0 OR
   (SELECT count(*) FROM collectible_copies WHERE edition=OLD.edition)<>OLD.print_run))
BEGIN SELECT raise(ABORT,'immutable collectible edition or incomplete print run'); END;
CREATE TRIGGER collectible_edition_no_delete BEFORE DELETE ON collectible_editions
BEGIN SELECT raise(ABORT,'permanent collectible edition'); END;
CREATE TRIGGER collectible_release_total AFTER UPDATE OF released_at ON collectible_editions
WHEN OLD.released_at IS NULL AND NEW.released_at IS NOT NULL
BEGIN UPDATE collectible_catalog_total SET released=released+1 WHERE singleton=1; END;
CREATE TRIGGER collectible_copy_insert BEFORE INSERT ON collectible_copies
WHEN NEW.claimed_by IS NOT NULL OR NEW.claimed_at IS NOT NULL OR NEW.reserved_by IS NOT NULL
 OR NOT EXISTS(SELECT 1 FROM collectible_editions WHERE edition=NEW.edition AND issued_at IS NULL AND NEW.serial<=print_run)
 OR EXISTS(SELECT 1 FROM collectible_copies WHERE edition=NEW.edition AND serial=NEW.serial)
 OR EXISTS(SELECT 1 FROM collectible_copies WHERE token=NEW.token)
BEGIN SELECT raise(ABORT,'invalid collectible issuance'); END;
CREATE TRIGGER collectible_copy_no_delete BEFORE DELETE ON collectible_copies
BEGIN SELECT raise(ABORT,'permanent collectible copy'); END;
CREATE TRIGGER collectible_copy_update BEFORE UPDATE ON collectible_copies
WHEN NEW.edition IS NOT OLD.edition OR NEW.serial IS NOT OLD.serial OR NEW.token IS NOT OLD.token
 OR OLD.claimed_by IS NOT NULL
 OR (NEW.reserved_by IS NOT NULL AND NOT EXISTS(SELECT 1 FROM members WHERE id=NEW.reserved_by AND status='active'))
 OR (NEW.claimed_by IS NOT NULL AND (
   (OLD.reserved_by IS NOT NULL AND OLD.reserved_by IS NOT NEW.claimed_by)
   OR NOT EXISTS(SELECT 1 FROM collectible_editions e
     JOIN verified_attendance a ON a.meeting=e.meeting AND a.member=NEW.claimed_by
     JOIN members m ON m.id=a.member AND m.status='active'
     WHERE e.edition=NEW.edition AND e.released_at IS NOT NULL)))
BEGIN SELECT raise(ABORT,'invalid collectible update'); END;
CREATE TRIGGER collectible_claim_total AFTER UPDATE OF claimed_by ON collectible_copies
WHEN NEW.claimed_by IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM collectible_copies WHERE claimed_by=NEW.claimed_by AND edition=NEW.edition AND serial<>NEW.serial
)
BEGIN
  INSERT INTO collectible_progress(member,collected) VALUES(NEW.claimed_by,1)
  ON CONFLICT(member) DO UPDATE SET collected=collected+1;
END;
