import { appearanceSchema, defaultAppearance } from "../shared/appearance";
import { body, me, router, stmt } from "./core";

export const appearance = router();
appearance.get("/appearance", async (c) => {
  const data = await stmt(c, "SELECT data FROM appearance_preferences WHERE member=?", me(c)).first<string>("data");
  const settings = data ? appearanceSchema.safeParse(JSON.parse(data)) : undefined;
  return c.json(settings?.data ?? defaultAppearance);
});
appearance.put("/appearance", async (c) => {
  const value = await body(c, appearanceSchema);
  await stmt(c, `INSERT INTO appearance_preferences(member,data) VALUES(?,?)
    ON CONFLICT(member) DO UPDATE SET data=excluded.data WHERE data<>excluded.data`, me(c), JSON.stringify(value)).run();
  return c.json(value);
});
