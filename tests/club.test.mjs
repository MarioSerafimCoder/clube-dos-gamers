import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { randomBytes, createHash } from "node:crypto";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
const origin = "http://club.test";
test("Fluxos privados do Clube dos Gamers em workerd e D1", async (t) => {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: "dist-worker/index.js",
      compatibilityDate: "2026-11-01",
      compatibilityFlags: ["nodejs_compat"],
      d1Databases: ["DB"],
      bindings: {
        ORIGIN: origin,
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
    const statements = sql.trim().split(/;\r?\n(?=(?:CREATE|INSERT|ALTER) )/);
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
      await db.prepare("UPDATE polls SET closes=unixepoch()-1").run();
      await call("/polls/1/vote", "PUT", { nomination: 1 }, member, 404);
      await call("/polls/1/winner", "PUT", { game: gid }, admin, 404);
      await call("/polls/1/winner", "PUT", { game: other }, admin);
    },
  );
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
