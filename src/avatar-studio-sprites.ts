import { studioOptions, type StudioCharacter } from "../shared/avatar-studio";

export type StudioSpriteAtlases = {
  body: HTMLImageElement;
  hair: HTMLImageElement;
  torso: HTMLImageElement;
  bottom: HTMLImageElement;
  expression: HTMLImageElement;
};

let spritesPromise: Promise<StudioSpriteAtlases> | undefined;
export function loadStudioSpriteAtlases() {
  spritesPromise ??= Promise.all([
    ["body", "/assets/avatar/body-sprites.png"],
    ["hair", "/assets/avatar/hair-sprites.png"],
    ["torso", "/assets/avatar/torso-sprites.png"],
    ["bottom", "/assets/avatar/bottom-sprites.png"],
    ["expression", "/assets/avatar/expression-sprites.png"],
  ].map(async ([name, url]) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    return [name, image] as const;
  })).then((entries) => Object.fromEntries(entries) as StudioSpriteAtlases)
    .catch((error) => { spritesPromise = undefined; throw error; });
  return spritesPromise;
}

export function usesStudioSprites(character: StudioCharacter) {
  return character.hairSprite !== "legacy" || character.torsoSprite !== "legacy" ||
    character.bottomSprite !== "legacy" || character.expressionSprite !== "legacy";
}

const tileCache = new Map<string, HTMLCanvasElement>();
const skinTones = ["#ffe0d0", "#f9d4ac", "#fabb9c", "#eeb084", "#cfab77", "#d49466", "#bf8953", "#ad6a4f", "#935d42", "#7d493f", "#613837", "#4e3033"];
const skies = ["#34314b", "#423058", "#344940", "#2c355c", "#573949", "#24454b", "#805063", "#4b4968"];

function spriteIndex(value: string, fallback: string) {
  const selected = value === "legacy" ? fallback : value;
  return Math.max(0, Number(selected.slice(-2)) - 1);
}

function colorize(source: number, target: number, channel: number) {
  const reference = [255, 210, 178][channel];
  return Math.max(0, Math.min(255, Math.round(source * target / reference)));
}

function tintedTile(atlas: HTMLImageElement, kind: "body" | "torso" | "bottom" | "expression", index: number, skinIndex: number) {
  const key = `${kind}:${index}:${skinIndex}`;
  const cached = tileCache.get(key);
  if (cached) return cached;
  const tile = document.createElement("canvas");
  tile.width = tile.height = 96;
  const ctx = tile.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(atlas, index % 8 * 96, Math.floor(index / 8) * 96, 96, 96, 0, 0, 96, 96);
  const pixels = ctx.getImageData(0, 0, 96, 96);
  const target = skinTones[skinIndex] ?? skinTones[2];
  const rgb = [1, 3, 5].map((offset) => parseInt(target.slice(offset, offset + 2), 16));
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
    const at = (y * 96 + x) * 4;
    if (pixels.data[at + 3] < 128) continue;
    const r = pixels.data[at], g = pixels.data[at + 1], b = pixels.data[at + 2];
    const skinPixel = kind === "body" || (kind !== "bottom" && (
      r > 105 && r - g > 7 && g - b > 4 && r - g < 100 && g - b < 90 &&
      (kind === "expression" || (y <= 26 && x >= 32 && x <= 64) || (y >= 36 && y <= 70 && (x <= 26 || x >= 70)))
    ));
    if (!skinPixel) continue;
    pixels.data[at] = colorize(r, rgb[0], 0);
    pixels.data[at + 1] = colorize(g, rgb[1], 1);
    pixels.data[at + 2] = colorize(b, rgb[2], 2);
  }
  ctx.putImageData(pixels, 0, 0);
  tileCache.set(key, tile);
  return tile;
}

function drawTile(ctx: CanvasRenderingContext2D, atlas: HTMLImageElement, index: number, x: number, y: number, width: number, height: number, tint?: HTMLCanvasElement) {
  const image = tint ?? atlas;
  if (tint) ctx.drawImage(image, x, y, width, height);
  else ctx.drawImage(image, index % 8 * 96, Math.floor(index / 8) * 96, 96, 96, x, y, width, height);
}

function polygon(ctx: CanvasRenderingContext2D, color: string, points: readonly (readonly [number, number])[]) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}

export function drawStudioSpriteCharacter(
  ctx: CanvasRenderingContext2D,
  c: StudioCharacter,
  atlases: StudioSpriteAtlases,
  time = 0,
  action?: StudioCharacter["animation"],
  face = false,
  detail?: "torso" | "bottom",
) {
  const scale = face ? 3 : detail ? 4 : 2;
  ctx.resetTransform();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 96, 96);
  const offsetX = face ? -24 : detail ? -48 : 0;
  const offsetY = face ? -3 : detail === "torso" ? -96 : detail === "bottom" ? -116 : 0;
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);

  const skinIndex = studioOptions.skin.indexOf(c.skin);
  const bg = skies[studioOptions.backdrop.indexOf(c.backdrop)] ?? skies[0];
  if (c.backdrop !== "plain") {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 48, 48);
    const accent = "#" + [1, 3, 5].map((offset) => Math.min(255, parseInt(bg.slice(offset, offset + 2), 16) + 20).toString(16).padStart(2, "0")).join("");
    ctx.fillStyle = accent;
    if (c.backdrop === "forest") for (const x of [4, 13, 35, 45]) polygon(ctx, accent, [[x, 32], [x + 6, 7], [x + 12, 32]]);
    else if (c.backdrop === "moon" || c.backdrop === "sunset") ctx.fillRect(31, 7, 11, 11);
    else {
      const spacing = c.backdrop === "grid" ? 7 : 11;
      for (let y = 4; y < 44; y += spacing) for (let x = y % 2 ? 0 : 4; x < 48; x += spacing) ctx.fillRect(x, y, c.backdrop === "brick" ? 8 : 2, 1);
    }
    ctx.fillStyle = "#00000028";
    ctx.fillRect(0, 42, 48, 6);
  }
  ctx.fillStyle = "#00000040";
  ctx.fillRect(13, 44, 22, 2);

  const move = action ?? c.animation;
  const step = Math.floor(time / 150);
  const moodIndex = studioOptions.personality.indexOf(c.personality);
  const bounce = time ? (Math.floor(time / [1200, 1600, 950, 780, 1500, 800, 1800, 850][moodIndex]!) % 2 ? 1 : 0) : 0;
  const sway = move === "dance" && time ? [0, 1, 0, -1][step % 4] : 0;
  const personalityPose = [
    { tilt: -0.025, x: 0, y: 0 }, { tilt: 0, x: 0, y: 0 },
    { tilt: 0.035, x: 1, y: 0 }, { tilt: 0.05, x: 0, y: -1 },
    { tilt: -0.045, x: -1, y: 0 }, { tilt: -0.035, x: 1, y: 0 },
    { tilt: 0.02, x: -1, y: 0 }, { tilt: 0.045, x: 0, y: 1 },
  ][moodIndex]!;
  const widths = [1, 0.92, 1.1, 0.94];
  const heights = [0.98, 1, 0.94, 1.05];
  const shapeIndex = studioOptions.shape.indexOf(c.shape);
  ctx.save();
  ctx.translate(sway, -bounce);
  ctx.translate(24, 44);
  ctx.rotate(personalityPose.tilt);
  ctx.translate(-24 + personalityPose.x, -44 + personalityPose.y);
  ctx.translate(24, 46);
  ctx.scale(widths[shapeIndex]!, heights[shapeIndex]!);
  ctx.translate(-24, -46);

  const body = tintedTile(atlases.body, "body", 0, skinIndex);
  drawTile(ctx, atlases.body, 0, 0, 0, 48, 48, body);
  const bottomIndex = spriteIndex(c.bottomSprite, "bottom-01");
  const torsoIndex = spriteIndex(c.torsoSprite, "torso-01");
  const faceIndex = spriteIndex(c.expressionSprite, "expression-02");
  const hairIndex = spriteIndex(c.hairSprite, "hair-01");
  const bottom = tintedTile(atlases.bottom, "bottom", bottomIndex, skinIndex);
  const torso = tintedTile(atlases.torso, "torso", torsoIndex, skinIndex);
  const expression = tintedTile(atlases.expression, "expression", faceIndex, skinIndex);
  // The base body is 48×48 logical pixels. Anchor the waist and neck by their
  // visible bounds, since the source clothing sprites have different padding.
  drawTile(ctx, atlases.bottom, bottomIndex, 14, 34, 20, 12, bottom);
  drawTile(ctx, atlases.torso, torsoIndex, 11, 25.5, 26, 18, torso);

  const blinkFrame = move === "blink" && time % 850 > 680;
  let shownExpression = faceIndex;
  if (time && (move === "cheer" || move === "victory" || move === "wave")) shownExpression = 3;
  else if (time && move === "surprise") shownExpression = 8;
  else if (blinkFrame) shownExpression = 27;
  else if (move === "dance" && time) shownExpression = 4;
  const faceTile = shownExpression === faceIndex ? expression : tintedTile(atlases.expression, "expression", shownExpression, skinIndex);
  drawTile(ctx, atlases.expression, shownExpression, 10, -0.5, 28, 36, faceTile);
  drawTile(ctx, atlases.hair, hairIndex, 8, -4, 32, 38);
  ctx.restore();
  ctx.resetTransform();
}
