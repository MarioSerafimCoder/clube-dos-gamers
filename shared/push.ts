import { z } from "zod";

export const pushLabels = {
  polls: "Votações", cycles: "Jogo do mês", meetings: "Encontros", achievement: "Conquistas",
  mission: "Missões", challenge: "Desafios", admin: "Comunicados", mention: "Menções", comment: "Comentários",
} as const;
export type PushCategory = keyof typeof pushLabels;
export const pushCategories = Object.keys(pushLabels) as PushCategory[];
export const pushDefaults = {
  categories: pushCategories.filter((item) => item !== "comment"),
  quietStart: 22 * 60, quietEnd: 8 * 60, offset: -180,
};
const time = z.number().int().min(0).max(1439);
export const pushPreference = z.strictObject({
  categories: z.array(z.enum(pushCategories)).max(pushCategories.length),
  quietStart: time.nullable(), quietEnd: time.nullable(),
  offset: z.number().int().min(-840).max(840),
}).refine(({ quietStart, quietEnd }) => (quietStart === null) === (quietEnd === null));
export type PushPreference = z.infer<typeof pushPreference>;

export function afterQuiet(now: number, { quietStart, quietEnd, offset }: PushPreference) {
  if (quietStart === null || quietEnd === null || quietStart === quietEnd) return now;
  const local = ((Math.floor(now / 60) + offset) % 1440 + 1440) % 1440;
  const muted = quietStart < quietEnd ? local >= quietStart && local < quietEnd : local >= quietStart || local < quietEnd;
  return muted ? Math.floor(now / 60) * 60 + ((quietEnd - local + 1440) % 1440) * 60 : now;
}
