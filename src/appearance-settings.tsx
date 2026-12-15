import { useEffect, useState } from "react";
import type { Appearance } from "../shared/appearance";
import { api, invalidateQueries } from "./api";
import { appearanceChange } from "./appearance-client";
import { feedback, prepareFeedback } from "./feedback";
import { ErrorBox } from "./ui";
import { useClub } from "./context";
import { ThemeEntry } from "./theme-entry";

export default function AppearanceSettings({ appearance, update }: {
  appearance: Appearance; update: (next: Appearance) => void;
}) {
  const [draft, setDraft] = useState(appearance);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { member, notify } = useClub();
  useEffect(() => { setDraft(appearance); }, [appearance]);

  async function save() {
    setBusy(true); setError("");
    try {
      const { patch, expected } = appearanceChange(appearance, draft);
      if (!Object.keys(patch).length) return;
      const next = await api<Appearance>("/appearance", "PUT", { ...patch, expected });
      update(next);
      notify("Aparência salva");
      invalidateQueries("/appearance");
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }

  return <section className="card">
    <h2>Aparência e acessibilidade</h2>
    <ErrorBox error={error} />
    <ThemeEntry appearance={appearance} memberId={member.id} />
    <label className="check"><input type="checkbox" checked={draft.reducedMotion}
      onChange={(event) => setDraft({ ...draft, reducedMotion: event.currentTarget.checked })} /> Reduzir movimento</label>
    <label className="check"><input type="checkbox" checked={draft.sound}
      onChange={(event) => setDraft({ ...draft, sound: event.currentTarget.checked })} /> Sons nas interações importantes</label>
    {draft.sound && <>
      <label>Volume<input type="range" min={0} max={100} value={draft.volume}
        onChange={(event) => setDraft({ ...draft, volume: Number(event.currentTarget.value) })} /></label>
      <button className="secondary" type="button" onClick={() => {
        prepareFeedback(draft);
        setTimeout(() => feedback("celebrate", draft), 60);
      }}>Ouvir amostra</button>
    </>}
    {typeof navigator.vibrate === "function" && <label className="check"><input type="checkbox" checked={draft.haptic}
      onChange={(event) => setDraft({ ...draft, haptic: event.currentTarget.checked })} /> Vibração nas interações importantes</label>}
    <div className="row journal-actions">
      <button type="button" className="primary" disabled={busy} onClick={() => void save()}>Salvar aparência</button>
      <button type="button" className="text-button" disabled={busy} onClick={() => {
        setDraft(appearance);
      }}>Restaurar prévia</button>
    </div>
  </section>;
}
