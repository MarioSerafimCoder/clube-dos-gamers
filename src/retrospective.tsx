import { useRef, useState } from "react";
import type { Retrospective } from "../shared/retrospective";
import { useQuery } from "./api";
import { Empty, ErrorBox, Loading } from "./ui";
import { AchievementSprite } from "./achievement-icon";

const months = Array.from({ length: 12 }, (_, index) =>
  new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, index, 1))));
const label = (year: number, month: number) => month ? months[month - 1] + " de " + year : String(year);
const activeYear = new Date().getFullYear();
type Story = { title: string; lines: string[]; badges?: { code: string; earned: number }[] };

function stories(data: Retrospective): Story[] {
  const report: Story[] = [{ title: "Seu tempo em jogo", lines: [
    data.sessionCount ? Math.round(data.seconds / 60).toLocaleString("pt-BR") + " minutos registrados" : "Nenhuma sessão registrada neste período",
    data.gamesPlayed + " jogos experimentados", data.gamesFinished + " jogos finalizados",
  ] }, { title: "Preferências em jogo", lines: [
    ...data.platforms.slice(0, 2).map(({ name, count }) => name + " · " + count + " sessões"),
    ...data.genres.slice(0, 2).map(({ name, count }) => name + " · " + count + " sessões"),
    ...(data.rating ? ["Mais bem avaliado · " + data.rating.title + " (" + data.rating.score + "/5)"] : []),
  ] }, { title: "Histórias do clube", lines: [
    data.posts + " publicações", data.votes + " votos registrados", data.encounters + " presenças confirmadas",
  ] }];
  if (data.titles.length) report.push({ title: "Jogos registrados", lines: data.titles.slice(0, 5).map(({ title, finished }) => title + (finished ? " · Zerado" : " · Experimentado")) });
  if (data.scope === "mine") report.push({ title: "Sua jornada", lines: [
    data.level ? "Nível " + data.level : "Sem XP registrado até este período",
    (data.badges ?? 0) + " conquistas desbloqueadas", (data.missions ?? 0) + " missões concluídas",
    (data.challenges ?? 0) + " desafios concluídos",
  ], badges: data.badgeCodes ?? [] });
  return report.map((story) => ({ ...story, lines: story.lines.length ? story.lines : ["Ainda não há registros para este card."] }));
}

function savePublicCard(data: Retrospective) {
  const canvas = document.createElement("canvas");
  canvas.width = 720; canvas.height = 1080;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.fillStyle = "#17151a"; context.fillRect(0, 0, 720, 1080);
  context.strokeStyle = "#9cce88"; context.lineWidth = 8; context.strokeRect(30, 30, 660, 1020);
  context.fillStyle = "#9cce88"; context.font = "bold 38px monospace";
  context.fillText("CLUBE DOS GAMERS", 66, 125);
  context.fillStyle = "#f7ebda"; context.font = "bold 52px sans-serif";
  context.fillText("Retrospectiva", 66, 230);
  context.font = "34px sans-serif"; context.fillText(label(data.year, data.month ?? 0), 66, 290);
  const lines = [
    [String(data.gamesPlayed), "jogos experimentados"],
    [String(data.gamesFinished), "jogos finalizados"],
    [String(Math.round(data.seconds / 60)), "minutos registrados"],
  ];
  lines.forEach(([number, text], index) => {
    const y = 440 + index * 185;
    context.fillStyle = "#9cce88"; context.font = "bold 70px monospace"; context.fillText(number, 66, y);
    context.fillStyle = "#f7ebda"; context.font = "34px sans-serif"; context.fillText(text, 66, y + 55);
  });
  canvas.toBlob((file) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const anchor = document.createElement("a"); anchor.href = url;
    anchor.download = "clube-dos-gamers-retrospectiva-" + data.year + ".png";
    anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
}

export default function RetrospectivePage() {
  const [scope, setScope] = useState<"mine" | "club">("mine");
  const [year, setYear] = useState(activeYear);
  const [month, setMonth] = useState(0);
  const [position, setPosition] = useState(0);
  const touch = useRef<number | undefined>(undefined);
  const query = useQuery<Retrospective>("/retrospective?scope=" + scope + "&year=" + year + (month ? "&month=" + month : ""));
  const sequence = query.data ? stories(query.data) : [];
  const page = sequence[position];
  const move = (direction: number) => setPosition((old) => Math.max(0, Math.min(sequence.length - 1, old + direction)));
  return <>
    <h1>Retrospectiva</h1>
    <div className="tabs">
      <button aria-pressed={scope === "mine"} onClick={() => { setScope("mine"); setPosition(0); }}>Minha retrospectiva</button>
      <button aria-pressed={scope === "club"} onClick={() => { setScope("club"); setPosition(0); }}>Retrospectiva do clube</button>
    </div>
    <div className="row journal-actions">
      <label>Ano <select value={year} onChange={(event) => { setYear(Number(event.currentTarget.value)); setPosition(0); }}>
        {Array.from({ length: 8 }, (_, index) => <option key={index}>{activeYear - index}</option>)}
      </select></label>
      <label>Mês <select value={month} onChange={(event) => { setMonth(Number(event.currentTarget.value)); setPosition(0); }}>
        <option value={0}>Ano completo</option>
        {months.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
      </select></label>
    </div>
    <ErrorBox error={query.error} retry={query.retry} />
    {query.loading && <Loading />}
    {scope === "club" && <p className="muted">As sessões somam somente registros compartilhados com o clube.</p>}
    {page && <>
      <article className="card retrospective-story" onTouchStart={(event) => { touch.current = event.touches[0]?.clientX; }}
        onTouchEnd={(event) => {
          const from = touch.current;
          const to = event.changedTouches[0]?.clientX;
          if (from !== undefined && to !== undefined && Math.abs(from - to) > 50) move(from > to ? 1 : -1);
          touch.current = undefined;
        }}>
        <small>{label(year, month)} · {position + 1} de {sequence.length}</small>
        <h2>{page.title}</h2>
        <ul>{page.lines.map((line) => <li key={line}>{line}</li>)}</ul>
        {!!page.badges?.length && <div className="retrospective-badges" aria-label="Conquistas desbloqueadas neste período">
          {page.badges.map((badge) => <span key={badge.code} title={badge.code}>
            <AchievementSprite code={badge.code} size={42} />
          </span>)}
        </div>}
      </article>
      <div className="row journal-actions">
        <button className="secondary" disabled={position === 0} onClick={() => move(-1)}>Anterior</button>
        <button className="secondary" disabled={position === sequence.length - 1} onClick={() => move(1)}>Próximo</button>
        <button className="text-button" disabled={query.loading} onClick={() => query.data && savePublicCard(query.data)}>Baixar resumo em PNG</button>
      </div>
    </>}
    {query.data && !query.data.sessionCount && !query.data.posts && !query.data.votes && <Empty>Não há registros neste período.</Empty>}
  </>;
}
