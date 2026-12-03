import { useState } from "react";
import type { Retrospective } from "../shared/retrospective";
import { useQuery } from "./api";
import { Empty, ErrorBox, Loading } from "./ui";
import { AchievementSprite } from "./achievement-icon";

export default function RetrospectiveSummary({ scope = "mine" }: { scope?: "mine" | "club" }) {
  const local = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const [period, setPeriod] = useState(local.slice(0, 7)), [annual, setAnnual] = useState(false), [open, setOpen] = useState(false);
  const [year, month] = period.split("-");
  const query = useQuery<Retrospective>(open ? `/retrospective?scope=${scope}&year=${year}${annual ? "" : "&month=" + Number(month)}` : null);
  return <details className="card" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>{scope === "mine" ? "Minha retrospectiva" : "Retrospectiva do clube"}</summary>
    <label>Período<input type="month" value={period} max={local.slice(0, 7)} onChange={(event) => { if (event.target.value) setPeriod(event.target.value); }} /></label>
    <label className="check"><input type="checkbox" checked={annual} onChange={(event) => setAnnual(event.target.checked)} />Ano completo</label>
    <ErrorBox error={query.error} retry={query.retry} />{query.loading && <Loading />}
    {query.data && <>
      <p>{query.data.gamesPlayed} jogos · {query.data.gamesFinished} concluídos · {query.data.posts} publicações · {query.data.votes} votos · {query.data.encounters} encontros</p>
      {query.data.rating && <p>Avaliação em destaque: {query.data.rating.title} · {query.data.rating.score}/5</p>}
      {query.data.titles.map((game) => <div className="list-row" key={game.title}>{game.title}{game.finished ? " · Zerei" : ""}</div>)}
      {!query.data.titles.length && <Empty>Nenhum jogo registrado neste período.</Empty>}
      <div className="row">{query.data.badgeCodes?.map((badge) => <AchievementSprite key={badge.code} code={badge.code} size={48} />)}</div>
    </>}
  </details>;
}
