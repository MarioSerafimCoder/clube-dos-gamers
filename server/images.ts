import { fail, me, router, stmt } from "./core";
export const media = router();
// Aceita JPEG de canvas com um quadro baseline ou progressivo e dimensões limitadas.
function validJpeg(b: Uint8Array) {
  if (b[0] !== 255 || b[1] !== 216 || b.at(-2) !== 255 || b.at(-1) !== 217)
    return false;
  let frame = false;
  for (let i = 2; i + 4 < b.length;) {
    if (b[i++] !== 255) return false;
    const marker = b[i++],
      length = b[i] * 256 + b[i + 1];
    if (length < 2 || i + length > b.length) return false;
    if (marker === 225 || marker === 237 || marker === 254) return false; // EXIF, IPTC, comentários
    if (marker === 192 || marker === 194) {
      if (length < 8) return false;
      const height = b[i + 3] * 256 + b[i + 4],
        width = b[i + 5] * 256 + b[i + 6];
      frame = width > 0 && height > 0 && width <= 1280 && height <= 1280;
    }
    if (marker === 218) return frame && i + length < b.length - 2;
    i += length;
  }
  return false;
}
export const purge =
  "DELETE FROM images WHERE post IS NULL AND created<unixepoch()-86400 AND NOT EXISTS(SELECT 1 FROM members WHERE avatar=images.id OR cover=images.id)";
media.post("/images", async (c) => {
  if (c.req.header("Content-Type") !== "image/jpeg")
    fail(415, "Envie JPEG comprimido");
  const data = await c.req.arrayBuffer();
  if (data.byteLength > 98304) fail(413, "Máximo de 96 KiB");
  if (!validJpeg(new Uint8Array(data)))
    fail(415, "JPEG inválido ou com metadados");
  const result = await c.env.DB.batch([
    stmt(c, purge),
    stmt(
      c,
      "INSERT INTO images(owner,bytes,data) VALUES(?,?,?) RETURNING id",
      me(c),
      data.byteLength,
      data,
    ),
  ]);
  return c.json(result[1].results[0], 201);
});
media.get("/images/:id", async (c) => {
  const row = await stmt(
    c,
    "SELECT data FROM images WHERE id=? AND (owner=? OR post IS NOT NULL OR EXISTS(SELECT 1 FROM members WHERE avatar=images.id OR cover=images.id))",
    c.req.param("id"),
    me(c),
  ).first<{ data: number[] | ArrayBuffer }>();
  if (!row) fail(404, "Imagem ausente");
  return c.body(new Uint8Array(row.data as number[]), 200, {
    "Content-Type": "image/jpeg",
    "X-Content-Type-Options": "nosniff",
  });
});
