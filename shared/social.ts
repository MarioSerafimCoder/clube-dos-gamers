import { z } from "zod";

export const activityKinds = [
  "catalog.playing", "catalog.finished", "cycle.played", "cycle.finished",
  "achievement", "mission", "challenge", "level", "list", "meeting",
] as const;
export const socialActivityPreference = z.strictObject({
  kind: z.enum(activityKinds),
  enabled: z.boolean(),
});
export const reactionKinds = ["nostalgia", "masterpiece", "respect", "challenge"] as const;
export const reactionKind = z.enum(reactionKinds);
export type ReactionKind = z.infer<typeof reactionKind>;
export const reactionInfo: Record<ReactionKind, { label: string }> = {
  nostalgia: { label: "Nostalgia" },
  masterpiece: { label: "Obra-prima" },
  respect: { label: "Respeito" },
  challenge: { label: "Desafio aceito" },
};
