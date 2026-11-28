import { z } from "zod";
import { id } from "../shared/contracts";
import { challengeInput, type Challenge, type ChallengeParticipant } from "../shared/challenges";
import { weekStart } from "../shared/missions";
import { before, body, fail, me, router, stmt, type C } from "./core";

export const challenges = router();
const selector = `SELECT c.id,c.owner,c.game,c.title,c.kind,c.objective,c.rules,c.starts,c.ends,c.cancelled,
  g.title gameTitle,p.status participation,
  CASE WHEN c.cancelled THEN 'cancelled'
    WHEN EXISTS(SELECT 1 FROM challenge_reports r WHERE r.challenge=c.id AND r.progress=100
      AND (r.confirmed_by IS NOT NULL OR NOT EXISTS(
        SELECT 1 FROM challenge_participants q WHERE q.challenge=c.id AND q.member<>c.owner
      ))) AND NOT EXISTS(SELECT 1 FROM challenge_participants active
        WHERE active.challenge=c.id AND active.status='accepted' AND NOT EXISTS(
          SELECT 1 FROM challenge_reports r WHERE r.challenge=c.id AND r.member=active.member AND r.progress=100
          AND (r.confirmed_by IS NOT NULL OR active.member=c.owner AND NOT EXISTS(
            SELECT 1 FROM challenge_participants q WHERE q.challenge=c.id AND q.member<>c.owner
          ))
        )) THEN 'completed'
    WHEN c.ends<=unixepoch() THEN 'expired'
    WHEN c.starts>unixepoch() THEN 'scheduled' ELSE 'active' END status
  FROM challenges c JOIN challenge_participants p ON p.challenge=c.id
  LEFT JOIN games g ON g.id=c.game`;
const active = "c.cancelled=0 AND c.starts<=unixepoch() AND c.ends>unixepoch()";
const membership = "EXISTS(SELECT 1 FROM challenge_participants WHERE challenge=c.id AND member=? AND status='accepted')";
const referenced = (c: C) => id.parse(Number(c.req.param("id")));

challenges.get("/challenges", async (c) => {
  const { results } = await stmt(c, selector + " WHERE p.member=? AND c.id<? ORDER BY c.id DESC LIMIT 30", me(c), before(c)).all<Challenge>();
  return c.json(results);
});

challenges.get("/challenges/:id", async (c) => {
  const key = referenced(c);
  const challenge = await stmt(c, selector + " WHERE p.member=? AND c.id=?", me(c), key).first<Challenge>();
  if (!challenge) fail(404, "Desafio indisponível");
  const participants = challenge.participation === "accepted"
    ? (await stmt(c, `SELECT p.member,p.status,r.progress,r.summary,r.confirmed_by confirmedBy,
      (SELECT id FROM journal_sessions j WHERE j.id=r.evidence AND j.shared=1 AND j.owner=p.member) evidence
      FROM challenge_participants p LEFT JOIN challenge_reports r USING(challenge,member)
      WHERE p.challenge=? ORDER BY p.member`, key).all<ChallengeParticipant>()).results
    : [];
  return c.json({ ...challenge, participants });
});

challenges.post("/challenges", async (c) => {
  const input = await body(c, challengeInput);
  const owner = me(c);
  const now = Math.floor(Date.now() / 1000);
  if (input.starts < now - 600 || input.starts > now + 90 * 86400 || input.ends <= now ||
      input.ends <= input.starts || input.ends - input.starts > 90 * 86400)
    fail(400, "Escolha um prazo válido de até 90 dias");
  if (input.invites.includes(owner)) fail(400, "Você já participa do próprio desafio");
  if (["finish", "try", "score", "stage"].includes(input.kind) && input.game === null)
    fail(400, "Escolha o jogo do desafio");
  const operation = crypto.randomUUID();
  const [result] = await c.env.DB.batch([
    stmt(c, `INSERT INTO challenges(owner,game,kind,title,objective,rules,starts,ends,operation)
      SELECT ?,?,?,?,?,?,?,?,?
      WHERE (SELECT count(*) FROM challenges WHERE owner=? AND created>=unixepoch()-604800)<8
      AND (SELECT count(*) FROM members WHERE status='active' AND id IN (SELECT value FROM json_each(?)))=? RETURNING id`,
      owner, input.game, input.kind, input.title, input.objective, input.rules, input.starts, input.ends, operation,
      owner, JSON.stringify(input.invites), input.invites.length),
    stmt(c, `INSERT INTO challenge_participants(challenge,member,status)
      SELECT c.id,v.value,CASE WHEN v.value=c.owner THEN 'accepted' ELSE 'invited' END
      FROM challenges c,json_each(?) v WHERE c.operation=?`, JSON.stringify([owner, ...input.invites]), operation),
    stmt(c, `INSERT INTO notices(member,kind,ref,message)
      SELECT p.member,'challenge',c.id,'Você recebeu um convite para um desafio.'
      FROM challenges c JOIN challenge_participants p ON p.challenge=c.id
      WHERE c.operation=? AND p.status='invited'`, operation),
  ]);
  if (!result.results.length) fail(409, "Confira os convidados e o limite de oito desafios em sete dias");
  return c.json(result.results[0], 201);
});

challenges.put("/challenges/:id/invite", async (c) => {
  const { accept } = await body(c, z.strictObject({ accept: z.boolean() }));
  const result = await stmt(c, `UPDATE challenge_participants SET status=? WHERE challenge=? AND member=?
    AND status='invited' AND EXISTS(SELECT 1 FROM challenges c WHERE c.id=challenge AND c.cancelled=0 AND c.ends>unixepoch())
    RETURNING status`, accept ? "accepted" : "declined", referenced(c), me(c)).first();
  if (!result) fail(409, "Convite indisponível");
  return c.json(result);
});

challenges.put("/challenges/:id/report", async (c) => {
  const input = await body(c, z.strictObject({
    progress: z.number().int().min(0).max(100), summary: z.string().trim().max(1200), evidence: id.nullable(),
  }));
  const result = await stmt(c, `INSERT INTO challenge_reports(challenge,member,progress,summary,evidence)
    SELECT c.id,?,?,?,? FROM challenges c WHERE c.id=? AND ${active} AND ${membership}
      AND (? IS NULL OR EXISTS(SELECT 1 FROM journal_sessions j WHERE j.id=? AND j.owner=? AND j.shared=1))
    ON CONFLICT(challenge,member) DO UPDATE SET progress=excluded.progress,summary=excluded.summary,
      evidence=excluded.evidence,updated=unixepoch() WHERE challenge_reports.confirmed_by IS NULL
    RETURNING progress`,
    me(c), input.progress, input.summary, input.evidence, referenced(c), me(c), input.evidence, input.evidence, me(c)).first();
  if (!result) fail(409, "O desafio ou a evidência está indisponível");
  return c.json(result);
});

challenges.put("/challenges/:id/confirm", async (c) => {
  const { member } = await body(c, z.strictObject({ member: z.string().min(1).max(80) }));
  if (member === me(c)) fail(400, "Outro integrante precisa confirmar o resultado");
  const key = referenced(c);
  const actor = me(c);
  const week = weekStart(Math.floor(Date.now() / 1000));
  const [result] = await c.env.DB.batch([
    stmt(c, `UPDATE challenge_reports SET confirmed_by=?
      WHERE challenge=? AND member=? AND progress=100 AND confirmed_by IS NULL
      AND EXISTS(SELECT 1 FROM challenges c WHERE c.id=challenge AND ${active} AND ${membership})
      RETURNING challenge`, actor, key, member, actor),
    stmt(c, `INSERT INTO challenge_rewards(member,week,challenge)
      SELECT member,?,challenge FROM challenge_reports WHERE challenge=? AND member=? AND changes()=1
      ON CONFLICT DO NOTHING`, week, key, member),
  ]);
  if (!result.results.length) fail(409, "Resultado indisponível para confirmar");
  return c.json({ confirmed: true });
});

challenges.put("/challenges/:id/cancel", async (c) => {
  const result = await stmt(c, `UPDATE challenges SET cancelled=1 WHERE id=? AND owner=? AND cancelled=0 AND ends>unixepoch()
    AND NOT EXISTS(SELECT 1 FROM challenge_reports WHERE challenge=challenges.id AND confirmed_by IS NOT NULL)
    RETURNING id`, referenced(c), me(c)).first();
  if (!result) fail(409, "O desafio não pode ser cancelado");
  return c.json(result);
});
