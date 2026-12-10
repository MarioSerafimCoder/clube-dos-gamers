import { z } from "zod";
import { id, short } from "./contracts";
export const gameListInput = z.strictObject({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(400),
  ordered: z.boolean(),
  shared: z.boolean(),
});
export const gameListItemInput = z.strictObject({
  provider: z.enum(["club", "igdb"]),
  game: id,
  title: short,
  cover: z.string().max(300).regex(/^https:\/\/images\.igdb\.com\/igdb\/image\/upload\/t_cover_(small|big)\/[a-z0-9]+\.jpg$/).nullable(),
});
export type GameListInput = z.infer<typeof gameListInput>;
export type GameListItem = Omit<z.infer<typeof gameListItemInput>, "cover"> & { cover: string | null; id: number };
export type GameList = GameListInput & {
  id: number; owner: string; revision: number; created: number; count: number; covers: string[];
};
export type GameListDetail = GameList & { items: (GameListItem & { favorite: number; saved: number })[] };
