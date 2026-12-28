import { closeSync, globSync, openSync, readFileSync, readSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";

const project = resolve(import.meta.dirname, "..");
const safeCount = n => Number.isSafeInteger(n) && n >= 0;
const total = values => values.reduce((a, b) => a + b, 0);
const meta = events => events[0]?.type === "session_meta" ? events[0].payload : {};
const started = event => event.type === "event_msg" && event.payload.type === "task_started";

// Only simple, recognizable reads. Never execute, print or persist the input or its digest.
function readKeys(p) {
  let cmd;
  if (p.type === "function_call" && p.name === "exec_command") {
    try {
      const args = JSON.parse(p.arguments);
      if (!args.workdir) cmd = args.cmd;
    } catch { return []; }
  } else if (p.type === "custom_tool_call" && p.name === "exec" && typeof p.input === "string") {
    cmd = p.input.match(/tools\.exec_command\(\{\s*cmd\s*:\s*(["'`])([^\r\n]*?)\1\s*\}\)/)?.[2];
  }
  if (typeof cmd !== "string") return [];
  return cmd.split(/;|\r?\n/).map(s => s.trim()).filter(s =>
    /^(?:Get-Content|Select-String|rg|git (?:status|diff|log|show))\s/i.test(s) &&
    !/[&<>`$]/.test(s) && s.split("|").slice(1).every(part => /^\s*Select-(?:Object|String)\b/i.test(part))
  ).map(s => createHash("sha256").update(s).digest("hex"));
}

export function signals(c) {
  if (!c) return [];
  const result = [];
  const growth = c.pico - c.inicial;
  if (growth >= Math.max(8000, c.inicial / 2)) result.push(`pico +${growth} tokens, revisar contexto`);
  if (c.repetidas) result.push(`${c.repetidas}/${c.consultas} leituras repetidas, conferir necessidade`);
  return result;
}

export function alerts(data) {
  return data.participantes.flatMap((p, i) => {
    const hints = signals(p.contexto);
    return hints.length ? [`${p.agente} #${i + 1} · ${hints.join(" · ")}`] : [];
  });
}

// Each usage is an increment. Both turn_token_usage and token_count are cumulative.
export function summarize(streams, rootTurn) {
  const seen = new Set();
  const participants = [];
  const warnings = new Set();
  const threadIds = new Set();
  let spawns = 0;
  let followups = 0;
  let childTurns = 0;
  let system = 0;
  let janela = null;
  for (const [index, events] of streams.entries()) {
    const m = meta(events);
    const parent = m.parent_thread_id ?? m.source?.subagent?.thread_spawn?.parent_thread_id;
    if (index && !threadIds.has(parent)) continue;
    if (!m.id || threadIds.has(m.id)) { warnings.add("sessao-duplicada"); continue; }
    threadIds.add(m.id);
    const selected = events.filter(e => e.payload?.root_turn_id === rootTurn);
    if (index && !selected.length) continue;
    if (index && m.source?.subagent?.other === "guardian") { system++; continue; }
    const role = index ? m.agent_role ?? m.source?.subagent?.thread_spawn?.agent_role : "tech-lead";
    if (!role || !/^[a-z-]{2,40}$/.test(role)) { warnings.add("papel-desconhecido"); continue; }
    const turns = new Map();
    const usage = [];
    const reads = new Map();
    const repeticoes = [];
    let queries = 0;
    let partial = false;
    const warn = tag => { warnings.add(tag); partial = true; };
    let current = false;
    for (const e of events) {
      const p = e.payload;
      if (e.type === "invalid") { warn("arquivo-incompleto"); continue; }
      // O log do filho pode repetir o início do turno raiz como marcador herdado.
      // O uso do filho pertence ao seu próprio turn_id.
      if (index && p?.root_turn_id === rootTurn && p.turn_id === rootTurn) continue;
      if (started(e)) current = p.root_turn_id === rootTurn;
      if (current && e.type === "response_item" && (!p.root_turn_id || p.root_turn_id === rootTurn)) {
        for (const key of e.readKeys ?? readKeys(p)) {
          queries++;
          if (reads.has(key)) repeticoes.push({ primeira: reads.get(key), atual: queries });
          else reads.set(key, queries);
        }
      }
      if (current && e.type === "response_item" && p.type === "function_call" && p.namespace === "collaboration") {
        if (p.name === "spawn_agent") spawns++;
        if (p.name === "followup_task") followups++;
      }
      if (current && e.type === "token_usage_record" && (!p.root_turn_id || !p.turn_id))
        warn("resposta-sem-turno");
      if (p.root_turn_id !== rootTurn || !p.turn_id) continue;
      if (!index && p.turn_id !== rootTurn) continue;
      if (!turns.has(p.turn_id)) turns.set(p.turn_id, { sum: 0, count: 0 });
      const t = turns.get(p.turn_id);
      if (started(e)) t.start = Date.parse(e.timestamp);
      if (e.type === "event_msg" && p.type === "task_complete") {
        t.end = Date.parse(e.timestamp);
        current = false;
      }
      if (e.type !== "token_usage_record") continue;
      const u = p.usage;
      if (p.thread_id !== m.id || !p.response_id || seen.has(p.response_id)) {
        warn("resposta-sem-vinculo-unico");
        continue;
      }
      seen.add(p.response_id);
      if (!safeCount(u?.input_tokens) || !safeCount(u.output_tokens) ||
          u.total_tokens !== u.input_tokens + u.output_tokens ||
          (u.cached_input_tokens != null && (!safeCount(u.cached_input_tokens) || u.cached_input_tokens > u.input_tokens))) {
        warn("contadores-invalidos");
        continue;
      }
      usage.push(u);
      t.count++;
      t.sum += u.total_tokens;
      if (p.turn_token_usage?.total_tokens !== t.sum) warn("acumulado-divergente");
    }
    const all = [...turns.values()];
    if (index) childTurns += all.length;
    const closed = all.length && all.every(t => t.end >= t.start);
    if (!index && all.length === 1 && closed && Number.isSafeInteger(all[0].start) && Number.isSafeInteger(all[0].end)) {
      janela = { inicio: all[0].start, fim: all[0].end };
    }
    if (!closed) warn("turno-aberto-ou-incompleto");
    if (!all.length || all.some(t => !t.count)) warn("sem-medicao");
    const inputs = usage.map(u => u.input_tokens);
    participants.push({
      agente: role, tokens: usage.length ? total(all.map(t => t.sum)) : null, respostas: usage.length,
      repeticoes,
      contexto: usage.length ? {
        respostas: usage.length, entrada: total(inputs), saida: total(usage.map(u => u.output_tokens)),
        cache: usage.every(u => safeCount(u.cached_input_tokens)) ? total(usage.map(u => u.cached_input_tokens)) : null,
        inicial: inputs[0], final: inputs.at(-1), pico: inputs.reduce((a, b) => Math.max(a, b)),
        ...(queries ? { consultas: queries, repetidas: queries - reads.size } : {}),
      } : null,
      segundos: closed ? total(all.map(t => t.end - t.start)) / 1000 : null,
      cobertura: !usage.length ? "desconhecida" : partial ? "parcial" : "total",
    });
  }
  if (spawns > participants.length - 1 || spawns + followups > childTurns) warnings.add("filho-ausente");
  const measured = participants.filter(p => p.tokens !== null);
  return {
    tokens: measured.length ? total(measured.map(p => p.tokens)) : null,
    cobertura: !measured.length ? "desconhecida" : warnings.size ? "parcial" : "total",
    segundos: janela ? (janela.fim - janela.inicio) / 1000 : null, janela, participantes: participants,
    auxiliaresExcluidos: system, avisos: [...warnings],
  };
}

// Read only short headers for discovery. Never persist prompts, tool outputs or model responses.
function header(file) {
  const fd = openSync(file, "r");
  try {
    const buf = Buffer.alloc(4096);
    const first = buf.subarray(0, readSync(fd, buf)).toString().split("\n", 1)[0];
    if (!first.includes('"session_meta"')) throw Error("Formato desconhecido");
    const field = key => first.match(new RegExp('"' + key + '"\\s*:\\s*"([a-f0-9-]{36})"'))?.[1];
    if (!field("id")) throw Error("Cabeçalho incompleto");
    return { id: field("id"), parent: field("parent_thread_id") };
  } finally { closeSync(fd); }
}

function load(file, cwd) {
  const lines = readFileSync(file, "utf8").split("\n");
  const first = JSON.parse(lines[0]);
  if (first.type !== "session_meta" || first.payload.cwd !== cwd) throw Error("Projeto divergente");
  const events = [first];
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    try {
      const e = JSON.parse(line);
      const keys = e.type === "response_item" && readKeys(e.payload);
      if (keys.length) events.push({ type: "response_item", payload: { root_turn_id: e.payload.root_turn_id }, readKeys: keys });
      else if (e.type === "token_usage_record" || started(e) ||
          (e.type === "event_msg" && e.payload.type === "task_complete") ||
          (e.type === "response_item" && e.payload.namespace === "collaboration")) events.push(e);
    } catch { events.push({ type: "invalid", payload: {} }); }
  }
  return events;
}

export function collect(binding = {}, { cwd = project, home = process.env.CODEX_HOME || join(homedir(), ".codex"),
                                        thread = process.env.CODEX_THREAD_ID, position } = {}) {
  const sessao = binding.sessao ?? thread;
  if (!sessao) return null;
  const files = [];
  let incomplete = false;
  for (const file of globSync(["sessions/**/*.jsonl", "archived_sessions/*.jsonl"], { cwd: home }).sort()) {
    const path = join(home, file);
    try { files.push({ ...header(path), path }); } catch { incomplete = true; }
  }
  const roots = files.filter(f => f.id === sessao && !f.parent);
  if (roots.length !== 1) return null;
  const streams = [load(roots[0].path, cwd)];
  const turns = streams[0].filter(started).map(e => e.payload.turn_id);
  const turno = binding.turno ?? turns.at(position ?? -1);
  if (!turno || !turns.includes(turno)) return null;
  const active = new Set([sessao]);
  for (const parent of active) {
    for (const file of files.filter(f => f.parent === parent)) {
      if (!file.id || active.has(file.id)) { incomplete = true; continue; }
      try {
        const events = load(file.path, cwd);
        if (meta(events).parent_thread_id !== parent) { incomplete = true; continue; }
        streams.push(events);
        active.add(file.id);
      } catch { incomplete = true; }
    }
  }
  const data = summarize(streams, turno);
  if (incomplete) {
    data.avisos.push("leitura-incompleta");
    if (data.cobertura === "total") data.cobertura = "parcial";
  }
  return { sessao, turno, ...data };
}

if (import.meta.main) {
  try {
    const brief = process.argv[2] === "--alertas";
    const position = !brief && process.argv[2] ? Number(process.argv[2]) - 1 : -1;
    const result = collect({}, { position });
    if (!result) throw Error();
    const { sessao, turno, ...metrics } = result;
    console.log(brief ? alerts(metrics).join("\n") || "Sem alertas nos dados disponíveis." : JSON.stringify(metrics, null, 2));
  } catch {
    console.error("Métricas indisponíveis para o turno desse projeto.");
    process.exitCode = 1;
  }
}
