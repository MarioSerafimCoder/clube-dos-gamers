import { z } from "zod";
import { profile } from "../shared/contracts";
import { body, fail, me, router, stmt } from "./core";
import { drainProgression } from "./progression-queue";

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
  const input = await body(c, z.union([answers,
    z.strictObject({ block: z.literal("identity"), nickname: profile.shape.nickname.optional() }),
    z.strictObject({ block: z.literal("preferences"), favoriteConsole: profile.shape.favoriteConsole, genres: profile.shape.genres, games: profile.shape.games }),
    z.strictObject({ block: z.literal("month") }),
  ]));
  const entries = "step" in input ? [input] : input.block === "identity" ? [{ step: 1 as const, nickname: input.nickname }]
    : input.block === "preferences" ? [{ step: 3 as const, favoriteConsole: input.favoriteConsole }, { step: 4 as const, genres: input.genres }, { step: 5 as const, games: input.games }]
    : [];
  const first = "step" in input ? input.step : input.block === "identity" ? 0 : input.block === "preferences" ? 3 : 6;
  const next = "step" in input ? first + 1 : first === 0 ? 3 : first === 3 ? 6 : 10;
  const current = await stmt(c, "SELECT step FROM member_onboarding WHERE member=?", me(c)).first<number>("step");
  if (current === null || first > current) fail(409, "Conclua primeiro a etapa anterior");

  const operations: D1PreparedStatement[] = [];
  for (const answer of entries) {
    const step = answer.step;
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
  }
  operations.push(stmt(c, "UPDATE member_onboarding SET step=max(step,?) WHERE member=?", next, me(c)));
  await c.env.DB.batch(operations);
  if (next === 10) await drainProgression(c);
  return c.json({ step: Math.max(current, next) });
});
