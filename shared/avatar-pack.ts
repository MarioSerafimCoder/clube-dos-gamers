import { z } from "zod";
import manifest from "./avatar-pack.json";
import type { SavedCharacter } from "./character";

export const avatarPack = manifest;
export const packKinds = ["body", "hair", "torso", "legs", "head", "accessory", "cape", "offhand", "weapon"] as const;
export type PackKind = typeof packKinds[number];
export function packOptions(kind: PackKind): string[] {
  const styles = manifest.layers[kind].styles;
  const values = Array.isArray(styles) ? [...styles] : Object.keys(styles);
  return kind === "body" || kind === "torso" || kind === "legs" ? values : ["none", ...values];
}
const item = (kind: PackKind) => z.string().max(32).refine(id => packOptions(kind).includes(id));
const color = z.string().max(32).refine(id => Object.hasOwn(manifest.ramps, id));
export const packSchema = z.strictObject({
  version: z.literal(3), sex: z.enum(["male", "female"]),
  body: item("body"), hair: item("hair"), torso: item("torso"), legs: item("legs"),
  head: item("head"), accessory: item("accessory"), cape: item("cape"),
  offhand: item("offhand"), weapon: item("weapon"),
  hairColor: color, primary: color, secondary: color,
  animation: z.enum(["idle_down", "walk_down", "attack_down"]),
});
export type PackCharacter = z.infer<typeof packSchema>;
export const packDefault: PackCharacter = {
  version: 3, sex: "male", body: "skin_light", hair: "spiky", torso: "cyberjacket",
  legs: "cyber", head: "none", accessory: "none", cape: "none", offhand: "none", weapon: "none",
  hairColor: "hair_blue", primary: "cloth_blue", secondary: "cloth_white", animation: "idle_down",
};
export function packUnlock(id: string): number | undefined {
  return (manifest.unlocks as Record<string, number>)[id];
}
export function normalizePack(character: PackCharacter): PackCharacter {
  return {
    ...character,
    hair: manifest.hideHair.includes(character.head) ? "none" : character.hair,
    accessory: manifest.closedHelmets.includes(character.head) ? "none" : character.accessory,
    offhand: manifest.twoHanded.includes(character.weapon) ? "none" : character.offhand,
  };
}
export function migrateAvatar(character?: SavedCharacter | null): PackCharacter {
  if (character?.version === 3) return normalizePack(character);
  if (!character) return { ...packDefault };
  const skin = character.version === 1 ? Number(character.body.slice(-2)) - 1
    : ["pearl","sand","peach","amber","olive","bronze","ochre","copper","umber","walnut","cocoa","ebony"].indexOf(character.skin);
  return {
    ...packDefault,
    body: packOptions("body")[Math.min(5, Math.max(0, Math.floor(skin / 2)))],
    head: character.head === "crown" ? "circlet" : character.head === "laurel" ? "circlet" : "none",
  };
}
