import { useRef, useState } from "react";
import type { CatalogGame } from "./api";
import { useClub } from "./context";

type Personal = CatalogGame["personal"];
type Action = "favorite" | "library" | "rating";
type Change = { patch: Partial<Personal>; pending: boolean };
type Changes = Partial<Record<Action, Change>>;

// Wishlist and progress share the legacy "want" status. Other mutations
// can finish in either order without undoing a sibling's optimistic value.
export function useGameFeedback(id: number, personal?: Personal) {
  const { playFeedback } = useClub();
  const [error, setError] = useState("");
  const [changes, setChanges] = useState<Changes>({});
  const [previous, setPrevious] = useState({ id, personal });
  const locks = useRef(new Set<Action>());
  if (previous.id !== id || previous.personal !== personal) {
    setPrevious({ id, personal });
    setChanges(previous.id !== id ? {} : Object.fromEntries(
      Object.entries(changes).filter(([, change]) => change?.pending)));
  }
  const state = personal && { ...personal, ...changes.favorite?.patch, ...changes.library?.patch, ...changes.rating?.patch };
  const busy = (action: Action) => !!changes[action]?.pending;
  async function run(action: Action, patch: Partial<Personal>, save: () => Promise<unknown>) {
    if (!personal || locks.current.has(action)) return;
    locks.current.add(action);
    const previousChange = changes[action];
    setChanges(all => ({ ...all, [action]: { patch, pending: true } }));
    setError("");
    try {
      await save();
      setChanges(all => ({ ...all, [action]: { patch, pending: false } }));
      playFeedback("select");
    } catch (failure) {
      setChanges(all => ({ ...all, [action]: previousChange }));
      setError((failure as Error).message);
      playFeedback("error");
    } finally {
      locks.current.delete(action);
    }
  }
  return { state, error, busy, run };
}
