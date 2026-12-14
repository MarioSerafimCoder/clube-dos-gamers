import { useEffect, useState, type SyntheticEvent } from "react";
import { reactionInfo, type ReactionKind } from "../shared/social";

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
  const glyph = (kind: ReactionKind) => <svg className={"reaction-glyph reaction-glyph-" + kind} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
    {kind === "nostalgia" ? <><path d="M3 4h10v2h2v6h-4l-2-2H7l-2 2H1V6h2z" /><path d="M4 6h1v3H4zm-1 1h3v1H3zm7-1h1v1h-1zm2 2h1v1h-1z" /></>
      : kind === "masterpiece" ? <path d="M7 1h2v3h2v2h3v2h-2v2h-1v3H9v2H7v-2H5v-3H4V8H2V6h3V4h2z" />
        : kind === "respect" ? <><path d="M4 2h8v2h2v4h-2v2h-3v2h3v2h2v2H2v-2h2v-2h3v-2H4V8H2V4h2z" /><path d="M1 4h2v4H1zm12 0h2v4h-2z" /></>
          : <><path d="M3 2h3v2h2v2h2V4h2V2h3v3h-2v2h-2v2h2v2h2v3h-3v-2h-2v-2H8v2H6v2H3v-3h2v-2h2V7H5V5H3z" /><path d="M4 4h2v2H4zm6 6h2v2h-2z" /></>
    }
  </svg>;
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
