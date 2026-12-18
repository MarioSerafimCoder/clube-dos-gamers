import { Icon } from "./ui";
import { useEffect, useState, type SyntheticEvent } from "react";
import { reactionInfo, type ReactionKind } from "../shared/reaction-values";

export function ReactionPicker({
  selected, counts, members = [], disabled, onSelect, loadMembers,
}: {
  selected: ReactionKind | null;
  counts: Record<string, number>;
  members?: { kind: string; name: string }[];
  disabled?: boolean;
  onSelect: (kind: ReactionKind | null) => Promise<boolean>;
  loadMembers?: () => Promise<{ kind: string; name: string }[]>;
}) {
  const [pending, setPending] = useState<ReactionKind | null | undefined>();
  const [confirmed, setConfirmed] = useState(selected);
  useEffect(() => setConfirmed(selected), [selected]);
  const current = pending === undefined ? confirmed : pending;
  const [loadedMembers, setLoadedMembers] = useState(members), [loading, setLoading] = useState(false), [loaded, setLoaded] = useState(!loadMembers || members.length > 0);
  const active = (Object.entries(counts) as [ReactionKind, number][]).filter(([, count]) => count > 0);
  const names = active.flatMap(([kind]) => loadedMembers.filter((person) => person.kind === kind).map((person) => person.name));
  const reactionIcons = { nostalgia: "game", masterpiece: "star", respect: "trophy", challenge: "flag" } as const;
  const glyph = (kind: ReactionKind) => <Icon className={"reaction-glyph reaction-glyph-" + kind} name={reactionIcons[kind]} />;
  const toggle = (event: SyntheticEvent<HTMLDetailsElement>) => {
    if (!event.currentTarget.open || loaded || loading || !loadMembers) return;
    setLoading(true);
    void loadMembers().then((result) => { setLoadedMembers(result); setLoaded(true); }).catch(() => {})
      .finally(() => setLoading(false));
  };
  return <details aria-busy={pending !== undefined} className="reaction-picker" onToggle={toggle}>
    <summary className={current ? "text-button selected" : "text-button"} aria-label="Escolher reação" title={loading ? "Carregando reações" : names.join(", ") || "Adicionar reação"}>
      {current ? <>{glyph(current)} {reactionInfo[current].label}</> : "Reagir"}{active.length > 0 && <small>{active.reduce((sum, [, value]) => sum + value, 0)}</small>}
    </summary>
    <div className="reaction-options" role="group" aria-label="Reações">
      {(Object.keys(reactionInfo) as ReactionKind[]).map((kind) => <button type="button" key={kind} disabled={disabled || pending !== undefined} aria-pressed={current === kind} title={reactionInfo[kind].label} onClick={(click) => {
        const next = current === kind ? null : kind;
        setPending(next);
        void onSelect(next).then(ok => { if (ok) setConfirmed(next); }).finally(() => setPending(undefined));
        const details = click.currentTarget.closest("details"); if (details) details.open = false;
      }}>{glyph(kind)}{reactionInfo[kind].label}<small>{counts[kind] ?? 0}</small></button>)}
    </div>
  </details>;
}
