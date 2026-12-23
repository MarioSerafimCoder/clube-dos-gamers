import { test, expect, type APIRequestContext } from "@playwright/test";

const https = process.env.CLUB_TEST_HTTPS === "1";
const origin = `${https ? "https" : "http"}://${process.env.CLUB_TEST_HOST ?? "127.0.0.1"}:${process.env.CLUB_TEST_PORT ?? "8788"}`;
const password = "senha-local-e2e-123456!";

async function call(
  context: APIRequestContext,
  path: string,
  method = "GET",
  data?: unknown,
  status?: number,
) {
  const response = await context.fetch("/api" + path, { method, data, headers: { Origin: origin } });
  if (status) expect(response.status()).toBe(status);
  else expect(response.ok(), `${method} ${path}`).toBeTruthy();
  return response.json();
}

test("reagendamento e cancelamento chegam à segunda tela e ao comunicado oficial", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const admin = await browser.newContext({baseURL: origin, ignoreHTTPSErrors: https});
  try {
    await call(admin.request, "/register", "POST", {email:"meeting-regression@example.test",name:"Admin de ensaio",password});
    await call(page.request, "/register", "POST", {email:"meeting-participant@example.test",name:"Integrante de ensaio",password});
    const input = { title:"Encontro de regressão", starts:Math.floor(Date.now()/1000)+600, location:"Sede inicial", address:"Rua inicial", description:"Ensaio" };
    const {id} = await call(admin.request,"/meetings","POST",input,201);
    const path = "/meetings/"+id;
    const posts = async () => (await call(page.request,"/posts?meeting="+id)).items.filter((post: {activityKind?:string})=>post.activityKind==="meeting.confirmed");
    const original = (await posts())[0];
    expect(original.body).toContain("foi confirmado");
    await page.goto("/#/encontro/"+id);
    await expect(page.getByText("Sede inicial",{exact:true})).toBeVisible();
    await call(admin.request,path,"PATCH",{...input,starts:input.starts+120,location:"Sede nova"});
    await expect(page.getByText("Sede nova",{exact:true})).toBeVisible({timeout:27_000});
    await expect(page.getByText("Sede inicial",{exact:true})).toHaveCount(0);
    await call(admin.request,"/admin"+path+"/phase","PUT",{phase:"postponed",reason:"Ensaio"});
    await expect(page.getByText("Adiado",{exact:true})).toBeVisible({timeout:27_000});
    let announcements = await posts();
    expect(announcements).toHaveLength(1);
    expect(announcements[0]).toMatchObject({id:original.id});
    expect(announcements[0].body).toContain("foi adiado");
    await call(admin.request,"/admin"+path+"/phase","PUT",{phase:"cancelled",reason:"Ensaio"});
    announcements = await posts();
    expect(announcements).toHaveLength(1);
    expect(announcements[0].body).toContain("foi cancelado");
  } finally {
    await admin.close();
  }
});

test("central mensal mantém indicações, disponibilidade e administração em seus fluxos", async ({ page, browser }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await call(page.request, "/register", "POST", {
    email: "monthly@example.test", name: "Admin Mensal", password,
  });
  const memberContext = await browser.newContext({ baseURL: origin, viewport: { width: 320, height: 844 } });
  try {
    await call(memberContext.request, "/register", "POST", { email: "member-monthly@example.test", name: "Integrante Mensal", password });
    const member = await call(memberContext.request, "/me");
    await call(memberContext.request, "/polls/monthly", "GET", undefined, 200);

    const games: { id: number; title: string }[] = [];
    for (const title of ["Aventura mensal A", "Aventura mensal B", "Aventura mensal C", "Aventura mensal D", "Aventura mensal E"]) {
      const game = await call(page.request, "/games", "POST", {
        title, platform: "Super Nintendo", genre: "RPG", year: 1995,
        details: { developer: "Clube", synopsis: title, legal: "", trivia: "" },
      });
      games.push({ id: game.id, title });
    }
    const poll = await call(page.request, "/polls/monthly");
    await call(memberContext.request, `/polls/${poll.id}/nominations`, "POST", { game: games[0].id });
    const requests: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (request.method() === "GET" && path.startsWith("/api/polls")) requests.push(path);
    });
    await page.goto("/#/jogo/" + games[0].id);
    await expect(page.getByText("Este jogo já foi indicado por outro membro e está participando do próximo sorteio.")).toBeVisible();
    expect(requests).toEqual(["/api/polls/monthly"]);
    await expect(page.getByText("0/3 minhas indicações")).toBeVisible();
    await page.goto("/#/clube");
    const next = page.getByRole("region", { name: "Escolha do mês" });
    await expect(next.getByText(/Minhas indicações 0\/3/)).toBeVisible();
    await next.getByRole("button", { name: "Indicar um jogo" }).click();
    const nomination = page.getByRole("dialog", { name: "Indicar um jogo" });
    await expect(nomination).toBeVisible();
    await page.screenshot({path:testInfo.outputPath("06-indicacoes.png")});
    await nomination.getByLabel("Jogo do catálogo").selectOption(String(games[1].id));
    await nomination.getByRole("button", { name: "Indicar para o próximo mês" }).click();
    await expect(nomination).toHaveCount(0);
    await expect(next.getByText(/Minhas indicações 1\/3/)).toBeVisible();
    for (const game of games.slice(2, 4)) {
      await call(page.request, `/polls/${poll.id}/nominations`, "POST", { game: game.id });
    }
    await page.reload();
    await next.getByRole("button", { name: "Gerenciar minhas 3 indicações" }).click();
    const manage = page.getByRole("dialog", {name: "Gerenciar minhas 3 indicações"});
    for (const game of games.slice(1, 4)) await expect(manage.getByRole("listitem").filter({hasText: game.title})).toBeVisible();
    await manage.getByLabel("Jogo do catálogo").selectOption(String(games[4].id));
    await manage.getByRole("button", {name: "Substituir uma indicação"}).click();
    await expect(page.getByRole("dialog", {name: "Substituir indicação"}).getByRole("button", {name: games[3].title})).toBeVisible();
    await page.goto("/#/jogo/" + games[4].id);
    await page.reload();
    await expect(page.getByText("3/3 minhas indicações")).toBeVisible();
    await page.getByRole("button", { name: "Substituir uma indicação" }).click();
    const replacement = page.getByRole("dialog", { name: "Substituir indicação" });
    await replacement.getByRole("button", { name: games[3].title }).click();
    await expect(page.getByRole("button", { name: "Remover minha indicação" })).toBeVisible();
    await expect(page.getByText("3/3 minhas indicações")).toBeVisible();
    await page.getByRole("button", { name: "Remover minha indicação" }).click();
    await expect(page.getByText("2/3 minhas indicações")).toBeVisible();
    await page.screenshot({path:testInfo.outputPath("22-jogo-elegivel.png")});

    await page.goto("/#/encontros");
    await page.getByRole("button", { name: "Propor datas" }).click();
    const planner = page.getByRole("dialog", { name: "Propor datas" });
    const local = new Date(Date.now() + 3600_000).toISOString().slice(0, 16);
    const month = local.slice(0, 7);
    await planner.getByLabel("Mês planejado").fill(month);
    await planner.getByRole("button", { name: "Adicionar opção" }).click();
    await planner.getByRole("button", { name: "Remover opção 2" }).click();
    await planner.getByLabel("Opção 1").fill(local);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    expect(await planner.evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth)).toBeTruthy();
    await planner.getByRole("button", { name: "Abrir enquete de disponibilidade" }).click();
    await expect(page).toHaveURL(/#\/encontro\/\d+/);

    const meetingURL = page.url();
    const memberPage = await memberContext.newPage();
    await memberPage.goto(meetingURL);
    await expect(memberPage.getByRole("heading", { name: "Encontro do clube" })).toBeVisible();
    await expect(memberPage.getByRole("button", { name: "Confirmar encontro" })).toHaveCount(0);
    await memberPage.getByRole("button", { name: "Registrar disponibilidade" }).click();
    const available = memberPage.getByRole("dialog", { name: "Sua disponibilidade" }).locator(".availability");
    await available.click();
    await expect(available).toHaveAttribute("aria-pressed", "true");
    await expect(available).toContainText("1 disponíveis");

    const summary = await call(memberContext.request, "/club/month");
    // An already confirmed future meeting takes priority over this planning poll.
    if (meetingURL.endsWith("/" + summary.meeting?.id)) {
      expect(summary.meeting.myAvailability).toBe(1);
      await memberPage.goto("/#/clube");
      await memberPage.getByRole("link", {name: "Ver minha resposta"}).click();
      await expect(memberPage.getByRole("dialog", {name: "Sua disponibilidade"})).toBeVisible();
    }
    await page.reload();
    await page.getByRole("button", { name: "Confirmar encontro" }).click();
    const confirm = page.getByRole("dialog", { name: "Confirmar encontro" });
    await expect(confirm.getByRole("option").last()).toContainText("1 disponíveis");
    await confirm.getByLabel("Data e horário").selectOption({ index: 1 });
    await confirm.getByLabel("Local", { exact: true }).fill("Sede dos testes");
    await confirm.getByLabel("Endereço").fill("Rua de teste");
    await confirm.getByRole("button", { name: "Confirmar encontro", exact: true }).click();
    await expect(page.getByText("Sede dos testes", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Vou", exact: true })).toBeVisible();

    const upcoming = await call(page.request, "/meetings", "POST", {
      title: "Presença e ausências", starts: Math.floor(Date.now() / 1000),
      location: "Sede", address: "Rua de teste", description: "",
    });
    await page.goto("/#/encontro/" + upcoming.id);
    await page.getByRole("button", { name: "Iniciar encontro" }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel("Motivo").fill("Encontro iniciado");
    await dialog.getByRole("button", { name: "Confirmar", exact: true }).click();
    await page.getByLabel("Integrante presente").selectOption(member.id);
    await page.getByRole("button", { name: "Validar presença" }).click();
    await expect(page.getByText("Presença validada · Ouvinte")).toBeVisible();
    await page.getByRole("button", { name: "Encerrar encontro" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Motivo").fill("Encontro encerrado");
    await dialog.getByRole("button", { name: "Confirmar", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Presenças e ausências" })).toBeVisible();
    await expect(page.getByText(/Presença validada · 0 ausências acumuladas/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();

    await memberPage.goto("/#/encontro/" + upcoming.id);
    await expect(memberPage.getByRole("heading", { name: "Presença e ausências" })).toBeVisible();
    await expect(memberPage.getByRole("heading", { name: "Presenças e ausências" })).toHaveCount(0);

    const pending = await browser.newPage({ baseURL: origin, viewport: { width: 320, height: 844 } });
    try {
      const registration = await call(pending.request, "/register", "POST", {
        email: "convidado-v4@example.invalid", name: "Convidado V4", password,
      });
      await pending.goto("/#/clube");
      await expect(pending.getByRole("heading", { name: "Solicitação enviada" })).toBeVisible();
      await expect(pending.getByRole("button", { name: "Sair", exact: true })).toBeVisible();
      expect(await pending.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
      await pending.screenshot({path:testInfo.outputPath("07-admissao.png")});
      await page.goto("/#/admin");
      await page.getByRole("button", {name:"Membros",exact:true}).click();
      await expect(page.locator(".member-admin").getByText("Convidado V4", {exact:true})).toBeVisible();
      await page.screenshot({path:testInfo.outputPath("19-membros.png")});
      await call(page.request, "/admin/members/" + registration.user.id, "PUT", { status: "active" });
      await pending.getByRole("button", { name: "Verificar acesso" }).click();
      await expect(pending.getByRole("heading", { name: "Solicitação enviada" })).toHaveCount(0);
    } finally {
      await pending.close();
    }
  } finally {
    await memberContext.close();
  }
});

test("QR, Player Lobby e veredito em dois dispositivos", async ({page,browser}, testInfo)=>{
  // The expanded flow includes deliberate reload, 12/20 s synchronization and visual captures.
  test.setTimeout(210_000);
  const width = Number(process.env.CLUB_TEST_WIDTH ?? 320);
  await page.setViewportSize({width,height:844});
  await call(page.request,"/register","POST",{email:"verdict@example.test",name:"Admin Final",password});
  const playerContext=await browser.newContext({baseURL:origin,ignoreHTTPSErrors:https,viewport:{width,height:844}});
  const player=await playerContext.newPage();
  const listener=await browser.newPage({baseURL:origin,ignoreHTTPSErrors:https,viewport:{width:360,height:844}});
  try {
    await call(player.request,"/register","POST",{email:"score@example.test",name:"Jogador Final",password});
    await call(listener.request,"/register","POST",{email:"listener-score@example.test",name:"Ouvinte Final",password});
    const {id}=await call(player.request,"/me");
    const {id:adminId}=await call(page.request,"/me");
    const {id:listenerId}=await call(listener.request,"/me");
    const game=await call(page.request,"/games","POST",{title:"Aventura do veredito",platform:"SNES",genre:"RPG",year:1995,details:{synopsis:"",developer:"Clube",trivia:"",legal:""}});
    const cycle=await call(page.request,"/cycles","POST",{game:game.id,month:"2019-04"});
    await call(page.request,"/cycles/"+cycle.id+"/progress","PUT",{status:"playing"});
    await call(player.request,"/cycles/"+cycle.id+"/progress","PUT",{status:"playing"});
    const meeting=await call(page.request,"/meetings","POST",{title:"Rodada presencial",cycle:cycle.id,starts:Math.floor(Date.now()/1000),location:"Sede",address:"Rua do clube",description:""});
    const path="/meetings/"+meeting.id;
    await player.goto("/#/perfil/"+id);
    await player.getByText("Apresentar QR da carteirinha").click();
    const svg=await player.locator("dialog svg, [role=dialog] svg").filter({has:player.locator("title",{hasText:"QR de presença"})}).first().evaluate(node=>new XMLSerializer().serializeToString(node));
    await player.screenshot({path:testInfo.outputPath("08-credencial.png")});
    for (const participant of [page,player,listener])
      await participant.emulateMedia({colorScheme:"dark",reducedMotion:"reduce"});
    await page.goto("/#/encontro/"+meeting.id);
    await player.goto("/#/encontro/"+meeting.id);
    let reloads = 0;
    player.on("domcontentloaded", () => reloads++);
    let fullReads = 0;
    let revisionReads = 0;
    player.on("request", request => {
      if (request.method() !== "GET") return;
      const pathname = new URL(request.url()).pathname;
      if (pathname === "/api" + path || pathname === "/api" + path + "/lobby") fullReads++;
      if (pathname === "/api" + path + "/sync") revisionReads++;
    });
    await expect(player.getByText("Confirmado",{exact:true})).toBeVisible();
    await player.locator(".meeting-table").screenshot({path:testInfo.outputPath("01-mesa-vazia.png")});
    await page.getByRole("button",{name:"Iniciar encontro"}).click();
    await page.getByLabel("Motivo").fill("Abertura");
    await page.getByRole("button",{name:"Confirmar",exact:true}).click();
    await expect(player.getByText(/Apresente sua carteirinha/)).toBeVisible({timeout:26_000});
    await expect(page.getByRole("button",{name:"Ler QR da carteirinha"})).toBeVisible();
    await page.getByRole("heading",{name:"Administração do encontro"}).scrollIntoViewIfNeeded();
    await page.screenshot({path:testInfo.outputPath("09-checkin.png")});
    const camera = await page.evaluate(async source=>{
      if (!navigator.mediaDevices || !HTMLCanvasElement.prototype.captureStream) return false;
      const img=new Image();
      img.src="data:image/svg+xml,"+encodeURIComponent(source);
      await img.decode();
      const canvas=document.createElement("canvas");
      canvas.width=canvas.height=480;
      const ctx=canvas.getContext("2d")!;
      Object.defineProperty(navigator.mediaDevices,"getUserMedia",{value:async()=>{
        const stream=canvas.captureStream(5);
        const timer=setInterval(()=>stream.active ? ctx.drawImage(img,0,0,480,480) : clearInterval(timer),120);
        return stream;
      }});
      return true;
    },svg);
    await page.getByText("Ler QR da carteirinha").click();
    if(camera) {
      await page.getByText("Validar presença de Jogador Final").click();
      await page.getByRole("button",{name:"Concluir recepção / validar manualmente"}).click();
    } else {
      const dialog=page.getByRole("dialog");
      await expect(dialog.getByText(/Câmera indisponível/)).toBeVisible();
      await dialog.getByRole("button",{name:/Fechar/}).first().click();
      await page.getByLabel("Integrante presente").selectOption(id);
      await page.getByRole("button",{name:"Validar presença",exact:true}).click();
    }
    await expect(page.getByText("Jogadores · 1")).toBeVisible();
    await page.locator(".meeting-table").screenshot({path:testInfo.outputPath("02-mesa-parcial.png")});
    await expect(player.getByText("Aguardando veredito", {exact:true})).toBeVisible({timeout:26_000});
    await player.locator(".player-lobby").scrollIntoViewIfNeeded();
    await player.screenshot({path:testInfo.outputPath("10-lobby-chegada.png")});
    await page.getByLabel("Integrante presente").selectOption(adminId);
    await page.getByRole("button",{name:"Validar presença",exact:true}).click();
    await expect(page.getByText("Jogadores · 2")).toBeVisible();
    await page.locator(".meeting-table").screenshot({path:testInfo.outputPath("03-mesa-completa.png")});
    const movePlayer = page.getByRole("button", {name:"Subir Jogador Final"});
    if (await movePlayer.isVisible()) await movePlayer.click();
    await page.locator(".player-lobby").scrollIntoViewIfNeeded();
    await page.screenshot({path:testInfo.outputPath("23-iniciar-veredito.png")});
    await page.getByText("Iniciar Final Score").click();
    await expect(page.getByText("Veredito em andamento")).toBeVisible();
    const lobbyStart = Date.now();
    const startTurn=player.getByRole("button",{name:"Iniciar turno"});
    await expect(startTurn).toBeVisible({timeout:26000});
    await expect(page.getByRole("button",{name:"Iniciar turno"})).toHaveCount(0);
    await player.locator(".player-lobby").screenshot({path:testInfo.outputPath("04-aguardando-turno.png")});
    await startTurn.click();
    await expect(page.getByRole("slider")).toHaveCount(0);
    const fields=player.getByRole("slider");
    await expect(fields.first()).toBeVisible({timeout:26_000});
    const lobbyMs = Date.now() - lobbyStart;
    await fields.first().scrollIntoViewIfNeeded();
    await player.screenshot({path:testInfo.outputPath("v4-turno.png"), animations:"disabled"});
    await fields.first().press("Home");
    await player.getByLabel("Comentário do turno (opcional)").fill("Uma aventura memorável.");
    await player.reload();
    await expect(player.getByRole("slider").first()).toHaveAttribute("aria-valuetext", "0 de 10");
    await expect(player.getByLabel("Comentário do turno (opcional)")).toHaveValue("Uma aventura memorável.");
    reloads = 0;
    await player.getByText("Salvar rascunho").click();
    await expect(player.getByText("Registro confirmado")).toBeVisible();
    const reopened = await player.context().newPage();
    await reopened.goto("/#/encontro/"+meeting.id);
    await expect(reopened.getByRole("slider").first()).toHaveAttribute("aria-valuetext", "0 de 10");
    await fields.nth(1).press("End");
    await reopened.getByRole("slider").nth(2).press("End");
    await reopened.getByText("Salvar rascunho").click();
    await expect(player.getByRole("alert").filter({hasText:/alteradas em outro dispositivo/})).toBeVisible({timeout:20000});
    await player.getByRole("button",{name:"Manter edição deste dispositivo"}).click();
    await reopened.close();
    for(let i=1;i<5;i++) await fields.nth(i).press("End");
    await player.getByText("Concluir avaliação").click();
    await expect(player.getByText("Atualizar notas")).toBeVisible();
    await player.screenshot({path:testInfo.outputPath("14-aguardando.png")});
    const nextTurn = page.getByRole("button", { name:"Próximo turno · Admin Final" });
    await expect(nextTurn).toBeVisible({timeout:20000});
    await nextTurn.scrollIntoViewIfNeeded();
    await page.screenshot({path:testInfo.outputPath("12-conduzir-lobby.png")});
    await nextTurn.click();
    await expect(page.getByText("É a sua vez")).toBeVisible();
    await page.getByRole("button",{name:"Iniciar turno"}).click();
    await expect(page.getByRole("slider").first()).toBeVisible();
    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button",{name:"Renunciar à avaliação"}).click();
    await expect(page.getByText("Revelar resultado")).toBeVisible({timeout:20000});
    await player.context().setOffline(true);
    const revealStart = Date.now();
    await page.getByText("Revelar resultado").click();
    await expect(page.locator(".score-number")).toHaveText("8,0/10");
    await page.locator(".score-reveal").screenshot({path:testInfo.outputPath("15-revelacao.png")});
    await player.context().setOffline(false);
    await expect(player.locator(".score-number")).toHaveText("8,0/10",{timeout:25_000});
    console.log("PERF_V4_LOBBY",JSON.stringify({lobbyMs,revealMs:Date.now()-revealStart,width,revisionReads,fullReads}));
    expect(revisionReads).toBeGreaterThan(0);
    expect(reloads).toBe(0);
    await expect(page.getByRole("button",{name:"Validar presença",exact:true})).toBeVisible();
    await listener.goto("/#/encontro/"+meeting.id);
    await expect(listener.getByText(/Apresente sua carteirinha/)).toBeVisible();
    await page.getByLabel("Integrante presente").selectOption(listenerId);
    await page.getByRole("button",{name:"Validar presença",exact:true}).click();
    await expect(listener.locator(".player-lobby")).toContainText("Ouvinte Final",{timeout:26_000});
    await expect(listener.getByRole("slider")).toHaveCount(0);
    expect(await listener.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    const xpGuide = await call(listener.request,"/progression/xp");
    expect(xpGuide.history).toEqual(expect.arrayContaining([expect.objectContaining({title:"Presença validada",xp:150})]));
    await listener.locator(".player-lobby").scrollIntoViewIfNeeded();
    await listener.screenshot({path:testInfo.outputPath("11-lobby-ouvinte.png")});
    await page.getByRole("button",{name:"Encerrar encontro"}).click();
    await expect(page.getByRole("dialog").locator(".meeting-counters")).toBeVisible();
    await page.getByRole("dialog").screenshot({path:testInfo.outputPath("16-resumo-encerramento.png")});
    await page.getByLabel("Motivo").fill("Etapa presencial concluída");
    await page.getByRole("button",{name:"Confirmar",exact:true}).click();
    await expect(player.locator(".player-lobby").getByText("Encontro encerrado")).toBeVisible({timeout:26_000});
    await player.locator(".player-lobby").scrollIntoViewIfNeeded();
    await player.screenshot({path:testInfo.outputPath("20-lobby-encerrado.png")});
    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button",{name:"Encerrar ciclo",exact:true}).click();
    await expect(page.getByRole("button",{name:"Encerrar ciclo",exact:true})).toHaveCount(0);
    const cycleClosed = player.waitForResponse(async response => response.ok() &&
      new URL(response.url()).pathname === "/api" + path + "/sync" &&
      (await response.json()).cyclePhase === "closed");
    await player.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await cycleClosed;
    expect(reloads).toBe(0);
    expect(await player.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    await player.goto("/#/perfil/"+id+"/historico");
    await expect(player.getByRole("heading",{name:"Jogos e encontros"})).toBeVisible();
    await expect(player.getByText("Avaliação individual",{exact:true})).toBeVisible();
    await expect(player.getByRole("link",{name:/Ver álbum do clube/})).toBeVisible();
    await player.screenshot({path:testInfo.outputPath("v4-trajetoria.png"), animations:"disabled"});
    await player.goto("/#/jogos/acervo");
    const hallEntry = player.locator(".hall-entry").filter({
      has:player.getByRole("heading",{name:"Aventura do veredito",exact:true}),
    });
    await expect(hallEntry).toBeVisible();
    await player.getByRole("heading",{name:"Hall dos Clássicos"}).scrollIntoViewIfNeeded();
    await player.screenshot({path:testInfo.outputPath("16-hall.png")});
    await hallEntry.getByRole("button",{name:"Ver veredito",exact:true}).click();
    await expect(player.locator(".score-number")).toHaveText("8,0/10");
    await player.locator(".score-reveal").scrollIntoViewIfNeeded();
    await player.screenshot({path:testInfo.outputPath("v4-veredito.png"), animations:"disabled"});
    await player.getByText("Consultar notas individuais", {exact:true}).click();
    await player.getByText("Jogador Final · 8,0/10",{exact:true}).click();
    await player.getByText("Jogador Final · 8,0/10",{exact:true}).scrollIntoViewIfNeeded();
    await player.screenshot({path:testInfo.outputPath("24-notas-individuais.png")});
  } finally {await Promise.all([playerContext.close(),listener.close()]);}
});
