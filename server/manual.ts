import { z } from "zod";
import { admin, body, digest, fail, lobbySyncVerified, me, router, stmt, type C } from "./core";
import { readCollectiblesQuota } from "./lobby-quota";
import { imageLimit, validJpeg, validWebp } from "./images";
import { manualAsset, manualAssets, manualDocument, manualRevision, type ManualSnapshot } from "../shared/manual";

export const manual = router();
const authority = "EXISTS(SELECT 1 FROM member_authority WHERE id=? AND role='admin')";
const dailyLimit = 1024;
const revisionLimit = 100;
const documentLimit = 65536;

async function reserve(c: C) {
  // Usa a mesma prova agregada das operações de baixo volume do álbum, com reserva própria.
  const verified = lobbySyncVerified(c.env) || await readCollectiblesQuota(c.env);
  if (!verified || !c.env.READ_LIMITER) fail(503, "Manual temporariamente indisponível. Tente novamente mais tarde.");
  const row = await stmt(c, `INSERT INTO manual_quota(singleton,day,used) VALUES(1,unixepoch()/86400,1)
    ON CONFLICT(singleton) DO UPDATE SET used=CASE WHEN day=excluded.day THEN used+1 ELSE 1 END,day=excluded.day
    WHERE excluded.day>day OR (excluded.day=day AND used<?) RETURNING used`, dailyLimit).first()
    .catch(() => fail(503, "Manual temporariamente indisponível. Tente novamente mais tarde."));
  if (!row) fail(429, "Limite diário de consultas do manual alcançado. Tente novamente amanhã.");
}
manual.use("/manual/*", async (c, next) => { await reserve(c); await next(); });
manual.use("/admin/manual/*", async (c, next) => { admin(c); await reserve(c); await next(); });

type SnapshotRow = Omit<ManualSnapshot, "document"> & { document: string };
const snapshotColumns = "r.id,r.created,r.summary,r.document,CASE WHEN h.published=r.id THEN h.published_at END publishedAt";
function snapshot(row: SnapshotRow): ManualSnapshot {
  return { ...row, document: manualDocument.parse(JSON.parse(row.document)) };
}

manual.get("/manual", async (c) => {
  const row = await stmt(c, `SELECT ${snapshotColumns} FROM manual_head h JOIN manual_revisions r ON r.id=h.published WHERE h.singleton=1`).first<SnapshotRow>();
  if (!row) fail(404, "O manual ainda não foi publicado.");
  return c.json(snapshot(row));
});
manual.get("/manual/media/:revision/:asset", async (c) => {
  const revision = manualRevision.parse(c.req.param("revision"));
  const asset = manualAsset.parse(c.req.param("asset"));
  const row = await stmt(c, `SELECT m.mime,m.data FROM manual_head h JOIN manual_revision_media link ON link.revision=?
    JOIN manual_media m ON m.id=link.media WHERE h.singleton=1 AND m.id=? AND (h.published=link.revision OR ${authority})`,
    revision, asset, me(c)).first<{ mime: string; data: number[] }>();
  if (!row) fail(404, "Imagem ausente");
  return c.body(new Uint8Array(row.data), 200, { "Content-Type": row.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
});
manual.get("/admin/manual", async (c) => {
  const [head, draft, history] = await c.env.DB.batch([
    stmt(c, "SELECT draft,published,published_at publishedAt FROM manual_head WHERE singleton=1"),
    stmt(c, `SELECT ${snapshotColumns} FROM manual_head h JOIN manual_revisions r ON r.id=coalesce(h.draft,h.published) WHERE h.singleton=1`),
    stmt(c, "SELECT id,created,summary FROM manual_revisions ORDER BY created DESC,id DESC LIMIT 100"),
  ]);
  const row = draft.results[0] as SnapshotRow | undefined;
  return c.json({ ...(head.results[0] as { draft: string | null; published: string | null; publishedAt: number | null }), snapshot: row ? snapshot(row) : null, history: history.results });
});
manual.get("/admin/manual/revisions/:id", async (c) => {
  const row = await stmt(c, `SELECT ${snapshotColumns} FROM manual_revisions r CROSS JOIN manual_head h WHERE h.singleton=1 AND r.id=?`,
    manualRevision.parse(c.req.param("id"))).first<SnapshotRow>();
  if (!row) fail(404, "Revisão ausente");
  return c.json(snapshot(row));
});
manual.post("/admin/manual/media", async (c) => {
  const mime = c.req.header("Content-Type");
  if (mime !== "image/webp" && mime !== "image/jpeg") fail(415, "Envie JPEG ou WebP comprimido");
  const data = await c.req.arrayBuffer();
  if (data.byteLength > imageLimit) fail(413, "Máximo de 512 KiB");
  const bytes = new Uint8Array(data);
  if (!(mime === "image/webp" ? validWebp(bytes) : validJpeg(bytes))) fail(415, "Imagem inválida ou com metadados");
  const asset = await digest(data);
  const result = await stmt(c, `INSERT INTO manual_media(id,mime,bytes,data) SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM manual_media WHERE id=?) AND ${authority}`,
    asset, mime, bytes.length, data, asset, me(c)).run();
  if (!result.meta.changes && !await stmt(c, `SELECT id FROM manual_media WHERE id=? AND ${authority}`, asset, me(c)).first())
    fail(403, "Apenas administradores");
  return c.json({ asset }, 201);
});
const draftInput = z.object({ expected: manualRevision.nullable(), summary: z.string().trim().min(1).max(200), document: manualDocument });
manual.put("/admin/manual/draft", async (c) => {
  const { expected, summary, document } = await body(c, draftInput);
  const json = JSON.stringify(document);
  if (new TextEncoder().encode(json).length > documentLimit) fail(413, "O texto do manual excede 64 KiB");
  const id = crypto.randomUUID();
  const assets = manualAssets(document);
  if (assets.length > 64) fail(400, "O manual aceita até 64 imagens por revisão");
  const operations = [
    stmt(c, `INSERT INTO manual_revisions(id,document,summary) SELECT ?,?,?
      WHERE (SELECT draft FROM manual_head WHERE singleton=1) IS ? AND (SELECT count(*) FROM manual_revisions)<? AND ${authority}`,
      id, json, summary, expected, revisionLimit, me(c)),
    ...assets.map(asset => stmt(c, `INSERT INTO manual_revision_media(revision,media)
      SELECT ?,? WHERE EXISTS(SELECT 1 FROM manual_revisions WHERE id=?)`, id, asset, id)),
    stmt(c, `UPDATE manual_head SET draft=? WHERE singleton=1 AND draft IS ? AND EXISTS(SELECT 1 FROM manual_revisions WHERE id=?)`, id, expected, id),
    stmt(c, `INSERT INTO club_admin_audit(actor,action,subject,detail) SELECT ?,'manual.draft',?,'{}' WHERE changes()>0`, me(c), id),
  ];
  const results = await c.env.DB.batch(operations);
  if (!results[0].meta.changes) fail(409, "O rascunho foi alterado ou o limite de revisões foi alcançado. Reabra o editor.");
  return c.json({ id }, 201);
});
manual.post("/admin/manual/publish", async (c) => {
  const { revision } = await body(c, z.object({ revision: manualRevision }));
  const [result] = await c.env.DB.batch([
    stmt(c, `UPDATE manual_head SET published=draft,published_at=unixepoch() WHERE singleton=1 AND draft=? AND published IS NOT draft AND ${authority}`, revision, me(c)),
    stmt(c, `INSERT INTO club_admin_audit(actor,action,subject,detail) SELECT ?,'manual.publish',?,'{}' WHERE changes()>0`, me(c), revision),
  ]);
  if (!result.meta.changes) fail(409, "A revisão já foi publicada ou o rascunho mudou.");
  return c.json({ id: revision });
});
