import { admin, digest, fail, me, router, stmt } from "./core";
import { splitWebpVariants } from "../shared/image-variants";
export const media = router();
// Aceita JPEG de canvas com um quadro baseline ou progressivo e dimensões limitadas.
export function validJpeg(b: Uint8Array) {
  if (b[0] !== 255 || b[1] !== 216 || b.at(-2) !== 255 || b.at(-1) !== 217)
    return false;
  let frame = false;
  for (let i = 2; i + 4 < b.length;) {
    if (b[i++] !== 255) return false;
    const marker = b[i++],
      length = b[i] * 256 + b[i + 1];
    if (length < 2 || i + length > b.length) return false;
    if ((marker >= 225 && marker <= 237) || marker === 239 || marker === 254) return false;
    if (marker === 192 || marker === 194) {
      if (length < 8) return false;
      const height = b[i + 3] * 256 + b[i + 4],
        width = b[i + 5] * 256 + b[i + 6];
      frame = width > 0 && height > 0 && width <= 1920 && height <= 1920;
    }
    if (marker === 218) return frame && i + length < b.length - 2;
    i += length;
  }
  return false;
}
export const imageLimit = 512 * 1024;
export function validWebp(b: Uint8Array, maxSide = 1920) {
  if (b.length < 25) return false;
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const code = (i: number) => String.fromCharCode(...b.subarray(i, i + 4));
  if (code(0) !== "RIFF" || code(8) !== "WEBP" || view.getUint32(4, true) !== b.length - 8)
    return false;
  let extended = false, alpha = false, frame = false, width = 0, height = 0;
  for (let i = 12; i < b.length;) {
    if (i + 8 > b.length || frame) return false;
    const type = code(i), size = view.getUint32(i + 4, true), start = i + 8;
    i = start + size + (size % 2);
    if (i > b.length || !size) return false;
    if (type === "VP8X" && start === 20 && size === 10 && b[start] === 16) {
      extended = true;
      width = 1 + b[start + 4] + 256 * b[start + 5] + 65536 * b[start + 6];
      height = 1 + b[start + 7] + 256 * b[start + 8] + 65536 * b[start + 9];
    } else if (type === "ALPH" && extended && !alpha) {
      alpha = true;
    } else if (type === "VP8 " && size > 10 && !(b[start] & 1) &&
        b[start+3] === 157 && b[start+4] === 1 && b[start+5] === 42) {
      const w = view.getUint16(start+6, true) & 16383;
      const h = view.getUint16(start+8, true) & 16383;
      if (extended && (!alpha || w !== width || h !== height)) return false;
      width = w;
      height = h;
      frame = true;
    } else if (type === "VP8L" && size > 5 && !extended && b[start] === 47) {
      const dimensions = view.getUint32(start + 1, true);
      if (dimensions >>> 29) return false;
      width = 1 + (dimensions & 16383);
      height = 1 + ((dimensions >>> 14) & 16383);
      frame = true;
    } else return false;
  }
  return frame && width > 0 && height > 0 && width <= maxSide && height <= maxSide;
}
export const purge =
  "DELETE FROM images WHERE post IS NULL AND created<unixepoch()-86400 AND NOT EXISTS(SELECT 1 FROM journal_images WHERE image=images.id) AND NOT EXISTS(SELECT 1 FROM members WHERE avatar=images.id OR cover=images.id)";
media.post("/images", async (c) => {
  const mime = c.req.header("Content-Type");
  if (mime !== "image/jpeg" && mime !== "image/webp") fail(415, "Envie JPEG ou WebP comprimido");
  const data = await c.req.arrayBuffer();
  if (data.byteLength > imageLimit) fail(413, "Máximo de 512 KiB");
  const bytes = new Uint8Array(data);
  const variants = mime === "image/webp" ? splitWebpVariants(bytes) : { main: bytes };
  if (!variants || !(mime === "image/jpeg" ? validJpeg(variants.main) : validWebp(variants.main)) ||
      variants.thumbnail && (!validWebp(variants.thumbnail, 256) || variants.thumbnail.length > 32768))
    fail(415, "Imagem inválida ou com metadados");
  const extended = mime !== "image/jpeg" || bytes.length > 98304;
  const base = extended ? new Uint8Array(1).buffer : data;
  const fingerprint = await digest(variants.main.buffer as ArrayBuffer);
  const result = await c.env.DB.batch([
    stmt(c, purge),
    stmt(c, "INSERT INTO images(owner,bytes,data,cache_token,xp_fingerprint,thumb_start,thumb_length) VALUES(?,?,?,?,?,?,?) RETURNING id",
      me(c), base.byteLength, base, crypto.randomUUID(), fingerprint,
      variants.thumbnail ? variants.thumbnail.byteOffset + 1 : null, variants.thumbnail?.byteLength ?? null),
    ...(extended ? [stmt(c, "INSERT INTO image_payloads VALUES(last_insert_rowid(),?,?,?)", mime, data.byteLength, data)] : []),
  ]);
  return c.json(result[1].results[0], 201);
});
media.get("/admin/image-usage", async (c) => {
  admin(c);
  const rows = await stmt(c, "SELECT owner,sum(bytes) bytes FROM image_usage GROUP BY owner").all<{owner: string; bytes: number}>();
  return c.json({
    total: rows.results.reduce((sum, row) => sum + row.bytes, 0),
    clubLimit: 67108864,
    memberLimit: 8388608,
    fileLimit: imageLimit,
    members: rows.results,
  });
});
media.get("/images/:id", async (c) => {
  const id = c.req.param("id");
  const thumbnail = c.req.query("variant") === "thumb";
  const row = await stmt(
    c,
    `WITH authorized AS (
      SELECT i.id,coalesce(p.mime,'image/jpeg') mime,
        CASE WHEN i.cache_token<>'' THEN
          '"'||i.id||'-'||i.created||'-'||coalesce(p.bytes,i.bytes)||'-'||i.cache_token||?3||'"'
        END etag
      FROM images i LEFT JOIN image_payloads p ON p.image=i.id WHERE i.id=?1
      AND (i.owner=?2 OR i.post IS NOT NULL OR EXISTS(SELECT 1 FROM members WHERE avatar=i.id OR cover=i.id)
        OR EXISTS(SELECT 1 FROM journal_images a JOIN journal_sessions j ON j.id=a.session JOIN members m ON m.id=j.owner
          WHERE a.image=i.id AND j.shared=1 AND m.status='active'))
    )
    SELECT mime,etag,CASE WHEN etag IS NOT NULL AND etag=?4 THEN NULL ELSE
      (SELECT CASE WHEN ?5=1 AND i.thumb_start IS NOT NULL AND i.thumb_length IS NOT NULL
        AND p.mime='image/webp' AND i.thumb_start+i.thumb_length-1<=p.bytes
        THEN substr(p.data,i.thumb_start,i.thumb_length) ELSE coalesce(p.data,i.data) END
      FROM images i LEFT JOIN image_payloads p ON p.image=i.id
        WHERE i.id=authorized.id) END data
    FROM authorized`,
    id,
    me(c),
    thumbnail ? "-thumb" : "",
    c.req.header("If-None-Match") ?? null,
    Number(thumbnail),
  ).first<{ mime: string; etag: string | null; data: number[] | null }>();
  if (!row) fail(404, "Imagem ausente");
  const headers = {
    "Cache-Control": row.etag ? "private, max-age=0, must-revalidate" : "private, no-store",
    ...(row.etag ? { ETag: row.etag } : {}),
    "Vary": "Cookie",
    "Content-Type": row.mime,
    "X-Content-Type-Options": "nosniff",
  };
  if (row.data === null) return c.body(null, 304, headers);
  const bytes = new Uint8Array(row.data);
  const variants = row.mime === "image/webp" ? splitWebpVariants(bytes, thumbnail) : undefined;
  return c.body((thumbnail && variants?.thumbnail ? variants.thumbnail : variants?.main ?? bytes) as Uint8Array<ArrayBuffer>, 200, headers);
});
