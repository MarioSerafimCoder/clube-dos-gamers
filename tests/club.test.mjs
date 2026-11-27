import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { randomBytes, createHash } from "node:crypto";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
const origin = "http://club.test";
test("Fluxos privados do Clube dos Gamers em workerd e D1", async (t) => {
  let recoveryLink;
  let tokenRequests = 0;
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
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
          assert.match(query, /first_release_date < 1167609600/);
          return Response.json([{ id: 1970, name: "Jogo fictício de catálogo",
            first_release_date: 789000000, platforms: [{ id: 19, name: "SNES" }],
            cover: { image_id: "co123" }, url: "https://www.igdb.com/games/fixture" }]);
        }
        if (url.hostname === "api.resend.com") {
          const payload = await request.json();
          recoveryLink = payload.text.match(/#\/redefinir\/([A-Za-z0-9]+)/)?.[1];
          return Response.json({ id: "fixture" });
        }
        return new Response(null, { status: 502 });
      },
      bindings: {
        ORIGIN: origin,
        IGDB_CLIENT_ID: "fixture",
        IGDB_CLIENT_SECRET: "fixture",
        RESEND_API_KEY: "fixture",
        RECOVERY_FROM: "recuperacao@example.test",
        GOOGLE_CLIENT_ID: "local-test-client",
        GOOGLE_CLIENT_SECRET: randomBytes(32).toString("hex"),
        BETTER_AUTH_SECRET: randomBytes(48).toString("hex"),
      },
    }),
  );
  t.after(() => mf.dispose());
  const db = await mf.getD1Database("DB");
  for (const file of (await readdir("migrations")).sort()) {
    const sql = await readFile("migrations/" + file, "utf8");
    const statements = sql.trim().split(/;\r?\n(?=(?:CREATE|INSERT|ALTER|DROP) )/);
    await db.batch(statements.map((s) => db.prepare(s)));
  }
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
        "Content-Type": binary ? "image/jpeg" : "application/json",
        ...headers,
      },
      body: binary
        ? data
        : data === undefined
          ? undefined
          : JSON.stringify(data),
    });
    const raw = await res.text();
    assert.equal(
      res.status,
      status,
      method + " " + path + " " + raw.slice(0, 180),
    );
    const cookies = res.headers
      .getSetCookie()
      .map((v) => v.split(";")[0])
      .join("; ");
    return {
      data: res.headers.get("content-type")?.includes("json")
        ? JSON.parse(raw)
        : raw,
      cookie: cookies,
    };
  }
  const password = randomBytes(18).toString("hex"),
    email = "admin@example.test",
    invite = randomBytes(24).toString("hex");
  await db
    .prepare("INSERT INTO invites VALUES(?,?,unixepoch()+3600,1)")
    .bind(email, createHash("sha256").update(invite).digest("hex"))
    .run();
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
    },
  );
  await t.test("Leitura usa o limitador do Worker e evita escritas no D1", async () => {
    const headers = { "CF-Connecting-IP": "192.0.2.50" };
    const before = await db.prepare("SELECT coalesce(sum(hits),0) AS hits FROM limits").first("hits");
    for (let request = 0; request < 240; request++) {
      await call("/providers", "GET", undefined, "", 200, headers);
    }
    await call("/providers", "GET", undefined, "", 429, headers);
    assert.equal(await db.prepare("SELECT coalesce(sum(hits),0) AS hits FROM limits").first("hits"), before);
    await call("/auth/request-password-reset", "POST", { email: "ausente@example.test" }, "", 200, headers);
    assert.equal(await db.prepare("SELECT coalesce(sum(hits),0) AS hits FROM limits").first("hits"), before + 1);
  });
  await t.test("convite, login, aprovação e CSRF", async () => {
    await call("/posts", "GET", undefined, "", 401);
    await call(
      "/register",
      "POST",
      { email, name: "Admin", password, invite: "a".repeat(24) },
      "",
      403,
    );
    await call("/register", "POST", { email, name: "Admin", password, invite });
    admin = (await call("/auth/sign-in/email", "POST", { email, password }))
      .cookie;
    assert.equal(
      (await call("/me", "GET", undefined, admin)).data.role,
      "admin",
    );
    const invitation = (
      await call(
        "/admin/invites",
        "POST",
        { email: "membro@example.test" },
        admin,
        201,
      )
    ).data;
    member = (
      await call("/register", "POST", {
        ...invitation,
        name: "Integrante",
        password,
      })
    ).cookie;
    memberId = (await call("/me", "GET", undefined, member)).data.id;
    await call("/posts", "GET", undefined, member, 403);
    await call(
      "/admin/members/" + memberId,
      "PUT",
      { status: "active" },
      admin,
    );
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
      await call("/images/" + photo, "GET", undefined, admin);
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
        (await call("/notifications", "GET", undefined, member)).data.length,
        2,
      );
    },
  );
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
      const game = await call(
        "/games",
        "POST",
        {
          title: "Ilha",
          platform: "Console",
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
      await call("/cycles", "POST", { game: gid, month: "2026-11" }, admin);
      await call("/cycles/1/progress", "PUT", { status: "tried" }, member);
      await call("/cycles/1/rating", "PUT", { score: 4 }, member);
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
            platform: "Console",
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
      for (const status of ["new", "playing", "tried", "finished", "skip"]) {
        await call("/cycles/1/progress", "PUT", { status }, member);
        const cycle = (await call("/cycles/1", "GET", undefined, member)).data;
        assert.equal(cycle.participants, ["new", "skip"].includes(status) ? 1 : 2);
        assert.equal(cycle.activeMembers, 2);
        assert.ok(JSON.parse(cycle.participation)[status] >= 1);
      }
      assert.equal((await call("/cycles/1/participants", "GET", undefined, member)).data.length, 2);
    },
  );
  await t.test("IGDB autenticada, deduplicação e importação idempotente", async () => {
    await call("/catalog", "GET", undefined, "", 401);
    const found = (await call("/catalog/search?q=Jogo", "GET", undefined, member)).data[0];
    assert.equal(found.id, 1970);
    assert.deepEqual(found.platforms, ["SNES"]);
    const payload = { externalId: found.id };
    const first = (await call("/catalog/import", "POST", payload, member)).data;
    const again = (await call("/catalog/import", "POST", payload, admin)).data;
    assert.equal(first.id, again.id);
    assert.equal(tokenRequests, 1);
    assert.equal((await call("/games/" + first.id, "GET", undefined, member)).data.title, found.title);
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
    const expired = await requestReset();
    const identifier = createHash("sha256").update("reset-password:" + expired).digest("base64url");
    assert.ok(await db.prepare("SELECT 1 FROM verification WHERE identifier=?").bind(identifier).first());
    await db.prepare("UPDATE verification SET expiresAt=0 WHERE identifier=?").bind(identifier).run();
    await call("/auth/reset-password", "POST", { token: expired, newPassword: password }, "", 400);
    const token = await requestReset();
    await call("/auth/reset-password", "POST", { token, newPassword: password });
    await call("/auth/reset-password", "POST", { token, newPassword: password }, "", 400);
    await call("/me", "GET", undefined, admin, 401);
    admin = (await call("/auth/sign-in/email", "POST", { email, password })).cookie;
  });
  await t.test(
    "encontros, perfil, revogação e exclusão em cascata",
    async () => {
      const starts = Math.floor(Date.now() / 1000) + 3600;
      await call(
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
      await call("/meetings/1/attendance", "PUT", { status: "maybe" }, member);
      await call("/slots/1/availability", "PUT", undefined, member);
      await call("/meetings/1/contributions", "POST", { item: "Suco" }, member);
      const event = (await call("/meetings/1", "GET", undefined, admin)).data;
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
      assert.equal(page.items.length, 20);
      assert.equal(page.items[0].id, post);
      const next = (
        await call("/posts?cursor=" + page.next, "GET", undefined, member)
      ).data;
      assert.equal(next.items.length, 2);
      assert.equal(
        new Set([...page.items, ...next.items].map((p) => p.id)).size,
        22,
      );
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
        { email: "membro@example.test", name: "Teste", password, invite },
        "",
        403,
      );
      await call("/auth/sign-out", "POST", {}, admin);
      await call("/posts", "GET", undefined, admin, 401);
    },
  );
});
