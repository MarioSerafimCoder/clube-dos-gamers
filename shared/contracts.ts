import { z } from "zod";
import type { Feature } from "./features";
import type { Appearance } from "./appearance";
export const short = z.string().trim().min(1).max(120);
export const note = z.string().trim().max(3000);
export const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
export const url = z.url({ protocol: /^https?$/ }).max(1500);
export const game = z.object({
  title: short,
  platform: short,
  genre: short,
  year: z.number().int().min(1950).max(2100),
  details: z.object({
    synopsis: note,
    developer: short,
    trivia: note,
    legal: note,
    cover: url.optional(),
  }),
});
export const post = z
  .object({
    body: note,
    link: url.nullish(),
    game: id.nullish(),
    externalGame: z.object({ provider: z.literal("igdb"), id }).optional(),
    meeting: id.nullish(),
    spoiler: z.boolean().default(false),
    images: z.array(id).max(4).default([]),
    mentions: z.array(z.string().max(80)).max(10).default([]),
  })
  .refine((v) => v.body || v.link || v.images.length, {
    message: "Publicação vazia",
  })
  .refine((v) => !(v.game && v.externalGame), {
    message: "Escolha um catálogo de jogo",
  });
export const meeting = z.object({
  title: short,
  starts: id,
  location: short,
  address: short,
  maps: url
    .refine((v) =>
      ["maps.google.com", "www.google.com", "maps.app.goo.gl"].includes(
        new URL(v).hostname,
      ),
    )
    .nullish(),
  description: note,
  slots: z.array(id).max(12).default([]),
});
export const profile = z.object({
  nickname: z.string().regex(/^[\w-]{2,32}$/),
  name: short,
  bio: note,
  birthday: z.iso.date().optional(),
  favoriteGame: short.optional(),
  favoriteConsole: short.optional(),
  firstConsole: short.optional(),
  genres: z.array(short).max(10).optional(),
  games: z.array(short).max(20).optional(),
  avatar: id.optional(),
  cover: id.optional(),
});
export const progressStatus = z.enum([
  "new",
  "playing",
  "tried",
  "finished",
  "skip",
]);
export const personalGameStatus = z.enum([
  "want",
  "playing",
  "played",
  "finished",
  "paused",
  "abandoned",
]);
export const attendanceStatus = z.enum(["yes", "maybe", "no"]);
export type GameInput = z.input<typeof game>;
export type PostInput = z.input<typeof post>;
export type MeetingInput = z.input<typeof meeting>;
export type ProfileInput = z.input<typeof profile>;
export interface Member {
  id: string;
  role: "admin" | "member";
  status: "active" | "pending" | "blocked";
  name?: string;
  nickname?: string | null;
  profile?: string;
  avatar?: number | null;
  cover?: number | null;
  character?: string | null;
  onboardingStep?: number | null;
  disabled?: Feature[];
  appearance?: Appearance;
}
export interface FeedPost {
  id: number;
  author: string;
  authorName?: string;
  authorNickname?: string | null;
  authorAvatar?: number | null;
  authorCharacter?: string | null;
  body: string;
  link: string | null;
  spoiler: 0 | 1;
  pinned: 0 | 1;
  created: number;
  game: number | null;
  gameProvider?: "igdb" | null;
  externalGameId?: number | null;
  activityKind?: string | null;
  activityRef?: string | null;
  activityTitle?: string | null;
  gameTitle?: string | null;
  reviewScore?: number | null;
  isReview?: boolean;
  meeting: number | null;
  images: number[];
  mentions: string[];
  mentionDetails?: { id: string; name: string }[];
  likes: number;
  likedByMe: boolean;
  comments: number;
  savedByMe?: boolean;
  myReaction?: "nostalgia" | "masterpiece" | "respect" | "challenge" | null;
  reactionCounts?: Record<string, number>;
  reactionMembers?: { kind: string; name: string; member: string }[];
}
