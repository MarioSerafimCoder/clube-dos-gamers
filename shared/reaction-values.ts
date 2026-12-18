export const reactionKinds = ["nostalgia", "masterpiece", "respect", "challenge"] as const;
export type ReactionKind = typeof reactionKinds[number];
export const reactionInfo: Record<ReactionKind, { label: string }> = {
  nostalgia: { label: "Nostalgia" },
  masterpiece: { label: "Obra-prima" },
  respect: { label: "Respeito" },
  challenge: { label: "Desafio aceito" },
};
