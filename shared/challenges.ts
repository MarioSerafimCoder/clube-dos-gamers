import { z } from "zod";
import { id } from "./contracts";

export const challengeKinds = {
  finish: "Finalizar um jogo", try: "Experimentar um jogo", score: "Superar uma pontuação",
  stage: "Completar uma fase", schedule: "Jogar por um período", console: "Jogos de um console",
} as const;
export const challengeKind = z.enum(Object.keys(challengeKinds) as (keyof typeof challengeKinds)[]);
export const challengeInput = z.strictObject({
  game: id.nullable(), title: z.string().trim().min(1).max(100), kind: challengeKind,
  objective: z.string().trim().min(1).max(400), rules: z.string().trim().max(1200),
  starts: id, ends: id,
  invites: z.array(z.string().min(1).max(80)).max(5).refine((users) => new Set(users).size === users.length),
});
export const challengeXp = 20;
export type Challenge = Omit<z.infer<typeof challengeInput>, "invites"> & {
  id: number; owner: string; gameTitle: string | null; cancelled: number;
  status: "scheduled" | "active" | "expired" | "completed" | "cancelled";
  participation: "invited" | "accepted" | "declined";
};
export type ChallengeParticipant = {
  member: string; status: Challenge["participation"]; progress: number | null; summary: string | null;
  evidence: number | null; confirmedBy: string | null;
};
