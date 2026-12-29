import { expect, test, type Page } from "@playwright/test";
import { defaultAppearance } from "../../shared/appearance";
import { fixture } from "../fixtures/navigation";

test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, hasTouch: true });

const members = Array.from({ length: 20 }, (_, index) => ({
  id: `meeting-${index}`, name: `Integrante ${index + 1}`, avatar: null, profile: "{}",
}));

async function meetingFixture(page: Page, admin = false) {
  await fixture(page);
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  const state = { live: true, verified: false, revision: 1, started: false, qrReads: 0, turnWrites: 0 };
  const info = { id: 780, title: "Encontro fictício", starts: Math.floor(Date.now() / 1000) + 3600, location: "Sede fictícia", address: "Rua de teste", description: "", maps: null, cycle: 7 };
  await page.route("**/api/me", route => route.fulfill({ json: { ...members[0], role: admin ? "admin" : "member", status: "active", appearance: { ...defaultAppearance, consoleTheme: null, mode: "dark", reducedMotion: true } } }));
  await page.route("**/api/members", route => route.fulfill({ json: members }));
  await page.route("**/api/club/month", route => route.fulfill({ json: { cycle: null, poll: null, draw: null, meeting: { ...info, phase: state.live ? "in_progress" : "scheduled", intentions: 20, checkedIn: state.verified ? 20 : 19, myAttendance: "yes" } } }));
  await page.route("**/api/meetings/780", route => route.fulfill({ json: {
    ...info, phase: state.live ? "in_progress" : "scheduled", slots: [], scoreRevision: state.revision,
    attendance: members.map((person, index) => ({ member: person.id, status: "yes", verified: Number(state.live && (index !== 0 || state.verified)), mode: "player" })), contributions: [],
  } }));
  await page.route("**/api/meetings/780/lobby", route => {
    if (route.request().method() === "PUT") {
      expect(route.request().postDataJSON()).toEqual({ action: "start_turn", revision: state.revision });
      state.turnWrites++;
      state.started = true;
      state.revision++;
      return route.fulfill({ json: {} });
    }
    return route.fulfill({ json: {
      title: "Jogo fictício", month: "2026-12", revision: state.revision, turn: members[0].id, startedTurn: state.started ? members[0].id : null,
      turnBlocked: 0, phase: "in_progress", cyclePhase: "verdict", closed_at: null, result: null,
      people: members.filter((_, index) => index !== 0 || state.verified).map(person => ({ member: person.id, name: person.name, player: 1, state: "waiting", marks: null })),
    } });
  });
  await page.route("**/api/credential/qr", route => {
    state.qrReads++;
    return state.qrReads === 1
      ? route.fulfill({ status: 503, json: { error: "QR indisponível" } })
      : route.fulfill({ json: { qr: "00000000-0000-4000-8000-000000000001" } });
  });
  return state;
}

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!);
  expect(["localhost", "127.0.0.1", "[::1]"]).toContain(origin.hostname);
  await page.route("**/*", route => new URL(route.request().url()).origin === origin.origin ? route.continue() : route.abort());
});

test("Arcade Moderno · intenção, QR e início do turno antes de quatro mesas", async ({ page }, testInfo) => {
  const state = await meetingFixture(page);
  state.live = false;
  await page.goto("/#/clube");
  await expect(page.locator("html")).toHaveAttribute("data-console-theme", "modern");
  await expect(page.getByText("Encontro confirmado · Sua intenção: Vou")).toBeVisible();
  await expect(page.getByText("20 intenções de comparecer")).toBeVisible();
  state.live = true;
  await page.goto("/#/encontro/780");
  const lobby = page.locator(".player-lobby");
  const tables = lobby.locator(".pixel-table");
  const qr = lobby.getByRole("button", { name: "Apresentar QR da carteirinha" });
  await expect(lobby.getByText("Check-in pendente")).toBeVisible();
  await expect(tables).toHaveCount(4);
  await expect(qr).toBeInViewport({ ratio: 1 });
  expect((await qr.boundingBox())!.y).toBeLessThan((await tables.first().boundingBox())!.y);
  expect(state.qrReads).toBe(0);
  await page.screenshot({ path: testInfo.outputPath("encontro-check-in.png") });
  await qr.tap();
  const dialog = page.getByRole("dialog", { name: "Sua carteirinha" });
  await expect(dialog.getByRole("alert")).toContainText("QR indisponível");
  await dialog.getByRole("button", { name: "Tentar novamente" }).tap();
  await expect(dialog.getByRole("img", { name: "QR de presença" })).toBeVisible();
  await dialog.getByRole("button", { name: "Fechar" }).tap();
  await expect(dialog).toBeHidden();

  state.verified = true;
  await page.reload();
  const start = lobby.getByRole("button", { name: "Iniciar turno" });
  await expect(lobby.getByText("Presença validada · Jogador", { exact: true })).toBeVisible();
  await expect(lobby.getByText("É a sua vez")).toBeVisible();
  await expect(lobby.locator(".table-seat[data-present=true]")).toHaveCount(20);
  await expect(start).toBeInViewport({ ratio: 1 });
  expect((await start.boundingBox())!.y).toBeLessThan((await tables.first().boundingBox())!.y);
  expect((await start.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(qr).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("encontro-iniciar-turno.png") });
  await start.focus();
  await expect(start).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(lobby.getByRole("slider")).toHaveCount(5);
  await expect(start).toHaveCount(0);
  expect(state.turnWrites).toBe(1);
});

test("Arcade Moderno · recepção administrativa acessível antes das mesas", async ({ page }, testInfo) => {
  await meetingFixture(page, true);
  await page.goto("/#/encontro/780");
  const scan = page.getByRole("button", { name: "Ler QR da carteirinha" });
  await expect(page.locator(".pixel-table")).toHaveCount(4);
  await expect(scan).toBeInViewport({ ratio: 1 });
  expect((await scan.boundingBox())!.y).toBeLessThan((await page.locator(".pixel-table").first().boundingBox())!.y);
  await expect(page.getByRole("button", { name: "Apresentar QR da carteirinha" })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("encontro-recepcao.png") });
});
