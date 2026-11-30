import { z } from "zod";
import { crownLevel } from "./progression";
import { bottomSpriteIds, expressionSpriteIds, hairSpriteIds, torsoSpriteIds } from "./avatar-assets";

export const studioUnlockLevels = { crown: crownLevel, laurel: 8 } as const;
export type StudioUnlock = keyof typeof studioUnlockLevels;

export function studioUnlockLevel(id: string) {
  return Object.hasOwn(studioUnlockLevels, id) ? studioUnlockLevels[id as StudioUnlock] : undefined;
}

export const studioOptions = {
  shape: ["compact", "swift", "sturdy", "tall"],
  skin: ["pearl", "sand", "peach", "amber", "olive", "bronze", "ochre", "copper", "umber", "walnut", "cocoa", "ebony"],
  hairStyle: ["crop", "swept", "spikes", "waves", "bob", "braids", "hawk", "cloud", "tail", "bun", "long", "shaved"],
  hairSprite: hairSpriteIds,
  torsoSprite: torsoSpriteIds,
  bottomSprite: bottomSpriteIds,
  expressionSprite: expressionSpriteIds,
  hairColor: ["ink", "coffee", "chestnut", "copper", "gold", "silver", "plum", "rose", "sage", "navy", "teal", "cream"],
  eyes: ["soft", "keen", "round", "sleepy", "bright", "mirth"],
  iris: ["brown", "blue", "green", "violet", "amber"],
  brow: ["flat", "arch", "bold", "slant"],
  nose: ["small", "wide", "bridge"],
  mouth: ["calm", "smile", "grin", "smirk", "open", "pout"],
  beard: ["none", "stubble", "mustache", "goatee", "full"],
  glasses: ["none", "round", "visor", "square"],
  head: ["none", "cap", "headphones", "hood", "wizard", "helmet", "beret", "crown", "laurel"],
  top: ["arcade", "jersey", "ranger", "robe", "armor", "sailor", "punk", "tech", "vest", "overalls", "apron", "hoodie"],
  bottom: ["jeans", "cargo", "shorts", "kilt", "leggings", "trousers"],
  shoes: ["sneakers", "boots", "sandals", "high-tops", "loafers"],
  gear: ["none", "controller", "trophy", "map", "staff", "shield", "book", "guitar", "handheld", "camera", "satchel", "brush"],
  personality: ["confident", "calm", "competitive", "playful", "shy", "rebel", "mysterious", "eager"],
  animation: ["breathe", "blink", "nod", "wave", "cheer", "victory", "surprise", "dance"],
  backdrop: ["plain", "arcade", "forest", "moon", "brick", "grid", "sunset", "studio"],
} as const;

export const studioSchema = z.strictObject({
  version: z.literal(2),
  shape: z.enum(studioOptions.shape), skin: z.enum(studioOptions.skin),
  hairStyle: z.enum(studioOptions.hairStyle), hairColor: z.enum(studioOptions.hairColor),
  hairSprite: z.enum(studioOptions.hairSprite).default("legacy"),
  torsoSprite: z.enum(studioOptions.torsoSprite).default("legacy"),
  bottomSprite: z.enum(studioOptions.bottomSprite).default("legacy"),
  expressionSprite: z.enum(studioOptions.expressionSprite).default("legacy"),
  eyes: z.enum(studioOptions.eyes), iris: z.enum(studioOptions.iris),
  brow: z.enum(studioOptions.brow), nose: z.enum(studioOptions.nose), mouth: z.enum(studioOptions.mouth),
  beard: z.enum(studioOptions.beard), glasses: z.enum(studioOptions.glasses), head: z.enum(studioOptions.head),
  top: z.enum(studioOptions.top), bottom: z.enum(studioOptions.bottom), shoes: z.enum(studioOptions.shoes),
  gear: z.enum(studioOptions.gear), personality: z.enum(studioOptions.personality),
  animation: z.enum(studioOptions.animation), backdrop: z.enum(studioOptions.backdrop),
});

export type StudioCharacter = z.infer<typeof studioSchema>;
export type StudioPiece = keyof typeof studioOptions;

export const studioDefault: StudioCharacter = {
  version: 2, shape: "compact", skin: "peach", hairStyle: "crop", hairColor: "coffee",
  hairSprite: "hair-01", torsoSprite: "torso-01", bottomSprite: "bottom-01", expressionSprite: "expression-02",
  eyes: "soft", iris: "brown", brow: "flat", nose: "small", mouth: "smile", beard: "none",
  glasses: "none", head: "none", top: "arcade", bottom: "jeans", shoes: "sneakers",
  gear: "none", personality: "calm", animation: "breathe", backdrop: "plain",
};
