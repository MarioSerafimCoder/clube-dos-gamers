import { useEffect, useState } from "react";
import { api, invalidateQueries, json, useQuery, type Person } from "./api";
import { useClub } from "./context";
import type { ProfileInput } from "../shared/contracts";
import CharacterEditor from "./character-editor";
import { CurrentGame } from "./games";
import { ActionForm, ErrorBox, Field, Loading } from "./ui";
import { AchievementSprite } from "./achievement-icon";

const steps = [
  "Comece sua jornada", "Escolha seu nickname", "Monte seu personagem", "Escolha seus consoles",
  "Quais gêneros você mais joga?", "Registre seu primeiro jogo", "Conheça o jogo do mês",
  "Descubra conquistas e missões", "Faça sua primeira publicação", "Primeira conquista",
];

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
      .then((response) => setStep(response.step))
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
    {step === 2 && !member.disabled?.includes("characters") && <button type="button" className="secondary" onClick={() => setEditing(true)}>
      {person.data.character ? "Editar personagem" : "Criar personagem"}
    </button>}
    {step === 6 && <CurrentGame />}
    {step === 7 && <p>Na aba Minha jornada do perfil você acompanha XP e conquistas.</p>}
    {step === 8 && <><p>Compartilhe uma lembrança, uma recomendação ou uma conquista com o clube. A publicação é opcional.</p>
      <a className="button secondary" href="#/?compose=1">Abrir o feed para publicar</a></>}
    {step === 9 && <div className="onboarding-achievement"><AchievementSprite code="registered-1" size={64} />
      <p>Player One é a conquista de cadastro. Confira as próximas na sua jornada.</p></div>}
    <ActionForm key={step} label={step === 9 ? "Entrar no clube" : "Continuar"} submit={async (data) => {
      const input: Record<string, unknown> = { step };
      const nickname = String(data.get("nickname") ?? "").trim();
      const console = String(data.get("favoriteConsole") ?? "").trim();
      if (step === 1 && nickname) input.nickname = nickname;
      if (step === 3 && console) input.favoriteConsole = console;
      if (step === 4 && data.get("genres")) input.genres = split(data.get("genres"), 10);
      if (step === 5 && data.get("games")) input.games = split(data.get("games"), 20);
      const result = await api<{ step: number }>("/onboarding", "PUT", input);
      onProgress(result.step);
    }} done={() => {
      invalidateQueries("/members", "/members/" + member.id, "/recommendations");
      setStep(step + 1);
    }}>
      {step === 1 && <Field label="Nickname" name="nickname" defaultValue={person.data.nickname ?? ""} minLength={2} maxLength={32} />}
      {step === 3 && <Field label="Consoles favoritos" name="favoriteConsole" defaultValue={preferences.favoriteConsole} maxLength={120} />}
      {step === 4 && <Field label="Gêneros separados por vírgulas" name="genres" defaultValue={preferences.genres?.join(", ")} maxLength={500} />}
      {step === 5 && <><Field label="Jogos favoritos" name="games" defaultValue={preferences.games?.join(", ")} maxLength={600} />
        <p className="muted">Você também pode registrar um jogo no seu acervo.</p><a className="button secondary" href="#/jogos/explorar">Explorar e registrar um jogo</a></>}
    </ActionForm>
    <div className="row">
      {step > 0 && <button type="button" className="text-button" onClick={() => setStep(step - 1)}>Voltar</button>}
      <a href="#/" className="text-button">Continuar mais tarde</a>
    </div>
    {editing && <CharacterEditor saved={person.data.character ?? null} memberId={member.id}
      close={() => setEditing(false)} done={() => setEditing(false)} />}
  </section>;
}
