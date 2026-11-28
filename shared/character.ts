import { z } from "zod";
import spriteMap from "./avatar-sprites.json";

const { categories } = spriteMap;

const piece = (options: Record<string, number>) =>
  z.string().max(32).refine((id) => Object.hasOwn(options, id));

export const characterSchema = z.strictObject({
  version: z.literal(1),
  body: piece(categories.body),
  hair: piece(categories["hair-front"]),
  eyes: piece(categories.eyes),
  mouth: piece(categories.mouth),
  top: piece(categories.top),
  bottom: piece(categories.bottom),
  shoes: piece(categories.shoes),
  face: piece(categories["face-accessory"]),
  head: piece(categories["head-accessory"]),
});

export type Character = z.infer<typeof characterSchema>;
export type CharacterPiece = Exclude<keyof Character, "version">;

export const characterPieces = {
  body: categories.body,
  hair: categories["hair-front"],
  eyes: categories.eyes,
  mouth: categories.mouth,
  top: categories.top,
  bottom: categories.bottom,
  shoes: categories.shoes,
  face: categories["face-accessory"],
  head: categories["head-accessory"],
} satisfies Record<CharacterPiece, Record<string, number>>;

export const defaultCharacter: Character = {
  version: 1,
  body: "skin-01",
  hair: "short-01",
  eyes: "classic",
  mouth: "smile",
  top: "tee-green",
  bottom: "jeans-blue",
  shoes: "sneakers-white",
  face: "none",
  head: "none",
};

export function readCharacter(raw?: string | null): Character | null {
  if (!raw) return null;
  try {
    return characterSchema.safeParse(JSON.parse(raw)).data ?? null;
  } catch {
    return null;
  }
}
