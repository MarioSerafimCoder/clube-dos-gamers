import { z } from "zod";
import { profile } from "../shared/contracts";
import { body, fail, me, router, stmt } from "./core";
import { reconcileBadges } from "./progression";

export const onboarding = router();
const answers = z.discriminatedUnion("step", [
  z.strictObject({ step: z.literal(1), nickname: profile.shape.nickname.optional() }),
  z.strictObject({ step: z.literal(3), favoriteConsole: profile.shape.favoriteConsole }),
  z.strictObject({ step: z.literal(4), genres: profile.shape.genres }),
  z.strictObject({ step: z.literal(5), games: profile.shape.games }),
  z.strictObject({ step: z.union([z.literal(0), z.literal(2), z.literal(6), z.literal(7), z.literal(8), z.literal(9)]) }),
]);

onboarding.post("/onboarding/start", async (c) => {
  await stmt(c, "INSERT INTO member_onboarding(member) VALUES(?) ON CONFLICT(member) DO NOTHING", me(c)).run();
  return c.json(await stmt(c, "SELECT step FROM member_onboarding WHERE member=?", me(c)).first());
});

onboarding.put("/onboarding", async (c) => {
  const answer = await body(c, answers);
  const step = answer.step;
  const current = await stmt(c, "SELECT step FROM member_onboarding WHERE member=?", me(c)).first<number>("step");
  if (current === null || step > current) fail(409, "Conclua primeiro a etapa anterior");

  const operations: D1PreparedStatement[] = [];
  if (step === 1 && answer.nickname) {
    operations.push(stmt(c, "UPDATE members SET nickname=? WHERE id=?", answer.nickname, me(c)));
  }
  if (step === 3 || step === 4 || step === 5) {
    const value = step === 3 ? answer.favoriteConsole : step === 4 ? answer.genres : answer.games;
    const key = step === 3 ? "favoriteConsole" : step === 4 ? "genres" : "games";
    if (value !== undefined) {
      operations.push(stmt(c, "UPDATE members SET profile=json_set(profile,?,json(?)) WHERE id=?",
        "$." + key, JSON.stringify(value), me(c)));
    }
  }
  operations.push(stmt(c, "UPDATE member_onboarding SET step=max(step,?) WHERE member=?", step + 1, me(c)));
  await c.env.DB.batch(operations);
  if (step === 9) await reconcileBadges(c);
  return c.json({ step: Math.max(current, step + 1) });
});
