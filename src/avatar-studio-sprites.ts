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

const cell = 96;
type SpriteKind = keyof StudioSpriteAtlases;
type SpriteTile = { canvas: HTMLCanvasElement; pixels: ImageData };
type Box = { x: number; y: number; width: number; height: number };
const tileCache = new WeakMap<HTMLImageElement, Map<number, SpriteTile>>();
const tintCache = new WeakMap<SpriteTile, Map<number, HTMLCanvasElement>>();
const fitCache = new WeakMap<SpriteTile, Box>();
const skinTones = ["#ffe0d0", "#f9d4ac", "#fabb9c", "#eeb084", "#cfab77", "#d49466", "#bf8953", "#ad6a4f", "#935d42", "#7d493f", "#613837", "#4e3033"];
const skies = ["#34314b", "#423058", "#344940", "#2c355c", "#573949", "#24454b", "#805063", "#4b4968"];
// Inclusive scan lines around exposed skin in the illustrated pants.
const bottomSkinRows: Readonly<Partial<Record<number, readonly [number, number]>>> = {
  2: [54, 63], 5: [34, 48], 9: [52, 62], 18: [48, 56],
  20: [65, 86], 34: [57, 86], 39: [34, 64],
};

function spriteIndex(value: string, fallback: string) {
  const selected = value === "legacy" ? fallback : value;
  return Math.max(0, Number(selected.slice(-2)) - 1);
}

function colorize(source: number, target: number, channel: number) {
  const reference = [255, 210, 178][channel];
  return Math.max(0, Math.min(255, Math.round(source * target / reference)));
}

function spriteTile(atlas: HTMLImageElement, index: number): SpriteTile {
  let tiles = tileCache.get(atlas);
  if (!tiles) tileCache.set(atlas, tiles = new Map());
  const cached = tiles.get(index);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = cell;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(atlas, index % 8 * cell, Math.floor(index / 8) * cell, cell, cell, 0, 0, cell, cell);
  const tile = { canvas, pixels: ctx.getImageData(0, 0, cell, cell) };
  tiles.set(index, tile);
  return tile;
}

function tintedTile(tile: SpriteTile, kind: SpriteKind, skinIndex: number, skinRows?: readonly [number, number]) {
  const neutralSkin = studioOptions.skin.indexOf("peach");
  if (skinIndex === neutralSkin) return tile.canvas;
  let variants = tintCache.get(tile);
  if (!variants) tintCache.set(tile, variants = new Map());
  const cached = variants.get(skinIndex);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = cell;
  const ctx = canvas.getContext("2d")!;
  const pixels = new ImageData(new Uint8ClampedArray(tile.pixels.data), cell, cell);
  const target = skinTones[skinIndex] ?? skinTones[2];
  const rgb = [1, 3, 5].map((offset) => parseInt(target.slice(offset, offset + 2), 16));
  for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
    const at = (y * cell + x) * 4;
    if (pixels.data[at + 3] < 128) continue;
    const r = pixels.data[at], g = pixels.data[at + 1], b = pixels.data[at + 2];
    const peach = r > 105 && r - g > 7 && g - b > 4 && r - g < 92 && g >= r * 0.66 && b >= r * 0.48;
    const exposed = kind === "torso"
      ? (y <= 28 && x >= 31 && x <= 65) || (y >= 48 && (x <= 23 || x >= 73))
      : kind === "hair"
        ? y >= 49 && x >= 55
        : kind === "bottom"
          ? skinRows && y >= skinRows[0] && y <= skinRows[1] && (x < 43 || x > 54)
          : true;
    if (!peach || !exposed) continue;
    pixels.data[at] = colorize(r, rgb[0], 0);
    pixels.data[at + 1] = colorize(g, rgb[1], 1);
    pixels.data[at + 2] = colorize(b, rgb[2], 2);
  }
  ctx.putImageData(pixels, 0, 0);
  variants.set(skinIndex, canvas);
  return canvas;
}

function hasPixel(tile: SpriteTile, x: number, y: number) {
  return tile.pixels.data[(y * cell + x) * 4 + 3] >= 128;
}

function rowBounds(tile: SpriteTile, y: number) {
  let left = 0, right = cell - 1;
  while (left <= right && !hasPixel(tile, left, y)) left++;
  while (right >= left && !hasPixel(tile, right, y)) right--;
  return { x: left, width: right - left + 1 };
}

// Measure the seam through the middle of the piece. Detached emoji, raised
// armor shoulders and long sleeves do not set the neck, chin or waist height.
function fitBounds(tile: SpriteTile, kind: "bottom" | "torso" | "expression"): Box {
  const cached = fitCache.get(tile);
  if (cached) return cached;
  const middle = kind === "bottom" ? [39, 47, 55] : [42, 47, 52];
  const tops = middle.map((x) => {
    let y = 0;
    while (y < cell && !hasPixel(tile, x, y)) y++;
    return y;
  });
  const top = Math.max(...tops);
  let bottom = cell - 1;
  while (bottom > top && !(kind === "bottom" ? rowBounds(tile, bottom).width : middle.some((x) => hasPixel(tile, x, bottom)))) bottom--;
  const probe = kind === "bottom" ? top + 5
    : kind === "torso" ? top + 6
    : top + Math.round((bottom - top) * 0.70);
  const { x, width } = rowBounds(tile, probe);
  const box = { x, y: top, width, height: bottom - top + 1 };
  fitCache.set(tile, box);
  return box;
}

const chin = 23.45;
const waist = 33.25;
const sole = 45.5;

function fitSprite(source: Box, centerX: number, top: number, width: number, height: number): Box {
  const scaleX = width / source.width;
  const scaleY = height / source.height;
  return {
    x: centerX - (source.x + source.width / 2) * scaleX,
    y: top - source.y * scaleY,
    width: cell * scaleX,
    height: cell * scaleY,
  };
}

// The opening above the eyes is the reference, not the center of the atlas
// cell. A side ponytail, bun or hat brim can extend well beyond that opening.
const hairFits = [
  [48, 65, 21.4], [47, 65, 21.4], [48, 66, 21.4], [48, 64, 21.4],
  [49, 65, 21.4], [48, 65, 21.4], [48, 65, 21.4], [48, 65, 21.4],
  [48, 62, 20.8], [48, 64, 20.8], [48, 64, 20.8], [48, 62, 20.8],
  [48, 64, 20.8], [48, 62, 20.8], [48, 62, 20.8], [47, 60, 21.2],
  [48, 60, 21.2], [48, 56, 21.2], [47, 56, 20.8], [40, 49, 20.4],
  [43, 51, 20.2], [48, 64, 20.6], [48, 46, 20.6], [48, 61, 21.4],
  [40, 55, 20.6], [45, 51, 21.0], [48, 59, 21.2], [48, 54, 21.2],
  [48, 61, 21.2], [48, 63, 21.2], [48, 64, 21.2], [48, 62, 21.2],
  [48, 62, 21.0], [48, 64, 21.0], [44, 59, 21.0], [48, 64, 21.0],
  [48, 59, 21.0], [49, 61, 21.6], [44, 55, 21.0], [45, 56, 21.0],
] as const;
const exposedHair = new Set([18, 24, 28, 29, 30, 31]);

function drawBox(ctx: CanvasRenderingContext2D, image: HTMLCanvasElement, box: Box) {
  ctx.drawImage(image, box.x, box.y, box.width, box.height);
}

function drawDetail(ctx: CanvasRenderingContext2D, tile: SpriteTile, image: HTMLCanvasElement, kind: "torso" | "bottom") {
  const { y, height } = fitBounds(tile, kind);
  const scale = 78 / Math.max(82, height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 48 - cell * scale / 2, 48 - (y + height / 2) * scale, cell * scale, cell * scale);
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
  ctx.resetTransform();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const skinIndex = studioOptions.skin.indexOf(c.skin);
  const bottomIndex = spriteIndex(c.bottomSprite, "bottom-01");
  const bottom = spriteTile(atlases.bottom, bottomIndex);
  const skinRows = bottomSkinRows[bottomIndex];
  const bottomImage = skinRows ? tintedTile(bottom, "bottom", skinIndex, skinRows) : bottom.canvas;
  const torso = spriteTile(atlases.torso, spriteIndex(c.torsoSprite, "torso-01"));
  const torsoImage = tintedTile(torso, "torso", skinIndex);
  if (detail) {
    drawDetail(ctx, detail === "torso" ? torso : bottom, detail === "torso" ? torsoImage : bottomImage, detail);
    return;
  }

  // Keep the shoulders and upper chest in profile portraits.
  const scale = face ? 3 : 2;
  const rasterScale = scale * ctx.canvas.width / 96;
  ctx.setTransform(rasterScale, 0, 0, rasterScale, 0, 0);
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
  if (!face && c.backdrop !== "plain") {
    ctx.fillStyle = "#00000040";
    ctx.fillRect(17, sole, 14, 1);
  }
  if (face) ctx.translate(48 / scale - 24, -0.4);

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
  const heights = [1, 1.015, 0.95, 1.035];
  const shapeIndex = studioOptions.shape.indexOf(c.shape);
  ctx.save();
  ctx.translate(sway, -bounce);
  ctx.translate(24, 44);
  ctx.rotate(personalityPose.tilt);
  ctx.translate(-24 + personalityPose.x, -44 + personalityPose.y);
  ctx.translate(24, 46);
  ctx.scale(widths[shapeIndex]!, heights[shapeIndex]!);
  ctx.translate(-24, -46);

  const faceIndex = spriteIndex(c.expressionSprite, "expression-02");
  const hairIndex = spriteIndex(c.hairSprite, "hair-01");
  const collar = fitBounds(torso, "torso");
  // Collars vary in depth and shape. Center on the opening, while keeping the
  // published atlas scale for the shoulders and hands.
  drawBox(ctx, bottomImage, fitSprite(fitBounds(bottom, "bottom"), 24, waist, 10.25, sole - waist));
  // Bury the top outline of the collar under the jaw. The illustrated collar
  // already contains the neck or fabric that should appear below the chin.
  const collarTop = chin - 1.55;
  const torsoFit = fitSprite(
    { ...collar, x: collar.x + collar.width / 2 - 41, width: 82 },
    24, collarTop, 16.5, waist + 1.15 - collarTop,
  );
  drawBox(ctx, torsoImage, torsoFit);

  const blinkFrame = move === "blink" && time % 850 > 680;
  let shownExpression = faceIndex;
  if (time && (move === "cheer" || move === "victory" || move === "wave")) shownExpression = 3;
  else if (time && move === "surprise") shownExpression = 8;
  else if (blinkFrame) shownExpression = 27;
  else if (move === "dance" && time) shownExpression = 4;
  const expression = spriteTile(atlases.expression, shownExpression);
  const faceFit = fitSprite(fitBounds(expression, "expression"), 24, chin - 14.8, 15.7, 14.8);
  const faceImage = tintedTile(expression, "expression", skinIndex);
  if (shownExpression === 3) {
    // This expression has a separate emphasis mark above the right temple.
    ctx.drawImage(faceImage, 0, 0, 65, 33, faceFit.x, faceFit.y, faceFit.width * 65 / cell, faceFit.height * 33 / cell);
    ctx.drawImage(faceImage, 0, 33, cell, 63, faceFit.x, faceFit.y + faceFit.height * 33 / cell, faceFit.width, faceFit.height * 63 / cell);
    // Preserve the right corner of the head without the diagonal rays.
    ctx.drawImage(faceImage, 65, 25, 7, 8, faceFit.x + faceFit.width * 65 / cell, faceFit.y + faceFit.height * 25 / cell, faceFit.width * 7 / cell, faceFit.height * 8 / cell);
  } else {
    drawBox(ctx, faceImage, faceFit);
  }

  const hair = spriteTile(atlases.hair, hairIndex);
  const [hairlineX, hairlineY, hairWidth] = hairFits[hairIndex];
  const hairScaleX = hairWidth / 82;
  const hairScaleY = hairScaleX * 0.90;
  const hairImage = exposedHair.has(hairIndex) ? tintedTile(hair, "hair", skinIndex) : hair.canvas;
  drawBox(ctx, hairImage, {
    x: 24 - hairlineX * hairScaleX,
    y: 14.9 - hairlineY * hairScaleY,
    width: cell * hairScaleX,
    height: cell * hairScaleY,
  });
  if (shownExpression === 3 || shownExpression === 5) {
    const { canvas: rays } = spriteTile(atlases.expression, 3);
    // The rays are foreground decoration, independent of the hair silhouette.
    ctx.drawImage(rays, 66, 7, 23, 18, 31.7, 3.3, 4.7, 3.7);
    ctx.drawImage(rays, 76, 25, 13, 8, 33.75, 7, 2.65, 1.65);
  }
  ctx.restore();
  ctx.resetTransform();
}
