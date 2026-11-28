import { useState } from "react";
import { characterPieces, defaultCharacter, readCharacter, type Character, type CharacterPiece } from "../shared/character";
import { api, invalidateQueries, useQuery } from "./api";
import { crownLevel } from "../shared/progression";
import { PixelCharacter, setCharacterMotion, useCharacterMotion, type Expression } from "./character";
import { ActionForm, Modal } from "./ui";

const tabs: { label: string; pieces: CharacterPiece[] }[] = [
  { label: "Corpo", pieces: ["body", "hair"] },
  { label: "Rosto", pieces: ["eyes", "mouth"] },
  { label: "Roupas", pieces: ["top", "bottom", "shoes"] },
  { label: "Acessórios", pieces: ["face", "head"] },
];

const labels: Record<CharacterPiece, string> = {
  body: "Tom de pele", hair: "Cabelo", eyes: "Olhos", mouth: "Boca", top: "Parte de cima",
  bottom: "Parte de baixo", shoes: "Calçado", face: "Rosto", head: "Cabeça",
};
const hairStyles: Record<string, string> = {
  short: "Curto", "side-part": "De lado", spiky: "Espetado", fringe: "Franja", curly: "Cacheado",
  afro: "Afro", bob: "Chanel", long: "Longo", ponytail: "Rabo de cavalo", bun: "Coque",
  buzz: "Raspado", mohawk: "Moicano", none: "Sem cabelo",
};
const hairColors = ["Preto", "Castanho", "Loiro", "Ruivo", "Grisalho", "Roxo"];
const options: Partial<Record<CharacterPiece, Record<string, string>>> = {
  eyes: { classic: "Clássicos", blue: "Azuis", green: "Verdes", brown: "Castanhos", wide: "Arregalados", sleepy: "Sonolentos", smile: "Alegres", sharp: "Atentos" },
  mouth: { neutral: "Neutra", smile: "Sorriso", grin: "Sorriso aberto", open: "Aberta", pout: "Bico", smirk: "Sorriso de canto" },
  top: { "tee-red": "Camiseta vermelha", "tee-blue": "Camiseta azul", "tee-green": "Camiseta verde", "tee-gold": "Camiseta dourada", "tee-white": "Camiseta branca", "hoodie-purple": "Moletom roxo", "hoodie-black": "Moletom preto", "hoodie-pink": "Moletom rosa", "jacket-denim": "Jaqueta jeans", "jacket-green": "Jaqueta verde", "striped-cream": "Listrada creme", "jersey-red": "Uniforme vermelho" },
  bottom: { "jeans-blue": "Jeans azul", "jeans-dark": "Jeans escuro", chinos: "Calça bege", "cargo-green": "Calça cargo verde", "shorts-red": "Bermuda vermelha", "shorts-blue": "Bermuda azul", "skirt-purple": "Saia roxa", "skirt-black": "Saia preta" },
  shoes: { "sneakers-white": "Tênis branco", "sneakers-red": "Tênis vermelho", "sneakers-blue": "Tênis azul", "boots-brown": "Botas marrons", "boots-black": "Botas pretas", "sneakers-green": "Tênis verde", sandals: "Sandálias", slippers: "Chinelos" },
  face: { none: "Nenhum", "round-glasses": "Óculos redondos", "square-glasses": "Óculos quadrados", sunglasses: "Óculos de sol", freckles: "Sardas", beard: "Barba", mustache: "Bigode" },
  head: { none: "Nenhum", "cap-red": "Boné vermelho", "cap-blue": "Boné azul", beanie: "Gorro", headphones: "Fones", crown: "Coroa", bandana: "Bandana" },
};

function randomCharacter(crown: boolean) {
  const next = { ...defaultCharacter };
  for (const piece of Object.keys(characterPieces) as CharacterPiece[]) {
    const ids = Object.keys(characterPieces[piece]).filter((id) => crown || piece !== "head" || id !== "crown");
    next[piece] = ids[Math.floor(Math.random() * ids.length)];
  }
  return next;
}

export default function CharacterEditor({
  saved, memberId, close, done,
}: {
  saved: string | null;
  memberId: string;
  close: () => void;
  done: (character: string | null) => void;
}) {
  const [original] = useState(() => readCharacter(saved));
  const [draft, setDraft] = useState(original ?? defaultCharacter);
  const [tab, setTab] = useState(0);
  const [color, setColor] = useState(() => draft.hair === "none" ? "01" : draft.hair.slice(-2));
  const [expression, setExpression] = useState<Expression>();
  const motion = useCharacterMotion();
  const cosmetics = useQuery<{ crown: boolean }>("/progression/cosmetics");
  const crown = cosmetics.data?.crown || original?.head === "crown";
  const style = draft.hair === "none" ? "none" : draft.hair.slice(0, -3);

  function change(piece: CharacterPiece, value: string) {
    setDraft((current) => ({ ...current, [piece]: value }));
    setExpression(undefined);
  }

  function useDraft(value: Character) {
    setDraft(value);
    if (value.hair !== "none") setColor(value.hair.slice(-2));
    setExpression(undefined);
  }

  return (
    <Modal title="Criar personagem" close={close}>
      <ActionForm submit={async (data) => {
        const character = data.get("operation") === "remove" ? null : draft;
        const result = await api<{ character: string | null }>("/profile/character", "PUT", { character, previous: saved });
        invalidateQueries("/members", "/members/" + memberId);
        done(result.character);
      }}>
        <div className="character-preview">
          <PixelCharacter character={draft} expression={expression} />
        </div>
        <div className="tabs character-tabs" aria-label="Partes do personagem">
          {tabs.map(({ label }, index) => (
            <button key={label} type="button" aria-pressed={index === tab} onClick={() => setTab(index)}>{label}</button>
          ))}
        </div>
        <div className="character-fields">
          {tabs[tab].pieces.map((piece) => piece === "hair" ? (
            <div key="hair" className="character-hair">
              <label>Cabelo
                <select value={style} onChange={(event) => {
                  const value = event.currentTarget.value;
                  change("hair", value === "none" ? "none" : value + "-" + color);
                }}>
                  {Object.entries(hairStyles).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
              <label>Cor do cabelo
                <select disabled={style === "none"} value={color} onChange={(event) => {
                  const value = event.currentTarget.value;
                  setColor(value);
                  change("hair", style + "-" + value);
                }}>
                  {hairColors.map((name, index) => <option key={name} value={"0" + (index + 1)}>{name}</option>)}
                </select>
              </label>
            </div>
          ) : (
            <label key={piece}>{labels[piece]}
              <select value={draft[piece]} onChange={(event) => change(piece, event.currentTarget.value)}>
                {Object.keys(characterPieces[piece]).map((id, index) => (
                  <option key={id} value={id} disabled={piece === "head" && id === "crown" && !crown}>
                    {piece === "head" && id === "crown" && !crown ? "Coroa · Nível " + crownLevel : options[piece]?.[id] ?? "Tom " + (index + 1)}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {tab === 1 && (
            <label>Prévia de reação
              <select value={expression ?? ""} onChange={(event) => setExpression(event.currentTarget.value as Expression || undefined)}>
                <option value="">Expressão escolhida</option>
                <option value="happy">Feliz</option>
                <option value="sad">Triste</option>
                <option value="surprised">Surpresa</option>
                <option value="celebrate">Comemoração</option>
              </select>
            </label>
          )}
        </div>
        <label className="check">
          <input type="checkbox" checked={motion} onChange={(event) => setCharacterMotion(event.currentTarget.checked)} />
          Animar personagens neste dispositivo
        </label>
        <div className="character-actions">
          <button type="button" className="secondary" onClick={() => useDraft(randomCharacter(Boolean(crown)))}>Aleatório</button>
          <button type="button" className="secondary" onClick={() => useDraft(original ?? defaultCharacter)}>Restaurar</button>
        </div>
        {original && <button type="submit" name="operation" value="remove" className="text-button">Voltar ao avatar anterior</button>}
      </ActionForm>
    </Modal>
  );
}
