import { useEffect, useMemo, useRef, useState } from "react";
import { readCharacter, type Character } from "../shared/character";
import { studioDefault, studioOptions, studioSchema, type StudioCharacter, type StudioPiece } from "../shared/avatar-studio";
import { avatarAssetNames } from "../shared/avatar-assets";
import { api, invalidateQueries } from "./api";
import { PixelCharacter, setCharacterMotion, useCharacterMotion } from "./character";
import StudioCanvas from "./avatar-studio-canvas";
import { hairPalette } from "./avatar-studio-art";
import { ErrorBox } from "./ui";
import "./avatar-studio.css";

const groups: { title: string; pieces: StudioPiece[] }[] = [
  { title: "Corpo", pieces: ["shape", "skin"] },
  { title: "Rosto", pieces: ["expressionSprite"] },
  { title: "Cabelo", pieces: ["hairSprite"] },
  { title: "Roupas", pieces: ["torsoSprite", "bottomSprite"] },
  { title: "Personalidade", pieces: ["personality"] },
  { title: "Animações", pieces: ["animation"] },
  { title: "Fundos", pieces: ["backdrop"] },
];

const pieceLabels: Record<StudioPiece, string> = {
  shape: "Silhueta", skin: "Tom de pele", eyes: "Olhos", iris: "Íris", brow: "Sobrancelhas", nose: "Nariz",
  mouth: "Boca", beard: "Barba e bigode", hairStyle: "Penteado", hairColor: "Cor do cabelo",
  hairSprite: "Penteados ilustrados", torsoSprite: "Torso ilustrado", bottomSprite: "Parte de baixo ilustrada",
  expressionSprite: "Expressões faciais",
  top: "Parte de cima", bottom: "Parte de baixo", shoes: "Calçado", head: "Cabeça", glasses: "Óculos",
  gear: "Equipamento", personality: "Personalidade", animation: "Animação", backdrop: "Fundo",
};
const optionNames: Record<StudioPiece, string[]> = {
  shape: ["Compacta", "Ágil", "Robusta", "Alta"],
  skin: ["Pérola", "Areia", "Pêssego", "Âmbar", "Oliva", "Bronze", "Ocre", "Cobre", "Terra", "Noz", "Cacau", "Ébano"],
  hairStyle: ["Curto", "De lado", "Espetado", "Ondulado", "Chanel", "Tranças", "Moicano", "Afro", "Rabo de cavalo", "Coque", "Longo", "Raspado"],
  hairColor: ["Preto", "Café", "Castanho", "Cobre", "Dourado", "Prateado", "Roxo", "Rosa", "Sálvia", "Azul", "Verde", "Creme"],
  eyes: ["Suaves", "Atentos", "Redondos", "Sonolentos", "Brilhantes", "Sorridentes"],
  iris: ["Castanha", "Azul", "Verde", "Violeta", "Âmbar"],
  brow: ["Retas", "Arqueadas", "Grossas", "Inclinadas"],
  nose: ["Pequeno", "Largo", "Anguloso"],
  mouth: ["Neutra", "Sorriso", "Sorriso aberto", "Sorriso de canto", "Aberta", "Bico"],
  beard: ["Sem barba", "Barba curta", "Bigode", "Cavanhaque", "Barba cheia"],
  glasses: ["Sem óculos", "Redondos", "Visor", "Quadrados"],
  head: ["Sem acessório", "Boné", "Fones", "Capuz", "Chapéu de mago", "Capacete", "Boina", "Coroa", "Louro"],
  top: ["Arcade", "Uniforme", "Explorador", "Túnica", "Armadura", "Marinheiro", "Jaqueta punk", "Jaqueta tech", "Colete", "Jardineira", "Avental", "Moletom"],
  bottom: ["Jeans", "Cargo", "Bermuda", "Saia", "Legging", "Calça social"],
  shoes: ["Tênis", "Botas", "Sandálias", "Cano alto", "Mocassins"],
  gear: ["Sem equipamento", "Controle", "Troféu", "Mapa", "Cajado", "Escudo", "Livro", "Guitarra", "Portátil", "Câmera", "Bolsa", "Pincel"],
  personality: ["Confiante", "Tranquilo", "Competitivo", "Divertido", "Tímido", "Rebelde", "Misterioso", "Entusiasmado"],
  animation: ["Respirar", "Piscar", "Mover a cabeça", "Acenar", "Comemorar", "Vitória", "Surpresa", "Dançar"],
  backdrop: ["Neutro", "Arcade", "Floresta", "Lua", "Tijolos", "Grade", "Pôr do sol", "Ateliê"],
  hairSprite: [...avatarAssetNames.hairSprite],
  torsoSprite: [...avatarAssetNames.torsoSprite],
  bottomSprite: [...avatarAssetNames.bottomSprite],
  expressionSprite: [...avatarAssetNames.expressionSprite],
};

const assetNameFields = new Set<StudioPiece>(["hairSprite", "torsoSprite", "bottomSprite", "expressionSprite"]);
const spriteDefaults = {
  hairSprite: studioDefault.hairSprite,
  torsoSprite: studioDefault.torsoSprite,
  bottomSprite: studioDefault.bottomSprite,
  expressionSprite: studioDefault.expressionSprite,
};

function convert(legacy: Character): StudioCharacter {
  const styles: Record<string, StudioCharacter["hairStyle"]> = {
    short: "crop", "side-part": "swept", spiky: "spikes", fringe: "swept", curly: "waves", afro: "cloud",
    bob: "bob", long: "long", ponytail: "tail", bun: "bun", buzz: "shaved", mohawk: "hawk",
  };
  const skinIndex = Number(legacy.body.slice(-2)) - 1;
  const hairIndex = Number(legacy.hair.slice(-2)) - 1;
  return {
    ...studioDefault,
    skin: studioOptions.skin[skinIndex] ?? studioDefault.skin,
    hairStyle: legacy.hair === "none" ? "shaved" : styles[legacy.hair.slice(0, -3)] ?? studioDefault.hairStyle,
    hairColor: studioOptions.hairColor[hairIndex] ?? studioDefault.hairColor,
    head: legacy.head === "crown" || legacy.head === "headphones" ? legacy.head : legacy.head.startsWith("cap-") ? "cap" : "none",
    beard: legacy.face === "beard" ? "full" : legacy.face === "mustache" ? "mustache" : "none",
    glasses: legacy.face === "round-glasses" ? "round" : legacy.face === "square-glasses" ? "square" : legacy.face === "sunglasses" ? "visor" : "none",
    top: legacy.top.startsWith("hoodie") ? "hoodie" : legacy.top.startsWith("jacket") ? "tech" : studioDefault.top,
    bottom: legacy.bottom.startsWith("skirt") ? "kilt" : legacy.bottom.startsWith("shorts") ? "shorts" : studioDefault.bottom,
    shoes: legacy.shoes.startsWith("boots") ? "boots" : legacy.shoes === "sandals" ? "sandals" : studioDefault.shoes,
  };
}

function readStored(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; }
}

function writeStored(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* Storage is optional. */ }
}

export default function CharacterEditor({ saved, memberId, close, done }: {
  saved: string | null;
  memberId: string;
  close: () => void;
  done: (character: string | null) => void;
}) {
  const [original] = useState(() => readCharacter(saved));
  const baseline = useMemo(() => original?.version === 2 ? original : original ? convert(original) : studioDefault, [original]);
  const key = "clube-avatar-studio:" + memberId;
  const [history, setHistory] = useState(() => {
    const stored = readStored(key) as { previous?: string | null; draft?: unknown } | null;
    const restored = stored?.previous === saved ? studioSchema.safeParse(stored.draft).data : undefined;
    return { frames: restored ? [baseline, restored] : [baseline], index: restored ? 1 : 0 };
  });
  const draft = history.frames[history.index];
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  const [converted, setConverted] = useState(() => original?.version !== 1 || dirty);
  const [group, setGroup] = useState(0);
  const [piece, setPiece] = useState<StudioPiece>("shape");
  const [locked, setLocked] = useState<StudioPiece[]>([]);
  const [favorites, setFavorites] = useState<string[]>(() => {
    const data = readStored(key + ":favorites");
    return Array.isArray(data) ? data.filter((x): x is string => typeof x === "string") : [];
  });
  const [filter, setFilter] = useState("");
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [face, setFace] = useState(false);
  const [play, setPlay] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const motion = useCharacterMotion();
  useEffect(() => title.current?.focus(), []);
  useEffect(() => writeStored(key + ":favorites", favorites), [key, favorites]);
  useEffect(() => {
    writeStored(key, dirty ? { previous: saved, draft } : null);
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [key, saved, dirty, draft]);

  function apply(next: StudioCharacter) {
    const hasSprite = next.hairSprite !== "legacy" || next.torsoSprite !== "legacy" ||
      next.bottomSprite !== "legacy" || next.expressionSprite !== "legacy";
    if (!hasSprite && JSON.stringify(next) !== JSON.stringify(baseline)) {
      next = { ...next, ...spriteDefaults, head: "none", beard: "none", glasses: "none", gear: "none" };
    }
    setHistory((old) => JSON.stringify(old.frames[old.index]) === JSON.stringify(next) ? old : {
      frames: [...old.frames.slice(Math.max(0, old.index - 49), old.index + 1), next],
      index: Math.min(old.index + 1, 50),
    });
  }

  function undo(offset: number) {
    setHistory((old) => ({ ...old, index: Math.max(0, Math.min(old.frames.length - 1, old.index + offset)) }));
  }

  function randomize(scope?: StudioPiece) {
    const fields = scope ? [scope] : groups.flatMap(({ pieces }) => pieces);
    let next = { ...draft };
    for (const field of fields) {
      if (locked.includes(field)) continue;
      const candidates = studioOptions[field].filter((id) => id !== "legacy");
      if (!candidates.length) continue;
      Object.assign(next, { [field]: candidates[Math.floor(Math.random() * candidates.length)] });
    }
    apply(next);
  }

  function leave() {
    if (!busy && (!dirty || window.confirm("Sair do editor e manter seu rascunho neste dispositivo?"))) close();
  }

  async function save(character: StudioCharacter | null) {
    setBusy(true);
    setError("");
    try {
      const result = await api<{ character: string | null }>("/profile/character", "PUT", { character, previous: saved });
      invalidateQueries("/members", "/members/" + memberId);
      writeStored(key, null);
      done(result.character);
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  }

  const facePreview = ["skin", "hairSprite", "expressionSprite"].includes(piece);
  const labels = assetNameFields.has(piece) ? avatarAssetNames[piece as keyof typeof avatarAssetNames] : undefined;
  const options = studioOptions[piece].map((id, index) => ({ id, name: labels?.[index - 1] ?? optionNames[piece][index], index }))
    .filter(({ id }) => id !== "legacy")
    .filter(({ id, name }) => (!favoriteOnly || favorites.includes(piece + ":" + id)) && name.toLocaleLowerCase().includes(filter.toLocaleLowerCase()));

  return <section className="avatar-studio" aria-labelledby="avatar-studio-title">
    <header className="studio-header">
      <button type="button" className="secondary" onClick={leave} disabled={busy}>Voltar</button>
      <h1 id="avatar-studio-title" ref={title} tabIndex={-1}>Estúdio de avatar</h1>
      <button type="button" className="primary" onClick={() => void save(draft)} disabled={!converted || busy}>{busy ? "Salvando…" : "Salvar"}</button>
    </header>
    <ErrorBox error={error} />
    {!converted && original ? <section className="card studio-convert">
      <PixelCharacter character={original} />
      <p>Seu avatar atual continua no perfil até você salvar uma versão nova.</p>
      <button type="button" className="primary" onClick={() => setConverted(true)}>Experimentar versão nova</button>
    </section> : <div className="studio-layout">
      <aside className="studio-preview card">
        <div className="studio-stage" aria-label="Prévia do personagem">
          <StudioCanvas largePreview key={play} character={draft} face={face} action={play ? draft.animation : undefined} />
        </div>
        <div className="studio-tools">
          <button type="button" className="secondary" onClick={() => setFace(!face)}>{face ? "Corpo inteiro" : "Aproximar rosto"}</button>
          <button type="button" className="secondary" onClick={() => undo(-1)} disabled={!history.index}>Desfazer</button>
          <button type="button" className="secondary" onClick={() => undo(1)} disabled={history.index === history.frames.length - 1}>Refazer</button>
          <button type="button" className="secondary" onClick={() => randomize()}>Aleatório</button>
          <button type="button" className="text-button" onClick={() => apply(baseline)}>Restaurar</button>
        </div>
        <label className="check studio-motion"><input type="checkbox" checked={motion} onChange={(event) => setCharacterMotion(event.target.checked)} /> Animar personagens neste dispositivo</label>
      </aside>
      <div className="studio-catalog">
        <nav className="studio-tabs" aria-label="Categorias do estúdio">
          {groups.map(({ title: label, pieces }, index) => <button type="button" key={label} aria-pressed={index === group} onClick={() => { setGroup(index); setPiece(pieces[0]); setFilter(""); }}>{label}</button>)}
        </nav>
        {groups[group].pieces.length > 1 && <div className="studio-tabs" aria-label="Peças">
          {groups[group].pieces.map((field) => <button type="button" key={field} aria-pressed={field === piece} onClick={() => { setPiece(field); setFilter(""); }}>{pieceLabels[field]}</button>)}
        </div>}
        <div className="studio-tools studio-filter">
          <input type="search" aria-label="Filtrar peças" placeholder="Filtrar peças" value={filter} onChange={(event) => setFilter(event.target.value)} />
          <button type="button" className="secondary" aria-pressed={favoriteOnly} onClick={() => setFavoriteOnly(!favoriteOnly)}>Favoritos</button>
          <button type="button" className="secondary" aria-pressed={locked.includes(piece)} onClick={() => setLocked(locked.includes(piece) ? locked.filter((field) => field !== piece) : [...locked, piece])}>Travar peça</button>
          <button type="button" className="secondary" disabled={locked.includes(piece)} onClick={() => randomize(piece)}>Sortear peça</button>
        </div>
        <div className="studio-grid" aria-label={pieceLabels[piece]}>
          {options.map(({ id, name, index }) => {
            const token = piece + ":" + id;
            const favorite = favorites.includes(token);
            return <div className="studio-option" key={token}>
              <button type="button" className="studio-choice" aria-pressed={draft[piece] === id} onClick={() => {
                const next = { ...draft, [piece]: id };
                if (assetNameFields.has(piece)) {
                  if (next.hairSprite === "legacy") next.hairSprite = spriteDefaults.hairSprite;
                  if (next.torsoSprite === "legacy") next.torsoSprite = spriteDefaults.torsoSprite;
                  if (next.bottomSprite === "legacy") next.bottomSprite = spriteDefaults.bottomSprite;
                  if (next.expressionSprite === "legacy") next.expressionSprite = spriteDefaults.expressionSprite;
                }
                apply(next);
                if (piece === "animation") setPlay((value) => value + 1);
              }}>
                {piece === "hairColor" ? <span className="studio-swatch" style={{ background: hairPalette[index] }} /> : <StudioCanvas character={{ ...draft, [piece]: id }} face={facePreview} detail={piece === "torsoSprite" ? "torso" : piece === "bottomSprite" ? "bottom" : undefined} still />}
                <span>{name}</span>
              </button>
              <button type="button" className="studio-star" aria-label={"Favoritar " + name} aria-pressed={favorite} onClick={() =>
                setFavorites((old) => favorite ? old.filter((item) => item !== token) : [...old, token])}>{favorite ? "★" : "☆"}</button>
            </div>;
          })}
        </div>
        {!options.length && <p>Nenhuma peça encontrada.</p>}
      </div>
    </div>}
    {original && <button type="button" className="text-button" disabled={busy} onClick={() => void save(null)}>Voltar ao avatar anterior</button>}
  </section>;
}
