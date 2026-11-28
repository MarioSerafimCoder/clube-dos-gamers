import { useEffect, useState } from "react";
import { pushCategories, pushLabels, type PushPreference } from "../shared/push";
import { api, invalidateQueries, useQuery } from "./api";
import { ActionForm, ErrorBox, Loading } from "./ui";

type Status = { key: string | null; preference: PushPreference };
const formatTime = (minutes: number | null) => minutes === null ? "" :
  String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
function parseTime(value: FormDataEntryValue | null) {
  if (!value) return null;
  const [hours, minutes] = String(value).split(":").map(Number);
  return hours * 60 + minutes;
}
function applicationKey(value: string) {
  return Uint8Array.from(atob(value.replace(/_/g, "/").replace(/-/g, "+")), (char) => char.charCodeAt(0));
}
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export default function PushSettings() {
  const query = useQuery<Status>("/push");
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const [sub, setSub] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    let active = true;
    if (supported()) void navigator.serviceWorker.ready.then(async (reg) => {
      const current = await reg.pushManager.getSubscription();
      if (active) { setRegistration(reg); setSub(current); }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  async function setEnabled(enable: boolean) {
    if (!registration || !query.data?.key) return;
    setBusy(true);
    setError(""); setNote("");
    try {
      if (enable) {
        const next = sub ?? await registration.pushManager.subscribe({
          userVisibleOnly: true, applicationServerKey: applicationKey(query.data.key),
        });
        const raw = next.toJSON();
        await api("/push/subscriptions", "POST", { endpoint: raw.endpoint, keys: raw.keys });
        setSub(next);
        setNote("Notificações ativadas neste dispositivo.");
      } else if (sub) {
        await api("/push/unsubscribe", "POST", { endpoint: sub.endpoint });
        await sub.unsubscribe();
        setSub(null);
        setNote("Notificações desativadas neste dispositivo.");
      }
    } catch (failure) {
      setError(Notification.permission === "denied" ?
        "A permissão foi bloqueada. Revise as permissões do aplicativo no navegador." : (failure as Error).message);
    } finally { setBusy(false); }
  }

  if (query.loading && !query.data) return <Loading />;
  return <section className="card">
    <h2>Notificações no dispositivo</h2>
    <ErrorBox error={error || query.error} retry={query.error ? query.retry : undefined} />
    {query.data && <>
      {!supported() && <p>No iPhone e iPad, instale o clube na Tela de Início para usar notificações. Em outros navegadores, confira o suporte a notificações do site.</p>}
      {!query.data.key && <p>O envio pelo navegador ainda não está habilitado para o clube.</p>}
      {query.data.key && supported() && <div className="row journal-actions">
        <button type="button" className="secondary" disabled={!registration || busy} onClick={() => void setEnabled(!sub)}>
          {sub ? "Desativar neste dispositivo" : "Ativar neste dispositivo"}
        </button>
        {sub && <button type="button" className="text-button" disabled={!registration || busy} onClick={() => void setEnabled(true)}>Vincular à minha conta</button>}
      </div>}
      {note && <p role="status">{note}</p>}
      <ActionForm label="Salvar notificações" submit={async (form) => {
        await api("/push/preferences", "PUT", {
          categories: form.getAll("categories"),
          quietStart: parseTime(form.get("quietStart")), quietEnd: parseTime(form.get("quietEnd")),
          offset: -new Date().getTimezoneOffset(),
        });
      }} done={() => { invalidateQueries("/push"); setNote("Preferências salvas."); }}>
        <fieldset>
          <legend>O que você quer receber?</legend>
          {pushCategories.map((type) => <label key={type} className="check">
            <input type="checkbox" name="categories" value={type} defaultChecked={query.data!.preference.categories.includes(type)} />
            {pushLabels[type]}
          </label>)}
        </fieldset>
        <label>Início do silêncio<input type="time" name="quietStart" defaultValue={formatTime(query.data.preference.quietStart)} /></label>
        <label>Fim do silêncio<input type="time" name="quietEnd" defaultValue={formatTime(query.data.preference.quietEnd)} /></label>
        <p className="muted">Deixe os dois horários vazios para receber notificações a qualquer hora.</p>
      </ActionForm>
    </>}
  </section>;
}
