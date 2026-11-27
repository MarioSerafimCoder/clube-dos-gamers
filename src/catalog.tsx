import { useEffect, useState } from "react";
import { api, invalidateQueries, useQuery, type Game } from "./api";
import { ActionForm, ErrorBox, GameCover, Loading } from "./ui";

interface CatalogGame {
  id: number;
  title: string;
  year?: number;
  cover?: string;
  platforms: string[];
  genres: string[];
  developers: string[];
  publishers: string[];
  synopsis?: string;
  source?: string;
  category?: string;
}

export function CatalogSearch({ onImport }: { onImport?: (game: Game) => void }) {
  const config = useQuery<{ enabled: boolean; maxYear: number }>("/catalog");
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [platform, setPlatform] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [imported, setImported] = useState<Game | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);
  const platforms = useQuery<{ id: number; name: string }[]>(
    config.data?.enabled && term.length >= 2 ? "/catalog/platforms" : null,
  );
  const results = useQuery<CatalogGame[]>(config.data?.enabled && term.length >= 2
    ? "/catalog/search?q=" + encodeURIComponent(term) + (platform ? "&platform=" + platform : "")
    : null);
  const details = useQuery<CatalogGame>(selected ? "/catalog/games/" + selected : null);
  const game = details.data?.id === selected ? details.data : undefined;
  if (config.loading) return <Loading />;
  if (config.error) return <ErrorBox error={config.error} retry={config.retry} />;
  if (!config.data?.enabled)
    return <p className="muted">IGDB ainda não configurada. O catálogo do clube continua disponível.</p>;
  return (
    <section>
      <label>
        Buscar na IGDB
        <input type="search" maxLength={70} value={search}
          onChange={(e) => { setSearch(e.target.value); setSelected(null); setImported(null); }} />
      </label>
      {!!platforms.data?.length && <label>
        Plataforma
        <select value={platform} onChange={(e) => { setPlatform(e.target.value); setSelected(null); }}>
          <option value="">Todas</option>
          {platforms.data.map((p) => <option value={p.id} key={p.id}>{p.name}</option>)}
        </select>
      </label>}
      <p className="muted">Lançamentos até {config.data.maxYear} · Dados e imagens da IGDB</p>
      <ErrorBox error={results.error} retry={results.retry} />
      {term.length >= 2 && results.loading && <Loading />}
      {!results.loading && results.data?.length === 0 && <p>Nenhum jogo encontrado.</p>}
      {!selected && results.data?.map((entry) => (
        <article className="row card" key={entry.id}>
          <div className="catalog-thumb"><GameCover cover={entry.cover} title={entry.title} /></div>
          <button type="button" className="text-button" onClick={() => { setImported(null); setSelected(entry.id); }}>
            <strong>{entry.title}</strong><br />
            {entry.year} {entry.platforms.slice(0, 3).join(" · ")}
          </button>
        </article>
      ))}
      {selected && <button type="button" className="text-button" onClick={() => setSelected(null)}>Voltar aos resultados</button>}
      <ErrorBox error={details.error} retry={details.retry} />
      {selected && details.loading && <Loading />}
      {game && <article className="card">
        <h3>{game.title}</h3>
        <p>{[game.year, game.category, ...game.platforms, ...game.genres].filter(Boolean).join(" · ")}</p>
        {game.developers.length > 0 && <p>Desenvolvimento · {game.developers.join(", ")}</p>}
        {game.publishers.length > 0 && <p>Distribuição · {game.publishers.join(", ")}</p>}
        {game.synopsis && <p>{game.synopsis}</p>}
        {game.source && <p><a href={game.source} target="_blank" rel="noreferrer">Ver ficha na IGDB</a></p>}
        {imported ? <p role="status">Jogo disponível no catálogo do clube.</p> : (
          <ActionForm label={onImport ? "Importar e selecionar" : "Confirmar importação"}
            submit={async () => {
              const { id } = await api<{id: number}>("/catalog/import", "POST", { externalId: game.id });
              const local = await api<Game>("/games/" + id);
              setImported(local);
              invalidateQueries("/games");
              onImport?.(local);
            }} />
        )}
      </article>}
    </section>
  );
}
