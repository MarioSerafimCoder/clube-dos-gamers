import { z } from "zod";
export const featureLabels = {
  characters: "Avatares personalizados", journey: "Jornada e conquistas", personal: "Acervo, listas e recomendações",
  social: "Compartilhamento social", memories: "Calendário e memórias", webPush: "Web Push",
} as const;
export type Feature = keyof typeof featureLabels;
export const featureIds = Object.keys(featureLabels) as Feature[];
export const featureList = z.array(z.enum(featureIds)).max(featureIds.length);

export function apiFeature(path: string): Feature | undefined {
  if (path === "/api/profile/character") return "characters";
  const segment = path.split("/")[2];
  if (segment === "progression") return "journey";
  if (["collection", "game-lists", "recommendations", "onboarding"].includes(segment)) return "personal";
  if (["memories", "retrospective", "calendar"].includes(segment) || /^\/api\/admin\/calendar\b/.test(path)) return "memories";
  if (segment === "push" && path !== "/api/push/unsubscribe") return "webPush";
}
export function pageFeature(path: string): Feature | undefined {
  path = path.split("?")[0];
  const [, section, , sub] = path.split("/");
  if (section === "perfil" && sub === "jornada") return "journey";
  if (["listas", "introducao"].includes(section) || path === "/jogos/recomendacoes") return "personal";
  if (["memorias", "calendario"].includes(section)) return "memories";
}
