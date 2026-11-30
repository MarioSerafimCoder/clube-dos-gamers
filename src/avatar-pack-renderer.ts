// Composition and palette replacement adapted from RPG Pixel Pack docs/app.js.
// Copyright (c) 2026 Jaineil Rana (JaKing). MIT. See assets/avatar-pack/LICENSE.txt.
import { avatarPack, normalizePack, type PackCharacter, type PackKind } from "../shared/avatar-pack";
const images = new Map<string, Promise<HTMLImageElement>>();
const recolors = new Map<string, Promise<HTMLCanvasElement>>();
const compositions = new Map<string, Promise<HTMLCanvasElement>>();
const compositionLimit = 12;
const recolorLimit = 24;
const imageLimit = 24;
function loadImage(path: string) {
  if (!images.has(path)) images.set(path, new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => { images.delete(path); reject(new Error("Sprite indisponível")); };
    image.src = path;
  }));
  const result = images.get(path)!;
  if (images.size > imageLimit) images.delete(images.keys().next().value!);
  return result;
}
const ramps = avatarPack.ramps as Record<string, string[]>;
const rgb = (hex: string) => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
async function layerImage(path: string, primary: string, secondary: string) {
  const key = path + primary + secondary;
  if (!recolors.has(key)) recolors.set(key, (async () => {
    const image = await loadImage(path);
    const canvas = document.createElement("canvas");
    canvas.width = image.width; canvas.height = image.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const colors = new Map<string, number[]>();
    for (const [keys, ramp] of [[avatarPack.palette_swap.primary_keys, ramps[primary]], [avatarPack.palette_swap.secondary_keys, ramps[secondary]]] as const) {
      keys.forEach((color, i) => colors.set(color.join(","), rgb(ramp[i])));
    }
    for (let i = 0; i < pixels.data.length; i += 4) {
      if (!pixels.data[i + 3]) continue;
      const color = colors.get([pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]].join(","));
      if (color) { pixels.data[i] = color[0]; pixels.data[i + 1] = color[1]; pixels.data[i + 2] = color[2]; }
    }
    ctx.putImageData(pixels, 0, 0);
    return canvas;
  })().catch(error => { recolors.delete(key); throw error; }));
  // Bound transformed sheets while browsing many colors.
  if (recolors.size > recolorLimit) recolors.delete(recolors.keys().next().value!);
  return recolors.get(key)!;
}
export async function composePack(input: PackCharacter) {
  const c = normalizePack(input);
  const key = "rpg-pixel-pack-v3:" + JSON.stringify(c);
  let result = compositions.get(key);
  if (!result) {
    result = (async () => {
      const layers = await Promise.all(avatarPack.layer_order.map(async kind => {
        const style = kind === "hair_back" ? c.hair === "long" ? "long" : "none" : c[kind as PackKind];
        if (style === "none") return null;
        const path = `/assets/avatar-pack/layers/${c.sex}/${kind}/${style}.png`;
        const tint = kind === "hair" || kind === "hair_back" || c.accessory === "beard" && kind === "accessory" ? c.hairColor : c.primary;
        return layerImage(path, tint, c.secondary);
      }));
      const canvas = document.createElement("canvas");
      canvas.width = 192; canvas.height = 576;
      const ctx = canvas.getContext("2d")!;
      for (const image of layers) if (image) ctx.drawImage(image, 0, 0);
      return canvas;
    })().catch((error) => { compositions.delete(key); throw error; });
    compositions.set(key, result);
    if (compositions.size > compositionLimit) compositions.delete(compositions.keys().next().value!);
  }
  return result;
}
export function drawPack(canvas: HTMLCanvasElement, sheet: HTMLCanvasElement, character: PackCharacter, elapsed = 0, face = false, celebrate = false) {
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  const animation = avatarPack.animations.find(item => item.name === (celebrate ? "attack_down" : character.animation))!;
  const frame = Math.floor(elapsed * animation.fps / 1000) % animation.frames;
  const crop = face ? { x: 5, y: 0, w: 22, h: 22 } : { x: 0, y: 0, w: 32, h: 32 };
  ctx.drawImage(sheet, frame * 32 + crop.x, animation.row * 32 + crop.y, crop.w, crop.h, 0, 0, canvas.width, canvas.height);
}
export async function exportAvatar(character: PackCharacter) {
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 256;
  drawPack(canvas, await composePack(character), character);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Export indisponível")), "image/png"));
}
