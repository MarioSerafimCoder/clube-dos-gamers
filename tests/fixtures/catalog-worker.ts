// Isolated test entry point. Never referenced by production configuration.
import { catalog } from "../../server/catalog";
import { router } from "../../server/core";
import { youtubeVideos } from "../../server/catalog-youtube";
const app = router();
app.onError((error, c) => c.json({ error: error.message }, "status" in error ? error.status as 503 : 503));
app.post("/youtube", async c => {
  const input = await c.req.json();
  return c.json(await youtubeVideos(c, input.game, input.primary ?? []));
});
app.route("/", catalog);
export default app;
