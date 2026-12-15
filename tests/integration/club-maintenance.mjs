import assert from "node:assert/strict";

export async function testClubMaintenance(t, { call, db, admin, member, memberId }) {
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

  await t.test("Calendário preserva aniversários quando o mês ultrapassa os outros limites", async () => {
    await db.batch([
      db.prepare("UPDATE members SET profile=json_set(profile,'$.birthday','1998-02-25') WHERE id=?").bind(memberId),
      db.prepare("INSERT INTO calendar_birthdays(member,enabled) VALUES(?,1) ON CONFLICT(member) DO UPDATE SET enabled=1").bind(memberId),
      db.prepare(`WITH RECURSIVE numbers(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM numbers WHERE n<101)
        INSERT INTO games(id,title,platform,genre,year,details)
        SELECT 800000+n,'Lançamento '||n,'SNES','RPG',1995,'{"release":"1995-02-02"}' FROM numbers`),
      db.prepare("INSERT INTO game_sources(provider,external_id,game) SELECT 'igdb',id,id FROM games WHERE id BETWEEN 800001 AND 800101"),
      db.prepare(`WITH RECURSIVE numbers(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM numbers WHERE n<141)
        INSERT INTO calendar_events(title,starts,ends,owner)
        SELECT 'Evento '||n,unixepoch('2024-02-01T04:00:00Z')+n,unixepoch('2024-02-01T05:00:00Z')+n,? FROM numbers`).bind(memberId),
    ]);
    const { items, truncated } = (await call("/calendar?year=2024&month=2", "GET", undefined, member)).data;
    assert.deepEqual(truncated, { timed: true, birthdays: false, releases: true });
    assert.equal(items.filter(item => item.kind === "release").length, 100);
    assert.equal(items.filter(item => item.kind === "special").length, 140);
    assert.ok(items.some(item => item.id === "birthday-" + memberId + "-2024" && item.allDay === "2024-02-25"));
  });
}
