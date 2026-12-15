import { z } from "zod";
import {
  appearancePatchSchema,
  appearanceSchema,
  legacyDefaultAppearance,
  storedAppearanceSchema,
} from "../shared/appearance";
import { body, fail, me, router, stmt } from "./core";

export const appearance = router();
export function readAppearance(raw?: string | null) {
  if (!raw) return legacyDefaultAppearance;
  try {
    const stored = storedAppearanceSchema.safeParse(JSON.parse(raw));
    if (!stored.success) return legacyDefaultAppearance;
    return appearanceSchema.parse({
      ...legacyDefaultAppearance,
      ...stored.data,
      consoleTheme: Object.hasOwn(stored.data, "consoleTheme") ? stored.data.consoleTheme : null,
      mode: stored.data.mode ?? "dark",
    });
  } catch { return legacyDefaultAppearance; }
}
appearance.get("/appearance", async (c) => {
  const data = await stmt(c, "SELECT data FROM appearance_preferences WHERE member=?", me(c)).first<string>("data");
  return c.json(readAppearance(data));
});
appearance.put("/appearance", async (c) => {
  const { expected, ...input } = await body(c, appearancePatchSchema.extend({ expected: appearancePatchSchema.optional() }));
  if (!Object.keys(input).length) fail(400, "Informe uma preferência");
  const defaults = JSON.stringify(legacyDefaultAppearance);
  const args = Object.entries(input).flatMap(([key, value]) => ["$." + key, JSON.stringify(value)]);
  const conditions = Object.entries(expected ?? {});
  const matches = conditions.map(() => "coalesce(json_extract(data,?),json_extract(?,?)) IS json_extract(?, '$')").join(" AND ") || "1";
  const mutation = Object.keys(input).map(() => "?,json(?)").join(",");
  const [write, latest] = await c.env.DB.batch([
    stmt(c, `INSERT INTO appearance_preferences(member,data) VALUES(?,json_set(?,${mutation}))
      ON CONFLICT(member) DO UPDATE SET data=json_set(appearance_preferences.data,${mutation})
      WHERE ${matches} RETURNING data`, me(c), defaults, ...args, ...args,
      ...conditions.flatMap(([key, value]) => ["$." + key, defaults, "$." + key, JSON.stringify(value)])),
    stmt(c, "SELECT data FROM appearance_preferences WHERE member=?", me(c)),
  ]);
  if (!write.results.length && expected) fail(409, "A aparência mudou em outro dispositivo");
  return c.json(readAppearance((latest.results[0] as { data?: string } | undefined)?.data));
});
