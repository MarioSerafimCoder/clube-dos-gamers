-- Cartas são independentes de encontros; preservar exemplares, QRs e titulares.
DROP TRIGGER collectible_edition_update;
DROP TRIGGER collectible_copy_update;
ALTER TABLE collectible_editions DROP COLUMN meeting;
CREATE TRIGGER collectible_edition_update BEFORE UPDATE ON collectible_editions
WHEN NEW.edition IS NOT OLD.edition OR NEW.print_run IS NOT OLD.print_run
 OR (OLD.issued_at IS NOT NULL AND NEW.issued_at IS NOT OLD.issued_at)
 OR (OLD.released_at IS NOT NULL AND NEW.released_at IS NOT OLD.released_at)
 OR (OLD.issued_at IS NULL AND NEW.issued_at IS NOT NULL AND (
   NEW.released_at IS NOT NULL OR NEW.issued_at<=0 OR
   (SELECT count(*) FROM collectible_copies WHERE edition=OLD.edition)<>OLD.print_run))
BEGIN SELECT raise(ABORT,'immutable collectible edition or incomplete print run'); END;
CREATE TRIGGER collectible_copy_update BEFORE UPDATE ON collectible_copies
WHEN NEW.edition IS NOT OLD.edition OR NEW.serial IS NOT OLD.serial OR NEW.token IS NOT OLD.token
 OR OLD.claimed_by IS NOT NULL
 OR (NEW.reserved_by IS NOT NULL AND NOT EXISTS(SELECT 1 FROM members WHERE id=NEW.reserved_by AND status='active'))
 OR (NEW.claimed_by IS NOT NULL AND (
   (OLD.reserved_by IS NOT NULL AND OLD.reserved_by IS NOT NEW.claimed_by)
   OR NOT EXISTS(SELECT 1 FROM collectible_editions e
     JOIN members m ON m.id=NEW.claimed_by AND m.status='active'
     WHERE e.edition=NEW.edition AND e.released_at IS NOT NULL)))
BEGIN SELECT raise(ABORT,'invalid collectible update'); END;
