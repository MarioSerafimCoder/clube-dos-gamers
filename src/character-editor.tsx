import { useState } from "react";
import { readCharacter } from "../shared/character";
import { avatarPack, migrateAvatar, normalizePack, packKinds, packOptions, packSchema, packUnlock, type PackCharacter, type PackKind } from "../shared/avatar-pack";
import { api, invalidateQueries, useQuery } from "./api";
import { setCharacterMotion, useCharacterMotion } from "./character";
import PackCanvas from "./avatar-pack-canvas";
import { exportAvatar } from "./avatar-pack-renderer";
import { ErrorBox } from "./ui";
import "./avatar-studio.css";

const labels: Record<PackKind, string> = { body: "Pele", hair: "Cabelo", torso: "Roupas", legs: "Calças e calçados", head: "Chapéus", accessory: "Acessórios", cape: "Capas", offhand: "Escudos e livros", weapon: "Equipamentos" };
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
  const [face, setFace] = useState(false);
  const motion = useCharacterMotion();
  const cosmetics = useQuery<{ level: number }>("/progression/cosmetics");
  const level = cosmetics.data?.level ?? 0;
  const draft = history.frames[history.index];
  function apply(value: PackCharacter) {
    const next = normalizePack(value);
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
  const ramps = Object.keys(avatarPack.ramps).filter(id => !id.startsWith("skin_"));
  return <section className="avatar-studio" aria-label="Estúdio de avatar">
    <header className="studio-header"><button className="secondary" onClick={close}>Voltar</button><h1>Estúdio de avatar</h1><button className="primary" disabled={busy} onClick={() => void save()}>{busy ? "Salvando…" : "Salvar"}</button></header>
    <ErrorBox error={error} />
    <div className="studio-layout"><aside className="studio-preview card">
      <div className="studio-stage"><PackCanvas character={draft} face={face} /></div>
      <div className="studio-tools"><button className="secondary" onClick={randomize}>Aleatório</button><button className="secondary" onClick={() => undo(-1)} disabled={!history.index}>Desfazer</button><button className="secondary" onClick={() => undo(1)} disabled={history.index === history.frames.length - 1}>Refazer</button><button className="secondary" onClick={() => apply(baseline)}>Restaurar</button><button className="secondary" onClick={() => setFace(!face)}>{face ? "Corpo inteiro" : "Aproximar rosto"}</button><button className="secondary" onClick={() => void download()}>Baixar PNG</button></div>
      <label>Corpo<select aria-label="Corpo" value={draft.sex} onChange={e => apply({ ...draft, sex: e.target.value as PackCharacter["sex"] })}><option value="male">Masculino</option><option value="female">Feminino</option></select></label>
      <label>Movimento<select aria-label="Movimento" value={draft.animation} onChange={e => apply({ ...draft, animation: e.target.value as PackCharacter["animation"] })}><option value="idle_down">Ocioso</option><option value="walk_down">Caminhar</option><option value="attack_down">Ação especial</option></select></label>
      <label className="check"><input type="checkbox" checked={motion} onChange={e => setCharacterMotion(e.target.checked)} />Animar personagens neste dispositivo</label>
    </aside><div className="studio-catalog">
      <nav className="studio-tabs" aria-label="Categorias do estúdio">{packKinds.map(kind => <button key={kind} aria-pressed={category === kind} onClick={() => setCategory(kind)}>{labels[kind]}</button>)}</nav>
      {category === "hair" && avatarPack.hideHair.includes(draft.head) && <p>O capacete selecionado cobre o cabelo.</p>}
      <div className="studio-grid">{packOptions(category).map(id => {
        const required = packUnlock(id); const locked = !!required && level < required;
        return <button className="studio-choice" key={id} aria-pressed={draft[category] === id} disabled={locked} onClick={() => apply({ ...draft, [category]: id })}>
          <PackCanvas character={normalizePack({ ...draft, [category]: id })} still />
          <span>{names[id] ?? id}</span>{locked && <small>Nível {required}</small>}
        </button>;
      })}</div>
      <div className="studio-colors">{(["hairColor", "primary", "secondary"] as const).map((field, i) => <label key={field}>{["Cor do cabelo", "Cor principal", "Detalhes"][i]}<select aria-label={["Cor do cabelo", "Cor principal", "Detalhes"][i]} value={draft[field]} onChange={e => apply({ ...draft, [field]: e.target.value })}>{ramps.map(id => <option key={id} value={id}>{id.replace(/_/g, " ")}</option>)}</select></label>)}</div>
      <p className="muted">Arte RPG Pixel Pack · Jaineil Rana · CC0 <a href="/assets/avatar-pack/LICENSE.txt" target="_blank" rel="noreferrer">Licenças</a></p>
    </div></div>
  </section>;
}
