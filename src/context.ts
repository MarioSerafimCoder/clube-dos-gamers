import { createContext, useContext } from "react";
import type { Member } from "../shared/contracts";
import type { Game, Person } from "./api";
import type { FeedbackCue } from "./feedback";
import type { Appearance } from "../shared/appearance";
export type SharedGame = { provider: "club" | "igdb"; id: number; title: string };
export interface ClubContext {
  member: Member;
  people: Person[];
  peopleById: ReadonlyMap<string, Person>;
  games: Game[];
  gameOptions: ReturnType<typeof import("./game-options").useGameOptions>;
  version: number;
  refresh: () => void;
  notify: (message: string, cue?: FeedbackCue, achievement?: string) => void;
  playFeedback: (cue: FeedbackCue) => void;
  updateAppearance: (next: Appearance) => void;
  compose: (
    meeting?: number,
    game?: SharedGame,
  ) => void;
}
export const Club = createContext<ClubContext | null>(null);
export function useClub() {
  return useContext(Club)!;
}

// Session consumers do not subscribe to directory/game-list updates.
export const Session = createContext<Pick<ClubContext, "member" | "notify" | "playFeedback"> | null>(null);
export function useSession() {
  return useContext(Session)!;
}
