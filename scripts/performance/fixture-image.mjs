import { chromium } from "@playwright/test";
import { createHash } from "node:crypto";

// A deterministic, deliberately non-trivial image exercises transfer/decode/canvas.
// Generated before all measurement windows; it is not a real club photograph.
export async function fixtureImage(width = 1920, height = 1280) {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const data = await page.evaluate(async ({ width, height }) => {
      const canvas = document.createElement("canvas");
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext("2d");
      let seed = 173;
      for (let y = 0; y < canvas.height; y += 4) for (let x = 0; x < canvas.width; x += 4) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const tone = seed >>> 24;
        ctx.fillStyle = `rgb(${(x / 8 + tone) % 256},${(y / 6 + tone) % 256},${tone})`;
        ctx.fillRect(x, y, 4, 4);
      }
      for (const quality of [.85, .7, .55, .4]) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
        if (blob.size <= 512 * 1024) return Array.from(new Uint8Array(await blob.arrayBuffer()));
      }
      throw Error("Fixture image exceeds local media quota");
    }, { width, height });
    const encoded = Buffer.from(data);
    const chunks = [encoded.subarray(0, 2)];
    for (let offset = 2; offset + 4 <= encoded.length;) {
      const marker = encoded[offset + 1];
      if (marker === 218) { chunks.push(encoded.subarray(offset)); break; }
      const end = offset + 2 + encoded.readUInt16BE(offset + 2);
      if (end > encoded.length || end <= offset + 2) throw Error("Invalid local JPEG fixture");
      if (!((marker >= 225 && marker <= 237) || marker === 239 || marker === 254)) chunks.push(encoded.subarray(offset, end));
      offset = end;
    }
    const bytes = Buffer.concat(chunks);
    return { bytes, metadata: { width, height, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), kind: "seeded canvas texture, synthetic local fixture" } };
  } finally { await browser.close(); }
}
