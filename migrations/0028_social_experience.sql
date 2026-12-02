-- Retain the cycle ID and all references attached to it.
UPDATE cycles
SET month='2026-12'
WHERE month='2026-11'
  AND EXISTS (
    SELECT 1 FROM games g WHERE g.id=cycles.game
      AND g.title='Chrono Trigger' AND g.platform='Super Nintendo' AND g.year=1995
  )
  AND NOT EXISTS (SELECT 1 FROM cycles WHERE month='2026-12');

CREATE INDEX IF NOT EXISTS polls_pending_draw ON polls(month)
WHERE month IS NOT NULL AND drawn_at IS NULL AND winner IS NULL AND draw_state IS NULL;
