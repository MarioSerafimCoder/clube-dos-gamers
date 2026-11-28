import { z } from "zod";

export const themes = {
  retro: "Clube Retrô", arcade: "Arcade", monochrome: "Monocromático", "16-bit": "16 Bits", "32-bit": "32 Bits",
} as const;
export type Theme = keyof typeof themes;
export const appearanceSchema = z.strictObject({
  theme: z.enum(Object.keys(themes) as Theme[]),
  reducedMotion: z.boolean(), sound: z.boolean(), volume: z.number().int().min(0).max(100),
  haptic: z.boolean(),
});
export type Appearance = z.infer<typeof appearanceSchema>;
export const defaultAppearance: Appearance = {
  theme: "retro", reducedMotion: false, sound: false, volume: 30, haptic: false,
};
