import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const files = process.argv.slice(2);
if (files.length !== 5) {
  throw new Error('Uso: node scripts/crop-avatar-assets.mjs "base.png" "penteados.png" "torsos.png" "parte-de-baixo.png" "expressoes.png"');
}

const output = resolve("public/assets/avatar");
await mkdir(output, { recursive: true });
const sources = await Promise.all(files.map(async (path) => (await readFile(path)).toString("base64")));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const results = await page.evaluate(async (sourceImages) => {
    async function load(b64) {
      const image = new Image();
      image.src = "data:image/png;base64," + b64;
      await image.decode();
      if (image.width !== 1536 || image.height !== 1024) {
        throw new Error(`Esperada uma folha 1536 × 1024, recebida ${image.width} × ${image.height}`);
      }
      const canvas = document.createElement("canvas");
      canvas.width = image.width; canvas.height = image.height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      return { width: image.width, height: image.height, ctx, pixels: ctx.getImageData(0, 0, image.width, image.height) };
    }

    function components(sheet) {
      const { width, height, pixels } = sheet;
      const labels = new Int32Array(width * height);
      const queue = new Int32Array(width * height);
      const found = [];
      let id = 0;
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const start = y * width + x;
        if (labels[start] || pixels.data[start * 4 + 3] < 240) continue;
        id++;
        let head = 0, tail = 0;
        let left = x, right = x, top = y, bottom = y;
        queue[tail++] = start;
        labels[start] = id;
        while (head < tail) {
          const index = queue[head++];
          const cy = Math.floor(index / width);
          const cx = index - cy * width;
          left = Math.min(left, cx); right = Math.max(right, cx);
          top = Math.min(top, cy); bottom = Math.max(bottom, cy);
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
            const next = ny * width + nx;
            if (labels[next] || pixels.data[next * 4 + 3] < 240) continue;
            labels[next] = id;
            queue[tail++] = next;
          }
        }
        if (tail > 100) found.push({ id, count: tail, left, right, top, bottom, cx: (left + right) / 2, cy: (top + bottom) / 2 });
      }
      return { labels, found };
    }

    function crop(sheet, expected, filename) {
      const { labels, found } = components(sheet);
      const main = found.filter((item) => item.count > 10000);
      if (main.length !== expected) {
        throw new Error(`${filename}: esperadas ${expected} peças principais, encontradas ${main.length}`);
      }
      const pieces = main.sort((a, b) => a.cy - b.cy);
      const rows = expected === 12 ? [8, 4] : Array(expected / 8).fill(8);
      const ordered = [];
      let start = 0;
      for (const count of rows) {
        ordered.push(...pieces.slice(start, start + count).sort((a, b) => a.cx - b.cx));
        start += count;
      }

      // The expression sheet has detached symbols (tears, stars and hearts).
      // Attach small nearby components to the closest face before cutting.
      const extras = filename === "expression-sprites.png" ? found.filter((item) => item.count <= 5000) : [];
      const assigned = new Map(ordered.map((piece) => [piece.id, [piece.id]]));
      for (const extra of extras) {
        const owner = ordered.map((face) => ({ face, distance: Math.hypot(face.cx - extra.cx, face.cy - extra.cy) }))
          .sort((a, b) => a.distance - b.distance)[0];
        if (owner?.distance < 110) assigned.get(owner.face.id).push(extra.id);
      }

      const columns = 8;
      const atlasRows = Math.ceil(expected / columns);
      const cell = 96;
      const out = document.createElement("canvas");
      out.width = columns * cell; out.height = atlasRows * cell;
      const ctx = out.getContext("2d", { willReadFrequently: true });
      ctx.imageSmoothingEnabled = false;
      const stats = [];
      for (let i = 0; i < ordered.length; i++) {
        const piece = ordered[i];
        const ids = new Set(assigned.get(piece.id));
        let left = piece.left, right = piece.right, top = piece.top, bottom = piece.bottom;
        for (const extra of extras) if (ids.has(extra.id)) {
          left = Math.min(left, extra.left); right = Math.max(right, extra.right);
          top = Math.min(top, extra.top); bottom = Math.max(bottom, extra.bottom);
        }
        const pad = 4;
        left = Math.max(0, left - pad); right = Math.min(sheet.width - 1, right + pad);
        top = Math.max(0, top - pad); bottom = Math.min(sheet.height - 1, bottom + pad);
        const width = right - left + 1, height = bottom - top + 1;
        const scale = Math.min(84 / width, 84 / height);
        const targetWidth = Math.max(1, Math.round(width * scale));
        const targetHeight = Math.max(1, Math.round(height * scale));
        const tileX = (i % columns) * cell, tileY = Math.floor(i / columns) * cell;
        const targetX = tileX + Math.round((cell - targetWidth) / 2);
        const targetY = tileY + Math.round((cell - targetHeight) / 2);
        const data = sheet.ctx.getImageData(left, top, width, height);
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
          const index = y * width + x;
          const alphaIndex = index * 4 + 3;
          const sourceIndex = (top + y) * sheet.width + left + x;
          if (ids.has(labels[sourceIndex])) continue;
          let nearPiece = false;
          for (let dy = -1; dy <= 1 && !nearPiece; dy++) for (let dx = -1; dx <= 1; dx++) {
            const nx = left + x + dx, ny = top + y + dy;
            if (nx >= 0 && nx < sheet.width && ny >= 0 && ny < sheet.height && ids.has(labels[ny * sheet.width + nx])) {
              nearPiece = true; break;
            }
          }
          if (!nearPiece || data.data[alphaIndex] < 128) data.data[alphaIndex] = 0;
        }
        const temp = document.createElement("canvas");
        temp.width = width; temp.height = height;
        temp.getContext("2d").putImageData(data, 0, 0);
        ctx.drawImage(temp, targetX, targetY, targetWidth, targetHeight);
        stats.push({ index: i + 1, width, height, accessorySymbols: ids.size - 1 });
      }

      const preview = document.createElement("canvas");
      preview.width = out.width * 2; preview.height = out.height * 2;
      const p = preview.getContext("2d");
      for (let y = 0; y < preview.height; y += 24) for (let x = 0; x < preview.width; x += 24) {
        p.fillStyle = ((x / 24 + y / 24) % 2) ? "#e9e5dc" : "#c8c2ba";
        p.fillRect(x, y, 24, 24);
      }
      p.imageSmoothingEnabled = false;
      p.drawImage(out, 0, 0, preview.width, preview.height);
      return { data: out.toDataURL("image/png"), preview: preview.toDataURL("image/png"), stats };
    }

    const assets = [
      ["body-sprites.png", 12], ["hair-sprites.png", 40], ["torso-sprites.png", 40],
      ["bottom-sprites.png", 40], ["expression-sprites.png", 40],
    ];
    return Promise.all(assets.map(async ([filename, count], i) => ({ filename, ...crop(await load(sourceImages[i]), count, filename) })));
  }, sources);

  const previewDir = resolve(".local/avatar-studio");
  await mkdir(previewDir, { recursive: true });
  for (const result of results) {
    await writeFile(resolve(output, result.filename), Buffer.from(result.data.split(",")[1], "base64"));
    const previewName = result.filename.replace("-sprites", "-transparent-preview");
    await writeFile(resolve(previewDir, previewName), Buffer.from(result.preview.split(",")[1], "base64"));
    console.log(`${result.filename}: ${result.stats.length} recortes; maior peça: ${Math.max(...result.stats.map((item) => item.width))} × ${Math.max(...result.stats.map((item) => item.height))} px`);
  }
} finally {
  await browser.close();
}
