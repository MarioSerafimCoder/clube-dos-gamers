import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { randomBytes, createHash } from "node:crypto";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
const origin = "http://club.test";
test("Fluxos privados do Clube dos Gamers em workerd e D1", async (t) => {
  let recoveryLink;
  let tokenRequests = 0;
  const pushCalls = [];
  let pushStatus = 201;
  let coverStatus = 200;
  const vapid = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign","verify"]);
  const vapidJwk = await crypto.subtle.exportKey("jwk", vapid.privateKey);
  const igdbRequests = [];
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      unsafeTriggerHandlers: true,
      scriptPath: "dist-worker/index.js",
      compatibilityDate: "2026-11-01",
      compatibilityFlags: ["nodejs_compat"],
      d1Databases: ["DB"],
      ratelimits: {
        READ_LIMITER: { namespace_id: "84104708", simple: { limit: 240, period: 60 } },
      },
      outboundService: async (request) => {
        const url = new URL(request.url);
        if (url.hostname === "id.twitch.tv") {
          tokenRequests++;
          return Response.json({ access_token: "fixture", expires_in: 3600 });
        }
        if (url.hostname === "api.igdb.com") {
          assert.equal(request.headers.get("Authorization"), "Bearer fixture");
          const query = await request.text();
          igdbRequests.push({ path: url.pathname, query });
          if (query.includes("game_type.name")) return Response.json([{ cause: "Invalid field", status: 400, message: "Invalid field name: game_type.name" }], { status: 400 });
          if (url.pathname.endsWith("/games") && query.includes("offset ")) assert.match(query, /first_release_date < 1167609600/);
          if (url.pathname.endsWith("/multiquery")) return Response.json([
            { name: "platforms", result: [{ id: 19, name: "Super Nintendo Entertainment System" }] },
            { name: "genres", result: [{ id: 12, name: "Role-playing (RPG)" }] },
            { name: "themes", result: [{ id: 19, name: "Horror" }] },
          ]);
          if (url.pathname.endsWith("/popularity_primitives")) return Response.json([
            { id: 501, game_id: 1970, value: 0.92 },
            { id: 502, game_id: 1971, value: 0.81 },
          ]);
          if (query.includes("where id = 1980;")) {
            if (query.includes("similar_games")) return Response.json({ error: "Consulta detalhada rejeitada" }, { status: 400 });
            return Response.json([{ id: 1980, name: "Ficha básica", first_release_date: 789000000 }]);
          }
          return Response.json([{ id: 1970, name: "Jogo fictício de catálogo",
            game_type: { id: 1, type: "Main Game" }, first_release_date: 789000000, platforms: [{ id: 19, name: "SNES" }],
            genres: [{ id: 12, name: "Role-playing (RPG)" }],
            themes: [{ id: 19, name: "Horror" }],
            alternative_names: [{ name: "Título alternativo" }],
            involved_companies: [{ company: 101, developer: true }, { company: { name: "Estúdio" }, developer: true, publisher: false }],
            game_modes: [{ name: "Single player" }],
            screenshots: [{ image_id: "shot123" }], artworks: [{ image_id: "art123" }],
            videos: [48, { name: "Trailer", video_id: "invalid/path" },
              { name: "Gameplay", video_id: "BBBBBBBBBBB" }, { name: "Official Trailer", video_id: "AAAAAAAAAAA" }],
            similar_games: [1972, { id: 1971, name: "Outro jogo", first_release_date: 789000000,
              platforms: [{ id: 19, name: "SNES" }], cover: { image_id: "co124" } }],
            rating: 84, rating_count: 100, aggregated_rating: 78, aggregated_rating_count: 15,
            total_rating: 83, total_rating_count: 115,
            cover: { image_id: "co123" }, url: "https://www.igdb.com/games/fixture" }]);
        }
        if (url.hostname === "fcm.googleapis.com") {
          const payload = new Uint8Array(await request.arrayBuffer());
          pushCalls.push({ authorization: request.headers.get("Authorization"), encoding: request.headers.get("Content-Encoding"), payload });
          return new Response(null, { status: pushStatus });
        }
        if (url.hostname === "images.igdb.com") return new Response(new Uint8Array([255, 216, 255, 217]), {
          status: coverStatus, headers: { "Content-Type": "image/jpeg" },
        });
        if (url.hostname === "api.resend.com") {
          const payload = await request.json();
          recoveryLink = payload.text.match(/#\/redefinir\/([A-Za-z0-9]+)/)?.[1];
          return Response.json({ id: "fixture" });
        }
        return new Response(null, { status: 502 });
      },
      bindings: {
        ORIGIN: origin,
        ALLOW_PASSWORD_SIGNUP: "true",
        WEB_PUSH_PRIVATE_JWK: JSON.stringify(vapidJwk),
        IGDB_CLIENT_ID: "fixture",
        IGDB_CLIENT_SECRET: "fixture",
        RESEND_API_KEY: "fixture",
        RECOVERY_FROM: "recuperacao@example.test",
        RECOVERY_FREE_VERIFIED_AT: new Date().toISOString(),
        RECOVERY_FREE_VERIFIED_UNTIL: new Date(Date.now() + 3_600_000).toISOString(),
        RECOVERY_DAILY_BUDGET: "15",
        RECOVERY_PERIOD_BUDGET: "60",
        GOOGLE_CLIENT_ID: "local-test-client",
        GOOGLE_CLIENT_SECRET: randomBytes(32).toString("hex"),
        BETTER_AUTH_SECRET: randomBytes(48).toString("hex"),
        LOBBY_SYNC_VERIFIED_UNTIL: new Date(Date.now() + 3600_000).toISOString(),
      },
    }),
  );
  t.after(() => mf.dispose());
  const db = await mf.getD1Database("DB");
  for (const file of (await readdir("migrations")).sort()) {
    const sql = await readFile("migrations/" + file, "utf8");
    const statements = sql.trim().split(/;\r?\n(?=(?:CREATE|INSERT|ALTER|DROP|UPDATE sqlite_sequence|UPDATE member_credentials) )/);
    await db.batch(statements.map((s) => db.prepare(s)));
  }
  let requestSequence = 0;
  async function call(
    path,
    method = "GET",
    data,
    cookie = "",
    status = 200,
    headers = {},
  ) {
    const binary = data instanceof Uint8Array;
    const res = await mf.dispatchFetch(origin + "/api" + path, {
      method,
      headers: {
        Origin: origin,
        Cookie: cookie,
        "CF-Connecting-IP": "192.0.2." + ((requestSequence++ % 253) + 1),
        "Content-Type": binary ? "image/jpeg" : "application/json",
        ...headers,
      },
      body: binary
        ? data
        : data === undefined
          ? undefined
          : JSON.stringify(data),
    });
    assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");
    const raw = await res.text();
    assert.ok(
      (Array.isArray(status) ? status : [status]).includes(res.status),
      method + " " + path + " returned " + res.status + ": " + raw.slice(0, 180),
    );
    const cookies = res.headers
      .getSetCookie()
      .map((v) => v.split(";")[0])
      .join("; ");
    return {
      data: res.headers.get("content-type")?.includes("json")
        ? JSON.parse(raw)
        : raw,
      status: res.status,
      cookie: cookies,
      headers: { cacheControl: res.headers.get("cache-control"), etag: res.headers.get("etag") },
    };
  }
  const updatedAdminPassword = randomBytes(18).toString("hex");
  const password = randomBytes(18).toString("hex"),
    email = "admin@example.test";
  let admin, member, memberId, post, photo;
  await t.test(
    "Google inicia autorização com callback de mesma origem",
    async () => {
      assert.equal((await call("/providers")).data.google, true);
      const consent = new URL((await call("/google", "POST", {})).data.url);
      assert.equal(consent.hostname, "accounts.google.com");
      assert.equal(
        consent.searchParams.get("redirect_uri"),
        origin + "/api/auth/callback/google",
      );
      assert.ok(consent.searchParams.get("state"));
      assert.equal(consent.searchParams.get("prompt"), "select_account");
    },
  );
  await t.test("Leitura usa o limitador do Worker e evita escritas no D1", async () => {
    const headers = { "CF-Connecting-IP": "198.51.100.50" };
    const before = await db.prepare("SELECT coalesce(sum(hits),0) AS hits FROM limits").first("hits");
    for (let request = 0; request < 240; request++) {
      await call("/providers", "GET", undefined, "", 200, headers);
    }
    await call("/providers", "GET", undefined, "", 429, headers);
    assert.equal(await db.prepare("SELECT coalesce(sum(hits),0) AS hits FROM limits").first("hits"), before);
    await call("/auth/request-password-reset", "POST", { email: "ausente@example.test" }, "", 200, headers);
    assert.equal(await db.prepare("SELECT coalesce(sum(hits),0) AS hits FROM limits").first("hits"), before + 1);
  });
  await t.test("cadastro pendente, aprovação administrativa e CSRF", async () => {
    await call("/posts", "GET", undefined, "", 401);
    const registration = await call("/register", "POST", { email, name: "Admin", password });
    const pendingAdmin = (await call("/me", "GET", undefined, registration.cookie)).data;
    assert.equal(pendingAdmin.status, "pending");
    assert.equal(pendingAdmin.role, "member");
    await db.prepare("UPDATE user SET emailVerified=1 WHERE email=?").bind(email).run();
    await db.prepare("UPDATE members SET role='admin',status='active' WHERE id IN (SELECT id FROM user WHERE email=?)").bind(email).run();
    await db.prepare("INSERT INTO club_owner(singleton,member) SELECT 1,id FROM user WHERE email=?").bind(email).run();
    admin = (await call("/auth/sign-in/email", "POST", { email, password }))
      .cookie;
    assert.equal(
      (await call("/me", "GET", undefined, admin)).data.role,
      "admin",
    );
    await call("/admin/members/" + pendingAdmin.id, "PUT", { status: "blocked" }, admin, 404);
    member = (
      await call("/register", "POST", {
        email: "membro@example.test",
        name: "Integrante",
        password,
      })
    ).cookie;
    memberId = (await call("/me", "GET", undefined, member)).data.id;
    assert.equal((await call("/me", "GET", undefined, member)).data.status, "pending");
    for (const path of ["/posts", "/members", "/images/1", "/catalog/games/1970", "/admin/members"]) {
      await call(path, "GET", undefined, member, 403);
      await call(path, "GET", undefined, "", 401);
    }
    await call("/admin/members/" + memberId, "PUT", { status: "active" }, admin);
    assert.equal((await call("/me", "GET", undefined, member)).data.status, "active");
    await call("/posts", "GET", undefined, member, 200);
    await call("/admin/members", "GET", undefined, member, 403);
    await call("/posts", "POST", { body: "x" }, member, 403, {
      Origin: "https://other.test",
    });
  });
  await t.test(
    "upload privado, vínculo, curtidas, comentários e moderação",
    async () => {
      await call("/images", "POST", new Uint8Array([1, 2]), member, 415);
      const jpeg = await readFile("tests/fixtures/photo.jpg");
      photo = (await call("/images", "POST", jpeg, member, 201)).data.id;
      await call("/images/" + photo, "GET", undefined, "", 401);
      await call("/images/" + photo, "GET", undefined, admin, 404);
      await call(
        "/posts",
        "POST",
        { body: "foto", images: [photo] },
        admin,
        409,
      );
      post = (
        await call(
          "/posts",
          "POST",
          { body: "foto", images: [photo], spoiler: true },
          member,
          201,
        )
      ).data.id;
      const image = await call("/images/" + photo, "GET", undefined, admin);
      assert.equal(image.headers.cacheControl, "private, max-age=0, must-revalidate");
      assert.ok(image.headers.etag);
      await call("/images/" + photo, "GET", undefined, admin, 304, { "If-None-Match": image.headers.etag });
      await call("/posts/" + post + "/like", "PUT", undefined, admin);
      await call("/posts/" + post + "/like", "PUT", undefined, admin);
      await call(
        "/posts/" + post + "/comments",
        "POST",
        { body: "Boa escolha" },
        admin,
      );
      const first = (await call("/posts", "GET", undefined, member)).data
        .items[0];
      assert.equal(first.likes, 1);
      assert.equal(first.likedByMe, false);
      assert.equal((await call("/posts", "GET", undefined, admin)).data.items[0].likedByMe, true);
      await call("/posts/" + post + "/like", "DELETE", undefined, admin);
      await call("/posts/" + post + "/like", "DELETE", undefined, admin);
      assert.equal((await call("/posts", "GET", undefined, admin)).data.items[0].likes, 0);
      assert.equal(first.comments, 1);
      assert.deepEqual(first.images, [photo]);
      await call(
        "/posts/" + post,
        "PATCH",
        { body: "indevido", spoiler: false },
        admin,
        404,
      );
      assert.equal(
        (await call("/notifications", "GET", undefined, member)).data.filter((entry) =>
          ["like", "comment"].includes(entry.kind) && entry.ref === String(post)).length,
        2,
      );
    },
  );
  await t.test("A leitura automática preserva notificações posteriores e de outras contas", async () => {
    const adminId = (await call("/me", "GET", undefined, admin)).data.id;
    const insert = (owner, ref) => db.prepare(
      "INSERT INTO notices(member,kind,ref,message) VALUES(?,'admin',?,'Aviso de teste') RETURNING id",
    ).bind(owner, ref).first("id");
    const other = await insert(adminId, "read-through-other");
    const shown = await insert(memberId, "read-through-shown");
    const visible = (await call("/notifications", "GET", undefined, member)).data;
    assert.equal(visible[0].id, shown);
    const newer = await insert(memberId, "read-through-new");
    await call("/notifications/read-through", "PUT", { through: shown }, "", 401);
    await call("/notifications/read-through", "PUT", { through: 0 }, member, 400);
    await call("/notifications/read-through", "PUT", { through: shown }, member);
    const seen = (id) => db.prepare("SELECT seen FROM notices WHERE id=?").bind(id).first("seen");
    assert.equal(await seen(shown), 1);
    assert.equal(await seen(newer), 0);
    assert.equal(await seen(other), 0);
    await call("/notifications/read-all", "PUT", undefined, member);
    assert.equal(await seen(newer), 1);
    assert.equal(await seen(other), 0);
  });
  await t.test("Reenviar a mesma fotografia sem legenda preserva a primeira concessão de XP", async () => {
    const jpeg = await readFile("tests/fixtures/photo.jpg");
    const count = () => db.prepare("SELECT count(*) n FROM xp_events WHERE member=? AND kind='photo'").bind(memberId).first("n");
    const before = await count();
    for (let attempt = 0; attempt < 2; attempt++) {
      const image = (await call("/images", "POST", jpeg, member, 201)).data.id;
      const publication = (await call("/posts", "POST", { body: "", images: [image] }, member, 201)).data.id;
      await call("/posts/" + publication, "DELETE", undefined, member);
    }
    assert.equal(await count(), before + 1);
  });
  await t.test("Cota de mídia mantém consistência com uploads concorrentes", async () => {
    const jpeg = await readFile("tests/fixtures/photo.jpg");
    const owner = (await call("/me", "GET", undefined, admin)).data.id;
    const quota = 8 * 1024 * 1024;
    const remaining = quota - jpeg.length;
    const count = Math.floor(remaining / 98304);
    await db.batch([
      ...Array.from({length: count}, () => db.prepare(
        "INSERT INTO images(owner,bytes,data) VALUES(?,98304,zeroblob(98304))",
      ).bind(owner)),
      db.prepare("INSERT INTO images(owner,bytes,data) VALUES(?,?,zeroblob(?))")
        .bind(owner, remaining % 98304, remaining % 98304),
    ]);
    const send = () => mf.dispatchFetch(origin + "/api/images", {
      method: "POST", headers: { Origin: origin, Cookie: admin, "Content-Type": "image/jpeg" }, body: jpeg,
    });
    const uploads = await Promise.all([send(), send()]);
    assert.deepEqual(uploads.map((response) => response.status).sort(), [201, 409]);
    const usage = (await call("/admin/image-usage", "GET", undefined, admin)).data;
    assert.equal(usage.members.find((item) => item.owner === owner).bytes, quota);
    await call("/admin/image-usage", "GET", undefined, member, 403);
    await db.prepare("DELETE FROM images WHERE owner=?").bind(owner).run();
  });
  await t.test(
    "jogos, votação única, troca, encerramento e acervo",
    async () => {
      const monthAt = (offset) => {
        const date = new Date(Date.now() - 3 * 60 * 60 * 1000);
        date.setUTCDate(1);
        date.setUTCMonth(date.getUTCMonth() + offset);
        return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
      };
      const previousMonth = monthAt(-1), currentMonth = monthAt(0), futureMonth = monthAt(1);
      const game = await call(
        "/games",
        "POST",
        {
          title: "Ilha",
          platform: "Super Nintendo",
          genre: "Aventura",
          year: 1995,
          details: {
            developer: "Clube",
            synopsis: "Exemplo",
            legal: "Manual",
            trivia: "",
          },
        },
        admin,
      );
      const gid = game.data.id,
        now = Math.floor(Date.now() / 1000);
      await call("/cycles", "POST", { game: gid, month: previousMonth }, admin);
      const activeBeforeNewMonth = (await call("/cycles/current", "GET", undefined, member)).data;
      assert.equal(activeBeforeNewMonth.id, 1);
      assert.equal(activeBeforeNewMonth.month, previousMonth);
      assert.equal(activeBeforeNewMonth.title, "Ilha");
      await call("/cycles/1/progress", "PUT", { status: "tried" }, member);
      await call("/cycles/1/rating", "PUT", { score: 4 }, member);
      const ratedCollection = (await call("/collection?filter=rated", "GET", undefined, member)).data;
      assert.ok(ratedCollection.items.some((item) => item.provider === "club" && item.cycle === 1 && item.rating === 4));
      const manual = ratedCollection.items.find((item) => item.provider === "club" && item.cycle === 1);
      const route = "/games/" + manual.id;
      await call(route + "/preferences", "PATCH", { favorite: true }, "", 401);
      await Promise.all([
        call(route + "/preferences", "PATCH", { favorite: true }, member),
        call(route + "/preferences", "PATCH", { wishlist: true }, member),
      ]);
      const mine = (await call("/collection?filter=want", "GET", undefined, member)).data.items.find((item) => item.id === manual.id && item.provider === "club");
      assert.equal(mine.favorite, 1);
      assert.equal(mine.wishlist, 1);
      assert.equal((await call(route, "GET", undefined, admin)).data.favorite, 0);


      assert.equal(
        (await call("/archive?genre=Aventura", "GET", undefined, member))
          .data[0].rating,
        4,
      );
      await call(
        "/polls",
        "POST",
        { title: "Escolha", opens: now - 60, closes: now + 600 },
        admin,
      );
      const other = (
        await call(
          "/games",
          "POST",
          {
            title: "Mar",
            platform: "Super Nintendo",
            genre: "Aventura",
            year: 1996,
            details: {
              developer: "Clube",
              synopsis: "Mar",
              legal: "Manual",
              trivia: "",
            },
          },
          admin,
        )
      ).data.id;
      for (const g of [gid, other])
        await call(
          "/polls/1/nominations",
          "POST",
          { game: g, reason: "Vamos experimentar" },
          member,
        );
      for (const n of [1, 2, 2])
        await call("/polls/1/vote", "PUT", { nomination: n }, member);
      const results = (await call("/polls/1/results", "GET", undefined, member))
        .data;
      assert.deepEqual(
        results.map((r) => r.total),
        [1, 0],
      );
      const detail = (await call("/polls/1", "GET", undefined, member)).data;
      assert.equal(detail.myVote, 2);
      assert.equal(detail.totalVotes, 1);
      assert.equal(detail.status, "open");
      assert.equal((await call("/polls/1", "GET", undefined, admin)).data.myVote, null);
      await call("/polls/1/vote", "PUT", { nomination: 9999 }, admin, 404);
      await db.prepare("UPDATE polls SET closes=unixepoch()-1").run();
      await call("/polls/1/vote", "PUT", { nomination: 1 }, member, 404);
      await call("/polls/1/winner", "PUT", { game: gid }, admin, 404);
      await call("/polls/1/winner", "PUT", { game: other }, admin);
      await call("/polls", "POST", { title: "Empate", opens: now - 5, closes: now + 20 }, admin);
      for (const g of [gid, other])
        await call("/polls/2/nominations", "POST", { game: g, reason: "Próximo jogo" }, member);
      await call("/polls/2/vote", "PUT", { nomination: 3 }, member);
      await call("/polls/2/vote", "PUT", { nomination: 4 }, admin);
      await db.prepare("UPDATE polls SET closes=unixepoch()-1 WHERE id=2").run();
      const tie = (await call("/polls/2", "GET", undefined, admin)).data;
      assert.equal(tie.status, "closed");
      assert.equal(tie.tied, true);
      assert.equal(tie.totalVotes, 2);
      await call("/cycles/1/rating", "PUT", { score: 5 }, admin);
      assert.equal((await call("/cycles/1/participants", "GET", undefined, admin)).data.length, 1);
      for (const status of ["new", "playing", "tried", "finished", "skip"]) {
        await call("/cycles/1/progress", "PUT", { status }, member);
        const cycle = (await call("/cycles/1", "GET", undefined, member)).data;
        assert.equal(cycle.participants, ["new", "skip"].includes(status) ? 0 : 1);
        assert.equal(cycle.activeMembers, 2);
        assert.equal(JSON.parse(cycle.participation)[status] ?? 0, cycle.participants);
      }
      assert.equal((await call("/cycles/1/participants", "GET", undefined, member)).data.length, 0);
      const { results: events } = await db.prepare(
        "SELECT kind,subject FROM member_activity WHERE member=? ORDER BY kind,subject",
      ).bind(memberId).all();
      assert.deepEqual(events, [
        { kind: "cycle.finished", subject: 1 },
        { kind: "cycle.played", subject: 1 },
        { kind: "poll.voted", subject: 1 },
        { kind: "poll.voted", subject: 2 },
      ]);
      await call("/cycles", "POST", { game: other, month: currentMonth }, admin, 409);
      await db.prepare("INSERT INTO cycles(game,month) VALUES(?,?)").bind(other, currentMonth).run();
      await call("/cycles", "POST", { game: gid, month: futureMonth }, admin, 409);
      const activeAfterAdminChoice = (await call("/cycles/current", "GET", undefined, member)).data;
      assert.equal(activeAfterAdminChoice.month, currentMonth);
      assert.equal(activeAfterAdminChoice.game, other);
      assert.equal(activeAfterAdminChoice.title, "Mar");
      const preservedCycle = (await call("/cycles/1", "GET", undefined, member)).data;
      assert.equal(preservedCycle.month, previousMonth);
      assert.equal(preservedCycle.rating, 4.5);
      assert.equal((await call("/cycles/1/participants", "GET", undefined, member)).data.length, 0);
    },
  );
  await t.test("IGDB autenticada, deduplicação e importação idempotente", async () => {
    await call("/catalog", "GET", undefined, "", 401);
    const found = (await call("/catalog/search?q=Jogo", "GET", undefined, member)).data[0];
    assert.equal(found.id, 1970);
    assert.deepEqual(found.platforms, ["SNES"]);
    const duplicate = (await call("/games", "POST", {
      title: found.title, platform: found.platforms[0], genre: "RPG", year: found.year,
      details: { developer: "Clube", synopsis: "Registro local existente", legal: "Manual", trivia: "" },
    }, admin)).data;
    const payload = { externalId: found.id };
    const first = (await call("/catalog/import", "POST", payload, member)).data;
    const again = (await call("/catalog/import", "POST", payload, admin)).data;
    assert.equal(first.id, again.id);
    assert.equal(first.id, duplicate.id, "IGDB import should link to an exact local duplicate");
    assert.equal(tokenRequests, 1);
    assert.equal((await call("/games/" + first.id, "GET", undefined, member)).data.title, found.title);
  });
  await t.test("Ficha abre com consulta básica quando a IGDB rejeita a consulta completa", async () => {
    const path = "/catalog/games/1980?metadata=1";
    await call(path, "GET", undefined, "", 401);
    await new Promise((resolve) => setTimeout(resolve, 1050));
    const { data } = await call(path, "GET", undefined, member);
    assert.equal(data.title, "Ficha básica");
    assert.equal(data.limited, true);
    assert.deepEqual(data.similar, []);
  });
  await t.test("Exploração combinada, ficha e registros pessoais ficam privados e persistem", async () => {
    await new Promise((resolve) => setTimeout(resolve, 1050));
    await call("/catalog/filters", "GET", undefined, "", 401);
    const filters = (await call("/catalog/filters", "GET", undefined, member)).data;
    assert.equal(filters.platforms.find((platform) => platform.id === 19).name, "Super Nintendo");
    assert.equal(filters.genres.find((genre) => genre.id === 12).name, "RPG");
    assert.equal(filters.themes.find((theme) => theme.id === 19).name, "Terror");
    const filterQuery = igdbRequests.findLast((entry) => entry.path.endsWith("/multiquery"));
    assert.match(filterQuery.query, /query platforms/);
    assert.match(filterQuery.query, /query genres/);
    assert.match(filterQuery.query, /query themes/);
    await new Promise((resolve) => setTimeout(resolve, 1050));
    const page = (await call("/catalog/explore?platforms=19&genres=12&themes=19&decade=1990&sort=rating", "GET", undefined, member)).data;
    assert.equal(page.items[0].id, 1970);
    assert.equal(page.items[0].personal.favorite, false);
    assert.equal(page.items[0].personal.rating, null);
    const exploreQuery = igdbRequests.findLast((entry) => entry.path.endsWith("/games")).query;
    assert.match(exploreQuery, /platforms = \(19\)/);
    assert.match(exploreQuery, /genres = \(12\)/);
    assert.match(exploreQuery, /themes = \(19\)/);
    assert.match(exploreQuery, /first_release_date >= 631152000/);
    assert.match(exploreQuery, /rating != null/);
    await new Promise((resolve) => setTimeout(resolve, 1050));
    const popular = (await call("/catalog/explore?sort=popular", "GET", undefined, member)).data;
    assert.equal(popular.metric, "igdb_visits");
    assert.equal(popular.items[0].id, 1970);
    assert.match(igdbRequests.findLast((entry) => entry.path.endsWith("/popularity_primitives")).query, /popularity_type = 1/);
    const requestsBeforeRepeat = igdbRequests.length;
    const publicPage = (await call("/catalog/explore?sort=popular&metadata=1", "GET", undefined, member)).data;
    assert.equal(publicPage.items[0].personal, undefined);
    assert.equal(Object.hasOwn(publicPage.items[0], "video"), false);
    assert.doesNotMatch(exploreQuery, /videos\./);
    assert.equal(igdbRequests.length, requestsBeforeRepeat);
    await call("/catalog/personal?ids=1970", "GET", undefined, "", 401);
    const overlay = (await call("/catalog/personal?ids=1970", "GET", undefined, member)).data;
    assert.equal(overlay[1970].favorite, false);

    await new Promise((resolve) => setTimeout(resolve, 1050));
    const initial = (await call("/catalog/explore?metadata=1", "GET", undefined, member)).data;
    assert.equal(initial.metric, "rating_count");
    assert.match(igdbRequests.at(-1).query, /sort rating_count desc;/);
    assert.equal((igdbRequests.at(-1).query.match(/sort /g) ?? []).length, 1);
    const searched = (await call("/catalog/explore?q=chrono+trigger&sort=popular&metadata=1", "GET", undefined, member)).data;
    assert.equal(searched.metric, "relevance");
    assert.ok(searched.items.length);
    assert.match(igdbRequests.at(-1).query, /search "chrono trigger";/);
    assert.doesNotMatch(igdbRequests.at(-1).query, /where id =|sort /);

    const before = await db.prepare("SELECT count(*) total FROM games").first();
    const detailRequestsBefore = igdbRequests.length;
    const detail = (await call("/catalog/games/1970", "GET", undefined, member)).data;
    assert.equal(detail.personal.status, null);
    assert.equal(detail.externalRating, 84);
    assert.deepEqual(detail.similar.map((game) => game.title), ["Outro jogo"]);
    assert.deepEqual(detail.developers, ["Estúdio"]);
    assert.deepEqual(detail.themes, ["Terror"]);
    const publicDetail = (await call("/catalog/games/1970?metadata=1", "GET", undefined, member)).data;
    assert.equal(publicDetail.video.id, "BBBBBBBBBBB");
    assert.equal(publicDetail.video.kind, "gameplay");
    assert.equal(publicDetail.category, "Main Game");
    assert.ok(igdbRequests.some(({ query }) => query.includes("game_type.type")));
    assert.equal(publicDetail.video.validated, false);
    assert.ok(igdbRequests.length <= detailRequestsBefore + 1);
    assert.ok(igdbRequests.some(({ query }) => /videos\.name,videos\.video_id; where id = 1970;/.test(query)));
    for (const field of ["personal", "myReview", "experiences", "reviewCount", "ratingAverage"])
      assert.equal(Object.hasOwn(publicDetail, field), false);
    assert.equal((await db.prepare("SELECT count(*) total FROM games").first()).total, before.total);

    await call("/catalog/games/1970/state", "PUT", {
      status: "finished", wishlist: true, favorite: true, experience: "finished",
    }, member);
    await call("/catalog/games/1970/state", "PUT", {
      status: "playing", wishlist: true, favorite: true,
    }, member);
    await call("/catalog/games/1970/state", "PUT", {
      status: "playing", wishlist: true, favorite: true, experience: "played",
    }, member);
    await call("/catalog/games/1970/state", "PUT", {
      status: "unknown", wishlist: true, favorite: true,
    }, member, 400);
    const [favoriteWrite, savedWrite] = await Promise.all([
      call("/catalog/games/1970/state", "PATCH", { favorite: false }, member),
      call("/catalog/games/1970/state", "PATCH", { wishlist: false }, member),
    ]);
    assert.equal(favoriteWrite.data.favorite, false);
    assert.equal(savedWrite.data.wishlist, false);
    const afterPatch = (await call("/catalog/games/1970?personal=1", "GET", undefined, member)).data;
    assert.deepEqual(afterPatch.personal, { status: "playing", wishlist: false, favorite: false, rating: null });
    await call("/catalog/games/1970/state", "PATCH", { wishlist: true, favorite: true }, member);
    await call("/collection", "GET", undefined, "", 401);
    const myCollection = (await call("/collection?filter=want", "GET", undefined, member)).data;
    assert.ok(myCollection.items.some((item) => item.id === 1970 && item.status === "playing"));
    assert.ok(myCollection.counts.want > 0);
    const withCover = myCollection.items.find(item => item.id === 1970);
    assert.ok(withCover.cover, "Acervo recupera capa de jogo salvo diretamente da IGDB");
    const withoutTotals = (await call("/collection?filter=want&counts=0", "GET", undefined, member)).data;
    assert.deepEqual(withoutTotals, { items: myCollection.items, next: myCollection.next });
    const isolatedCollection = (await call("/collection?filter=want&owner=" + memberId, "GET", undefined, admin)).data;
    assert.ok(!isolatedCollection.items.some((item) => item.id === 1970));
    const saved = (await call("/catalog/games/1970", "GET", undefined, member)).data;
    assert.deepEqual(saved.personal, { status: "playing", wishlist: true, favorite: true, rating: null });
    assert.equal(saved.experiences.length, 2);
    const igdbBefore = igdbRequests.length;
    const recommendations = (await call("/recommendations", "GET", undefined, member)).data;
    assert.equal(recommendations.hasRelated, true);
    assert.equal(igdbRequests.length, igdbBefore);
    const similar = async () => (await call("/recommendations?related=1", "GET", undefined, member))
      .data.groups.find((group) => group.title.startsWith("Porque você gostou de "))?.items ?? [];
    assert.ok((await similar()).some(({ game }) => game === 1971));
    await call("/recommendations/feedback", "PUT", { game: 1971, provider: "igdb", choice: "hide" }, member);
    assert.ok(!(await similar()).some(({ game }) => game === 1971));
    await call("/recommendations/feedback", "PUT", { game: 1971, provider: "igdb", choice: null }, member);
    const otherMember = (await call("/catalog/games/1970", "GET", undefined, admin)).data;
    assert.equal(otherMember.personal.status, null);
    assert.equal(otherMember.personal.wishlist, false);
    assert.equal(otherMember.experiences.length, 0);
    await call("/catalog/games/1970/experiences/" + saved.experiences[0].id, "DELETE", undefined, admin, 404);

    await call("/catalog/games/1970/rating", "PUT", { score: 5 }, member);
    const rated = (await call("/catalog/games/1970", "GET", undefined, member)).data;
    assert.equal(rated.personal.rating, 5);
    assert.equal(rated.ratingAverage, 5);
    assert.equal(rated.ratingCount, 1);
    await call("/catalog/games/1970/rating", "DELETE", undefined, member);
    await call("/catalog/games/1970/rating", "DELETE", undefined, admin, 404);

    const created = (await call("/catalog/games/1970/reviews", "POST", {
      body: "Uma jornada marcante.", spoiler: true, score: 4,
    }, member, 201)).data;
    const reviewFeed = (await call("/posts?provider=igdb&externalGame=1970&reviewsOnly=1", "GET", undefined, member)).data;
    assert.equal(reviewFeed.items[0].id, created.post);
    assert.equal(reviewFeed.items[0].isReview, true);
    assert.equal(reviewFeed.items[0].reviewScore, 4);
    await call("/posts/" + created.post + "/like", "PUT", undefined, admin);
    await call("/posts/" + created.post + "/comments", "POST", { body: "Gostei." }, admin);
    await call("/catalog/reviews/" + created.post, "PATCH", { body: "Edição indevida", spoiler: false, score: 1 }, admin, 404);
    await call("/catalog/reviews/" + created.post, "PATCH", { body: "Uma jornada inesquecível.", spoiler: false, score: 5 }, member);
    const updated = (await call("/posts?externalGame=1970&reviewsOnly=1", "GET", undefined, member)).data.items[0];
    assert.equal(updated.body, "Uma jornada inesquecível.");
    assert.equal(updated.reviewScore, 5);
    await call("/catalog/reviews/" + created.post, "DELETE", undefined, admin, 404);
    await call("/catalog/reviews/" + created.post, "DELETE", undefined, member);
    assert.equal((await call("/posts?externalGame=1970&reviewsOnly=1", "GET", undefined, member)).data.items.length, 0);
    await call("/catalog/games/1970/state", "DELETE", undefined, admin, 404);
    await call("/catalog/games/1970/state", "DELETE", undefined, member);
    await Promise.all([1, 2].map(() => call("/catalog/games/1970/state", "PUT", {
      status: "played", wishlist: false, favorite: false, experience: "played",
    }, member)));
    const recreated = (await call("/catalog/games/1970/reviews", "POST", {
      body: "Publicação refeita.",
    }, member, 201)).data;
    await call("/catalog/reviews/" + recreated.post, "DELETE", undefined, member);

    const activity = db.prepare(
      "SELECT kind,subject,occurred FROM member_activity WHERE member=? AND kind LIKE 'catalog.%' ORDER BY kind",
    );
    const { results: recorded } = await activity.bind(memberId).all();
    assert.deepEqual(recorded.map(({ kind, subject }) => ({ kind, subject })), [
      { kind: "catalog.finished", subject: 1970 },
      { kind: "catalog.played", subject: 1970 },
      { kind: "catalog.reviewed", subject: 1970 },
    ]);
    assert.ok(recorded.every(({ occurred }) => occurred > 0));
    assert.deepEqual((await activity.bind((await call("/me", "GET", undefined, admin)).data.id).all()).results, []);
    await assert.rejects(db.batch([
      db.prepare("INSERT INTO game_experiences(member,provider,external_id,status) VALUES(?,'igdb',1971,'finished')").bind(memberId),
      db.prepare("INSERT INTO game_experiences(member,provider,external_id,status) VALUES(?,'igdb',-1,'finished')").bind(memberId),
    ]));
    assert.deepEqual((await activity.bind(memberId).all()).results, recorded);
    await call("/member-activity", "GET", undefined, "", 401);
    await call("/member-activity", "GET", undefined, member, 404);
  });
  await t.test("Introdução retoma etapas e conserva as preferências gravadas", async () => {
    await call("/onboarding/start", "POST", {}, "", 401);
    assert.equal((await call("/me", "GET", undefined, member)).data.onboardingStep, 0);
    await call("/onboarding", "PUT", { step: 5, games: ["Outro"] }, member, 409);
    await call("/onboarding", "PUT", { step: 0 }, member);
    await call("/onboarding", "PUT", { step: 1, nickname: "iniciante" }, member);
    await call("/onboarding", "PUT", { step: 2 }, member);
    await call("/onboarding", "PUT", { step: 3, favoriteConsole: "SNES, Mega Drive" }, member);
    await call("/onboarding", "PUT", { step: 4, genres: ["RPG"] }, member);
    await call("/onboarding", "PUT", { step: 5 }, member);
    const resume = await call("/onboarding/start", "POST", {}, member);
    assert.equal(resume.data.step, 6);
    await call("/onboarding", "PUT", { step: 4 }, member);
    assert.equal((await call("/me", "GET", undefined, member)).data.onboardingStep, 6);
    const profile = (await call("/members/" + memberId, "GET", undefined, member)).data;
    assert.equal(profile.nickname, "iniciante");
    assert.deepEqual(JSON.parse(profile.profile).genres, ["RPG"]);
    for (const step of [6, 7, 8, 9]) await call("/onboarding", "PUT", { step }, member);
    assert.equal((await call("/me", "GET", undefined, member)).data.onboardingStep, 10);
    await db.prepare("DELETE FROM member_onboarding WHERE member=?").bind((await call("/me", "GET", undefined, admin)).data.id).run();
    assert.equal((await call("/me", "GET", undefined, admin)).data.onboardingStep, null);
    assert.equal((await call("/onboarding/start", "POST", {}, admin)).data.step, 0);
    await call("/onboarding", "PUT", { block: "month" }, admin, 409);
    await call("/onboarding", "PUT", { step: 0 }, admin);
    assert.equal((await call("/onboarding", "PUT", { block: "identity" }, admin)).data.step, 3);
    await call("/onboarding", "PUT", { step: 3, favoriteConsole: "SNES" }, admin);
    assert.equal((await call("/onboarding", "PUT", { block: "preferences", genres: ["RPG"] }, admin)).data.step, 6);
    assert.equal((await call("/onboarding", "PUT", { block: "month" }, admin)).data.step, 10);
    assert.equal((await call("/onboarding/start", "POST", {}, admin)).data.step, 10);
    assert.equal(JSON.parse((await call("/me", "GET", undefined, admin)).data.profile).favoriteConsole, "SNES");
  });
  await t.test("XP de ações tem cotas compartilhadas e confirmações idempotentes", async () => {
    await call("/progression/xp", "GET", undefined, "", 401);
    await Promise.all([call("/me", "GET", undefined, member), call("/me", "GET", undefined, member)]);
    assert.equal(await db.prepare("SELECT count(*) n FROM xp_events WHERE member=? AND kind='visit'").bind(memberId).first("n"), 1);
    await call("/progression/active", "POST", { xp: 999 }, member, 400);
    await call("/progression/active", "POST", {}, member);
    assert.equal(await db.prepare("SELECT count(*) n FROM xp_events WHERE member=? AND kind='active'").bind(memberId).first("n"), 0);
    const award = (kind, ref) => db.prepare("INSERT INTO xp_award(member,kind,ref) VALUES(?,?,?)").bind(memberId, kind, ref).run();
    const uses = () => db.prepare("SELECT count(*) n FROM xp_events WHERE member=? AND quota='publication' AND period=date('now','-3 hours')").bind(memberId).first("n");
    await Promise.all([award("photo", "test-post-a"), award("post", "test-post-a")]);
    const identical = await db.prepare("SELECT count(*) n FROM xp_events WHERE member=? AND quota='publication' AND ref='test-post-a'").bind(memberId).first("n");
    assert.ok(identical <= 1);
    for (const ref of ["test-b", "test-c", "test-d", "test-e"]) await award("post", ref);
    assert.equal(await uses(), 3);
    const guide = (await call("/progression/xp", "GET", undefined, member)).data;
    assert.equal(guide.today.find((row) => row.quota === "publication").count, 3);
    const bases = {visit:5,active:5,post:10,photo:15,comment:5,like:1,save:2,favorite:2,
      try:15,finish:30,rate:10,review:25,nominate:15,vote:15,cycle_try:50,cycle_finish:100,attend:150,contribute:50,final_score:75};
    assert.deepEqual(Object.fromEntries(guide.rules.map(r => [r.kind,r.base])), bases);
    for (const rule of guide.rules) assert.equal(rule.decay, rule.scope === "daily" ? 0.5 : 0.15);
    await call("/meetings/1/attended", "PUT", { member: memberId }, member, 403);
    const meeting = await db.prepare(`INSERT INTO meetings(title,starts,location,address,description,phase)
      VALUES('Confirmação sem XP',unixepoch(),'Clube','','','scheduled') RETURNING id`).first("id");
    const meetingPath = "/meetings/" + meeting;
    await call(meetingPath + "/attendance", "PUT", { status: "yes" }, member);
    await call(meetingPath + "/attended", "PUT", { member: memberId }, admin, 409);
    await call("/admin" + meetingPath + "/phase", "PUT", {phase:"in_progress",reason:"Início"}, admin);
    await call("/admin/feature-flags", "PUT", { disabled: ["journey"] }, admin);
    await call(meetingPath + "/attended", "PUT", { member: memberId }, admin);
    assert.equal((await call(meetingPath, "GET", undefined, member)).data.attendance.find((entry) => entry.member === memberId).verified, 1);
    const attendanceXp = () => db.prepare("SELECT count(*) n FROM xp_events WHERE member=? AND kind='attend' AND ref=?")
      .bind(memberId, String(meeting)).first("n");
    assert.equal(await attendanceXp(), 0);
    await call("/admin/feature-flags", "PUT", { disabled: [] }, admin);
    await call(meetingPath + "/attended", "PUT", { member: memberId }, admin);
    assert.equal(await attendanceXp(), 0);
  });
  await t.test("Recursos descontinuados recusam leituras e escritas sem remover XP", async () => {
    for (const path of ["/journal", "/journal/timer", "/affinity/preferences", "/challenges", "/missions", "/admin/missions", "/playing-now"]) {
      await call(path, "GET", undefined, "", 401);
      await call(path, "GET", undefined, member, path.startsWith("/admin/") ? 403 : 404);
      await call(path, "POST", {}, admin, 404);
    }
    const before = (await call("/progression", "GET", undefined, member)).data.xp;
    await db.prepare("INSERT INTO mission_rewards(member,code,title,starts,xp) VALUES(?,'legacy-e10','Recompensa histórica',1,17)").bind(memberId).run();
    await call("/progression/sync", "POST", {}, member);
    assert.ok((await call("/progression", "GET", undefined, member)).data.xp >= before + 17);
    assert.equal(await db.prepare("SELECT xp FROM mission_rewards WHERE member=? AND code='legacy-e10'").bind(memberId).first('xp'), 17);
  });
  await t.test("Listas privadas, ordenação e recomendações isolam preferências entre contas", async () => {
    const input = { name: "Jogos de fim de semana", description: "Minha seleção", ordered: true, shared: false };
    await call("/game-lists", "GET", undefined, "", 401);
    const list = (await call("/game-lists", "POST", input, member, 201)).data;
    const path = "/game-lists/" + list.id;
    await call(path, "GET", undefined, admin, 404);
    const game = { provider: "club", game: 1, title: "Original", cover: null };
    await call(path + "/items", "POST", game, admin, 409);
    const first = (await call(path + "/items", "POST", game, member, 201)).data;
    await call(path + "/items", "POST", game, member, 409);
    const second = (await call(path + "/items", "POST", { ...game, game: 2 }, member, 201)).data;
    await call(path + "/order", "PUT", { items: [second.id, first.id] }, admin, 409);
    await call(path + "/order", "PUT", { items: [second.id] }, member, 409);
    await call(path + "/order", "PUT", { items: [second.id, first.id] }, member);
    const listDetail = (await call(path, "GET", undefined, member)).data;
    assert.deepEqual(listDetail.items.map(({ id }) => id), [second.id, first.id]);
    await call(path, "PUT", { ...input, revision: listDetail.revision, shared: true }, member);
    assert.equal((await call(path, "GET", undefined, admin)).data.items.length, 2);
    const external = { provider: "igdb", game: 982341, title: "Título da lista", cover: null };
    await call(path + "/items", "POST", external, member, 201);
    await call("/catalog/games/982341/state", "PATCH", { wishlist: true, favorite: true }, member);
    const marks = async (session) => (await call(path, "GET", undefined, session)).data.items.find(i => i.game === external.game);
    assert.equal((await marks(member)).saved, 1);
    assert.equal((await marks(member)).favorite, 1);
    assert.equal((await marks(admin)).saved, 0);
    assert.equal((await marks(admin)).favorite, 0);
    const library = async session => (await call("/collection", "GET", undefined, session)).data.items.filter(i => i.id === external.game);
    assert.deepEqual((await library(member)).map(i => i.title), [external.title]);
    assert.equal((await library(admin)).length, 0);
    await call(path + "/items/" + first.id, "DELETE", undefined, admin, 404);
    await call(path + "/items/" + first.id, "DELETE", undefined, member);
    await call(path, "DELETE", undefined, member);
    await call(path, "GET", undefined, admin, 404);

    await call("/recommendations", "GET", undefined, "", 401);
    const before = (await call("/recommendations", "GET", undefined, member)).data.groups.flatMap((group) => group.items);
    assert.ok(before.length);
    const candidate = before.find((row) => row.provider === "club" && row.game === 2);
    assert.ok(candidate?.reason);
    await call("/recommendations/feedback", "PUT", { game: 2, provider: "club", choice: "hide", owner: "other" }, member, 400);
    await call("/recommendations/feedback", "PUT", { game: 2, provider: "club", choice: "hide" }, member);
    const filtered = (await call("/recommendations", "GET", undefined, member)).data.groups.flatMap((group) => group.items);
    assert.ok(!filtered.some((row) => row.provider === "club" && row.game === 2));
    const other = (await call("/recommendations", "GET", undefined, admin)).data.groups.flatMap((group) => group.items);
    assert.ok(other.some((row) => row.provider === "club" && row.game === 2));
    await call("/recommendations/feedback", "PUT", { game: 2, provider: "club", choice: null }, member);
    const restored = (await call("/recommendations", "GET", undefined, member)).data.groups.flatMap((group) => group.items);
    assert.ok(restored.some((row) => row.provider === "club" && row.game === 2));
  });
  await t.test("Web Push respeita preferências, envia conteúdo cifrado e remove inscrição expirada", async () => {
    const endpoint = "https://fcm.googleapis.com/fcm/send/fixture";
    const receiver = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const keys = { p256dh: Buffer.from(await crypto.subtle.exportKey("raw", receiver.publicKey)).toString("base64url"),
      auth: randomBytes(16).toString("base64url") };
    const prefs = { categories: ["admin"], quietStart: null, quietEnd: null, offset: -180 };
    const push = await call("/push", "GET", undefined, member);
    assert.match(push.data.key, /^[a-zA-Z0-9_-]{87}$/);
    await call("/push/subscriptions", "POST", { endpoint: "https://example.test/private", keys }, member, 400);
    await call("/push/subscriptions", "POST", { endpoint, keys }, member);
    await call("/push/preferences", "PUT", prefs, member);
    const waitFor = async (ready) => {
      for (let tries = 0; tries < 40; tries++) {
        if (await ready()) return;
        await new Promise((resolve) => setTimeout(resolve, 35));
      }
      assert.fail("A entrega Web Push não terminou " + JSON.stringify({ requests: pushCalls.length, jobs: (await db.prepare("SELECT notice,subscription,available,attempts FROM push_deliveries").all()).results }));
    };
    async function enqueue(ref) {
      await db.prepare("INSERT INTO notices(member,kind,ref,message) VALUES(?,'admin',?,'Endereço confidencial')")
        .bind(memberId, ref).run();
      await call("/notifications", "GET", undefined, member);
    }
    await enqueue("notice-ok");
    await waitFor(() => pushCalls.length === 1);
    assert.match(pushCalls[0].authorization, /^vapid t=/);
    assert.equal(pushCalls[0].encoding, "aes128gcm");
    assert.ok(!Buffer.from(pushCalls[0].payload).includes("Endereço confidencial"));
    pushStatus = 410;
    await enqueue("notice-gone");
    await waitFor(async () => !(await db.prepare("SELECT 1 FROM push_subscriptions WHERE endpoint=?").bind(endpoint).first()));
    assert.equal(pushCalls.length, 2);
    await call("/push/subscriptions", "POST", { endpoint, keys }, member);
    const recipient = await db.prepare("SELECT id FROM push_subscriptions WHERE endpoint=?").bind(endpoint).first("id");
    await db.prepare("INSERT INTO notices(member,kind,ref) VALUES(?,'admin','before-pause')").bind(memberId).run();
    await call("/admin/feature-flags", "PUT", { disabled: ["webPush"] }, admin);
    assert.equal(await db.prepare("SELECT count(*) n FROM push_deliveries").first("n"), 0);
    const pausedNotice = await db.prepare("INSERT INTO notices(member,kind,ref) VALUES(?,'admin','during-pause') RETURNING id")
      .bind(memberId).first("id");
    assert.equal(await db.prepare("SELECT count(*) n FROM push_deliveries").first("n"), 0);
    await db.prepare("INSERT INTO push_deliveries(notice,subscription) VALUES(?,?)").bind(pausedNotice, recipient).run();
    const worker = await mf.getWorker();
    await worker.scheduled({ cron: "*/15 * * * *", scheduledTime: new Date(Date.UTC(1970, 0, 3)) });
    assert.equal(pushCalls.length, 2);
    assert.equal(await db.prepare("SELECT attempts FROM push_deliveries WHERE notice=?").bind(pausedNotice).first("attempts"), 0);
    await call("/push/unsubscribe", "POST", { endpoint }, member);
    await call("/admin/feature-flags", "PUT", { disabled: [] }, admin);
  });
  await t.test("Pausa social protege publicações e permite retirar consentimento", async () => {
    await call("/activity/preferences", "PUT", { kind: "list", enabled: true }, member);
    await call("/admin/feature-flags", "PUT", { disabled: ["social"] }, admin);
    const list = (await call("/game-lists", "POST", { name: "Lista durante a pausa", description: "", ordered: true, shared: true }, member, 201)).data;
    assert.equal(await db.prepare("SELECT count(*) n FROM posts WHERE activity_kind='list' AND activity_ref=?")
      .bind("list:" + list.id).first("n"), 0);
    await call("/recommendations/share", "POST", { provider: "club", game: 1 }, member, 503);
    await call("/activity/preferences", "PUT", { kind: "level", enabled: true }, member, 503);
    await call("/activity/preferences", "PUT", { kind: "list", enabled: false }, member);
    await call("/admin/feature-flags", "PUT", { disabled: [] }, admin);
    await call("/game-lists/" + list.id, "DELETE", undefined, member);
  });
  await t.test("Edição manual preserva a identidade e a elegibilidade importadas", async () => {
    const imported = { title: "Porte da edição de teste", platform: "PC", genre: "RPG", year: 1995 };
    const metadata = { drawParent: 701, platformIds: [19], alternatives: ["Outro título"],
      release: "1995-03-03", cover: "https://images.igdb.com/igdb/image/upload/t_cover_big/co1.jpg" };
    const game = await db.prepare("INSERT INTO games(title,platform,genre,year,details) VALUES(?,?,?,?,?) RETURNING id")
      .bind(imported.title, imported.platform, imported.genre, imported.year, JSON.stringify(metadata)).first("id");
    const editor = { synopsis: "Descrição revisada", developer: "Estúdio de teste", trivia: "", legal: "" };
    await call("/games/" + game, "PUT", { ...imported, details: editor }, admin);
    const saved = await db.prepare("SELECT details FROM games WHERE id=?").bind(game).first("details");
    assert.deepEqual(JSON.parse(saved), { ...metadata, ...editor });
    const draw = await db.prepare("SELECT eligible,igdb_key FROM draw_games WHERE id=?").bind(game).first();
    assert.deepEqual(draw, { eligible: 1, igdb_key: 701 });
    await call("/games/" + game, "PUT", { ...imported, details: { ...editor, cover: null } }, admin);
    assert.equal(JSON.parse(await db.prepare("SELECT details FROM games WHERE id=?").bind(game).first("details")).cover, undefined);
    await db.prepare("DELETE FROM games WHERE id=?").bind(game).run();
  });
  await t.test("Memórias, retrospectiva e calendário preservam privacidade", async () => {
    await call("/memories", "GET", undefined, "", 401);
    const hidden = (await call("/memories", "GET", undefined, member)).data;
    assert.ok(!hidden.items.some((entry) => entry.id === photo));
    await call("/posts/" + post, "PATCH", { body: "foto", spoiler: false }, member);
    const gallery = (await call("/memories", "GET", undefined, member)).data;
    assert.ok(gallery.items.some((entry) => entry.id === photo));
    const input = { title: "Memórias da partida", description: "Galeria", images: [photo], featured: photo };
    const album = (await call("/memories/albums", "POST", input, member, 201)).data;
    assert.equal((await call("/memories?album=" + album.id, "GET", undefined, admin)).data.items[0].featured, 1);
    await call("/memories/albums/" + album.id, "PUT", input, admin, 409);
    await call("/memories/albums/" + album.id, "DELETE", undefined, admin, 404);
    await call("/memories/albums/" + album.id, "DELETE", undefined, member);
    await call("/images/" + photo, "GET", undefined, admin);

    const now = Math.floor(Date.now() / 1000);
    const local = new Date((now - 3 * 3600) * 1000);
    const year = local.getUTCFullYear(), month = local.getUTCMonth() + 1;
    const retrospective = "/retrospective?year=" + year;
    const baseline = (await call(retrospective + "&scope=club", "GET", undefined, member)).data;
    const session = { game: null, externalId: 1970, title: "Registro privado", platform: "SNES", genre: "RPG", started: now - 60,
      duration: 60, progress: 100, objective: "", experience: "", remarks: "", rating: 5, status: "finished", shared: false, images: [] };
    const row = await db.prepare("INSERT INTO journal_sessions(owner,title,platform,genre,started,duration,status,rating,shared,operation) VALUES(?,?,?,?,?,?,?,5,0,'legacy-e10') RETURNING id").bind(memberId, session.title, session.platform, session.genre, session.started, session.duration, session.status).first();
    const personal = (await call(retrospective, "GET", undefined, member)).data;
    assert.ok(personal.titles.some((item) => item.title === session.title));
    assert.ok(Array.isArray(personal.badgeCodes));
    const club = (await call(retrospective + "&scope=club", "GET", undefined, admin)).data;
    assert.equal(club.seconds, baseline.seconds);
    assert.equal(club.badgeCodes, null);
    await db.prepare("DELETE FROM journal_sessions WHERE id=?").bind(row.id).run();

    const path = "/calendar?year=" + year + "&month=" + month;
    await call(path, "GET", undefined, "", 401);
    await call("/admin/calendar", "POST", {}, member, 403);
    const event = (await call("/admin/calendar", "POST", { title: "Noite retrô", starts: now,
      ends: now + 3600, note: "Uma noite no clube" }, admin, 201)).data;
    const events = (await call(path, "GET", undefined, member)).data.items;
    assert.ok(events.some((item) => item.id === "event-" + event.id));
    assert.ok(!events.some((item) => ["mission", "challenge"].includes(item.kind)));
    for (const item of events) assert.equal(Object.hasOwn(item, "address"), false);
    await call("/admin/calendar/" + event.id, "DELETE", undefined, admin);
  });
  await t.test("Temas e feedback persistem somente para o dono da conta", async () => {
    const initial = (await call("/appearance", "GET", undefined, member)).data;
    assert.equal(initial.theme, "modern");
    assert.equal(initial.consoleTheme, null);
    assert.equal(initial.mode, "system");
    assert.equal(initial.sound, false);
    await call("/appearance", "PUT", { ...initial, theme: "arcade", consoleTheme: "megadrive", mode: "light", reducedMotion: true }, member);
    let saved = (await call("/appearance", "GET", undefined, member)).data;
    assert.equal(saved.theme, "arcade");
    assert.equal(saved.consoleTheme, "megadrive");
    assert.equal(saved.mode, "light");
    assert.equal((await call("/appearance", "GET", undefined, admin)).data.consoleTheme, null);
    await call("/appearance", "PUT", { theme: "monochrome", reducedMotion: true, sound: false, volume: 30, haptic: false }, member);
    saved = (await call("/appearance", "GET", undefined, member)).data;
    assert.equal(saved.theme, "monochrome");
    assert.equal(saved.consoleTheme, "megadrive");
    assert.equal(saved.mode, "light");
    await call("/appearance", "PUT", { ...initial, volume: 200 }, member, 400);
    await call("/appearance", "GET", undefined, "", 401);
    await db.prepare("DELETE FROM appearance_preferences WHERE member=?").bind(memberId).run();
    const existingWithoutSavedRow = (await call("/appearance", "GET", undefined, member)).data;
    assert.equal(existingWithoutSavedRow.consoleTheme, null);
    assert.equal(existingWithoutSavedRow.mode, "dark");
  });
  await t.test("Governança só permite à administração pausar módulos e audita a mudança", async () => {
    await call("/admin/social", "GET", undefined, member, 403);
    await call("/admin/feature-flags", "PUT", { disabled: ["personal"] }, member, 403);
    const state = (await call("/admin/social", "GET", undefined, admin)).data;
    assert.equal(state.badges.length, 56);
    assert.equal(state.levels.length, 100);
    await call("/admin/feature-flags", "PUT", { disabled: ["personal"] }, admin);
    await call("/game-lists", "GET", undefined, member, 503);
    await call("/catalog", "GET", undefined, member);
    assert.deepEqual((await call("/me", "GET", undefined, member)).data.disabled, ["personal"]);
    await call("/admin/feature-flags", "PUT", { disabled: [] }, admin);
    await call("/game-lists", "GET", undefined, member);
    assert.ok((await call("/admin/social", "GET", undefined, admin)).data.history.length >= 2);
  });
  await t.test("Editor descontinuado preserva receita, foto e atividade legadas", async () => {
    const path = "/members/" + memberId, legacy = JSON.stringify({ version: 1, body: "skin-05" });
    const before = (await call(path, "GET", undefined, admin)).data;
    await db.prepare("UPDATE members SET character=? WHERE id=?").bind(legacy, memberId).run();
    await call("/profile/character", "PUT", { character: null, previous: legacy }, "", 401);
    await call("/profile/character", "PUT", { character: null, previous: legacy }, member, 410);
    await call("/progression/cosmetics", "GET", undefined, member, 410);
    const updated = (await call(path, "GET", undefined, admin)).data;
    assert.equal(updated.avatar, before.avatar);
    assert.equal(updated.character, undefined);
    assert.equal(await db.prepare("SELECT character FROM members WHERE id=?").bind(memberId).first("character"), legacy);
    const count = await db.prepare("SELECT count(*) count FROM member_activity WHERE member=? AND kind='avatar.created'").bind(memberId).first("count");
    assert.equal(count, 1);
  });
  await t.test("Conquistas retroativas, XP e destaques usam fatos do clube", async () => {
    await call("/progression", "GET", undefined, "", 401);
    // A pre-existing preference alone cannot mint XP for arbitrary catalogue IDs.
    await call("/catalog/games/991234/state", "PUT", {
      status: "finished", wishlist: false, favorite: false, experience: "finished",
    }, member);
    await db.prepare("INSERT INTO votes(poll,member,nomination) VALUES(1,?,1)").bind((await call("/me", "GET", undefined, admin)).data.id).run();
    await db.batch([
      db.prepare("INSERT OR IGNORE INTO achievements VALUES('character-1','Identidade desbloqueada')"),
      db.prepare("INSERT OR IGNORE INTO badges(member,code,xp) VALUES(?,'character-1',25)").bind(memberId),
      db.prepare("INSERT OR IGNORE INTO achievements VALUES('ratings-3','Escala pessoal')"),
      db.prepare("INSERT INTO badges(member,code,xp) VALUES(?,'ratings-3',40) ON CONFLICT(member,code) DO UPDATE SET xp=excluded.xp").bind(memberId),
    ]);
    const [first, second] = await Promise.all([
      call("/progression/sync", "POST", {}, member),
      call("/progression/sync", "POST", {}, member),
    ]);
    assert.equal(new Set([...first.data.unlocked, ...second.data.unlocked]).size, first.data.unlocked.length + second.data.unlocked.length);
    const progress = (await call("/progression", "GET", undefined, member)).data;
    assert.ok(progress.badges.length >= 50);
    assert.ok(progress.badges.find((badge) => badge.code === "registered-1").earned);
    assert.ok(progress.badges.find((badge) => badge.code === "character-1").earned);
    assert.equal(progress.badges.find((badge) => badge.code === "ratings-3").xp, 40);
    assert.equal(progress.badges.find((badge) => badge.code === "finished-3").progress, 2);
    assert.ok(progress.xp > 0);
    await call("/members/" + memberId + "/progress-summary", "GET", undefined, "", 401);
    const profileProgress = (await call("/members/" + memberId + "/progress-summary", "GET", undefined, admin)).data;
    assert.deepEqual(Object.keys(profileProgress).sort(), ["badgeCodes", "badgeCount", "credential", "level", "played", "title", "xp"]);
    assert.ok(Number.isInteger(profileProgress.credential.number) && profileProgress.credential.number > 0);
    assert.ok(profileProgress.credential.joined > 0);
    assert.equal(profileProgress.level, progress.level.level);
    assert.equal(profileProgress.title, progress.level.title);
    assert.equal(profileProgress.xp, progress.xp);
    assert.ok(Number.isInteger(profileProgress.played) && profileProgress.played >= 0);
    assert.deepEqual((await call("/members/missing/progress-summary", "GET", undefined, admin, 404)).data, { error: "Integrante ausente" });
    assert.deepEqual((await call("/progression/sync", "POST", {}, member)).data.unlocked, []);
    assert.equal((await call("/progression", "GET", undefined, member)).data.xp, progress.xp);
    await call("/progression/featured", "PUT", { codes: ["finished-100"] }, member, 409);
    await call("/progression/featured", "PUT", { codes: ["registered-1", "registered-1"] }, member, 400);
    await call("/progression/featured", "PUT", { codes: ["registered-1", "character-1"] }, member);
    const featured = (await call("/members/" + memberId + "/featured", "GET", undefined, admin)).data;
    assert.deepEqual(featured.map((entry) => entry.code), ["registered-1", "character-1"]);
    assert.ok(featured.every((entry) => !("xp" in entry)));
    await call("/members/" + memberId + "/achievements", "GET", undefined, "", 401);
    const collection = (await call("/members/" + memberId + "/achievements", "GET", undefined, admin)).data;
    const updatedSummary = (await call("/members/" + memberId + "/progress-summary", "GET", undefined, admin)).data;
    assert.deepEqual(updatedSummary.badgeCodes, collection.slice(0, 5).map(({ code }) => code));
    assert.equal(updatedSummary.badgeCount, collection.length);
    assert.ok(collection.some((entry) => entry.code === "registered-1" && entry.xp === 25));
    assert.ok(collection.some((entry) => entry.code === "character-1" && entry.pinned));
    assert.ok(collection.every((entry) => typeof entry.earned === "number" && typeof entry.pinned === "boolean"));
    assert.ok(!collection.some((entry) => entry.code === "played-100"));
    assert.deepEqual((await call("/members/missing/achievements", "GET", undefined, admin)).data, []);

    await call("/progression/sync", "POST", {}, admin);
  });
  await t.test("Fallback de capa exige sessão e limita a origem IGDB", async () => {
    await call("/catalog/cover/cover_big/co123", "GET", undefined, "", 401);
    await call("/catalog/cover/cover_big/co123", "GET", undefined, member);
    await call("/catalog/cover/cover_big/CO123", "GET", undefined, member, 404);
    await call("/catalog/cover/other/co123", "GET", undefined, member, 404);
    coverStatus = 429;
    await call("/catalog/cover/cover_big/co123", "GET", undefined, member, 503);
    coverStatus = 200;
  });
  await t.test("Fila de progressão recupera falha e evita XP duplicado", async () => {
    await call("/admin/progression-queue", "GET", undefined, member, 403);
    await call("/admin/diagnostics", "GET", undefined, member, 403);
    await call("/admin/progression-queue/other/retry", "POST", {}, member, 403);
    assert.equal((await call("/admin/diagnostics", "GET", undefined, admin)).data.measured.progressionFailed, 0);
    await db.prepare("INSERT INTO progression_queue(member) VALUES(?) ON CONFLICT(member) DO NOTHING").bind(memberId).run();
    assert.deepEqual((await call("/admin/progression-queue/" + memberId + "/retry", "POST", {}, admin)).data, { retried: true });
    const xp = (await call("/progression", "GET", undefined, member)).data.xp;
    await db.prepare("DELETE FROM badges WHERE member=? AND code='registered-1'").bind(memberId).run();
    await db.prepare(`INSERT INTO progression_queue(member,available) VALUES(?,0)
      ON CONFLICT(member) DO UPDATE SET available=0,locked_until=0,failed=0,attempts=0,revision=revision+1`).bind(memberId).run();
    await db.prepare("CREATE TRIGGER fail_badge_test BEFORE INSERT ON badges BEGIN SELECT RAISE(FAIL,'simulated'); END").run();
    await call("/me", "GET", undefined, member);
    for (let i = 0; i < 30; i++) {
      if (await db.prepare("SELECT attempts FROM progression_queue WHERE member=?").bind(memberId).first("attempts")) break;
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    assert.equal(await db.prepare("SELECT attempts FROM progression_queue WHERE member=?").bind(memberId).first("attempts"), 1);
    await db.prepare("DROP TRIGGER fail_badge_test").run();
    await db.prepare("UPDATE progression_queue SET available=0 WHERE member=?").bind(memberId).run();
    await Promise.all([call("/me", "GET", undefined, member), call("/me", "GET", undefined, member)]);
    for (let i = 0; i < 30; i++) {
      if (!await db.prepare("SELECT count(*) count FROM progression_queue WHERE member=?").bind(memberId).first("count")) break;
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    assert.equal(await db.prepare("SELECT count(*) count FROM progression_queue WHERE member=?").bind(memberId).first("count"), 0);
    assert.equal((await call("/progression", "GET", undefined, member)).data.xp, xp);
  });
  await t.test("Recuperação por token de uso único, expiração e revogação", async () => {
    assert.equal((await call("/providers")).data.recovery, true);
    assert.deepEqual((await call("/auth/request-password-reset", "POST", { email: "ausente@example.test" })).data, { status: true });
    const requestReset = async () => {
      recoveryLink = undefined;
      await call("/auth/request-password-reset", "POST", { email });
      for (let attempt = 0; !recoveryLink && attempt < 15; attempt++)
        await new Promise((resolve) => setTimeout(resolve, 30));
      assert.ok(recoveryLink);
      return recoveryLink;
    };
    const originalQR = (await call("/credential/qr","GET",undefined,admin)).data;
    const expired = await requestReset();
    const identifier = createHash("sha256").update("reset-password:" + expired).digest("base64url");
    assert.ok(await db.prepare("SELECT 1 FROM verification WHERE identifier=?").bind(identifier).first());
    await db.prepare("UPDATE verification SET expiresAt=0 WHERE identifier=?").bind(identifier).run();
    await call("/auth/reset-password", "POST", { token: expired, newPassword: password }, "", 400);
    const token = await requestReset();
    await call("/auth/reset-password", "POST", { token, newPassword: updatedAdminPassword });
    await call("/auth/reset-password", "POST", { token, newPassword: password }, "", 400);
    await call("/me", "GET", undefined, admin, 401);
    admin = (await call("/auth/sign-in/email", "POST", { email, password: updatedAdminPassword })).cookie;
    assert.deepEqual((await call("/credential/qr","GET",undefined,admin)).data,originalQR);
  });
  await t.test("Evolução 07: fila global, atividade privada, reações, respostas e salvos", async () => {
    const adminId = (await call("/me", "GET", undefined, admin)).data.id;
    const levelQR = (await call("/credential/qr","GET",undefined,admin)).data;
    const postBoundary = Number((await db.prepare("SELECT coalesce(max(id),0) id FROM posts").first("id")));
    const initialPrefs = (await call("/activity/preferences", "GET", undefined, admin)).data;
    assert.ok(initialPrefs.length >= 8 && initialPrefs.every((preference) => preference.enabled === false));
    await call("/activity/preferences", "PUT", { kind: "cycle.played", enabled: true }, admin);

    const localGame = await db.prepare("INSERT INTO games(title,platform,genre,year,details) VALUES('Jogo social de teste','Arcade','Aventura',1994,'{}') RETURNING id").first("id");
    const cycle = await db.prepare("INSERT INTO cycles(month,game) VALUES(?,?) RETURNING id").bind("evo07-" + randomBytes(4).toString("hex"), localGame).first("id");
    await db.prepare("INSERT INTO progress(cycle,member,status) VALUES(?,?,'tried')").bind(cycle, adminId).run();
    await db.prepare("UPDATE progress SET status='new' WHERE cycle=? AND member=?").bind(cycle, adminId).run();
    await db.prepare("UPDATE progress SET status='tried' WHERE cycle=? AND member=?").bind(cycle, adminId).run();
    const feed = (await call("/posts", "GET", undefined, member)).data.items;
    assert.equal(feed.filter((item) => item.activityKind === "cycle.played" && item.activityTitle === "Jogo social de teste").length, 1);

    const created = (await call("/posts", "POST", { body: "Publicação para interações sociais" }, admin, 201)).data;
    const socialPost = created.id;
    await call("/posts/" + socialPost + "/like", "PUT", undefined, member);
    let projection = (await call("/posts", "GET", undefined, admin)).data.items.find((item) => item.id === socialPost);
    assert.equal(projection.likes, 1);
    assert.equal("myReaction" in projection, false);
    assert.equal("reactionCounts" in projection, false);
    assert.equal((await call("/posts/" + socialPost + "/reaction", "PUT", { reaction: "nostalgia" }, member, 404)).status, 404);
    assert.equal((await call("/posts/" + socialPost + "/reactions", "GET", undefined, admin, 404)).status, 404);
    await call("/posts/" + socialPost + "/save", "PUT", undefined, member);
    assert.equal((await call("/posts?saved=1", "GET", undefined, member)).data.items[0].id, socialPost);
    assert.equal((await call("/posts?saved=1", "GET", undefined, admin)).data.items.some((item) => item.id === socialPost), false);
    const adminSaved = (await call("/posts", "POST", { body: "Salvo particular do administrador" }, admin, 201)).data.id;
    await call("/posts/" + adminSaved + "/save", "PUT", undefined, admin);
    const [memberSavedPage, adminSavedPage] = await Promise.all([
      call("/posts?saved=1", "GET", undefined, member),
      call("/posts?saved=1", "GET", undefined, admin),
    ]);
    assert.ok(memberSavedPage.data.items.some((item) => item.id === socialPost));
    assert.equal(memberSavedPage.data.items.some((item) => item.id === adminSaved), false);
    assert.ok(adminSavedPage.data.items.some((item) => item.id === adminSaved));
    assert.equal(adminSavedPage.headers.cacheControl, "private, no-store", "personalized APIs must stay out of browser/shared HTTP caches");

    const revisionBefore = (await call("/posts", "GET", undefined, admin)).data.revision;
    const deltaPost = (await call("/posts", "POST", { body: "Post para sincronização incremental" }, admin, 201)).data.id;
    const inserted = (await call("/posts/updates?since=" + revisionBefore, "GET", undefined, member)).data;
    assert.ok(inserted.posts.some((item) => item.id === deltaPost));
    const insertedRevision = inserted.revision;
    await call("/posts/" + deltaPost, "PATCH", { body: "Post editado", spoiler: false, link: null }, admin);
    const edited = (await call("/posts/updates?since=" + insertedRevision, "GET", undefined, member)).data;
    assert.equal(edited.posts.find((item) => item.id === deltaPost)?.body, "Post editado");
    await call("/posts/" + deltaPost, "DELETE", undefined, admin);
    const deleted = (await call("/posts/updates?since=" + edited.revision, "GET", undefined, member)).data;
    assert.ok(deleted.deleted.includes(deltaPost));
    const concurrentStart = (await call("/posts", "GET", undefined, admin)).data.revision;
    const concurrent = await Promise.all(Array.from({ length: 8 }, (_, index) =>
      call("/posts", "POST", { body: "Publicação simultânea " + index }, index % 2 ? admin : member, 201)));
    const concurrentIds = concurrent.map((result) => result.data.id);
    assert.equal(new Set(concurrentIds).size, concurrentIds.length);
    const concurrentUpdate = (await call("/posts/updates?since=" + concurrentStart, "GET", undefined, admin)).data;
    assert.ok(concurrentIds.every((id) => concurrentUpdate.posts.some((item) => item.id === id)));
    assert.deepEqual(concurrentUpdate.posts.map((item) => item.id), [...concurrentUpdate.posts]
      .sort((a, b) => b.created - a.created || b.id - a.id).map((item) => item.id));

    const commentAwards = () => db.prepare("SELECT count(*) n FROM xp_events WHERE member=? AND kind='comment'").bind(memberId).first("n");
    const awardsBefore = await commentAwards();
    const rootInput = { body: "Comentário raiz", requestId: crypto.randomUUID() };
    const root = await call("/posts/" + socialPost + "/comments", "POST", rootInput, member);
    const duplicate = await call("/posts/" + socialPost + "/comments", "POST", rootInput, member);
    assert.deepEqual(duplicate.data, root.data);
    const retried = await call("/posts/" + socialPost + "/comments", "POST", { ...rootInput, body: "Texto revisado durante reenvio" }, member);
    assert.deepEqual(retried.data, root.data);
    assert.equal(await commentAwards(), awardsBefore + 1);
    const rootId = root.data.id;
    const reply = await call("/posts/" + socialPost + "/comments", "POST", { body: "Resposta com menção", parent: rootId, mentions: [memberId] }, admin);
    const replyId = reply.data.id;
    await call("/posts/" + socialPost + "/comments", "POST", { body: "Profundidade recusada", parent: replyId }, member, 404);
    await call("/comments/" + rootId + "/reaction", "PUT", { reaction: "respect" }, admin);
    const comments = (await call("/posts/" + socialPost + "/comments", "GET", undefined, member)).data;
    assert.equal(comments.find((item) => item.id === replyId).parent, rootId);
    assert.equal(comments.find((item) => item.id === rootId).reactionCounts.respect, 1);
    const mention = (await call("/notifications", "GET", undefined, member)).data.find((item) => item.kind === "mention" && item.ref === socialPost + ":" + replyId);
    assert.ok(mention);

    const source = await db.prepare("SELECT external_id FROM game_sources WHERE provider='igdb' LIMIT 1").first("external_id");
    if (source) {
      await call("/activity/preferences", "PUT", { kind: "catalog.playing", enabled: true }, admin);
      await db.prepare(`INSERT INTO personal_games(member,provider,external_id,status) VALUES(?,'igdb',?,'playing')
        ON CONFLICT(member,provider,external_id) DO UPDATE SET status='playing',updated=unixepoch()`).bind(adminId, source).run();
      await call("/playing-now", "GET", undefined, member, 404);
      await call("/activity/preferences", "PUT", { kind: "catalog.playing", enabled: false }, admin);
      await call("/playing-now", "GET", undefined, member, 404);
    }

    const before = (await call("/progression/summary", "GET", undefined, admin)).data;
    await call("/celebrations", "GET", undefined, admin);
    const badgeCodes = [];
    const levelAt = (xp) => { let k = 0; while (k < 99 && xp >= Math.round(30 * (k + 1) + 2.5 * (k + 1) * k + .01 * (k + 1) * k * (k - 1))) k++; return k + 1; };
    let earnedXp = 0, ordinal = 0;
    while (levelAt(before.xp + earnedXp) === before.level && ordinal < 20) {
      const code = "evo07-test-" + ordinal++;
      badgeCodes.push(code);
      await db.prepare("INSERT INTO achievements(code,title) VALUES(?,?)").bind(code, "Conquista social de teste " + ordinal).run();
      await db.prepare("INSERT INTO badges(member,code,xp) VALUES(?,?,150)").bind(adminId, code).run();
      earnedXp += 150;
    }
    const after = (await call("/progression/summary", "GET", undefined, admin)).data;
    assert.equal(after.xp, before.xp + earnedXp);
    assert.ok(after.level > before.level);
    assert.deepEqual((await call("/credential/qr","GET",undefined,admin)).data,levelQR);
    const pending = (await call("/celebrations", "GET", undefined, admin)).data;
    const repeated = (await call("/celebrations", "GET", undefined, admin)).data;
    assert.deepEqual(repeated.map((event) => event.id), pending.map((event) => event.id));
    assert.ok(pending.some((event) => event.kind === "achievement") && pending.some((event) => event.kind === "level"));
    const event = pending.find((item) => item.kind === "achievement");
    const clientA = crypto.randomUUID(), clientB = crypto.randomUUID();
    assert.equal((await call("/celebrations/" + event.id + "/claim", "PUT", { client: clientA }, admin)).data.claimed, true);
    assert.equal((await call("/celebrations/" + event.id + "/claim", "PUT", { client: clientB }, admin)).data.claimed, false);
    await call("/celebrations/" + event.id + "/ack", "PUT", { client: clientB }, admin, 409);
    await call("/celebrations/" + event.id + "/ack", "PUT", { client: clientA }, admin);
    assert.ok(!(await call("/celebrations", "GET", undefined, admin)).data.some((item) => item.id === event.id));

    await db.prepare("DELETE FROM posts WHERE id>?").bind(postBoundary).run();
    await db.prepare("DELETE FROM progress WHERE cycle=?").bind(cycle).run();
    await db.prepare("DELETE FROM member_activity WHERE member=? AND kind LIKE 'cycle.%' AND subject=?").bind(adminId, cycle).run();
    await db.prepare("DELETE FROM cycles WHERE id=?").bind(cycle).run();
    await db.prepare("DELETE FROM games WHERE id=?").bind(localGame).run();
    await db.prepare("DELETE FROM personal_games WHERE member=? AND provider='igdb' AND external_id=?").bind(adminId, source ?? 0).run();
    await db.prepare("UPDATE social_activity_preferences SET enabled=0 WHERE member IN (?,?)").bind(adminId, memberId).run();
    await db.prepare("UPDATE celebration_events SET acknowledged=1,claimant=NULL,claim_until=0 WHERE member IN (?,?)").bind(adminId, memberId).run();
    await db.prepare("DELETE FROM badges WHERE member=? AND code LIKE 'evo07-test-%'").bind(adminId).run();
    await db.prepare("DELETE FROM achievements WHERE code LIKE 'evo07-test-%'").run();
  });
  await t.test(
    "encontros, perfil, revogação e exclusão em cascata",
    async () => {
      const starts = Math.floor(Date.now() / 1000) + 3600;
      const createdMeeting = await call(
        "/meetings",
        "POST",
        {
          title: "Na sede",
          starts,
          location: "Sede",
          address: "Rua fictícia",
          description: "Encontro",
          slots: [starts],
        },
        admin,
        201,
      );
      const meetingPath = "/meetings/" + createdMeeting.data.id;
      await call(meetingPath + "/attendance", "PUT", { status: "maybe" }, member);
      const firstSlot = (await call(meetingPath, "GET", undefined, admin)).data.slots[0];
      await call("/slots/" + firstSlot.id + "/availability", "PUT", undefined, member);
      await call(meetingPath + "/contributions", "POST", { item: "Suco" }, member);
      const event = (await call(meetingPath, "GET", undefined, admin)).data;
      assert.equal(event.attendance[0].status, "maybe");
      assert.equal(event.contributions[0].item, "Suco");
      await call(
        "/profile",
        "PUT",
        { name: "Pessoa", nickname: "player", bio: "Olá" },
        member,
      );
      assert.equal(
        (await call("/members/" + memberId, "GET", undefined, admin)).data.name,
        "Pessoa",
      );
      await call("/posts/" + post + "/pin", "PUT", { pinned: true }, admin);
      for (let i = 0; i < 21; i++)
        await call(
          "/posts",
          "POST",
          { body: "Página " + i, mentions: i === 0 ? [memberId] : [] },
          admin,
          201,
        );
      const page = (await call("/posts", "GET", undefined, member)).data;
      assert.equal(page.items.length, 10);
      assert.equal(page.items[0].id, (await db.prepare("SELECT max(id) id FROM posts").first("id")));
      const next = (
        await call("/posts?cursor=" + page.next, "GET", undefined, member)
      ).data;
      assert.equal(next.items.length, 10);
      const total = Number(await db.prepare("SELECT count(*) count FROM posts").first("count"));
      const last = (
        await call("/posts?cursor=" + next.next, "GET", undefined, member)
      ).data;
      assert.equal(last.items.length, Math.max(0, total - 20));
      const allPosts = [...page.items, ...next.items, ...last.items];
      assert.equal(new Set(allPosts.map((p) => p.id)).size, allPosts.length, "cursor pages must not duplicate IDs");
      assert.equal(allPosts.length, total, "cursor pages must have no gaps");
      assert.deepEqual(allPosts.map((p) => p.id), [...allPosts].sort((a, b) => b.created - a.created || b.id - a.id).map((p) => p.id));
      const sameFeed = (await call("/posts", "GET", undefined, admin)).data.items.map((item) => item.id);
      const otherFeed = (await call("/posts", "GET", undefined, member)).data.items.map((item) => item.id);
      assert.deepEqual(otherFeed, sameFeed, "active members must see the same global chronology");
      assert.equal(allPosts.find((item) => item.id === post)?.pinned, 1);
      await call("/posts/" + post, "DELETE", undefined, member);
      await call("/images/" + photo, "GET", undefined, admin, 404);
      await call(
        "/admin/members/" + memberId,
        "PUT",
        { status: "blocked" },
        admin,
      );
      await call("/posts", "GET", undefined, member, 401);
      await call(
        "/register",
        "POST",
        { email: "membro@example.test", name: "Teste", password },
        "",
        [400, 409, 422],
      );
      await call("/auth/sign-out", "POST", {}, admin);
      await call("/posts", "GET", undefined, admin, 401);
    },
  );

  admin = (await call("/auth/sign-in/email", "POST", {email, password: updatedAdminPassword})).cookie;
  await call("/admin/members/" + memberId, "PUT", {status:"active"}, admin);
  member = (await call("/auth/sign-in/email", "POST", {email: "membro@example.test", password})).cookie;

  await t.test("V4: indicação com identidade canônica, sorteio igualitário e recuperação", async () => {
    const now = Math.floor(Date.now() / 1000);
    const worker = await mf.getWorker();
    const schedule = (month, day = 2) => worker.scheduled({
      cron: "*/15 * * * *",
      scheduledTime: new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, day, 3)),
    });
    const create = (title, platform = "SNES", year = 1995) => db.prepare(`INSERT INTO games(title,platform,genre,year,details)
      VALUES(?,?,'RPG',?,'{}') RETURNING id`).bind(title, platform, year).first("id");
    const chrono = await create("Chrono Trigger", "Super Nintendo");
    await db.prepare("INSERT INTO cycles(game,month) VALUES(?,'2025-11') ON CONFLICT DO NOTHING").bind(chrono).run();
    const chronoCycle = await db.prepare("SELECT id,game FROM cycles WHERE month='2025-11'").first();
    const chronoAlias = await create("Chrono–Trigger!", "Nintendo DS");
    const one = await create("Aventura V4: Um");
    const alias = await create("Aventura V4 - Um", "Super Famicom");
    const two = await create("Aventura V4: Dois", "PSX");
    const three = await create("Aventura V4: Três", "Sega Genesis");
    const four = await create("Quarto jogo", "WonderSwan");
    const fifth = await create("Quinto jogo", "PC");
    const arcade = await create("Clássico de arcade", "Arcade");
    const modern = await create("Fora da lista", "PlayStation 2");

    // One due window is seeded before invoking the scheduled handler.
    const month = new Date(Date.UTC(new Date().getUTCFullYear() + 1, 0, 1)).toISOString().slice(0, 7);
    const followup = month.slice(0, 4) + "-02";
    const until = Math.floor(Date.parse(month + "-02T03:00:00Z") / 1000);
    const january = await db.prepare(`INSERT INTO polls(title,opens,closes,month)
      VALUES('Sorteio V4',?,?,?) RETURNING id`).bind(now-60,until,month).first("id");
    await db.prepare("UPDATE polls SET closes=opens+1 WHERE month IS NOT NULL AND month<? AND closes>unixepoch()").bind(month).run();
    let pending = await db.prepare("SELECT count(*) n FROM polls WHERE month<? AND drawn_at IS NULL AND draw_state IS NULL").bind(month).first("n");
    while (pending-- > 0) await schedule(month, 1);
    const path = "/polls/" + january;
    const nominate = (game, cookie = member, status = 200) => call(path + "/nominations", "POST", {game}, cookie, status);
    assert.match((await nominate(chronoAlias, member, 409)).data.error, /já fez parte/);
    assert.match((await nominate(modern, member, 409)).data.error, /plataformas autorizadas/);
    assert.match((await nominate(arcade, member, 409)).data.error, /administração/);
    await call("/admin/games/" + arcade + "/draw-review", "PUT", { compatibility: "mame", evidence: "Fixture local verificada" }, member, 403);
    await call("/admin/games/" + arcade + "/draw-review", "PUT", { compatibility: "mame", evidence: "Fixture local verificada" }, admin);
    await nominate(arcade, admin);
    await call("/admin/games/" + fifth + "/draw-review", "PUT", { compatibility: "portmaster", equivalent: one, evidence: "Porte equivalente em fixture" }, admin);
    const race = await Promise.all([nominate(one, member, [200,409]), nominate(alias, admin, [200,409])]);
    assert.deepEqual(race.map(result => result.status).sort(), [200,409]);
    const winningEntry = race[0].status === 200 ? race[0] : race[1];
    const owner = race[0].status === 200 ? member : admin;
    const other = owner === admin ? member : admin;
    assert.match((await nominate(fifth, other, 409)).data.error, /já foi indicado por outro membro/);
    const positions = await Promise.all([two, three, four].map(game => nominate(game, member, [200,409])));
    assert.equal(positions.filter(result => result.status === 200).length, owner === member ? 2 : 3);
    await call(path + "/nominations/" + winningEntry.data.id, "DELETE", undefined, other, 409);
    await call(path + "/nominations/" + winningEntry.data.id, "PUT", { game: fifth }, owner);
    await call(path + "/nominations/" + winningEntry.data.id, "DELETE", undefined, owner);
    const entry = await nominate(one, owner);
    await call(path + "/vote", "PUT", { nomination: entry.data.id }, member, 409);
    await call("/polls/monthly", "GET", undefined, "", 401);
    const monthly = (await call(path, "GET", undefined, member)).data;
    assert.equal(monthly.myVote, null);
    assert.ok(monthly.options.every(option => !("total" in option)));

    // Legacy ballot deliberately favors one old option, without weighting the new candidate set.
    await db.batch([
      db.prepare("DROP TRIGGER monthly_no_vote"),
      db.prepare("INSERT INTO nominations(poll,game,member,reason) VALUES(?,?,?,'legado')").bind(january, one, memberId),
      db.prepare(`INSERT INTO votes SELECT n.poll,m.id,n.id FROM nominations n CROSS JOIN members m
        WHERE n.poll=? AND m.status='active'`).bind(january),
      db.prepare(`CREATE TRIGGER monthly_no_vote BEFORE INSERT ON votes WHEN
        EXISTS(SELECT 1 FROM polls WHERE id=NEW.poll AND month IS NOT NULL)
        BEGIN SELECT RAISE(ABORT,'monthly draw has no vote'); END`),
    ]);
    assert.equal(await db.prepare("SELECT count(*) n FROM xp_events WHERE kind='vote' AND ref=?").bind(String(january)).first("n"), 0);
    await db.prepare(`CREATE TRIGGER fixture_draw_failure BEFORE INSERT ON cycles
      WHEN NEW.month='${month}' BEGIN SELECT RAISE(ABORT,'simulated cycle write failure'); END`).run();
    await schedule(month).catch(() => {});
    assert.equal(await db.prepare("SELECT draw_state FROM polls WHERE id=?").bind(january).first("draw_state"), null);
    await db.prepare("DROP TRIGGER fixture_draw_failure").run();
    await Promise.all([schedule(month, 3), schedule(month, 3)]);
    const draw = await db.prepare("SELECT draw_state,draw_entries,winner,finalists FROM polls WHERE id=?").bind(january).first();
    assert.equal(draw.draw_state, "complete");
    assert.deepEqual(JSON.parse(draw.draw_entries), monthly.options.map(x => x.game));
    assert.equal(draw.finalists, null);
    assert.ok(JSON.parse(draw.draw_entries).includes(draw.winner));
    assert.equal(await db.prepare("SELECT count(*) n FROM cycles WHERE month=?").bind(month).first("n"), 1);
    assert.equal(await db.prepare("SELECT count(*) n FROM posts WHERE activity_ref=?").bind("cycle:" + month).first("n"), 1);
    assert.equal(await db.prepare("SELECT count(*) n FROM votes WHERE poll=?").bind(january).first("n"), 2);
    assert.deepEqual(await db.prepare("SELECT id,game FROM cycles WHERE month='2025-11'").first(), chronoCycle);
    const next = await db.prepare("SELECT id FROM polls WHERE month=?").bind(followup).first("id");
    await db.prepare("UPDATE polls SET opens=? WHERE id=?").bind(now-60, next).run();
    await call("/polls/" + next + "/nominations", "POST", {game: draw.winner}, member, 409);
    const blocked = await create("Revogado antes do sorteio");
    await call("/polls/" + next + "/nominations", "POST", {game: blocked}, member);
    await call("/admin/games/" + blocked + "/draw-review", "PUT", {compatibility:"blocked", evidence:"Fixture de revogação"}, admin);
    await schedule(followup);
    const empty = await db.prepare("SELECT draw_state,draw_entries,drawn_at FROM polls WHERE id=?").bind(next).first();
    assert.equal(empty.draw_state, "needs_admin");
    assert.equal(empty.draw_entries, "[]");
    assert.ok(empty.drawn_at);
    assert.equal(await db.prepare("SELECT count(*) n FROM notices WHERE kind='admin' AND ref=?").bind(String(next)).first("n"), 1);
    await call("/polls/" + next + "/winner", "PUT", {game: three}, admin, 409);
  });

  await t.test("V4: ciclos, credenciais, presença e ausências com evidência privada", async () => {
    const adminId = (await call("/me", "GET", undefined, admin)).data.id;
    const credentials = (id) => db.prepare("SELECT number,joined,qr,issued FROM member_credentials WHERE member=?").bind(id).first();
    const firstCredential = await credentials(memberId);
    await call("/admin/members/" + memberId, "PUT", {status:"active"}, admin);
    assert.deepEqual(await credentials(memberId), firstCredential);

    const freshEmail = "v4-pendente@example.test";
    const fresh = (await call("/register", "POST", {email:freshEmail,name:"Nova integrante",password})).cookie;
    const freshId = (await call("/me", "GET", undefined, fresh)).data.id;
    assert.equal(await credentials(freshId), null);
    const pendingCookie = (await call("/auth/sign-in/email", "POST", {email:freshEmail,password})).cookie;
    assert.equal((await call("/me", "GET", undefined, pendingCookie)).data.status, "pending");
    for (const path of ["/posts", "/polls/monthly", "/cycles/open", "/meetings", "/admin/absences"])
      await call(path, "GET", undefined, pendingCookie, 403);

    const cycles = (await call("/cycles/open", "GET", undefined, admin)).data;
    assert.ok(cycles.length >= 2);
    const older = cycles.at(-1).id;
    const newer = cycles[0].id;
    const startMeeting = (title, cycle = null) => db.prepare(`INSERT INTO meetings(title,starts,location,address,description,cycle,phase)
      VALUES(?,unixepoch()-5,'Sede','','',?,'scheduled') RETURNING id`).bind(title, cycle).first("id");
    const meeting = await startMeeting("Encontro de ciclo anterior", older);
    const meetingPath = "/meetings/" + meeting;
    const adminPath = "/admin" + meetingPath;
    const change = (meeting, phase) => call("/admin/meetings/" + meeting + "/phase", "PUT", {phase, reason:"Registro local de teste"}, admin);
    await call("/admin/cycles/" + older + "/phase", "PUT", {phase:"closed",reason:"Tentativa antecipada"}, admin, 409);
    await call(meetingPath + "/attendance", "PUT", {status:"yes"}, member);
    assert.equal(await db.prepare("SELECT count(*) n FROM xp_events WHERE kind='attend' AND ref=?").bind(String(meeting)).first("n"), 0);
    await call("/admin/members/" + freshId, "PUT", {status:"active"}, member, 403);
    await Promise.all([1,2].map(() => call("/admin/members/" + freshId, "PUT", {status:"active"}, admin)));
    const issued = await credentials(freshId);
    assert.ok(issued.qr && issued.issued);
    assert.equal(await db.prepare("SELECT count(*) n FROM credential_seed").first("n"),0);
    await call("/admin/members/" + freshId, "PUT", {status:"active",qr:crypto.randomUUID()}, admin,400);
    assert.notEqual(issued.qr,firstCredential.qr);
    assert.ok((await credentials(freshId)).number > 0);
    assert.equal((await call("/me", "GET", undefined, pendingCookie)).data.status, "active");
    await change(meeting, "in_progress");
    await call(adminPath + "/absences", "GET", undefined, member, 403);
    assert.deepEqual((await call(adminPath + "/absences", "GET", undefined, admin)).data, []);
    await call(meetingPath + "/attended", "PUT", {member:freshId}, admin, 409);
    await call(meetingPath + "/attended", "PUT", {member:adminId,mode:"listener"}, admin);
    await call(meetingPath + "/attended", "PUT", {member:adminId,mode:"listener"}, admin);
    assert.equal((await call(meetingPath, "GET", undefined, member)).data.attendance.find(row => row.member === adminId).verified, 1);
    assert.equal(await db.prepare("SELECT count(*) n FROM xp_events WHERE kind='attend' AND ref=?").bind(String(meeting)).first("n"), 1);

    await call(meetingPath + "/lobby", "GET", undefined, member, 403);
    await call(meetingPath + "/lobby", "PUT", {action:"start",order:[]}, admin);
    await change(meeting, "completed");
    const records = (await call(adminPath + "/absences", "GET", undefined, admin)).data;
    assert.equal(records.find(row => row.member === adminId).result, "present");
    assert.equal(records.find(row => row.member === memberId).result, "absent");
    assert.equal(records.find(row => row.member === freshId), undefined);
    for (let i = 0; i < 2; i++)
      await call(adminPath + "/absences/" + memberId, "PUT", {result:"excused",reason:"Ausência justificada"}, admin);
    assert.equal(await db.prepare("SELECT count(*) n FROM club_admin_audit WHERE action='meeting.attendance_correction' AND subject=?").bind(String(meeting)).first("n"), 1);
    assert.equal((await call(adminPath + "/absences", "GET", undefined, admin)).data.find(row => row.member === memberId).total, 1);

    for (const title of ["Encontro adicional 1", "Encontro adicional 2"]) {
      const another = await startMeeting(title);
      await change(another, "in_progress");
      await change(another, "completed");
    }
    const cancelled = await startMeeting("Encontro cancelado");
    await change(cancelled, "in_progress");
    await change(cancelled, "cancelled");
    const postponed = await startMeeting("Encontro adiado");
    await change(postponed, "postponed");
    assert.deepEqual((await call("/admin/meetings/" + cancelled + "/absences", "GET", undefined, admin)).data, []);
    const total = (await call("/admin/absences", "GET", undefined, admin)).data.find(row => row.member === memberId);
    assert.deepEqual(total, {member:memberId,total:3,review:1});
    assert.equal((await call("/me", "GET", undefined, member)).data.status, "active");

    assert.equal((await call("/cycles/" + older, "GET", undefined, member)).data.meeting, meeting);
    assert.equal((await call("/cycles/" + older, "GET", undefined, member)).data.phase, "verdict");
    assert.equal((await call("/cycles/" + newer, "GET", undefined, member)).data.phase, "playing");
    await call("/admin/cycles/" + older + "/phase", "PUT", {phase:"awaiting_close",reason:"Veredito concluído em reunião"}, admin, 409);
    const lobby = meetingPath + "/lobby";
    const state = async () => (await call(lobby,"GET",undefined,admin)).data;
    const reveal = {action:"reveal",revision:(await state()).revision};
    await Promise.all([1,2].map(() => call(lobby,"PUT",reveal,admin)));
    assert.equal((await state()).result.score, null);
    await call("/admin/cycles/" + older + "/phase", "PUT", {phase:"closed",reason:"Encerramento confirmado"}, admin);
    await call("/cycles/" + older + "/progress", "PUT", {status:"finished"}, member, 404);
    assert.ok((await call("/cycles/open", "GET", undefined, member)).data.every(cycle => cycle.id !== older));
    assert.equal((await call("/cycles/" + older, "GET", undefined, member)).data.phase, "closed");

    const profile = {name:"Nova integrante",nickname:"jogadora-v4",bio:"",avatar:undefined};
    const badge = async () => (await call("/progression", "GET", undefined, pendingCookie)).data.badges.find(row => row.code === "character-1");
    const image = (await call("/images", "POST", await readFile("tests/fixtures/photo.jpg"), pendingCookie, 201)).data.id;
    assert.equal((await badge()).earned, null);
    await call("/profile", "PUT", {...profile,bio:"Jogo RPG"}, pendingCookie);
    await call("/progression/sync", "POST", {}, pendingCookie);
    assert.equal((await badge()).earned, null);
    await call("/profile", "PUT", {...profile,avatar:image}, pendingCookie);
    await call("/progression/sync", "POST", {}, pendingCookie);
    assert.equal((await badge()).earned, null);
    await call("/profile", "PUT", {...profile,bio:"Jogo RPG",avatar:image}, pendingCookie);
    await Promise.all([call("/progression/sync", "POST", {}, pendingCookie), call("/progression/sync", "POST", {}, pendingCookie)]);
    assert.equal((await badge()).xp, 25);
    assert.equal((await badge()).rarity, "common");
    assert.ok((await badge()).earned);
    assert.equal(await db.prepare("SELECT count(*) n FROM badges WHERE code='character-1' AND member=?").bind(freshId).first("n"), 1);

    const credential = await credentials(freshId);
    assert.deepEqual(credential,issued);
    await call("/admin/members/" + freshId, "PUT", {status:"blocked"}, admin);
    await call("/club/month", "GET", undefined, pendingCookie, 401);
    await call("/admin/members/" + freshId, "PUT", {status:"active"}, admin);
    assert.deepEqual(await credentials(freshId), credential);
    assert.equal(await db.prepare("SELECT count(*) n FROM club_admin_audit WHERE action='member.status' AND subject=?").bind(freshId).first("n"), 3);

  });

  await t.test("Final Score presencial, prazo, QR e classificação", async t => {
    const adminId = (await call("/me","GET",undefined,admin)).data.id;
    const qrPath = "/credential/qr";
    const card = (await call(qrPath,"GET",undefined,member)).data;
    await call("/admin/credential","POST",card,member,403);
    for (const who of [admin,member]) await call(qrPath,"PUT",card,who,404);
    await call(qrPath,"GET",undefined,"",401);
    assert.deepEqual((await call(qrPath,"GET",undefined,member)).data,card);
    assert.deepEqual(Object.keys(card),["qr"]);
    await call("/admin/credentials/export","POST",{},member,403);
    const [exported, secondExport, presented] = await Promise.all([
      call("/admin/credentials/export","POST",{},admin),
      call("/admin/credentials/export","POST",{},admin),
      call(qrPath,"GET",undefined,member),
    ]);
    assert.deepEqual(secondExport.data,exported.data);
    const originalAdmin = await db.prepare("SELECT number,joined,qr FROM member_credentials WHERE member=?")
      .bind(adminId).first();
    assert.ok(originalAdmin.qr);
    assert.deepEqual(exported.data.cards.find(row => row.number === originalAdmin.number),
      { ...originalAdmin, name: "Admin" });
    assert.equal((await call(qrPath,"GET",undefined,admin)).data.qr, originalAdmin.qr);
    assert.equal(await db.prepare("SELECT count(*) n FROM club_admin_audit WHERE action='member.qr.export' AND subject=? AND actor=?")
      .bind(adminId,adminId).first("n"), 2);
    assert.deepEqual(presented.data,card);
    const exportedCredential = await db.prepare("SELECT number,qr FROM member_credentials WHERE member=?").bind(memberId).first();
    const exportedMember = exported.data.cards.find(row => row.number === exportedCredential.number);
    assert.equal(exportedMember.qr,card.qr);
    assert.equal(await db.prepare("SELECT count(*) n FROM club_admin_audit WHERE action='member.qr.export' AND subject=?").bind(memberId).first("n"),2);
    const lateCookie = (await call("/register", "POST", { email:"late-score@example.test",name:"Pessoa atrasada",password })).cookie;
    const lateId = (await call("/me","GET",undefined,lateCookie)).data.id;
    await call("/admin/members/"+lateId,"PUT",{status:"active"},admin);
    for (const scenario of ["live","timeout","waive","zero","cancel","blocked"]) await t.test(scenario,async()=>{
      const game = await db.prepare("INSERT INTO games(title,platform,genre,year,details) VALUES(?,'SNES','RPG',1995,'{}') RETURNING id").bind(scenario).first("id");
      const cycle = await db.prepare("INSERT INTO cycles(game,month) VALUES(?,?) RETURNING id").bind(game, "2040-0"+({live:1,timeout:2,waive:3,zero:4,cancel:5,blocked:6})[scenario]).first("id");
      const key = await db.prepare("INSERT INTO meetings(title,cycle,starts,location,address,description,phase) VALUES('Final',?,unixepoch(),'Sede','','','scheduled') RETURNING id").bind(cycle).first("id");
      const path="/meetings/"+key, lobby=path+"/lobby";
      const sync = async (who=member, status=200) => call(path+"/sync","GET",undefined,who,status);
      const phase=phase=>call("/admin"+path+"/phase","PUT",{phase,reason:"Teste local"},admin);
      const get=async(who=admin)=>(await call(lobby,"GET",undefined,who)).data;
      const put=(data,who=admin,status=200)=>call(lobby,"PUT",data,who,status);
      const progress=who=>call("/cycles/"+cycle+"/progress","PUT",{status:"tried"},who);
      const xp=async kind=>db.prepare("SELECT count(*) n FROM xp_events WHERE kind=? AND ref=?").bind(kind,String(key)).first("n");
      if (scenario==="live") {
        await sync("",401);
        assert.equal((await sync()).data.phase,"scheduled");
        assert.equal((await sync()).headers.cacheControl,"private, no-store");
      }
      await call("/admin/credential","POST",{...card,meeting:key},admin,409);
      await phase("in_progress");
      const beforeArrival = scenario==="live" ? (await sync()).data : null;
      await call(path+"/attended","PUT",{qr:crypto.randomUUID()},admin,409);
      await call(path+"/attended","PUT",{qr:"invalid"},admin,400);
      if (scenario === "live") {
        const preview = await call("/admin/credential","POST",{...card,meeting:key},admin);
        assert.equal(preview.data.number,exportedCredential.number);
        await db.prepare("UPDATE members SET status='blocked' WHERE id=?").bind(memberId).run();
        await call("/admin/credential","POST",{...card,meeting:key},admin,409);
        await call(path+"/attended","PUT",card,admin,409);
        await db.prepare("UPDATE members SET status='active' WHERE id=?").bind(memberId).run();
      }
      await Promise.all([1,2].map(() => call(path+"/attended","PUT",card,admin)));
      assert.equal(await db.prepare("SELECT count(*) n FROM verified_attendance WHERE meeting=? AND member=?").bind(key,memberId).first("n"),1);
      await call("/admin/credential","POST",{...card,meeting:key},admin,409);
      const afterArrival = scenario==="live" ? (await sync()).data : null;
      await call(path+"/attended","PUT",{member:memberId},admin);
      if (scenario==="live") {
        assert.equal(beforeArrival.phase,"in_progress");
        assert.notEqual(beforeArrival.attendance,afterArrival.attendance);
        assert.deepEqual((await sync()).data,afterArrival);
      }
      assert.equal(await xp("attend"),1);
      assert.equal((await get(member)).people[0].player,0);
      const total=()=>db.prepare("SELECT xp FROM xp_totals WHERE member=?").bind(memberId).first("xp");
      const before=await total();
      const reward=await db.prepare("SELECT xp,base FROM xp_events WHERE ref=? AND member=? AND kind='attend'").bind(String(key),memberId).first();
      assert.equal(reward.base,150);
      await call("/admin"+path+"/revoke","PUT",{member:memberId,reason:"Engano"},admin);
      await call(lobby,"GET",undefined,member,403);
      assert.equal(await total(),before-reward.xp);
      await call(path+"/attended","PUT",card,admin);
      assert.equal(await total(),before);
      assert.equal(await xp("attend"),1);
      const item=(await call(path+"/contributions","POST",{item:"Bolo"},member)).data.id;
      assert.equal(await xp("contribute"),0);
      for(let i=0;i<2;i++) await call("/admin/contributions/"+item+"/validate","PUT",{},admin);
      assert.equal(await xp("contribute"),1);
      await progress(member);
      await put({action:"start",order:[memberId]},member,403);
      await put({action:"start",order:[memberId]});
      await call("/cycles/"+cycle+"/progress","PUT",{status:"skip"},member,404);
      await progress(admin);
      await call(path+"/attended","PUT",{member:adminId},admin);
      let revision=(await get()).revision;
      await put({action:"next",member:adminId,revision},admin,409);
      await put({action:"done",marks:[1,2,3,4,5],revision},admin,409);
      await put({action:"reveal",revision},admin,409);
      for(const n of [-1,11,1.5,null]) await put({action:"done",marks:[0,1,2,3,n],revision},member,400);
      const draft=[0,10,null,null,null];
      await put({action:"draft",marks:draft,revision},member);
      if (scenario==="blocked") {
        await call("/admin/members/"+memberId,"PUT",{status:"blocked"},admin);
        try {
          await sync(member,401);
          const afterBlock = await get();
          assert.ok(afterBlock.revision > revision);
          assert.ok(!afterBlock.people.some(person=>person.member===memberId));
          await put({action:"next",member:adminId,revision:afterBlock.revision});
          await put({action:"waive",revision:afterBlock.revision+1,confirmed:true});
          await put({action:"reveal",revision:afterBlock.revision+2});
          const {result} = await get();
          assert.equal(result.score,null);
          assert.equal(result.count,0);
          assert.equal(await xp("final_score"),0);
          await phase("completed");
        } finally {
          await call("/admin/members/"+memberId,"PUT",{status:"active"},admin);
          member = (await call("/auth/sign-in/email","POST",{email:"membro@example.test",password})).cookie;
        }
        return;
      }
      await put({action:"draft",marks:draft,revision},member,409);
      assert.deepEqual(JSON.parse((await get(member)).people[0].marks),draft);
      assert.equal((await get()).people[0].marks,null);
      revision=(await get()).revision;
      await put({action:"done",marks:[0,0,0,0,0],revision},member);
      await put({action:"next",member:adminId,revision:++revision});
      if(scenario==="cancel"){
        await phase("cancelled");
        await call(lobby,"GET",undefined,member,403);
        await put({action:"reveal",revision:revision+1},admin,409);
        assert.equal(await xp("final_score"),0);
        assert.equal((await call("/cycles/"+cycle,"GET",undefined,member)).data.phase,"awaiting_meeting");
        return;
      }
      const marks=scenario==="zero"?[0,0,0,0,0]:[0,10,5,5,5];
      await put({action:"done",marks,revision:++revision},member);
      revision++;
      if(scenario==="zero"){
        await phase("completed");
        revision=(await get()).revision;
        await put({action:"done",marks,revision});
        await put({action:"reveal",revision:revision+1});
      } else if(scenario==="timeout"){
        await put({action:"draft",marks:draft,revision});
        await phase("completed");
        await db.prepare("UPDATE meetings SET closed_at=unixepoch()-86400 WHERE id=?").bind(key).run();
        await put({action:"done",marks,revision:revision+2},admin,409);
        assert.equal((await get()).result,null);
        const scheduled = await mf.dispatchFetch(origin + "/cdn-cgi/local/scheduled?cron=*/15+*+*+*+*");
        assert.equal(scheduled.status, 200, await scheduled.text());
      } else {
        if(scenario==="waive"){
          await put({action:"waive",revision},admin,400);
          await put({action:"waive",revision,confirmed:true});
        } else await put({action:"done",marks:[10,0,5,7,3],revision});
        const reveal={action:"reveal",revision:++revision};
        if(scenario==="live"){
          await db.prepare("CREATE TRIGGER fixture_score_failure BEFORE INSERT ON posts WHEN NEW.activity_kind='final.score' BEGIN SELECT raise(ABORT,'constraint fixture'); END").run();
          await put(reveal,admin,[409,500]);
          assert.equal((await get()).result,null);
          assert.equal(await xp("final_score"),0);
          await db.prepare("DROP TRIGGER fixture_score_failure").run();
        }
        await Promise.all([put(reveal),put(reveal)]);
        if (scenario==="live") {
          const published = (await get(member)).result;
          await call("/admin"+path+"/revoke","PUT",{member:memberId,reason:"Correção após publicação"},admin);
          assert.equal(await db.prepare("SELECT json_extract(detail,'$.publishedBallot') conflict FROM club_admin_audit WHERE action='meeting.revoke' AND subject=? ORDER BY id DESC LIMIT 1").bind(String(key)).first("conflict"),1);
          await call(path+"/attended","PUT",card,admin);
          const late = (await call(path+"/attended","PUT",{member:lateId},admin)).data;
          assert.equal(late.mode,"listener");
          assert.equal((await get(lateCookie)).people.find(row=>row.member===lateId).player,0);
          assert.deepEqual((await get(member)).result,published);
          assert.equal(await xp("attend"),3);
          await put({action:"done",marks,revision:(await get()).revision},member,409);
        }
        await phase("completed");
        if (scenario==="live") {
          assert.equal(await db.prepare("SELECT result FROM meeting_roster WHERE meeting=? AND member=?").bind(key,lateId).first("result"),"present");
          assert.equal((await sync()).data.poll,"closed-in-person");
          await call(path+"/attended","PUT",{member:lateId},admin,409);
          await call("/admin"+path+"/absences/"+memberId,"PUT",{result:"excused",reason:"Correção de teste"},admin);
          assert.equal((await call("/verdicts/"+key,"GET",undefined,lateCookie)).data.count,2);
          await call("/admin"+path+"/absences/"+memberId,"PUT",{result:"present",reason:"Presença confirmada"},admin);
          await call("/admin/cycles/"+cycle+"/phase","PUT",{phase:"closed",reason:"Ciclo concluído"},admin);
          assert.equal((await sync()).data.poll,null);
        }
      }
      const {result}=await get(member);
      assert.equal(result.score,scenario==="zero"?0:5);
      assert.deepEqual(result.categories,scenario==="live"?[5,5,5,6,4]:marks);
      assert.equal(result.count,scenario==="live" || scenario==="zero"?2:1);
      assert.equal(await xp("final_score"),result.count);
      assert.equal(await db.prepare("SELECT count(*) n FROM posts WHERE meeting=? AND activity_kind='final.score'").bind(key).first("n"),1);
      await put({action:"done",marks,revision:(await get()).revision},member,409);
      const history=(await call("/members/"+memberId+"/meetings","GET",undefined,member)).data.find(row=>row.meeting===key);
      assert.equal(history.verified,1);
      assert.equal(history.status,null);
      assert.equal(history.officialScore,result.score);
      assert.equal((await call("/official/club/"+game,"GET",undefined,member)).data[0].meeting,key);
      assert.equal((await call("/verdicts/"+key,"GET",undefined,member)).data.score,result.score);
    });
    const hall=(await call("/hall","GET",undefined,member)).data;
    assert.deepEqual(hall.map(row=>row.position),[1,1,1,4]);
    assert.deepEqual((await db.prepare("PRAGMA foreign_key_check").all()).results,[]);
  });

  await t.test("encontro do mês, planejamento de meses futuros e permissões de disponibilidade", async () => {
    const local = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Fortaleza", year: "numeric", month: "2-digit",
    }).formatToParts(new Date());
    const parts = Object.fromEntries(local.map(({ type, value }) => [type, value]));
    const nextMonthDate = new Date(Date.UTC(Number(parts.year), Number(parts.month), 15, 16));
    const targetMonth = `${nextMonthDate.getUTCFullYear()}-${String(nextMonthDate.getUTCMonth() + 1).padStart(2, "0")}`;
    const slotTimes = [15, 20].map((day) => Math.floor(Date.UTC(nextMonthDate.getUTCFullYear(), nextMonthDate.getUTCMonth(), day, 16) / 1000));
    await call("/meetings/planning", "POST", { title: "Encontro mensal", month: targetMonth, slots: slotTimes }, member, 403);
    const plan = (await call("/meetings/planning", "POST", {
      title: "Encontro mensal", month: targetMonth, slots: slotTimes,
    }, admin, 201)).data;
    await call(`/meetings/${plan.id}/attendance`, "PUT", { status: "yes" }, member, 404);
    const details = (await call(`/meetings/${plan.id}`, "GET", undefined, member)).data;
    assert.equal(details.planning, 1);
    assert.equal(details.slots.length, 2);
    await call(`/slots/${details.slots[0].id}/availability`, "PUT", undefined, member);
    const summary = (await call("/club/month", "GET", undefined, member)).data;
    assert.notEqual(summary.meeting?.id, plan.id);
    const listings = (await call("/meetings", "GET", undefined, member)).data;
    assert.equal(listings.find((meeting) => meeting.id === plan.id).availabilityCount, 1);
    const close = slotTimes[0];
    await call(`/meetings/${plan.id}`, "PATCH", {
      title: "Encontro confirmado", starts: close, location: "Sede", address: "Rua de teste",
      maps: null, description: "Data escolhida",
    }, member, 403);
    await call(`/meetings/${plan.id}`, "PATCH", {
      title: "Encontro confirmado", starts: close, location: "Sede", address: "Rua de teste",
      maps: null, description: "Data escolhida",
    }, admin);
    const confirmed = (await call(`/meetings/${plan.id}`, "GET", undefined, member)).data;
    assert.equal(confirmed.planning, 0);
    assert.equal(confirmed.starts, close);
    assert.ok(await db.prepare("SELECT 1 FROM posts WHERE activity_ref=?").bind(`meeting-confirmed:${plan.id}`).first());
  });
  await t.test("P2: publicação idempotente, privacidade de lista e projeções do perfil", async () => {
    const operation = crypto.randomUUID();
    const input = { body: "Uma publicação com resposta perdida", operation };
    const attempts = await Promise.all([
      call("/posts", "POST", input, member, 201),
      call("/posts", "POST", input, member, 201),
    ]);
    assert.equal(attempts[0].data.id, attempts[1].data.id);
    await call("/posts", "POST", { ...input, body: "Outro conteúdo" }, member, 409);
    assert.notEqual((await call("/posts", "POST", { ...input, operation: crypto.randomUUID() }, member, 201)).data.id, attempts[0].data.id);

    await call("/activity/preferences", "PUT", { kind: "list", enabled: true }, member);
    const { id } = (await call("/game-lists", "POST", { name: "Coleção de teste", description: "", ordered: false, shared: true }, member, 201)).data;
    const post = await db.prepare("SELECT id FROM posts WHERE author=? AND activity_ref=?").bind(memberId,"list:"+id).first("id");
    assert.ok(post);
    await call("/posts/"+post+"/like","PUT",undefined,admin);
    await call("/game-lists/"+id, "PUT", { name: "Lista renomeada", description: "", ordered: false, shared: false, revision: 1 }, member);
    const archived = (await call("/posts/"+post,"GET",undefined,admin)).data;
    assert.equal(archived.activityRef,null);
    assert.equal(archived.activityTitle,null);
    assert.equal(archived.likes,1);
    await call("/game-lists/"+id,"GET",undefined,admin,404);
    await call("/game-lists/"+id, "PUT", { name: "Novo anúncio", description: "", ordered: false, shared: true, revision: 2 }, member);
    assert.notEqual(await db.prepare("SELECT id FROM posts WHERE author=? AND activity_ref=?").bind(memberId,"list:"+id).first("id"),post);

    const before = await db.prepare("SELECT revision FROM feed_state").first("revision");
    await db.prepare("UPDATE members SET profile=? WHERE id=?").bind(JSON.stringify({ bio:"Biografia",birthday:"1998-01-02" }),memberId).run();
    assert.equal(await db.prepare("SELECT revision FROM feed_state").first("revision"),before);
    const directory = (await call("/members","GET",undefined,admin)).data.find(person=>person.id===memberId);
    assert.deepEqual(Object.keys(directory).sort(), ["avatar","id","name","nickname"]);
    const shared = (await call("/members/"+memberId,"GET",undefined,admin)).data;
    assert.equal(JSON.parse(shared.profile).birthday,undefined);
    assert.equal(shared.birthdayMonthDay,"01-02");
    assert.equal(JSON.parse((await call("/me","GET",undefined,member)).data.profile).birthday,"1998-01-02");
    await db.prepare("UPDATE user SET name='Nome atualizado' WHERE id=?").bind(memberId).run();
    const changes = (await call("/posts/updates?since="+before,"GET",undefined,admin)).data;
    assert.equal(changes.posts.length,0);
    assert.equal(changes.revision,before+1);
    assert.equal(changes.authors[0].authorName,"Nome atualizado");
  });

  await t.test("P2: alterações parciais de aparência não se sobrepõem e conflito antigo é recusado", async () => {
    const initial = (await call("/appearance","GET",undefined,member)).data;
    await Promise.all([
      call("/appearance","PUT",{sound:!initial.sound,expected:{sound:initial.sound}},member),
      call("/appearance","PUT",{volume:4,expected:{volume:initial.volume}},member),
    ]);
    const updated = (await call("/appearance","GET",undefined,member)).data;
    assert.equal(updated.sound,!initial.sound);
    assert.equal(updated.volume,4);
    await call("/appearance","PUT",{sound:initial.sound,expected:{sound:initial.sound}},member,409);
    await call("/appearance","PUT",{consoleTheme:null},member);
    assert.equal((await call("/appearance","GET",undefined,member)).data.consoleTheme,null);
  });

  await t.test("P2: retrospectiva conta presença confirmada uma vez e bloqueia alteração fora da fase", async () => {
    const now = Math.floor(Date.now()/1000), year = new Date().getUTCFullYear();
    const prefix = "/retrospective?year="+year;
    const adminId = (await call("/me","GET",undefined,admin)).data.id;
    const before = (await call(prefix+"&scope=club","GET",undefined,admin)).data.encounters;
    const insert = async (title,phase) => (await db.prepare(
      "INSERT INTO meetings(title,starts,location,address,description,phase) VALUES(?,?,'Sede','Rua','',?) RETURNING id",
    ).bind(title,now,phase).first("id"));
    const present = await insert("Presenças confirmadas","completed");
    const cancelled = await insert("Evento cancelado","cancelled");
    await db.batch([
      db.prepare("INSERT INTO attendance(meeting,member,status) VALUES(?,?,'yes')").bind(cancelled,memberId),
      db.prepare("INSERT INTO verified_attendance(meeting,member,mode) VALUES(?,?,'listener'),(?,?,'listener')")
        .bind(present,memberId,present,adminId),
    ]);
    const slot = await db.prepare("INSERT INTO slots(meeting,starts) VALUES(?,?) RETURNING id").bind(present,now).first("id");
    await call("/slots/"+slot+"/availability","PUT",undefined,member,409);
    await call("/slots/"+slot+"/availability","DELETE",undefined,member,409);
    await call("/meetings/"+cancelled+"/contributions","POST",{item:"Água"},member,409);
    assert.equal((await call(prefix+"&scope=club","GET",undefined,admin)).data.encounters,before+1);
    await db.prepare("DELETE FROM verified_attendance WHERE meeting=? AND member=?").bind(present,memberId).run();
    assert.equal((await call(prefix+"&scope=club","GET",undefined,admin)).data.encounters,before+1);
  });

  await t.test("P2: catálogo procura jogos e listas depois do primeiro cursor", async () => {
    const old = await db.prepare("SELECT min(id) FROM games").first("min(id)");
    await db.prepare(`WITH RECURSIVE numbers(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM numbers WHERE n<31)
      INSERT INTO games(title,platform,genre,year,details) SELECT 'Jogo paginado '||n,'SNES','RPG',1995,'{}' FROM numbers`).run();
    let path = "/game-options";
    const found = [];
    for (let i=0;path&&i<12;i++) {
      const page = (await call(path,"GET",undefined,member)).data;
      found.push(...page.items.map(item=>item.id));
      path = page.next ? "/game-options?before="+page.next : null;
    }
    assert.ok(found.includes(old));
    assert.equal(new Set(found).size,found.length);
    await db.prepare(`WITH RECURSIVE numbers(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM numbers WHERE n<31)
      INSERT INTO game_lists(owner,name,shared) SELECT ?,'Lista paginada '||n,1 FROM numbers`).bind(memberId).run();
    const filter = "/game-lists?scope=club&owner="+memberId;
    const page = (await call(filter,"GET",undefined,admin)).data;
    assert.equal(page.items.length,30);
    const next = (await call(filter+"&before="+page.next,"GET",undefined,admin)).data;
    assert.ok(next.items.some(item=>item.name==="Lista paginada 1"));
  });

});
