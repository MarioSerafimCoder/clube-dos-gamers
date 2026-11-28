export const missionMetrics = ["played", "finished", "voted", "reviewed", "cycle"] as const;
export type MissionMetric = (typeof missionMetrics)[number];
export type MissionDefinition = {
  code: string;
  title: string;
  description: string;
  metric: MissionMetric;
  target: number;
  starts: number;
  ends: number;
  xp: number;
  collective?: boolean;
};
export type MissionProgress = MissionDefinition & {
  progress: number;
  contributed: boolean;
  rewardEarned: boolean;
};
const zone = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Fortaleza", year: "numeric", month: "2-digit", day: "2-digit",
});
const day = 86400;
export const weekLength = 7 * day;

export function weekStart(now: number) {
  const parts = zone.formatToParts(new Date(now * 1000));
  const component = (name: string) => Number(parts.find((part) => part.type === name)?.value);
  const localDate = new Date(Date.UTC(component("year"), component("month") - 1, component("day")));
  const daysFromMonday = (localDate.getUTCDay() + 6) % 7;
  return Math.floor(localDate.getTime() / 1000) - daysFromMonday * day + 3 * 3600;
}

type MissionTemplate = Omit<MissionDefinition, "starts" | "ends">;
const personal: MissionTemplate[] = [
  { code: "weekly-played", title: "Primeiro capítulo", description: "Experimente um título do acervo do clube pela primeira vez.", metric: "played", target: 1, xp: 20 },
  { code: "weekly-finished", title: "Até os créditos", description: "Registre o primeiro término de um jogo do acervo do clube.", metric: "finished", target: 1, xp: 35 },
  { code: "weekly-reviewed", title: "Vale a partida?", description: "Publique a primeira resenha de um título do acervo do clube.", metric: "reviewed", target: 1, xp: 25 },
  { code: "weekly-cycle", title: "Na mesma fase", description: "Experimente ou finalize um jogo de ciclo mensal.", metric: "cycle", target: 1, xp: 25 },
  { code: "weekly-voted", title: "Sua escolha conta", description: "Registre um voto em uma votação aberta do clube.", metric: "voted", target: 1, xp: 20 },
];

export function weeklyMissions(member: string, starts: number): MissionDefinition[] {
  const week = Math.floor(starts / weekLength);
  const offset = Array.from(member).reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 0);
  const rotation = [...personal.slice(week % personal.length), ...personal.slice(0, week % personal.length)];
  const main = rotation[offset % rotation.length];
  const alternative = rotation[(offset + 1) % rotation.length];
  const selected: MissionTemplate[] = [main, alternative, {
    code: "weekly-club", title: "Em companhia", description: "Juntem três registros de jogos experimentados ou finalizados entre os integrantes.",
    metric: "played", target: 3, xp: 30, collective: true,
  }];
  return selected.map((mission) => ({ ...mission, starts, ends: starts + weekLength }));
}
