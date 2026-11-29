import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// sharp is already locked as a Miniflare development dependency; this offline asset script adds no runtime dependency.
const requireMiniflare = createRequire(createRequire(import.meta.url).resolve("miniflare"));
const sharp = requireMiniflare("sharp");
const args = process.argv.slice(2);
const value = (name) => {
  const index = args.indexOf(name);
  return index < 0 ? undefined : args[index + 1];
};
const first = value("--sheet30"), second = value("--sheet26");
if (!first || !second) throw new Error("Uso: pnpm exec node scripts/extract-achievement-icons.mjs --sheet30 <sprite-sheet.png> --sheet26 <achievements-31-56.png>");

const definitions = [
  { file: first, key: "sprite-sheet-retro", columns: 6, rows: 5, width: 1536, height: 1024,
    rowBounds: [0, 218, 418, 616, 808, 1024], alphaThreshold: 32, codes: [
    "registered-1", "character-1", "reviews-1", "reviews-3", "reviews-5", "reviews-10",
    "reviews-20", "tried", "played-3", "played-5", "played-10", "played-25",
    "played-50", "played-100", "platforms-1", "platforms-2", "platforms-3", "platforms-5",
    "platforms-8", "genres-1", "genres-2", "genres-3", "genres-5", "genres-8",
    "finished", "finished-3", "finished-5", "finished-10", "finished-25", "finished-50",
  ] },
  { file: second, key: "achievements-31-56", columns: 6, rows: 5, width: 1632, height: 1360,
    alphaThreshold: 16, codes: [
    "finished-100", "ratings-1", "ratings-3", "ratings-5", "ratings-10", "ratings-25",
    "votes-1", "votes-3", "votes-5", "votes-10", "votes-15", "votes-25",
    "votes-50", "cycles-1", "cycles-2", "cycles-3", "cycles-6", "cycles-9",
    "cycles-12", "cycles-18", "cycles-24", "meetings-1", "meetings-3", "meetings-6",
    "meetings-12", "meetings-24",
  ] },
];
const output = path.join(root, "public", "assets", "achievements");
const proofDir = path.join(root, ".local", "achievement-icons");
await mkdir(output, { recursive: true });
await mkdir(proofDir, { recursive: true });

const crops = [];
for (const definition of definitions) {
  const metadata = await sharp(definition.file).metadata();
  if (metadata.width !== definition.width || metadata.height !== definition.height || !metadata.hasAlpha)
    throw new Error(`${definition.key}: esperado ${definition.width}×${definition.height} com alpha, recebido ${metadata.width}×${metadata.height}, alpha=${metadata.hasAlpha}`);
  for (const [index, code] of definition.codes.entries()) {
    const row = Math.floor(index / definition.columns), column = index % definition.columns;
    const left = Math.floor(column * metadata.width / definition.columns);
    const top = definition.rowBounds?.[row] ?? Math.floor(row * metadata.height / definition.rows);
    const bottom = definition.rowBounds?.[row + 1] ?? Math.floor((row + 1) * metadata.height / definition.rows);
    const width = Math.floor((column + 1) * metadata.width / definition.columns) - left;
    const height = bottom - top;
    const { data, info } = await sharp(definition.file).extract({ left, top, width, height }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let minX = width, minY = height, maxX = -1, maxY = -1, visible = 0, retainedComponents = 0;
    const kept = new Uint8Array(width * height), visited = new Uint8Array(width * height);
    for (let start = 0; start < width * height; start++) {
      if (visited[start] || data[start * info.channels + 3] < definition.alphaThreshold) continue;
      const component = [start];
      visited[start] = 1;
      let touchesEdge = false, componentMinX = width, componentMinY = height, componentMaxX = -1, componentMaxY = -1;
      for (let cursor = 0; cursor < component.length; cursor++) {
        const point = component[cursor], px = point % width, py = Math.floor(point / width);
        componentMinX = Math.min(componentMinX, px); componentMaxX = Math.max(componentMaxX, px);
        componentMinY = Math.min(componentMinY, py); componentMaxY = Math.max(componentMaxY, py);
        if (px === 0 || py === 0 || px === width - 1 || py === height - 1) touchesEdge = true;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = px + dx, ny = py + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const neighbor = ny * width + nx;
          if (visited[neighbor] || data[neighbor * info.channels + 3] < definition.alphaThreshold) continue;
          visited[neighbor] = 1;
          component.push(neighbor);
        }
      }
      // Tiny isolated glow specks and narrow fragments from a neighboring cell are not part of a sprite.
      const componentWidth = componentMaxX - componentMinX + 1;
      const componentHeight = componentMaxY - componentMinY + 1;
      const narrowEdgeFragment = touchesEdge && (
        ((componentMinX < 3 || componentMaxX >= width - 3) && componentWidth <= 20) ||
        ((componentMinY < 3 || componentMaxY >= height - 3) && componentHeight <= 16)
      );
      if (component.length < 500 || (touchesEdge && component.length < 1000) || narrowEdgeFragment) continue;
      retainedComponents++;
      for (const point of component) kept[point] = 1;
      visible += component.length;
      minX = Math.min(minX, componentMinX); minY = Math.min(minY, componentMinY);
      maxX = Math.max(maxX, componentMaxX); maxY = Math.max(maxY, componentMaxY);
    }
    if (!visible) throw new Error(`${code}: célula vazia ou sprite ausente`);
    const padding = 2;
    const crop = {
      left: Math.max(0, minX - padding), top: Math.max(0, minY - padding),
      width: Math.min(width, maxX + padding + 1) - Math.max(0, minX - padding),
      height: Math.min(height, maxY + padding + 1) - Math.max(0, minY - padding),
    };
    const cropped = await sharp(definition.file).extract({
      left: left + crop.left, top: top + crop.top, width: crop.width, height: crop.height,
    }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    // Transparent source halos below the crop threshold are removed without touching solid outlines/shadows.
    for (let offset = 3; offset < cropped.data.length; offset += cropped.info.channels)
      if (cropped.data[offset] < definition.alphaThreshold) cropped.data[offset] = 0;
    for (let y = 0; y < crop.height; y++) for (let x = 0; x < crop.width; x++) {
      if (kept[(crop.top + y) * width + crop.left + x]) continue;
      cropped.data[(y * crop.width + x) * cropped.info.channels + 3] = 0;
    }
    const resized = await sharp(cropped.data, { raw: cropped.info }).resize(112, 112, { fit: "inside", kernel: "nearest", withoutEnlargement: true })
      .png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer({ resolveWithObject: true });
    const x = Math.floor((128 - resized.info.width) / 2), y = Math.floor((128 - resized.info.height) / 2);
    const png = await sharp({ create: { width: 128, height: 128, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: resized.data, left: x, top: y }])
      .png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer();
    await writeFile(path.join(output, code + ".png"), png);
    crops.push({ code, sheet: definition.key, row: row + 1, column: column + 1, cell: { left, top, width, height }, alphaThreshold: definition.alphaThreshold, retainedComponents, bbox: { left: minX, top: minY, right: maxX, bottom: maxY }, visiblePixels: visible, bytes: png.length });
  }
}

if (crops.length !== 56 || new Set(crops.map((item) => item.code)).size !== 56)
  throw new Error(`Esperados 56 ícones únicos, encontrados ${crops.length}`);
await writeFile(path.join(proofDir, "crop-manifest.json"), JSON.stringify(crops, null, 2) + "\n");

const badges = await import(pathToFileURL(path.join(root, "shared", "progression.ts")));
const titles = new Map(badges.badgeCatalog.map((item) => [item.code, item.title]));
const entries = await Promise.all(crops.map(async (item) => ({ ...item,
  title: titles.get(item.code), image: await sharp(path.join(output, item.code + ".png")).png().toBuffer(),
})));
const columns = 6, cellWidth = 220, cellHeight = 190, rows = Math.ceil(entries.length / columns);
const composites = [];
for (const [index, entry] of entries.entries()) {
  const column = index % columns, row = Math.floor(index / columns);
  const x = column * cellWidth, y = row * cellHeight;
  const label = `<svg width="${cellWidth}" height="${cellHeight}" xmlns="http://www.w3.org/2000/svg"><text x="${cellWidth / 2}" y="154" text-anchor="middle" fill="#f4c96a" font-family="Arial" font-size="12">${entry.code}</text><text x="${cellWidth / 2}" y="174" text-anchor="middle" fill="#e9e8e0" font-family="Arial" font-size="11">${entry.title}</text><text x="${cellWidth / 2}" y="188" text-anchor="middle" fill="#8ca191" font-family="Arial" font-size="9">${entry.sheet} · ${entry.row}:${entry.column}</text></svg>`;
  composites.push({ input: entry.image, left: x + 46, top: y + 6 });
  composites.push({ input: Buffer.from(label), left: x, top: y });
}
const proof = await sharp({ create: { width: columns * cellWidth, height: rows * cellHeight, channels: 4, background: "#171a1d" } })
  .composite(composites).png({ compressionLevel: 8 }).toBuffer();
await writeFile(path.join(proofDir, "contact-sheet.png"), proof);
const totalBytes = crops.reduce((total, item) => total + item.bytes, 0);
console.log(JSON.stringify({ sprites: crops.length, assetBytes: totalBytes, contactSheet: path.join(proofDir, "contact-sheet.png"), cropManifest: path.join(proofDir, "crop-manifest.json"), minSpriteBytes: Math.min(...crops.map((item) => item.bytes)), maxSpriteBytes: Math.max(...crops.map((item) => item.bytes)) }, null, 2));
