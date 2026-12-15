import { z } from "zod";
export const featureLabels = {
  journey: "Jornada e conquistas", personal: "Acervo, listas e recomendações",
  social: "Compartilhamento social", memories: "Calendário e memórias", webPush: "Web Push",
} as const;
export type Feature = keyof typeof featureLabels;
export const featureIds = Object.keys(featureLabels) as Feature[];
export const featureList = z.array(z.enum(featureIds)).max(featureIds.length);

export function apiFeature(path: string, method = "GET"): Feature | undefined {
  const segment = path.split("/")[2];
  if (segment === "progression" || path === "/api/celebrations" ||
    /^\/api\/members\/[^/]+\/(featured|achievements)$/.test(path)) return "journey";
  if (!["GET", "HEAD"].includes(method) &&
      /^\/api\/catalog\/(?:games\/\d+\/(?:state|rating|reviews|experiences)(?:\/|$)|reviews\/)/.test(path)) return "personal";
  if (!["GET", "HEAD"].includes(method) && /^\/api\/games\/\d+\/preferences$/.test(path)) return "personal";
  if (path === "/api/recommendations/share") return "social";
  if (["collection", "collectibles", "game-lists", "recommendations", "onboarding"].includes(segment)) return "personal";
  if (["memories", "retrospective", "calendar"].includes(segment) || /^\/api\/admin\/calendar\b/.test(path)) return "memories";
  if (segment === "push" && path !== "/api/push/unsubscribe") return "webPush";
}
export function pageFeature(path: string): Feature | undefined {
  path = path.split("?")[0];
  const [, section, , sub] = path.split("/");
  if (section === "perfil" && (sub === "jornada" || sub === "conquistas")) return "journey";
  if (["listas", "introducao"].includes(section) || path === "/jogos/recomendacoes") return "personal";
  if (["memorias", "calendario"].includes(section)) return "memories";
}
