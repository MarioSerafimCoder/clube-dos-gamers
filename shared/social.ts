import { z } from "zod";

export const activityKinds = [
  "catalog.playing", "catalog.finished", "cycle.played", "cycle.finished",
  "achievement", "level", "list", "meeting",
] as const;
export const socialActivityPreference = z.strictObject({
  kind: z.enum(activityKinds),
  enabled: z.boolean(),
});
import { reactionKinds } from "./reaction-values.ts";
export * from "./reaction-values.ts";
export const reactionKind = z.enum(reactionKinds);
