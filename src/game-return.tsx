import type { ReactNode } from "react";
import { privateMember } from "./private-session";

type GameEntry = { from: string; to: string; member: string };

export function GameReturn({ className = "back", fallback = "Todos os jogos", children }: {
  className?: string; fallback?: string; children?: ReactNode;
}) {
  const entry = history.state?.clubGameEntry as GameEntry | undefined;
  const contextual = !!entry && entry.member === privateMember() &&
    entry.to === location.hash.slice(1) && /^\/(?!\/)/.test(entry.from);
  const from = contextual ? entry.from : "/jogos";
  const label = contextual
    ? from.split("?")[0] === "/" ? "Voltar ao início"
      : from.startsWith("/perfil/") ? "Voltar ao perfil"
        : from.startsWith("/jogos") ? "Voltar aos jogos" : "Voltar"
    : fallback;
  return <a className={className} href={"#" + from} aria-label={label} data-game-return onClick={event => {
    if (contextual && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      history.back();
    }
  }}>{children ?? "← " + label}</a>;
}
