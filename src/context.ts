import { createContext, useContext } from "react";
import type { Member } from "../shared/contracts";
import type { Game, Person } from "./api";
export interface ClubContext {
  member: Member;
  people: Person[];
  games: Game[];
  version: number;
  refresh: () => void;
  notify: (message: string) => void;
  compose: (
    meeting?: number,
    externalGame?: { provider: "igdb"; id: number; title: string },
  ) => void;
}
export const Club = createContext<ClubContext | null>(null);
export function useClub() {
  return useContext(Club)!;
}
