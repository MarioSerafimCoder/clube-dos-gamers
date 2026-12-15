import { z } from "zod";
import { admin, body, digest, fail, freeAttestation, me, router, stmt, type C } from "./core";
import {
  collectibleArtPath, collectibleArtUrl, collectiblePrefix, collectibleToken,
  type Collectible, type CollectedCard, type CollectibleDistribution, type CollectibleEdition, type CollectibleMetadata,
} from "../shared/collectibles";

export const collectibles = router();
const art = z.string().max(180).regex(collectibleArtPath);
const editionNumber = z.number().int().min(1).max(9999);
const serialNumber = z.coerce.number().int().min(1).max(50);
const cursor = z.coerce.number().int().min(1).max(10000);
const metadata = z.strictObject({
  title: z.string().trim().min(1).max(100), game: z.string().trim().min(1).max(100),
  front: art, back: art,
});
const editionInput = metadata.extend({
  edition: editionNumber,
  printRun: z.number().int().min(1).max(50),
  existingQrCodes: z.array(z.string().regex(collectibleToken)).max(50).optional(),
});
const editionId = (c: C) => editionNumber.parse(Number(c.req.param("edition")));
const maxArtBytes = 350 * 1024;
const pageSize = 12;
const player = "/collectibles";
const manage = "/admin/collectibles";
const columns = "e.edition,e.title,e.game,e.print_run printRun,e.front,e.back,p.serial,p.claimed_at claimedAt";
const effectiveAdmin = "EXISTS(SELECT 1 FROM member_authority WHERE id=? AND role='admin')";

function present(card: Collectible) {
  return {
    ...card,
    front: card.serial === null ? null : collectibleArtUrl(card.edition, "front", card.front!),
    back: collectibleArtUrl(card.edition, "back", card.back),
  };
}

function verifyQuota(c: C) {
  if (!c.env.READ_LIMITER || !freeAttestation(c.env.COLLECTIBLES_FREE_VERIFIED_UNTIL, c.env.COLLECTIBLES_FREE_VERIFIED_AT)) {
    console.warn(JSON.stringify({ event: "collectibles_unavailable", reason: !c.env.READ_LIMITER ? "limiter_missing" : "free_attestation_invalid" }));
    fail(503, "Cartas temporariamente indisponíveis. Tente novamente mais tarde.");
  }
}

async function reserve(c: C, units: number) {
  const reservation = await stmt(c, `INSERT INTO collectible_quota(singleton,day,used)
    VALUES(1,unixepoch()/86400,?) ON CONFLICT(singleton) DO UPDATE SET
    used=CASE WHEN day=excluded.day THEN used+excluded.used ELSE excluded.used END,day=excluded.day
    WHERE excluded.day>day OR (excluded.day=day AND used+excluded.used<=768) RETURNING used`, units).first()
    .catch(() => {
      console.warn(JSON.stringify({ event: "collectibles_unavailable", reason: "quota_reservation_failed" }));
      return fail(503, "Cartas temporariamente indisponíveis. Tente novamente mais tarde.");
    });
  if (!reservation) {
    console.warn(JSON.stringify({ event: "collectibles_unavailable", reason: "daily_quota_reached" }));
    fail(429, "Limite diário de cartas alcançado. Tente novamente amanhã.");
  }
}

collectibles.use(player + "/*", async (c, next) => {
  verifyQuota(c);
  if (c.req.path.endsWith("/redeem") && c.req.method === "POST") {
    const key = await digest(c.env.BETTER_AUTH_SECRET + ":collectibles:" + me(c));
    const bucket = Math.floor(Date.now() / 60000);
    const attempt = await stmt(c, `INSERT INTO limits VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET
      hits=CASE WHEN bucket=excluded.bucket THEN hits+1 ELSE 1 END,bucket=excluded.bucket
      WHERE bucket<>excluded.bucket OR hits<6 RETURNING hits`, key, bucket).first();
    if (!attempt) fail(429, "Muitas tentativas de resgate. Aguarde um minuto.");
  }
  await reserve(c, 1);
  await next();
});
collectibles.use(manage + "/*", async (c, next) => {
  admin(c);
  verifyQuota(c);
  await reserve(c, c.req.path === "/api" + manage && c.req.method === "POST" ? 64 : 1);
  await next();
});

collectibles.get(player, async c => {
  const before = cursor.parse(c.req.query("before") ?? 10000);
  const [page, stats] = await c.env.DB.batch<Collectible | { released: number; collected: number }>([
    stmt(c, `WITH page AS (
      SELECT * FROM collectible_editions WHERE released_at IS NOT NULL AND edition<?
      ORDER BY edition DESC LIMIT ?
    ) SELECT ${columns} FROM page e LEFT JOIN collectible_copies p ON p.edition=e.edition AND p.claimed_by=?
    ORDER BY e.edition DESC,p.serial`, before, pageSize + 1, me(c)),
    stmt(c, `SELECT released,coalesce((SELECT collected FROM collectible_progress WHERE member=?),0) collected
      FROM collectible_catalog_total WHERE singleton=1`, me(c)),
  ]);
  const rows = page.results as Collectible[];
  const editions = [...new Set(rows.map(row => row.edition))];
  const extra = editions[pageSize];
  return c.json({
    ...stats.results[0],
    cards: rows.filter(row => row.edition !== extra).map(present),
    next: extra === undefined ? null : editions[pageSize - 1],
  });
});

collectibles.post(player + "/redeem", async c => {
  const { qr } = await body(c, z.strictObject({ qr: z.string().max(64) }));
  const token = collectibleToken.exec(qr)?.[1];
  if (!token) fail(400, "Use um QR Code de carta do Clube dos Gamers.");
  const owner = me(c);
  const [write, lookup] = await c.env.DB.batch<CollectedCard & { firstOfEdition: number; collected: number; released: number }>([
    stmt(c, `UPDATE collectible_copies SET claimed_by=?1,claimed_at=unixepoch(),reserved_by=NULL
      WHERE token=?2 AND claimed_by IS NULL AND (reserved_by IS NULL OR reserved_by=?1)
      AND EXISTS(SELECT 1 FROM collectible_editions e
        JOIN members m ON m.id=?1 AND m.status='active'
        WHERE e.edition=collectible_copies.edition AND e.released_at IS NOT NULL)`, owner, token),
    stmt(c, `SELECT ${columns},g.collected,t.released,
      NOT EXISTS(SELECT 1 FROM collectible_copies WHERE claimed_by=?1 AND edition=p.edition AND serial<>p.serial) firstOfEdition
      FROM collectible_copies p JOIN collectible_editions e ON e.edition=p.edition
      JOIN members m ON m.id=p.claimed_by AND m.status='active'
      JOIN collectible_progress g ON g.member=m.id
      JOIN collectible_catalog_total t ON t.singleton=1
      WHERE p.token=?2 AND p.claimed_by=?1`, owner, token),
  ]);
  const row = lookup.results[0];
  // Não distingue QR inexistente, fora da distribuição ou pertencente a outra conta.
  if (!row) fail(404, "Carta indisponível para sua conta. Confira o código e a distribuição com a administração.");
  const { firstOfEdition, collected, released, ...card } = row;
  const alreadyOwned = write.meta.changes === 0;
  return c.json({ card: present(card), alreadyOwned, firstOfEdition: !alreadyOwned && Boolean(firstOfEdition), collected, released });
});

const incompatibleArt = () => fail(400, "Use uma arte WebP de até 350 KiB instalada nos arquivos do aplicativo.");

async function fetchArt(c: C, path: string) {
  const response = await c.env.ASSETS.fetch(new Request(new URL(path, c.env.ORIGIN)));
  const sizeHeader = response.headers.get("content-length");
  const size = Number(sizeHeader);
  if (!response.ok || response.headers.get("content-type")?.split(";")[0] !== "image/webp" || !response.body ||
      (sizeHeader !== null && (!Number.isSafeInteger(size) || size <= 0 || size > maxArtBytes))) {
    await response.body?.cancel();
    return incompatibleArt();
  }
  if (sizeHeader !== null) return { body: response.body, size };

  // Static Assets pode fornecer o WebP sem Content-Length. Limitar a leitura
  // preserva a cota de bytes mesmo quando o binding usa resposta em fluxo.
  const reader = response.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxArtBytes) {
      await reader.cancel();
      return incompatibleArt();
    }
    chunks.push(Uint8Array.from(value));
  }
  if (total === 0) return incompatibleArt();
  return { body: new Blob(chunks).stream(), size: total };
}

async function validateArt(c: C, data: Pick<CollectibleMetadata, "front" | "back">) {
  if (data.front === data.back) fail(400, "Escolha arquivos diferentes para frente e verso.");
  await Promise.all([data.front, data.back].map(async path => (await fetchArt(c, path)).body.cancel()));
}

async function artResponse(c: C, path: string) {
  const art = await fetchArt(c, path);
  return new Response(art.body, { headers: {
    "Content-Type": "image/webp", "Content-Length": String(art.size),
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}

collectibles.get(player + "/:edition/art/:side", async c => {
  const side = z.enum(["front", "back"]).parse(c.req.param("side"));
  const row = await stmt(c, `SELECT e.front,e.back FROM collectible_editions e
    WHERE e.edition=?1 AND e.released_at IS NOT NULL AND (?2='back' OR EXISTS(
      SELECT 1 FROM collectible_copies WHERE edition=e.edition AND claimed_by=?3))`,
    editionId(c), side, me(c)).first<Pick<CollectibleMetadata, "front" | "back">>();
  if (!row) fail(404, "Arte indisponível.");
  return artResponse(c, row[side]);
});

collectibles.get(manage + "/preview", c => artResponse(c, art.parse(c.req.query("path"))));

collectibles.get(manage, async c => {
  const before = cursor.parse(c.req.query("before") ?? 10000);
  const rows = (await stmt(c, `SELECT e.edition,e.title,e.game,e.print_run printRun,e.front,e.back,
    e.released_at releasedAt,(SELECT count(*) FROM collectible_copies p WHERE p.edition=e.edition AND p.claimed_by IS NOT NULL) claimed
    FROM collectible_editions e WHERE e.issued_at IS NOT NULL AND e.edition<? ORDER BY edition DESC LIMIT ?`,
    before, pageSize + 1).all<CollectibleEdition>()).results;
  return c.json({ editions: rows.slice(0, pageSize), next: rows.length > pageSize ? rows[pageSize - 1].edition : null });
});

function audit(c: C, action: string, edition: number, detail = {}) {
  return stmt(c, `INSERT INTO club_admin_audit(actor,action,subject,detail)
    SELECT ?,?,?,? WHERE changes()=1`, me(c), action, String(edition), JSON.stringify(detail));
}

collectibles.post(manage, async c => {
  const e = await body(c, editionInput);
  await validateArt(c, e);
  const imported = (e.existingQrCodes ?? []).map(qr => collectibleToken.exec(qr)![1]);
  if (imported.length > e.printRun || new Set(imported).size !== imported.length)
    fail(400, "Confira os códigos existentes: não podem se repetir nem exceder a tiragem.");
  const tokens = [...imported, ...Array.from({ length: e.printRun - imported.length }, () => crypto.randomUUID())];
  const [created] = await c.env.DB.batch([
    stmt(c, `INSERT INTO collectible_editions(edition,title,game,print_run,front,back)
      SELECT ?,?,?,?,?,? WHERE ${effectiveAdmin}
      AND NOT EXISTS(SELECT 1 FROM collectible_editions WHERE edition=?)`,
      e.edition, e.title, e.game, e.printRun, e.front, e.back, me(c), e.edition),
    stmt(c, `INSERT INTO collectible_copies(edition,serial,token)
      SELECT ?,CAST(key AS INTEGER)+1,value FROM json_each(?) WHERE changes()=1`, e.edition, JSON.stringify(tokens)),
    stmt(c, "UPDATE collectible_editions SET issued_at=unixepoch() WHERE edition=? AND issued_at IS NULL AND changes()>0", e.edition),
    audit(c, "collectible.issue", e.edition, { printRun: e.printRun }),
    stmt(c, "UPDATE collectible_editions SET released_at=unixepoch() WHERE edition=? AND issued_at IS NOT NULL AND released_at IS NULL AND changes()=1", e.edition),
    audit(c, "collectible.release", e.edition, { automatic: true }),
  ]);
  if (!created.meta.changes) fail(409, "Número de edição já usado ou permissão alterada.");
  return c.json({ edition: e.edition }, 201);
});

collectibles.patch(manage + "/:edition", async c => {
  const edition = editionId(c);
  const data = await body(c, metadata);
  await validateArt(c, data);
  const [updated] = await c.env.DB.batch([
    stmt(c, `UPDATE collectible_editions SET title=?,game=?,front=?,back=?
      WHERE edition=? AND issued_at IS NOT NULL AND ${effectiveAdmin}`,
      data.title, data.game, data.front, data.back, edition, me(c)),
    audit(c, "collectible.metadata", edition),
  ]);
  if (!updated.meta.changes) fail(404, "Edição indisponível.");
  return c.json({ edition });
});

collectibles.post(manage + "/:edition/release", async c => {
  const edition = editionId(c);
  const arts = await stmt(c, `SELECT front,back FROM collectible_editions
    WHERE edition=? AND issued_at IS NOT NULL AND released_at IS NULL`, edition)
    .first<Pick<CollectibleMetadata, "front" | "back">>();
  if (!arts) fail(409, "Lançamento indisponível ou já confirmado.");
  await validateArt(c, arts);
  const [updated] = await c.env.DB.batch([
    stmt(c, `UPDATE collectible_editions SET released_at=unixepoch()
      WHERE edition=? AND released_at IS NULL AND front=? AND back=? AND ${effectiveAdmin}`,
      edition, arts.front, arts.back, me(c)),
    audit(c, "collectible.release", edition),
  ]);
  if (!updated.meta.changes) fail(409, "Lançamento indisponível ou já confirmado.");
  return c.json({ edition });
});

collectibles.get(manage + "/:edition/copies", async c => {
  const copies = (await stmt(c, `SELECT p.serial,p.claimed_at claimedAt,CASE WHEN p.claimed_by IS NOT NULL
    THEN coalesce(owner.name,'Conta removida') END owner,p.reserved_by reservedBy,recipient.name recipient
    FROM collectible_copies p JOIN collectible_editions e ON e.edition=p.edition
    LEFT JOIN user owner ON owner.id=p.claimed_by LEFT JOIN user recipient ON recipient.id=p.reserved_by
    WHERE p.edition=? AND e.issued_at IS NOT NULL ORDER BY p.serial`, editionId(c)).all<CollectibleDistribution>()).results;
  if (!copies.length) fail(404, "Edição indisponível.");
  return c.json(copies);
});

collectibles.put(manage + "/:edition/copies/:serial/recipient", async c => {
  const edition = editionId(c);
  const serial = serialNumber.parse(c.req.param("serial"));
  const memberId = z.string().trim().min(1).max(128).nullable();
  const { member, expected } = await body(c, z.strictObject({ member: memberId, expected: memberId }));
  const [updated] = await c.env.DB.batch([
    stmt(c, `UPDATE collectible_copies SET reserved_by=?1
      WHERE edition=?2 AND serial=?3 AND claimed_by IS NULL AND reserved_by IS ?4
      AND (?1 IS NULL OR EXISTS(SELECT 1 FROM members WHERE id=?1 AND status='active'))
      AND EXISTS(SELECT 1 FROM member_authority WHERE id=?5 AND role='admin')`,
      member, edition, serial, expected, me(c)),
    audit(c, member === null ? "collectible.unassign" : "collectible.assign", edition, { serial }),
  ]);
  if (!updated.meta.changes) fail(409, "Exemplar ou integrante indisponível. Atualize a distribuição e confira o vínculo.");
  return c.json({ edition, serial });
});

collectibles.post(manage + "/:edition/export", async c => {
  const edition = editionId(c);
  const [logged, copies] = await c.env.DB.batch<{ serial: number; token: string }>([
    stmt(c, `INSERT INTO club_admin_audit(actor,action,subject,detail)
      SELECT ?,'collectible.export',CAST(edition AS TEXT),json_object('printRun',print_run)
      FROM collectible_editions WHERE edition=? AND issued_at IS NOT NULL AND ${effectiveAdmin}`, me(c), edition, me(c)),
    stmt(c, "SELECT serial,token FROM collectible_copies WHERE edition=? AND changes()=1 ORDER BY serial", edition),
  ]);
  if (!logged.meta.changes) fail(404, "Edição indisponível.");
  return c.json(copies.results.map(({ serial, token }) => ({ serial, qr: collectiblePrefix + token })));
});
