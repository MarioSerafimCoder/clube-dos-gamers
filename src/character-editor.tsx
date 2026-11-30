import { useEffect, useState } from "react";
import { readCharacter } from "../shared/character";
import { avatarPack, migrateAvatar, normalizePack, packKinds, packOptions, packSchema, packUnlock, type PackCharacter, type PackKind } from "../shared/avatar-pack";
import { api, invalidateQueries, useQuery } from "./api";
import { setCharacterMotion, useCharacterMotion } from "./character";
import PackCanvas from "./avatar-pack-canvas";
import { exportAvatar } from "./avatar-pack-renderer";
import { ErrorBox } from "./ui";
import "./avatar-studio.css";

const labels: Record<PackKind, string> = { body: "Pele", hair: "Penteados", torso: "Torso", legs: "Calças e calçados", head: "Chapéus", accessory: "Acessórios", cape: "Capas", offhand: "Escudos e livros", weapon: "Armas" };
const names: Record<string, string> = {
  none: "Sem item", skin_porcelain: "Porcelana", skin_light: "Clara", skin_tan: "Bronzeada", skin_olive: "Oliva", skin_brown: "Castanha", skin_deep: "Escura",
  short: "Curto", spiky: "Espetado", long: "Longo", ponytail: "Rabo de cavalo", bob: "Chanel", bun: "Coque", mohawk: "Moicano", braids: "Tranças", bald: "Raspado", curly: "Cacheado", sidepart: "De lado", pigtails: "Maria-chiquinha",
  tunic: "Túnica", plate: "Armadura de placas", leather: "Colete de couro", robe: "Manto", overalls: "Jardineira", vest: "Colete", coat: "Casaco", labcoat: "Jaleco", spacesuit: "Traje espacial", cyberjacket: "Jaqueta cibernética", shirt: "Camisa", dress: "Vestido", hooded_cloak: "Manto de ladino", chainmail: "Cota de malha",
  pants: "Calças", boots: "Botas", greaves: "Grevas", shorts: "Bermuda", skirt: "Saia", suit: "Calças espaciais", cyber: "Cargo futurista",
  knight_helm: "Elmo de cavaleiro", viking_helm: "Elmo viking", hood: "Capuz", wizard_hat: "Chapéu de mago", necro_cowl: "Capuz ancestral", bandana: "Bandana", tricorn: "Tricórnio", straw_hat: "Chapéu de palha", goggles: "Óculos de engenheiro", space_helmet: "Capacete espacial", cyber_visor: "Visor", cap: "Boné", turban: "Turbante", circlet: "Coroa", feather_hat: "Chapéu de explorador",
  beard: "Barba", glasses: "Óculos", eyepatch: "Tapa-olho", mask: "Máscara", scarf: "Cachecol", headphones: "Fones", cape: "Capa", tattered_cape: "Capa de aventureiro",
  round_shield: "Escudo redondo", kite_shield: "Escudo heráldico", buckler: "Broquel", tome: "Livro", lantern: "Lanterna", energy_shield: "Escudo de energia", sword: "Espada", greatsword: "Espada grande", axe: "Machado", spear: "Lança", bow: "Arco", crossbow: "Besta", staff: "Cajado", necro_staff: "Cajado ancestral", wand: "Varinha", dagger: "Adaga", hammer: "Martelo", wrench: "Chave", blaster: "Blaster", katana: "Katana", hoe: "Enxada", scythe: "Foice", cutlass: "Sabre", flask: "Poção", pickaxe: "Picareta", scanner: "Scanner",
};
function stored(key: string) { try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; } }
function persist(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Optional draft cache. */ } }
export default function CharacterEditor({ saved, memberId, close, done }: { saved: string | null; memberId: string; close: () => void; done: (value: string | null) => void }) {
  const baseline = migrateAvatar(readCharacter(saved));
  const key = "clube-avatar-v3:" + memberId;
  const [history, setHistory] = useState(() => {
    const cached = stored(key);
    const draft = cached?.previous === saved ? packSchema.safeParse(cached.draft).data : undefined;
    return { frames: [draft ?? baseline], index: 0 };
  });
  const [category, setCategory] = useState<PackKind>("hair");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reaction, setReaction] = useState(false);
  const [face, setFace] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  useEffect(() => {
    if (!optionsOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const sheet = document.querySelector<HTMLElement>(".studio-sheet")!;
    const buttons = () => Array.from(sheet.querySelectorAll<HTMLElement>("button,a[href]"));
    buttons()[0]?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOptionsOpen(false);
      if (event.key !== "Tab") return;
      const items = buttons(), first = items[0], last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    sheet.addEventListener("keydown", keydown);
    return () => { sheet.removeEventListener("keydown", keydown); previous?.focus(); };
  }, [optionsOpen]);
  const [group, setGroup] = useState(1);
  const [inspirations, setInspirations] = useState(false);
  const motion = useCharacterMotion();
  const cosmetics = useQuery<{ level: number }>("/progression/cosmetics");
  const level = cosmetics.data?.level ?? 0;
  const [seenLevel] = useState<number | null>(() => { const value = stored(key + ":seen-level"); return typeof value === "number" ? value : null; });
  useEffect(() => {
    if (cosmetics.data) persist(key + ":seen-level", level);
  }, [cosmetics.data, key, level]);
  const draft = history.frames[history.index];
  function apply(value: PackCharacter) {
    const next = value;
    if (motion && !matchMedia("(prefers-reduced-motion: reduce)").matches) navigator.vibrate?.(8);
    setHistory(old => ({ frames: [...old.frames.slice(0, old.index + 1), next], index: old.index + 1 }));
    persist(key, { previous: saved, draft: next });
  }
  function undo(delta: number) {
    const index = Math.max(0, Math.min(history.frames.length - 1, history.index + delta));
    setHistory({ ...history, index });
    persist(key, { previous: saved, draft: history.frames[index] });
  }
  function randomize() {
    const next = { ...draft };
    for (const kind of packKinds) {
      const options = packOptions(kind).filter(id => (packUnlock(id) ?? 0) <= level);
      next[kind] = options[Math.floor(Math.random() * options.length)];
    }
    apply(next);
  }
  async function save() {
    setBusy(true); setError("");
    try {
      const result = await api<{ character: string | null }>("/profile/character", "PUT", { character: normalizePack(draft), previous: saved });
      invalidateQueries("/members", "/members/" + memberId, "/me", "/posts", "/notifications");
      persist(key, null); done(result.character);
    } catch (failure) { setError((failure as Error).message); setBusy(false); }
  }
  async function download() {
    try { const blob = await exportAvatar(draft); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "clube-dos-gamers-avatar.png"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
    catch (failure) { setError((failure as Error).message); }
  }
  const groups: { name: string; icon: string; kinds: PackKind[] }[] = [
    { name: "Corpo", icon: "♟", kinds: ["body"] }, { name: "Cabelo", icon: "✦", kinds: ["hair", "accessory"] },
    { name: "Roupas", icon: "▣", kinds: ["torso", "legs"] }, { name: "Equipamentos", icon: "⚔", kinds: ["weapon", "offhand", "accessory"] },
    { name: "Extras", icon: "♛", kinds: ["head", "cape"] },
  ];
  useEffect(() => { const library = document.querySelector(".studio-library"); if (library) library.scrollTop = 0; }, [category, inspirations]);
  const hairPalette = category === "hair" || category === "accessory" && group === 1;
  const colorFields = hairPalette ? ["hairColor"] as const : ["body", "weapon"].includes(category) ? [] : ["primary", "secondary"] as const;
  const paletteNames: Record<string, string> = { black: "Preto", brown: "Castanho", blonde: "Loiro", red: "Vermelho", silver: "Prateado", blue: "Azul", pink: "Rosa", green: "Verde", white: "Branco", yellow: "Amarelo", purple: "Roxo", forest: "Verde-floresta", crimson: "Carmesim", teal: "Turquesa", navy: "Azul-marinho", tan: "Areia", gray: "Cinza", orange: "Laranja", leather: "Couro", gold: "Ouro", steel: "Aço" };
  const paletteName = (id: string) => id.split("_").map(part => paletteNames[part] ?? (part === "hair" || part === "cloth" ? "" : part)).filter(Boolean).join(" ");
  const ramps = Object.keys(avatarPack.ramps).filter(id => hairPalette ? id.startsWith("hair_") : id.startsWith("cloth_"));
  const preview = { ...draft, head: group === 1 || category === "body" ? "none" : draft.head,
    hair: category === "body" ? "none" : draft.hair,
    accessory: category === "body" ? "none" : draft.accessory,
    weapon: ["torso", "legs", "body"].includes(category) ? "none" : draft.weapon,
    offhand: ["torso", "legs", "body"].includes(category) ? "none" : draft.offhand,
    cape: category === "torso" ? "none" : draft.cape };
  const looks: { name: string; parts: Partial<PackCharacter> }[] = [
    { name: "Guerreiro", parts: { torso: "plate", legs: "greaves", weapon: "sword", offhand: "round_shield" } },
    { name: "Mago", parts: { torso: "robe", legs: "robe", head: "wizard_hat", weapon: "staff", offhand: "tome" } },
    { name: "Ladino", parts: { torso: "hooded_cloak", legs: "boots", head: "hood", weapon: "dagger" } },
    { name: "Espacial", parts: { torso: "spacesuit", legs: "suit", head: "space_helmet", weapon: "scanner" } },
    { name: "Casual", parts: { torso: "shirt", legs: "pants", head: "none", weapon: "none", offhand: "none" } },
    { name: "Cavaleiro", parts: { torso: "chainmail", legs: "greaves", head: "knight_helm", weapon: "sword", offhand: "kite_shield" } },
    { name: "Aventureiro", parts: { torso: "leather", legs: "boots", head: "feather_hat", weapon: "bow" } },
    { name: "Misterioso", parts: { torso: "robe", legs: "robe", head: "hood", cape: "tattered_cape", weapon: "staff" } },
    { name: "Futurista", parts: { torso: "cyberjacket", legs: "cyber", head: "cyber_visor", weapon: "blaster" } },
  ];
  return <section className="avatar-studio" aria-label="Estúdio de avatar">
    <header className="studio-header"><button className="text-button" aria-label="Voltar" onClick={close}>‹</button><h1>Meu personagem</h1><button className="text-button" aria-label="Opções" onClick={() => setOptionsOpen(true)}>•••</button><button className="primary" disabled={busy} onClick={() => void save()}>{busy ? "Salvando…" : "Salvar"}</button></header>
    <ErrorBox error={error} />
    <div className="studio-layout"><aside className="studio-preview">
      <button className="studio-stage" aria-label="Reagir" onClick={() => { if (motion && !matchMedia("(prefers-reduced-motion: reduce)").matches) { setReaction(true); setTimeout(() => setReaction(false), 650); } }}><PackCanvas framing={!face && category === "torso" ? "torso" : !face && category === "legs" ? "legs" : undefined} celebrate={reaction} character={preview} face={!face && (group === 1 || ["head", "body"].includes(category))} /></button>
      <div className="studio-tools"><button className="text-button" onClick={randomize}>⚄ Aleatório</button><button className="text-button" aria-label="Desfazer" onClick={() => undo(-1)} disabled={!history.index}>↶</button><button className="text-button" aria-label="Refazer" onClick={() => undo(1)} disabled={history.index === history.frames.length - 1}>↷</button><button className="text-button" onClick={() => setFace(!face)}>{face ? "Contexto" : "Corpo inteiro"}</button><button className="text-button" aria-pressed={inspirations} onClick={() => setInspirations(!inspirations)}>Visuais</button></div>
    </aside><div className="studio-catalog">
      <nav className="studio-tabs studio-main-tabs" aria-label="Categorias do estúdio">{groups.map((entry, i) => <button key={entry.name} aria-pressed={group === i} onClick={() => { setGroup(i); setCategory(entry.kinds[0]); setInspirations(false); setFace(false); }}><span aria-hidden="true">{entry.icon}</span>{entry.name}</button>)}</nav>
      <nav className="studio-subtabs" aria-label="Peças">{groups[group].kinds.map(kind => <button key={kind} aria-pressed={category === kind} onClick={() => { setCategory(kind); setFace(false); }}>{labels[kind]}</button>)}</nav>
      <div className="studio-library">
      {inspirations ? <div className="studio-grid">{looks.map(look => <button className="studio-choice" key={look.name} onClick={() => { apply({ ...draft, ...look.parts }); setInspirations(false); }}><PackCanvas character={{ ...draft, ...look.parts }} still /><span>{look.name}</span></button>)}</div> : <>
      {category === "body" && <div className="studio-body-types">{(["male", "female"] as const).map((sex, i) => <button key={sex} aria-pressed={draft.sex === sex} onClick={() => apply({ ...draft, sex })}><PackCanvas character={{ ...draft, sex }} item="body" still /><span>{["Masculino", "Feminino"][i]}</span></button>)}</div>}
      <div className="studio-grid">{(category === "accessory" && group === 1 ? ["none", "beard"] : packOptions(category)).map(id => {
        const required = packUnlock(id); const locked = !!required && level < required;
        return <button className="studio-choice" key={id} aria-pressed={draft[category] === id} disabled={locked} title={locked ? "Nível " + required : names[id]} onClick={() => apply({ ...draft, [category]: id })}>
          {category === "body" ? <span className="studio-skin" style={{ background: (avatarPack.ramps as Record<string, string[]>)[id][2] }} /> : <PackCanvas character={{ ...draft, [category]: id }} item={category} still />}
          <span>{names[id] ?? id}</span>{required && <small>{!locked && seenLevel !== null && required > seenLevel ? "Novo · " : locked ? "🔒 Nível " : "✦ Nível "}{required}</small>}
        </button>;
      })}</div>
      <div className="studio-colors">{colorFields.map(field => <div key={field} role="group" data-caption={field === "hairColor" ? "Cor do cabelo" : field === "primary" ? "Cor principal" : "Detalhes"} aria-label={field === "hairColor" ? "Cor do cabelo" : field === "primary" ? "Cor principal" : "Detalhes"}>{ramps.map(id => <button className="studio-swatch" key={id} title={paletteName(id)} aria-label={(field === "secondary" ? "Detalhes " : "") + paletteName(id)} aria-pressed={draft[field] === id} style={{ background: (avatarPack.ramps as Record<string, string[]>)[id][2] }} onClick={() => apply({ ...draft, [field]: id })} />)}</div>)}</div>
      </>}
      </div>
    </div></div>
    {optionsOpen && <div className="studio-sheet-backdrop" onClick={() => setOptionsOpen(false)}><section role="dialog" aria-modal="true" aria-label="Opções do personagem" className="studio-sheet" onClick={e => e.stopPropagation()}><header><h2>Opções</h2><button className="text-button" onClick={() => setOptionsOpen(false)}>Fechar</button></header><button onClick={() => void download()}>Baixar PNG</button><button onClick={() => { apply(baseline); setOptionsOpen(false); }}>Restaurar</button><button aria-pressed={motion} onClick={() => setCharacterMotion(!motion)}>{motion ? "Pausar animações" : "Ativar animações"}</button>{(["idle_down", "walk_down", "attack_down"] as const).map((animation, i) => <button key={animation} aria-pressed={draft.animation === animation} onClick={() => apply({ ...draft, animation })}>{["Ocioso", "Caminhar", "Ação especial"][i]}</button>)}<a href="/assets/avatar-pack/LICENSE.txt" target="_blank" rel="noreferrer">RPG Pixel Pack · Jaineil Rana · CC0 e MIT</a></section></div>}
  </section>;
}
