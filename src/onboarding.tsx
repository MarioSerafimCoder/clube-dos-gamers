import { useEffect, useState } from "react";
import { api, invalidateQueries, json, useQuery, type Person } from "./api";
import { useClub } from "./context";
import type { ProfileInput } from "../shared/contracts";
import CharacterEditor from "./character-editor";
import { CurrentGame } from "./games";
import { ActionForm, ErrorBox, Field, Loading } from "./ui";
const steps = ["Identidade", "Preferências de jogos", "Jogo do mês"];
const blockFor = (progress: number) => progress < 3 ? 0 : progress < 6 ? 1 : progress < 10 ? 2 : 3;

const split = (value: FormDataEntryValue | null, limit: number) =>
  [...new Set(String(value ?? "").split(",").map((item) => item.trim()).filter(Boolean))].slice(0, limit);

export default function Onboarding({ onProgress }: { onProgress: (step: number) => void }) {
  const { member, version } = useClub();
  const person = useQuery<Person>("/members/" + member.id, version);
  const [step, setStep] = useState<number>();
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api<{ step: number }>("/onboarding/start", "POST", {}, controller.signal)
      .then((response) => setStep(blockFor(response.step)))
      .catch((reason) => { if (reason.name !== "AbortError") setError(reason.message); });
    return () => controller.abort();
  }, []);

  if (error || person.error) return <ErrorBox error={error || person.error} retry={() => location.reload()} />;
  if (!person.data || step === undefined) return <Loading />;
  if (step >= steps.length) return <section className="card">
    <h1>Sua jornada já começou</h1>
    <a href={"#/perfil/" + member.id + "/jornada"} className="secondary">Ver minhas conquistas</a>
    <a href="#/" className="text-button">Voltar ao início</a>
  </section>;
  const preferences = json<Partial<ProfileInput>>(person.data.profile, {});
  return <section className="card onboarding">
    <p className="muted">Etapa {step + 1} de {steps.length}</p>
    <progress value={step + 1} max={steps.length} aria-label="Progresso da introdução" />
    <h1>{steps[step]}</h1>
    {step === 0 && <p>Explore jogos retrô, deixe o personagem com a sua cara e descubra o que os amigos estão jogando. Esta introdução é opcional; você pode voltar a qualquer momento.</p>}
    {step === 0 && !member.disabled?.includes("characters") && <button type="button" className="secondary" onClick={() => setEditing(true)}>
      {person.data.character ? "Editar personagem" : "Criar personagem"}
    </button>}
    {step === 2 && <CurrentGame />}
    <ActionForm key={step} label={step === 2 ? "Entrar no clube" : "Continuar"} submit={async (data) => {
      const input = step === 0 ? { block: "identity", nickname: data.get("nickname") || undefined }
        : step === 1 ? { block: "preferences", favoriteConsole: data.get("favoriteConsole") || undefined,
            genres: split(data.get("genres"), 10), games: split(data.get("games"), 20) }
        : { block: "month" };
      const result = await api<{ step: number }>("/onboarding", "PUT", input);
      invalidateQueries("/members", "/members/" + member.id, "/recommendations");
      onProgress(result.step);
      setStep(blockFor(result.step));
    }}>
      {step === 0 && <Field label="Nickname" name="nickname" defaultValue={person.data.nickname ?? ""} minLength={2} maxLength={32} />}
      {step === 1 && <>
        <Field label="Consoles favoritos" name="favoriteConsole" defaultValue={preferences.favoriteConsole} maxLength={120} />
        <Field label="Gêneros separados por vírgulas" name="genres" defaultValue={preferences.genres?.join(", ")} maxLength={500} />
        <Field label="Jogos favoritos" name="games" defaultValue={preferences.games?.join(", ")} maxLength={600} />
      </>}
    </ActionForm>
    <div className="row">
      {step > 0 && <button type="button" className="text-button" onClick={() => setStep(step - 1)}>Voltar</button>}
      <a href="#/" className="text-button">Continuar mais tarde</a>
    </div>
    {editing && <CharacterEditor saved={person.data.character ?? null} memberId={member.id}
      close={() => setEditing(false)} done={() => setEditing(false)} />}
  </section>;
}
