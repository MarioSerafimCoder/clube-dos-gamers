import { z } from "zod";
import { id, personalGameStatus } from "./contracts";

export const journalStatuses = [...personalGameStatus.options, "replaying"] as const;
export type JournalStatus = (typeof journalStatuses)[number];
export const journalStatusNames: Record<JournalStatus, string> = {
  want: "Quero jogar", playing: "Jogando", played: "Experimentei", finished: "Zerado",
  paused: "Em pausa", abandoned: "Abandonado", replaying: "Jogando novamente",
};
const text = z.string().trim().max(120);
export const journalFields = z.strictObject({
  game: id.nullable(),
  externalId: id.nullable(),
  title: text.min(1),
  platform: text,
  genre: text,
  started: id,
  duration: z.number().int().min(1).max(86400).nullable(),
  progress: z.number().int().min(0).max(100).nullable(),
  objective: text,
  experience: z.string().trim().max(3000),
  remarks: z.string().trim().max(3000),
  rating: z.number().int().min(1).max(5).nullable(),
  status: z.enum(journalStatuses),
  shared: z.boolean(),
  images: z.array(id).max(4).refine((ids) => new Set(ids).size === ids.length),
});
export type JournalInput = z.infer<typeof journalFields>;
export type JournalEntry = JournalInput & { id: number; owner: string; revision: number };
export type JournalStats = {
  seconds: number;
  played: number;
  finished: number;
  sessions: number;
  days: number;
  platforms: { label: string; seconds: number }[];
  genres: { label: string; seconds: number }[];
};
