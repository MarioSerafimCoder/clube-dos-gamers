import { useState } from "react";
import { featureIds, featureLabels, type Feature } from "../shared/features";
import type { Badge, playerLevels } from "../shared/progression";
import { api, date, invalidateQueries, useQuery } from "./api";
import { useClub } from "./context";
import { ActionForm, ErrorBox, Loading } from "./ui";
import { AchievementIcon } from "./achievement-icon";

type RecordSet = {
  usage: Record<string, number>; disabled: Feature[]; badges: Badge[]; levels: typeof playerLevels;
  availability: { igdb: boolean; push: boolean };
  history: { member: string; detail: string; created: number }[];
  rewards: { crownLevel: number; bezelLevel: number; challengeXp: number; challengeLimitPerWeek: number };
};
const usages: Record<string, string> = { members: "Integrantes ativos", badges: "Conquistas atribuídas",
  lists: "Listas de jogos", challenges: "Desafios", devices: "Dispositivos com Push", deliveries: "Notificações em fila", albums: "Álbuns",
  imageBytes: "Imagens (MiB)" };
export function AdminSocial() {
  const { refresh, people, notify } = useClub();
  const query = useQuery<RecordSet>("/admin/social");
  const data = query.data;
  const [search, setSearch] = useState("");
  if (query.loading && !data) return <Loading />;
  if (!data || query.error) return <ErrorBox error={query.error} retry={query.retry} />;
  return <>
    <section className="card">
      <h2>Recursos do clube</h2>
      <ActionForm key={data.disabled.join(",")} label="Salvar recursos" submit={async (form) => {
        const enabled = new Set(form.getAll("enabled"));
        await api("/admin/feature-flags", "PUT", { disabled: featureIds.filter((id) => !enabled.has(id)) });
      }} done={() => { invalidateQueries("/admin/social"); refresh(); notify("Recursos atualizados. Reabra o aplicativo para aplicar o menu."); }}>
        {featureIds.map((id) => <label className="check" key={id}>
          <input type="checkbox" name="enabled" value={id} defaultChecked={!data.disabled.includes(id)} />{featureLabels[id]}
        </label>)}
      </ActionForm>
      <p>IGDB {data.availability.igdb ? "configurada" : "indisponível"} · Web Push {data.availability.push ? "configurado" : "indisponível"}</p>
      <details><summary>Alterações recentes</summary>
        {!data.history.length && <p>Sem alterações registradas.</p>}
        {data.history.map((entry, index) => <p key={entry.created + ":" + index}>
          {date(entry.created)} · {people.find(({ id }) => entry.member === id)?.name ?? "Administração"} · {entry.detail}
        </p>)}
      </details>
    </section>
    <section className="card"><h2>Utilização</h2>
      {Object.entries(data.usage).filter(([key]) => key !== "diary").map(([key, value]) => <div className="list-row row between" key={key}>
        <span>{usages[key] ?? key}</span><strong>{key === "imageBytes" ? (value / 1048576).toFixed(2) : value}</strong>
      </div>)}
    </section>
    <section className="card">
      <h2>Progressão</h2>
      <p>Coroa no nível {data.rewards.crownLevel}. Moldura no nível {data.rewards.bezelLevel}. Desafios confirmados rendem {data.rewards.challengeXp} XP, uma vez por semana.</p>
      <details><summary>Níveis e XP</summary>
        {data.levels.map((tier) => <div className="list-row" key={tier.level}>{tier.level} · {tier.title} · {tier.xp} XP</div>)}
      </details>
      <details><summary>Conquistas e condições</summary>
        <label>Buscar conquista<input type="search" value={search} onChange={(event) => setSearch(event.currentTarget.value)} /></label>
        {data.badges.filter((badge) => badge.title.toLowerCase().includes(search.trim().toLowerCase())).map((badge) => <article className="journey-item" key={badge.code}>
          <div className="row"><AchievementIcon code={badge.code} size={48} /><h3>{badge.title}</h3></div>
          <p>{badge.description}</p><small>{badge.category} · {badge.xp} XP</small>
        </article>)}
      </details>
    </section>
  </>;
}
