import { z } from "zod";
export const featureLabels = {
  characters: "Avatares personalizados", journey: "Jornada, conquistas e missões", personal: "Diário, listas e recomendações",
  social: "Afinidade e desafios", memories: "Calendário, memórias e retrospectivas", webPush: "Web Push",
} as const;
export type Feature = keyof typeof featureLabels;
export const featureIds = Object.keys(featureLabels) as Feature[];
export const featureList = z.array(z.enum(featureIds)).max(featureIds.length);

export function apiFeature(path: string): Feature | undefined {
  if (path === "/api/profile/character") return "characters";
  const segment = path.split("/")[2];
  if (["progression", "missions"].includes(segment) || /^\/api\/admin\/missions\b/.test(path)) return "journey";
  if (["journal", "game-lists", "recommendations", "onboarding"].includes(segment)) return "personal";
  if (["affinity", "challenges"].includes(segment)) return "social";
  if (["memories", "retrospective", "calendar"].includes(segment) || /^\/api\/admin\/calendar\b/.test(path)) return "memories";
  if (segment === "push" && path !== "/api/push/unsubscribe") return "webPush";
}
export function pageFeature(path: string): Feature | undefined {
  path = path.split("?")[0];
  const [, section, , sub] = path.split("/");
  if (section === "perfil" && sub === "jornada") return "journey";
  if (["diario", "listas", "introducao"].includes(section) || path === "/jogos/recomendacoes") return "personal";
  if (section === "desafios") return "social";
  if (["memorias", "retrospectiva", "calendario"].includes(section)) return "memories";
}
