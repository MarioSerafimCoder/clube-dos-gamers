import { useState } from "react";
import type { MissionProgress } from "../shared/missions";
import { useClub } from "./context";
import { useQuery } from "./api";
import { ErrorBox, Loading } from "./ui";

export default function HomeJourney() {
  const { member } = useClub();
  const [open, setOpen] = useState(false);
  const summary = useQuery<{ level: number; xp: number; pending: number; title: string }>(open ? "/progression/summary" : null);
  const missions = useQuery<{ items: MissionProgress[] }>(open ? "/missions" : null);
  return <details className="card home-journey" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Minha jornada</summary>
    <ErrorBox error={summary.error || missions.error} retry={summary.error ? summary.retry : missions.retry} />
    {open && !summary.data && summary.loading && <Loading />}
    {summary.data && <p>Nível {summary.data.level} · {summary.data.title} · {summary.data.xp} XP</p>}
    {summary.data && summary.data.pending > 0 && <p>{summary.data.pending} convites para desafios</p>}
    {missions.data?.items.slice(0, 3).map((mission) => <div className="list-row" key={mission.code}>
      <span>{mission.title}</span><small>{mission.rewardEarned ? "Concluída" : mission.progress + "/" + mission.target}</small>
    </div>)}
    <div className="home-journey-links">
      <a href={"#/perfil/" + member.id + "/jornada"}>Ver minha jornada</a>
      <a href="#/desafios">Desafios</a>
      <a href="#/diario">Diário gamer</a>
    </div>
  </details>;
}
