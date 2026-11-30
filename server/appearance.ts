import {
  appearanceInputSchema,
  appearanceSchema,
  legacyDefaultAppearance,
  storedAppearanceSchema,
} from "../shared/appearance";
import { body, me, router, stmt } from "./core";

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
  const input = await body(c, appearanceInputSchema);
  const current = readAppearance(await stmt(c, "SELECT data FROM appearance_preferences WHERE member=?", me(c)).first<string>("data"));
  const value = appearanceSchema.parse({
    ...current,
    ...input,
    consoleTheme: Object.hasOwn(input, "consoleTheme") ? input.consoleTheme : current.consoleTheme,
    mode: input.mode ?? current.mode,
  });
  await stmt(c, `INSERT INTO appearance_preferences(member,data) VALUES(?,?)
    ON CONFLICT(member) DO UPDATE SET data=excluded.data WHERE data<>excluded.data`, me(c), JSON.stringify(value)).run();
  return c.json(value);
});
