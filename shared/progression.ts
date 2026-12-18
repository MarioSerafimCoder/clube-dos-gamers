// XP já registrado por confirmação antes da descontinuação.
export const legacyChallengeXp = 20;

export const rarityNames = {
  common: "Comum", uncommon: "Incomum", rare: "Rara", epic: "Épica", legendary: "Lendária",
} as const;
export type Rarity = keyof typeof rarityNames;
export type Metric = "registered" | "character" | "played" | "finished" | "votes" |
  "reviews" | "cycles" | "platforms" | "genres" | "ratings" | "meetings";
export type Badge = {
  code: string;
  title: string;
  category: string;
  description: string;
  icon: string;
  metric: Metric;
  target: number;
  rarity: Rarity;
  xp: number;
  secret?: boolean;
};

const rarity: Rarity[] = ["common", "uncommon", "rare", "epic", "legendary"];
const xpByRarity = { common: 25, uncommon: 50, rare: 100, epic: 200, legendary: 350 };
type Milestone = readonly [target: number, title: string, legacyCode?: string];
function milestones(
  metric: Metric, category: string, icon: string, criterion: string, goals: readonly Milestone[],
): Badge[] {
  return goals.map(([target, title, code], index) => {
    const tier = rarity[Math.min(4, Math.floor(index * 5 / goals.length))];
    return {
      code: code ?? metric + "-" + target, title, category, icon, metric, target,
      secret: metric === "played" && target === 100,
      rarity: tier, xp: xpByRarity[tier], description: criterion.replace("{n}", String(target)),
    };
  });
}

export const badgeCatalog: Badge[] = [
  ...milestones("registered", "Comunidade", "user", "Conclua o cadastro", [[1, "Player One"]]),
  ...milestones("character", "Comunidade", "user", "Adicione uma foto de perfil e uma biografia", [[1, "Identidade desbloqueada"]]),
  ...milestones("played", "Exploração", "game", "Experimente {n} jogo(s) reconhecido(s) pelo clube", [
    [1, "Primeiro contato", "tried"], [3, "Mapa aberto"], [5, "Fora da rota"], [10, "Explorador retrô"],
    [25, "Desbravador"], [50, "Guia de cartuchos"], [100, "Arquivo vivo"],
  ]),
  ...milestones("finished", "Jogos", "check", "Finalize {n} jogo(s) reconhecido(s) pelo clube", [
    [1, "Missão cumprida", "finished"], [3, "Rumo aos créditos"], [5, "Chefes superados"], [10, "Final alternativo"],
    [25, "Maratona retrô"], [50, "Mestre dos créditos"], [100, "Lenda retrô"],
  ]),
  ...milestones("votes", "Participação", "check", "Vote em {n} votação(ões) de decisões do clube", [
    [1, "Escolha feita"], [3, "Minha vez"], [5, "Voto de confiança"], [10, "Voz da comunidade"],
    [15, "Decisões em grupo"], [25, "Conselho do clube"], [50, "Memória das urnas"],
  ]),
  ...milestones("reviews", "Comunidade", "comment", "Publique resenhas de {n} jogo(s) reconhecido(s) pelo clube", [
    [1, "Primeira resenha"], [3, "Caderno de crítica"], [5, "Recomendações em dia"],
    [10, "Crítico gamer"], [20, "Editor de cartuchos"],
  ]),
  ...milestones("cycles", "Dedicação", "calendar", "Participe de {n} ciclo(s) mensal(is)", [
    [1, "Jogo do mês"], [2, "Segunda rodada"], [3, "Trimestre retrô"], [6, "Seis capítulos"],
    [9, "Longa campanha"], [12, "Fiel ao clube"], [18, "Ano e meio de partidas"], [24, "Dois anos de histórias"],
  ]),
  ...milestones("platforms", "Exploração", "game", "Experimente jogos em {n} plataforma(s) cadastrada(s)", [
    [1, "Console ligado"], [2, "Troca de cartucho"], [3, "Estante variada"], [5, "Viajante de gerações"], [8, "Museu jogável"],
  ]),
  ...milestones("genres", "Exploração", "game", "Experimente jogos de {n} gênero(s) cadastrado(s)", [
    [1, "Gênero descoberto"], [2, "Outro estilo"], [3, "Sem gênero favorito"], [5, "Gosto variado"], [8, "Curadoria eclética"],
  ]),
  ...milestones("ratings", "Jogos", "heart", "Avalie {n} jogo(s) reconhecido(s) pelo clube", [
    [1, "Primeira nota"], [3, "Escala pessoal"], [5, "Olhar crítico"], [10, "Estrelas retrô"], [25, "Guia de avaliações"],
  ]),
  ...milestones("meetings", "Encontros", "people", "Tenha contribuições validadas em {n} encontro(s) do clube", [
    [1, "Ajuda no encontro"], [3, "Parceiro de mesa"], [6, "Encontros em equipe"], [12, "Ponto de apoio"], [24, "Guardião dos encontros"],
  ]),
];

const levelTitles = [
  "Player One", "Piloto de Menu", "Colecionador de Fichas", "Explorador de Cartuchos",
  "Caçador de Segredos", "Aliado do Clube", "Aventureiro 8 Bits", "Especialista 16 Bits",
  "Viajante de Gerações", "Guia de Consoles", "Veterano de Campanha", "Mestre de Fases",
  "Curador de Clássicos", "Navegador da Arcada", "Guardião da Estante", "Memória do Clube",
  "Mestre dos Encontros", "Historiador de Partidas", "Guardião Retrô", "Lenda do Clube",
];
const titles: [number, string][] = [
  ...levelTitles.map((title, index): [number, string] => [index + 1, title]),
  [25, "Guia da Guilda"], [35, "Mestre da Arcada"], [50, "Guardião de Gerações"],
  [65, "Cronista do Clube"], [75, "Lenda dos Consoles"], [90, "Patrimônio Retrô"], [100, "Lenda Nível 100"],
];
export function xpThreshold(level: number) {
  const k = level - 1;
  return Math.round(30 * k + 2.5 * k * (k - 1) + .01 * k * (k - 1) * (k - 2));
}
export const playerLevels = Array.from({ length: 100 }, (_, index) => {
  const level = index + 1;
  return { level, title: titles.filter(([milestone]) => milestone <= level).at(-1)![1], xp: xpThreshold(level) };
});
export const bezelLevel = 10;
export const profileFrameMilestones = [
  { level: 25, name: "Moldura de bronze", color: "#c99570" },
  { level: 50, name: "Moldura de prata", color: "#babae0" },
  { level: 75, name: "Moldura dourada", color: "#e7ba5b" },
  { level: 100, name: "Moldura lendária", color: "#e9a5ff" },
] as const;
export function playerLevel(xp: number) {
  return playerLevels.filter((entry) => xp >= entry.xp).at(-1) ?? playerLevels[0];
}

export type BadgeProgress = Omit<Badge, "metric" | "secret"> & {
  progress: number;
  earned: number | null;
};
export type EarnedBadge = Omit<Badge, "metric" | "secret"> & {
  earned: number;
  pinned: boolean;
};
export type ProfileProgress = {
  paused?: true;
  level: number;
  title: string;
  xp: number;
  played: number;
  credential: { number: number; joined: number } | null;
  badgeCodes: string[];
  badgeCount: number;
};
export type CredentialProgress = Omit<ProfileProgress, "played">;
export type PlayerProgress = {
  xp: number;
  level: (typeof playerLevels)[number];
  nextLevel: (typeof playerLevels)[number] | null;
  badges: BadgeProgress[];
  pinned: string[];
  rewards: { title: string; earned: number; xp: number }[];
};
