import { useEffect, useState } from "react";
import { themes, type Appearance, type Theme } from "../shared/appearance";
import { api, invalidateQueries } from "./api";
import { feedback, prepareFeedback } from "./feedback";
import { ErrorBox } from "./ui";

export default function AppearanceSettings({ appearance, update }: {
  appearance: Appearance; update: (next: Appearance) => void;
}) {
  const [draft, setDraft] = useState(appearance);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { setDraft(appearance); }, [appearance]);

  function choose(theme: Theme) {
    setDraft((current) => ({ ...current, theme }));
    document.documentElement.dataset.theme = theme;
    feedback("select", draft);
  }
  useEffect(() => () => { document.documentElement.dataset.theme = appearance.theme; }, [appearance.theme]);

  async function save() {
    setBusy(true); setError("");
    try {
      const next = await api<Appearance>("/appearance", "PUT", draft);
      update(next);
      invalidateQueries("/appearance");
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }

  return <section className="card">
    <h2>Aparência e feedback</h2>
    <ErrorBox error={error} />
    <div className="tabs" aria-label="Temas">
      {Object.entries(themes).map(([id, title]) => <button key={id} type="button" aria-pressed={draft.theme === id}
        onClick={() => choose(id as Theme)}>{title}</button>)}
    </div>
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
        setDraft(appearance); document.documentElement.dataset.theme = appearance.theme;
      }}>Restaurar prévia</button>
    </div>
  </section>;
}
