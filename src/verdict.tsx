import "./verdict.css";
import { useState } from "react";
import { useQuery } from "./api";
import { GameCover, ErrorBox, Loading } from "./ui";

export const categories = [
  "Jogabilidade",
  "Direção artística",
  "Trilha sonora e áudio",
  "Design de jogo",
  "Experiência geral",
];
type Game = {
  meeting: number;
  month: string;
  title: string;
  cover?: string;
  position: number;
  score: number | null;
};
export type Result = {
  score: number | null;
  categories: number[];
  count: number;
  ballots: { member: string; name: string; marks: number[]; score: number; comment?: string }[];
};
const format = (n: number | null) => (n === null ? "Sem veredito" : n.toFixed(1).replace(".", ",") + "/10");

export function Verdict({
  game,
  result,
}: {
  game: { title: string; cover?: string; month: string };
  result: Result;
}) {
  return (
    <section className="score-reveal" aria-label="Resultado oficial">
      <div className="score-game">
        <GameCover title={game.title} cover={game.cover} />
        <div>
          <small>Final Score · {game.month}</small>
          <h3>{game.title}</h3>
          <strong className="score-number">{format(result.score)}</strong>
          <small>
            {result.count} {result.count === 1 ? "avaliação válida" : "avaliações válidas"}
          </small>
        </div>
      </div>
      {result.score !== null && <p><a href="#/clube">Registrado no Hall dos Clássicos</a></p>}
      {result.categories.map((value, i) => (
        <div className="score-category" key={i}>
          <div className="row between">{categories[i]} <strong>{format(value)}</strong></div>
          <meter min={0} max={10} value={value} aria-label={categories[i]} />
        </div>
      ))}
      {!!result.ballots.length && <details className="score-ballots"><summary>Consultar notas individuais</summary>
      {result.ballots.map((b) => (
        <details key={b.member}>
          <summary>
            {b.name} · {format(b.score)}
          </summary>
          {b.marks.map((n, i) => (
            <div className="list-row" key={i}>
              {categories[i]} <strong>{n}/10</strong>
            </div>
          ))}
          {b.comment && <p className="prose">{b.comment}</p>}
        </details>
      ))}</details>}
    </section>
  );
}

export function RecordView({ meeting }: { meeting: number }) {
  const q = useQuery<Game & Result>("/verdicts/" + meeting);
  return q.error ? (
    <ErrorBox error={q.error} retry={q.retry} />
  ) : q.data ? (
    <section className="card">
      <Verdict game={q.data} result={q.data} />
    </section>
  ) : null;
}

export function GameResult({ provider, id }: { provider: "club" | "igdb"; id: number }) {
  const q = useQuery<Game[]>("/official/" + provider + "/" + id);
  return (
    <>
      {Array.isArray(q.data) &&
        q.data.map((game) => (
          <p key={game.meeting}>
            <a href={"#/encontro/" + game.meeting}>
              Final Score · {game.month} · {format(game.score)} →
            </a>
          </p>
        ))}
    </>
  );
}

export function Hall() {
  const q = useQuery<Game[]>("/hall");
  const [selected, setSelected] = useState<number>();
  return (
    <section className="card hall-classics">
      <h2>Hall dos Clássicos</h2>
      <ErrorBox error={q.error} retry={q.retry} />
      {q.loading && <Loading />}
      {q.data?.length === 0 && <p>O primeiro veredito com notas abrirá a classificação.</p>}
      {Array.isArray(q.data) &&
        q.data.map((g) => (
          <div className="hall-entry" key={g.meeting}>
            <div className="score-game">
              <GameCover title={g.title} cover={g.cover} />
              <div>
                <small>
                  {g.position}º lugar · {g.month}
                </small>
                <h3>{g.title}</h3>
                <strong className="hall-score">{format(g.score)}</strong>
                <button
                  className="text-button"
                  aria-expanded={selected === g.meeting}
                  onClick={() => setSelected(selected === g.meeting ? undefined : g.meeting)}
                >
                  Ver veredito
                </button>
                <a href={"#/encontro/" + g.meeting}>Registros do encontro</a>
              </div>
            </div>
            {selected === g.meeting && <RecordView meeting={g.meeting} />}
          </div>
        ))}
    </section>
  );
}
