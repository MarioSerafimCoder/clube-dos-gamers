import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { alerts, collect, summarize } from "../scripts/team-telemetry.mjs";

function fluxo(id, { raiz = "G01", inicio = 0, fim = 30, respostas = [100] } = {}) {
  const meta = { id };
  if (id === "guardian") {
    meta.parent_thread_id = "pai";
    meta.source = { subagent: { other: "guardian" } };
  } else if (id !== "pai") {
    const origem = { parent_thread_id: "pai", agent_role: "qa-seguranca" };
    Object.assign(meta, origem, { source: { subagent: { thread_spawn: origem } } });
  }
  const turno = { turn_id: id === "pai" ? raiz : `${id}-turno`, root_turn_id: raiz };
  const marco = (type, segundos) => ({
    type: "event_msg", timestamp: new Date(Date.UTC(2026, 0, 1, 0, 0, segundos)).toISOString(),
    payload: { type, ...turno },
  });
  const eventos = [{ type: "session_meta", payload: meta }, marco("task_started", inicio)];
  let acumulado = 0;
  for (const [indice, total] of respostas.entries()) {
    acumulado += total;
    eventos.push({
      type: "token_usage_record",
      payload: {
        ...turno, thread_id: id, response_id: `${id}-${raiz}-${indice}`,
        usage: { input_tokens: total - 10, cached_input_tokens: 5, output_tokens: 10, total_tokens: total },
        turn_token_usage: { total_tokens: acumulado },
      },
    });
  }
  if (fim !== null) eventos.push(marco("task_complete", fim));
  return eventos;
}

test("avisos usam pico mesmo após redução e isolam consultas por instância e turno", () => {
  const pai = fluxo("pai", { respostas: [1010, 13010, 110], fim: null });
  const child = fluxo("filho", { respostas: [2010, 2050] });
  const read = { type: "response_item", payload: { type: "function_call", name: "exec_command",
    arguments: JSON.stringify({ cmd: "Get-Content arquivo-sintetico" }) } };
  const batch = { type: "response_item", payload: { type: "custom_tool_call", name: "exec",
    input: "text(await tools.exec_command({cmd:'Get-Content arquivo-sintetico; git status -sb'}))" } };
  pai.push(read, batch, { ...read, payload: { ...read.payload, root_turn_id: "outro" } });
  child.splice(2, 0, read);
  const data = summarize([pai, child], "G01");
  assert.equal(data.participantes[0].contexto.consultas, 3);
  assert.equal(data.participantes[0].contexto.repetidas, 1);
  assert.deepEqual(data.participantes[0].repeticoes, [{ primeira: 1, atual: 2 }]);
  assert.equal(data.participantes[1].contexto.repetidas, 0);
  assert.equal(data.cobertura, "parcial");
  assert.match(alerts(data).join(" "), /pico \+12000.*1\/3/);
  assert.doesNotMatch(JSON.stringify(data), /arquivo-sintetico|Get-Content/);
});

test("consulta após conclusão e comando de escrita ficam fora dos avisos", () => {
  const stream = fluxo("pai");
  const command = cmd => ({ type: "response_item", payload: {
    type: "function_call", name: "exec_command", arguments: JSON.stringify({ cmd }) } });
  stream.splice(2, 0, command("Set-Content exemplo"), command("Get-Content arquivo > saida"));
  stream.push(command("git status -sb"));
  const data = summarize([stream], "G01");
  assert.equal(data.participantes[0].contexto.consultas, undefined);
  assert.deepEqual(alerts(data), []);
});

test("telemetria soma as respostas da equipe e mede o tempo transcorrido sem sobreposição", () => {
  const filho = fluxo("filho", { inicio: 5, fim: 20, respostas: [40] });
  const resumo = summarize([fluxo("pai"), filho], "G01");
  assert.equal(resumo.tokens, 140);
  assert.equal(resumo.cobertura, "total");
  assert.equal(resumo.segundos, 30);
  assert.equal(resumo.janela.fim - resumo.janela.inicio, 30000);
  assert.equal(resumo.participantes.length, 2);
  for (const [agente, tokens, segundos] of [["tech-lead", 100, 30], ["qa-seguranca", 40, 15]]) {
    const pessoa = resumo.participantes.find(item => item.agente === agente);
    assert.ok(pessoa, agente);
    assert.equal(pessoa.tokens, tokens);
    assert.equal(pessoa.segundos, segundos);
    assert.equal(pessoa.cobertura, "total");
  }
});

test("marcador herdado do turno raiz não cria turno fantasma no filho", () => {
  const root = fluxo("pai", { fim: 40 });
  root.splice(2, 0, { type: "response_item", payload: {
    type: "function_call", namespace: "collaboration", name: "spawn_agent" } });
  const child = fluxo("filho", { inicio: 5, fim: 20 });
  child.splice(1, 0, { type: "event_msg", timestamp: "2026-01-01T00:00:04.000Z",
    payload: { type: "task_started", turn_id: "G01", root_turn_id: "G01" } });
  const result = summarize([root, child], "G01");
  assert.equal(result.cobertura, "total");
  assert.deepEqual(result.avisos, []);
  assert.equal(result.participantes[1].segundos, 15);
  assert.equal(result.participantes[1].tokens, 100);
});

test("telemetria ignora guardian mesmo quando vinculado ao turno atual", () => {
  const resumo = summarize([fluxo("pai"), fluxo("guardian", { respostas: [900] })], "G01");
  assert.equal(resumo.tokens, 100);
  assert.equal(resumo.participantes.length, 1);
  assert.equal(resumo.cobertura, "total");
});

test("telemetria isola o turno solicitado de outros turnos do pai e dos filhos", () => {
  const pai = fluxo("pai", { raiz: "G00", fim: 60, respostas: [700] });
  pai.push(...fluxo("pai", { inicio: 65, fim: 90 }).slice(1));
  const anterior = fluxo("filho", { raiz: "G00", respostas: [800] });
  const resumo = summarize([pai, anterior], "G01");
  assert.equal(resumo.tokens, 100);
  assert.equal(resumo.segundos, 25);
  assert.equal(resumo.participantes.length, 1);
});

test("telemetria usa o consumo de cada resposta sem adicionar cache ou acumulados", () => {
  const resumo = summarize([fluxo("pai", { respostas: [60, 70, 80] })], "G01");
  assert.equal(resumo.tokens, 210);
  assert.equal(resumo.cobertura, "total");
});

test("telemetria preserva a medição parcial de um turno ainda aberto", () => {
  const resumo = summarize([fluxo("pai", { fim: null })], "G01");
  assert.equal(resumo.tokens, 100);
  assert.equal(resumo.cobertura, "parcial");
  assert.equal(resumo.janela, null);
});

test("telemetria contabiliza cada ID de resposta uma vez, inclusive entre fluxos", () => {
  const pai = fluxo("pai");
  const filho = fluxo("filho", { respostas: [100, 40] });
  const resposta = pai.find(item => item.type === "token_usage_record");
  pai.splice(-1, 0, structuredClone(resposta));
  filho.find(item => item.type === "token_usage_record").payload.response_id = resposta.payload.response_id;
  assert.equal(summarize([pai], "G01").tokens, 100);
  assert.equal(summarize([pai, filho], "G01").tokens, 140);
});

test("telemetria sem medições mantém valores desconhecidos em vez de atribuir zero", () => {
  const resumo = summarize([[{ type: "session_meta", payload: { id: "pai" } }]], "G01");
  assert.equal(resumo.tokens, null);
  assert.equal(resumo.segundos, null);
  assert.equal(resumo.cobertura, "desconhecida");
});

test("contexto distingue entrada, cache, saída e pico da sessão principal sem incluir filhos", () => {
  const pai = fluxo("pai", { respostas: [60, 100, 70] });
  const child = fluxo("filho", { respostas: [200] });
  const metrics = () => summarize([pai, child], "G01").participantes[0].contexto;
  assert.deepEqual(metrics(), {
    respostas: 3, entrada: 200, cache: 15, saida: 30, inicial: 50, final: 60, pico: 90,
  });
  delete pai[2].payload.usage.cached_input_tokens;
  assert.equal(metrics().cache, null);
  assert.equal(metrics().entrada, 200);
});

test("filho faltante e acumulado inconsistente desabilitam comparações", () => {
  const pai = fluxo("pai");
  pai.splice(2, 0, { type: "response_item", payload: {
    type: "function_call", namespace: "collaboration", name: "spawn_agent",
  } });
  assert.equal(summarize([pai], "G01").cobertura, "parcial");
  const filho = fluxo("filho");
  filho[2].payload.turn_token_usage.total_tokens++;
  assert.equal(summarize([pai, filho], "G01").cobertura, "parcial");
});

test("leitura local limita dados ao projeto, aceita filho arquivado e omite textos", t => {
  const home = mkdtempSync(join(tmpdir(), "clube-metricas-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const cwd = join(home, "clube");
  const thread = "10000000-0000-4000-8000-000000000000";
  const child = "20000000-0000-4000-8000-000000000000";
  for (const [dir, id] of [["sessions", "pai"], ["archived_sessions", "filho"]]) {
    mkdirSync(join(home, dir));
    const events = fluxo(id);
    events[0].payload.cwd = cwd;
    events[0].payload.base_instructions = { text: "NAO-EXPORTAR" };
    const content = events.map(e => JSON.stringify(e).replaceAll('"pai"', '"' + thread + '"')
      .replaceAll('"filho"', '"' + child + '"')).join("\n");
    writeFileSync(join(home, dir, "rollout.jsonl"), content);
  }
  const metrics = collect({}, { cwd, home, thread });
  assert.equal(metrics.tokens, 200);
  assert.doesNotMatch(JSON.stringify(metrics), /NAO-EXPORTAR/);
  assert.throws(() => collect({}, { cwd: home, home, thread }));
  assert.equal(collect({ turno: "inexistente" }, { cwd, home, thread }), null);
});
