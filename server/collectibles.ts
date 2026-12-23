import { z } from "zod";
import { readCollectiblesQuota } from "./lobby-quota";
import { admin, body, fail, freeAttestation, me, router, stmt, type C } from "./core";
import {
  collectibleArtPath, collectibleArtUrl, collectibleDailyLimit, collectiblePrefix, collectibleToken,
  type Collectible, type CollectedCard, type CollectibleEdition, type CollectibleMetadata,
} from "../shared/collectibles";

export const collectibles = router();
const art = z.string().max(180).regex(collectibleArtPath);
const editionNumber = z.number().int().min(1).max(9999);
const cursor = z.coerce.number().int().min(1).max(10000);
const metadata = z.strictObject({
  title: z.string().trim().min(1).max(100), game: z.string().trim().min(1).max(100),
  front: art, back: art,
});
const editionInput = metadata.extend({
  edition: editionNumber,
  existingQrCode: z.string().regex(collectibleToken).optional(),
});
const editionId = (c: C) => editionNumber.parse(Number(c.req.param("edition")));
const maxArtBytes = 350 * 1024;
const pageSize = 12;
const player = "/collectibles";
const manage = "/admin/collectibles";
const columns = "e.edition,e.title,e.game,1 printRun,e.front,e.back,CASE WHEN p.member IS NOT NULL THEN 1 END serial,p.claimed_at claimedAt";
const effectiveAdmin = "EXISTS(SELECT 1 FROM member_authority WHERE id=? AND role='admin')";

function present(card: Collectible) {
  return {
    ...card,
    front: card.serial === null ? null : collectibleArtUrl(card.edition, "front", card.front!),
    back: collectibleArtUrl(card.edition, "back", card.back),
  };
}

async function verifyQuota(c: C) {
  const local = c.env.ALLOW_PASSWORD_SIGNUP === "true" && !c.env.LOBBY_QUOTA_ACCOUNT_ID && !c.env.LOBBY_QUOTA_API_TOKEN;
  const allowed = local
    ? freeAttestation(c.env.COLLECTIBLES_FREE_VERIFIED_UNTIL, c.env.COLLECTIBLES_FREE_VERIFIED_AT)
    : await readCollectiblesQuota(c.env);
  if (!c.env.READ_LIMITER || !allowed) {
    console.warn(JSON.stringify({ event: "collectibles_unavailable", reason: !c.env.READ_LIMITER ? "limiter_missing" : "free_attestation_invalid" }));
    fail(503, "Cartas temporariamente indisponíveis. Tente novamente mais tarde.");
  }
}

async function reserve(c: C, units: number) {
  const reservation = await stmt(c, `INSERT INTO collectible_quota(singleton,day,used)
    VALUES(1,unixepoch()/86400,?) ON CONFLICT(singleton) DO UPDATE SET
    used=CASE WHEN day=excluded.day THEN used+excluded.used ELSE excluded.used END,day=excluded.day
    WHERE excluded.day>day OR (excluded.day=day AND used+excluded.used<=?) RETURNING used`, units, collectibleDailyLimit).first<{used: number}>()
    .catch(() => {
      console.warn(JSON.stringify({ event: "collectibles_unavailable", reason: "quota_reservation_failed" }));
      return fail(503, "Cartas temporariamente indisponíveis. Tente novamente mais tarde.");
    });
  if (!reservation) {
    console.warn(JSON.stringify({ event: "collectibles_unavailable", reason: "daily_quota_reached" }));
    fail(429, "Limite diário de cartas alcançado. Tente novamente após 21h (Fortaleza).");
  }
  c.set("collectibleRemaining", collectibleDailyLimit - reservation.used);
}

collectibles.use(player + "/*", async (c, next) => {
  await verifyQuota(c);
  await reserve(c, 1);
  await next();
});
collectibles.use(manage + "/*", async (c, next) => {
  admin(c);
  await verifyQuota(c);
  await reserve(c, c.req.path === "/api" + manage && c.req.method === "POST" ? 4 : 1);
  await next();
});

collectibles.get(player, async c => {
  const before = cursor.parse(c.req.query("before") ?? 10000);
  const [page, stats] = await c.env.DB.batch<Collectible | { released: number; collected: number }>([
    stmt(c, `WITH page AS (
      SELECT * FROM collectible_editions WHERE released_at IS NOT NULL AND edition<?
      ORDER BY edition DESC LIMIT ?
    ) SELECT ${columns} FROM page e LEFT JOIN collectible_claims p ON p.edition=e.edition AND p.member=?
    ORDER BY e.edition DESC`, before, pageSize + 1, me(c)),
    stmt(c, `SELECT released,coalesce((SELECT collected FROM collectible_progress WHERE member=?),0) collected
      FROM collectible_catalog_total WHERE singleton=1`, me(c)),
  ]);
  const rows = page.results as Collectible[];
  const editions = [...new Set(rows.map(row => row.edition))];
  const extra = editions[pageSize];
  return c.json({
    ...stats.results[0],
    remaining: c.get("collectibleRemaining"),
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
    stmt(c, `INSERT INTO collectible_claims(edition,member,claimed_at)
      SELECT k.edition,?1,unixepoch() FROM collectible_copies k
      JOIN collectible_editions e ON e.edition=k.edition AND e.released_at IS NOT NULL
      JOIN members m ON m.id=?1 AND m.status='active'
      WHERE k.token=?2 AND NOT EXISTS(SELECT 1 FROM collectible_claims WHERE edition=k.edition AND member=?1)
      ON CONFLICT(edition,member) DO NOTHING`, owner, token),
    stmt(c, `SELECT ${columns},g.collected,t.released,1 firstOfEdition
      FROM collectible_copies k JOIN collectible_editions e ON e.edition=k.edition
      JOIN collectible_claims p ON p.edition=e.edition AND p.member=?1
      JOIN members m ON m.id=p.member AND m.status='active'
      JOIN collectible_progress g ON g.member=m.id
      JOIN collectible_catalog_total t ON t.singleton=1
      WHERE k.token=?2`, owner, token),
  ]);
  const row = lookup.results[0];
  // Não distingue QR inexistente, fora da distribuição ou pertencente a outra conta.
  if (!row) fail(404, "Carta não encontrada. Confira o QR Code com a administração.");
  const { firstOfEdition, collected, released, ...card } = row;
  const alreadyOwned = write.meta.changes === 0;
  return c.json({ card: present(card), alreadyOwned, firstOfEdition: !alreadyOwned && Boolean(firstOfEdition), collected, released, remaining: c.get("collectibleRemaining") });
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

async function encodeArt(c: C, path: string) {
  const art = await fetchArt(c, path);
  const bytes = new Uint8Array(await new Response(art.body).arrayBuffer());
  if (bytes.length !== art.size || String.fromCharCode(...bytes.subarray(0, 4)) !== "RIFF" ||
      String.fromCharCode(...bytes.subarray(8, 12)) !== "WEBP") return incompatibleArt();
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

async function archiveArt(c: C, edition: number, data: Pick<CollectibleMetadata, "front" | "back">) {
  if (data.front === data.back) fail(400, "Escolha arquivos diferentes para frente e verso.");
  const [front, back] = await Promise.all([encodeArt(c, data.front), encodeArt(c, data.back)]);
  // Must immediately follow the audit of the authorized change in the same batch.
  return stmt(c, `INSERT INTO collectible_art(edition,front,back,front_data,back_data)
    SELECT ?,?,?,?,? WHERE changes()=1
    ON CONFLICT(edition) DO UPDATE SET front=excluded.front,back=excluded.back,
      front_data=excluded.front_data,back_data=excluded.back_data`,
    edition, data.front, data.back, front, back);
}

function webpResponse(body: BodyInit, size: number) {
  return new Response(body, { headers: {
    "Content-Type": "image/webp", "Content-Length": String(size),
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}

async function artResponse(c: C, path: string) {
  const art = await fetchArt(c, path);
  return webpResponse(art.body, art.size);
}

collectibles.get(player + "/:edition/art/:side", async c => {
  const side = z.enum(["front", "back"]).parse(c.req.param("side"));
  const row = await stmt(c, `SELECT e.front,e.back,
    CASE WHEN ?2='front' THEN a.front_data ELSE a.back_data END AS encoded
    FROM collectible_editions e LEFT JOIN collectible_art a
      ON a.edition=e.edition AND a.front=e.front AND a.back=e.back
    WHERE e.edition=?1 AND e.released_at IS NOT NULL AND (?2='back' OR EXISTS(
      SELECT 1 FROM collectible_claims WHERE edition=e.edition AND member=?3))`,
    editionId(c), side, me(c)).first<{front:string; back:string; encoded:string|null}>();
  if (!row) fail(404, "Arte indisponível.");
  if (row.encoded) {
    const binary = atob(row.encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
    return webpResponse(bytes, bytes.length);
  }
  return artResponse(c, row[side]);
});

collectibles.get(manage + "/preview", c => artResponse(c, art.parse(c.req.query("path"))));

collectibles.get(manage, async c => {
  const before = cursor.parse(c.req.query("before") ?? 10000);
  const rows = (await stmt(c, `SELECT e.edition,e.title,e.game,e.front,e.back,
    e.released_at releasedAt,(SELECT count(*) FROM collectible_claims p WHERE p.edition=e.edition) claimed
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
  const archive = await archiveArt(c, e.edition, e);
  const token = e.existingQrCode ? collectibleToken.exec(e.existingQrCode)![1] : crypto.randomUUID();
  const [created] = await c.env.DB.batch([
    stmt(c, `INSERT INTO collectible_editions(edition,title,game,print_run,front,back)
      SELECT ?,?,?,?,?,? WHERE ${effectiveAdmin}
      AND NOT EXISTS(SELECT 1 FROM collectible_editions WHERE edition=?)`,
      e.edition, e.title, e.game, 1, e.front, e.back, me(c), e.edition),
    stmt(c, `INSERT INTO collectible_copies(edition,serial,token)
      SELECT ?,1,? WHERE changes()=1`, e.edition, token),
    stmt(c, "UPDATE collectible_editions SET issued_at=unixepoch() WHERE edition=? AND issued_at IS NULL AND changes()>0", e.edition),
    audit(c, "collectible.issue", e.edition, { sharedQr: true }),
    stmt(c, "UPDATE collectible_editions SET released_at=unixepoch() WHERE edition=? AND issued_at IS NOT NULL AND released_at IS NULL AND changes()=1", e.edition),
    audit(c, "collectible.release", e.edition, { automatic: true }),
    archive,
  ]);
  if (!created.meta.changes) fail(409, "Número de edição já usado ou permissão alterada.");
  return c.json({ edition: e.edition }, 201);
});

collectibles.patch(manage + "/:edition", async c => {
  const edition = editionId(c);
  const data = await body(c, metadata);
  const archive = await archiveArt(c, edition, data);
  const [updated] = await c.env.DB.batch([
    stmt(c, `UPDATE collectible_editions SET title=?,game=?,front=?,back=?
      WHERE edition=? AND issued_at IS NOT NULL AND ${effectiveAdmin}`,
      data.title, data.game, data.front, data.back, edition, me(c)),
    audit(c, "collectible.metadata", edition),
    archive,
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
  const archive = await archiveArt(c, edition, arts);
  const [updated] = await c.env.DB.batch([
    stmt(c, `UPDATE collectible_editions SET released_at=unixepoch()
      WHERE edition=? AND released_at IS NULL AND front=? AND back=? AND ${effectiveAdmin}`,
      edition, arts.front, arts.back, me(c)),
    audit(c, "collectible.release", edition),
    archive,
  ]);
  if (!updated.meta.changes) fail(409, "Lançamento indisponível ou já confirmado.");
  return c.json({ edition });
});

collectibles.post(manage + "/:edition/export", async c => {
  const edition = editionId(c);
  const [logged, copies] = await c.env.DB.batch<{ serial: number; token: string }>([
    stmt(c, `INSERT INTO club_admin_audit(actor,action,subject,detail)
      SELECT ?,'collectible.export',CAST(edition AS TEXT),json_object('sharedQr',1)
      FROM collectible_editions WHERE edition=? AND issued_at IS NOT NULL AND ${effectiveAdmin}`, me(c), edition, me(c)),
    stmt(c, "SELECT serial,token FROM collectible_copies WHERE edition=? AND changes()=1 ORDER BY serial LIMIT 1", edition),
  ]);
  if (!logged.meta.changes) fail(404, "Edição indisponível.");
  return c.json(copies.results.map(({ serial, token }) => ({ serial, qr: collectiblePrefix + token })));
});
