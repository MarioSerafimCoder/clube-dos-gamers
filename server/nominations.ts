import { z } from "zod";
import { id, note } from "../shared/contracts";
import { admin, body, fail, me, router, stmt, type C } from "./core";

export const nominations = router();
export const sameGame = (a: string, b: string) => `(
  ${a}.identity=${b}.identity OR ${a}.igdb_key=${b}.igdb_key OR (
    (${a}.igdb_key IS NULL OR ${b}.igdb_key IS NULL) AND
    ${a}.year=${b}.year AND ${a}.title_key<>'' AND (
      ${a}.title_key=${b}.title_key OR EXISTS(SELECT 1 FROM json_each(${a}.alt_keys) WHERE value=${b}.title_key)
      OR EXISTS(SELECT 1 FROM json_each(${b}.alt_keys) WHERE value=${a}.title_key)
    )
  )
)`;
export const previouslyChosen = (alias: string) => `EXISTS(
  SELECT 1 FROM cycles history JOIN draw_games chosen ON chosen.id=history.game
  WHERE ${sameGame(alias, "chosen")}
)`;
export const competingEntry = (alias: string, poll: string, except: string) => `EXISTS(
  SELECT 1 FROM monthly_entries n JOIN draw_games existing ON existing.id=n.game
  WHERE n.poll=${poll} AND n.id<>${except} AND ${sameGame(alias, "existing")}
)`;

export const eligibleEntries = `WITH eligible AS MATERIALIZED (
  SELECT n.id entry,n.game,g.identity,g.igdb_key,g.year,g.title_key,g.alt_keys FROM monthly_entries n
  JOIN members m ON m.id=n.member AND m.status='active'
  JOIN draw_games g ON g.id=n.game AND g.eligible=1
  WHERE n.poll=?1 AND NOT ${previouslyChosen("g")}
), candidates AS (
  SELECT e.game FROM eligible e WHERE NOT EXISTS (
    SELECT 1 FROM eligible prior WHERE prior.entry<e.entry AND ${sameGame("e","prior")}
  ) ORDER BY e.entry
)`;
const open = "p.opens<=unixepoch() AND p.closes>unixepoch() AND p.drawn_at IS NULL AND p.draw_state IS NULL AND p.winner IS NULL";
export const openMonthlyPoll = `SELECT p.id FROM polls p WHERE p.month IS NOT NULL AND ${open} ORDER BY p.month LIMIT 1`;
export const platformMessage = "Este jogo não pertence às plataformas autorizadas para o sorteio.";
const reviewMessage = "A compatibilidade deste jogo precisa ser confirmada pela administração.";
const chosenMessage = "Este jogo já fez parte de um ciclo do Clube dos Gamers.";
const duplicateMessage = "Este jogo já foi indicado por outro membro e está participando do próximo sorteio.";

async function rejected(c: C, poll: string, game: number, replace: number) {
  const state = await stmt(c, `SELECT ${open} open,g.eligible,${previouslyChosen("g")} chosen,
    (SELECT n.member FROM monthly_entries n JOIN draw_games existing ON existing.id=n.game
      WHERE n.poll=p.id AND n.id<>?3 AND ${sameGame("g","existing")} ORDER BY n.id LIMIT 1) owner
    FROM polls p CROSS JOIN draw_games g WHERE p.id=?1 AND g.id=?2`, poll, game, replace)
    .first<{ open: number; eligible: number; chosen: number; owner: string | null }>();
  if (!state) fail(404, "Jogo ou indicação ausente.");
  if (!state.open) fail(409, "As indicações deste ciclo estão encerradas.");
  if (state.chosen) fail(409, chosenMessage);
  if (state.owner) fail(409, state.owner === me(c) ? "Você já indicou este jogo para o próximo sorteio." : duplicateMessage);
  if (state.eligible !== 1) fail(409, state.eligible < 0 ? reviewMessage : platformMessage);
  fail(409, replace ? "A indicação não pode mais ser substituída." : "Você já utilizou suas três indicações neste ciclo.");
}

export async function saveMonthlyEntry(c: C, poll: string, game: number, reason: string, replace = 0) {
  const guard = `FROM polls p JOIN draw_games g ON g.id=?2 AND g.eligible=1
    WHERE p.id=?1 AND p.month IS NOT NULL AND ${open}
      AND EXISTS(SELECT 1 FROM members WHERE id=?3 AND status='active') AND NOT ${previouslyChosen("g")}
      AND NOT ${competingEntry("g","p.id","?5")}`;
  // The predicates and mutation execute in the same SQLite write statement.
  const written = await stmt(c, replace
    ? `UPDATE monthly_entries SET game=?2,reason=?4 WHERE id=?5 AND poll=?1 AND member=?3 AND EXISTS(SELECT 1 ${guard}) RETURNING id`
    : `INSERT INTO monthly_entries(poll,game,member,reason)
        SELECT p.id,g.id,?3,?4 ${guard}
        AND (SELECT count(*) FROM monthly_entries WHERE poll=p.id AND member=?3)<3
        ON CONFLICT(poll,game) DO NOTHING RETURNING id`,
    poll, game, me(c), reason, replace).first();
  if (!written) return rejected(c, poll, game, replace);
  return c.json(written);
}
export async function removeMonthlyEntry(c: C, poll: string, entry: string) {
  const written = await stmt(c, `DELETE FROM monthly_entries WHERE id=?1 AND poll=?2 AND member=?3
    AND EXISTS(SELECT 1 FROM polls p WHERE p.id=?2 AND ${open})
    AND EXISTS(SELECT 1 FROM members WHERE id=?3 AND status='active') RETURNING id`, entry, poll, me(c)).first();
  if (!written) fail(409, "A indicação não pode mais ser removida.");
  return c.json(written);
}

type DrawCandidate = { id: number; game: number; member: string };
export async function nominationStatus(c: C, game: { local?: number; external?: number; parent?: number; title?: string; year?: number; platformIds?: number[] }) {
  const row = await stmt(c, `WITH supplied AS (
    SELECT NULL id,NULL identity,coalesce(?3,?2) igdb_key,?5 year,
      lower(trim(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(?4,'-',' '),'–',' '),'—',' '),':',' '),'.',' '),'!',' '),'?',' '),'/',' '),'''',''),'’',''),'  ',' '),'  ',' '),'  ',' '),'  ',' '))) title_key,'[]' alt_keys,
      CASE WHEN EXISTS(SELECT 1 FROM json_each(?6) p JOIN draw_platforms a ON a.id=p.value) THEN 1
        WHEN EXISTS(SELECT 1 FROM json_each(?6) WHERE value=52) THEN -1 ELSE 0 END eligible
  ), candidate AS (
    SELECT id,identity,igdb_key,year,title_key,alt_keys,eligible FROM draw_games
    WHERE id=coalesce(?1,(SELECT game FROM game_sources WHERE provider='igdb' AND external_id=?2))
    UNION ALL SELECT * FROM supplied WHERE ?1 IS NULL AND NOT EXISTS(
      SELECT 1 FROM game_sources WHERE provider='igdb' AND external_id=?2)
  ), current AS (${openMonthlyPoll})
  SELECT g.eligible,${previouslyChosen("g")} chosen,(SELECT id FROM current) poll,
    (SELECT json_object('id',n.id,'game',n.game,'member',n.member) FROM monthly_entries n
      JOIN draw_games existing ON existing.id=n.game WHERE n.poll=(SELECT id FROM current)
      AND ${sameGame("g","existing")} ORDER BY n.id LIMIT 1) entry
  FROM candidate g`, game.local ?? null, game.external ?? null, game.parent ?? null, game.title ?? null,
    game.year ?? null, JSON.stringify(game.platformIds ?? [])).first<{ eligible: number; chosen: number; poll: number | null; entry: string | null }>();
  if (!row) return null;
  const entry: DrawCandidate | null = row.entry ? JSON.parse(row.entry) : null;
  const reason = row.chosen ? chosenMessage : entry && entry.member !== me(c) ? duplicateMessage :
    row.eligible !== 1 ? row.eligible < 0 ? reviewMessage : platformMessage :
      row.poll === null ? "As indicações estão encerradas." : null;
  return { eligible: row.eligible === 1 && !row.chosen, available: reason === null && !entry, reason, entry };
}

nominations.get("/admin/games/:id/draw-review", async (c) => {
  admin(c);
  return c.json(await stmt(c, "SELECT compatibility,equivalent,evidence FROM draw_game_reviews WHERE game=?",
    id.parse(Number(c.req.param("id")))).first());
});

nominations.put("/admin/games/:id/draw-review", async (c) => {
  admin(c);
  const game = id.parse(Number(c.req.param("id")));
  const input = await body(c, z.strictObject({
    compatibility: z.enum(["mame","portmaster","pico8","cps","blocked"]).nullable(),
    equivalent: id.nullable().default(null),
    evidence: note.trim().min(1),
  }));
  const [updated] = await c.env.DB.batch([
    stmt(c, `INSERT INTO draw_game_reviews(game,compatibility,equivalent,evidence)
      SELECT g.id,?2,?3,?4 FROM games g WHERE g.id=?1 AND (?3 IS NULL OR (
        ?3<>g.id AND EXISTS(SELECT 1 FROM games WHERE id=?3)
        AND NOT EXISTS(SELECT 1 FROM draw_game_reviews WHERE game=?3 AND equivalent IS NOT NULL)
        AND NOT EXISTS(SELECT 1 FROM draw_game_reviews WHERE equivalent=g.id)
      )) ON CONFLICT(game) DO UPDATE SET compatibility=excluded.compatibility,
        equivalent=excluded.equivalent,evidence=excluded.evidence RETURNING game`,
    game, input.compatibility, input.equivalent, input.evidence),
    stmt(c, `INSERT INTO club_admin_audit(actor,action,subject,detail)
      SELECT ?,'game.draw_review',?,? WHERE changes()=1`, me(c), String(game), JSON.stringify(input)),
  ]);
  if (!updated.results.length) fail(409, "Jogo ou vínculo equivalente indisponível.");
  return c.json(updated.results[0]);
});
