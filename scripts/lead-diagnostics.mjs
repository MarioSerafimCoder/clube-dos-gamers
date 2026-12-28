import { execFileSync } from "node:child_process";
import { readFileSync, realpathSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join, posix, relative, isAbsolute } from "node:path";
import { createRequire } from "node:module";

// Only reviewed, standalone tests. Never construct a command from a Git path.
const standalone = [
  "calendar", "game-media", "lead-context", "lead-diagnostics",
  "lobby-quota", "manual-pdf", "manual-reading", "prefetch-queue", "private-session",
  "progression", "query-cache", "service-worker-cache", "team-scorecard", "team-telemetry", "web-push",
];

export function changes(root) {
  const list = args => execFileSync("git", args, { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
  return [...list(["diff", "--name-only", "--no-renames", "-z", "HEAD", "--"]),
    ...list(["ls-files", "--others", "--exclude-standard", "-z"])];
}

// Traverse relative imports only, with a fresh cache per selection and a per-test cycle guard.
export function dependencyGraph(root) {
  const { preProcessFile } = createRequire(import.meta.url)("typescript");
  const base = realpathSync(root);
  const cache = new Map();
  function local(path) {
    if (!/^(?:src|scripts|tests|shared|server)\/[\w./-]+$/.test(path)) return;
    for (const suffix of ["", ".ts", ".tsx", ".mjs", ".js", "/index.ts", "/index.tsx", "/index.js"]) {
      const name = path + suffix;
      if (!/\.(?:tsx?|m?js)$/.test(name)) continue;
      const full = join(base, name);
      if (!statSync(full, { throwIfNoEntry: false })?.isFile()) continue;
      const rel = relative(base, realpathSync(full));
      if (!isAbsolute(rel) && !rel.startsWith("..")) return name;
    }
  }
  return file => {
    const inputs = new Set();
    let built = false;
    function visit(path) {
      const name = local(path);
      if (!name || inputs.has(name)) return;
      inputs.add(name);
      if (!cache.has(name)) {
        const source = readFileSync(join(base, name), "utf8");
        const deps = preProcessFile(source, true, true).importedFiles
          .filter(d => d.fileName.startsWith("."))
          .map(d => posix.join(posix.dirname(name), d.fileName));
        cache.set(name, { deps, built: /\bdist(?:-worker)?[\\/]|\bnew\s+Miniflare\b|\bapplyLocalMigrations\s*\(/.test(source) });
      }
      const node = cache.get(name);
      built ||= node.built;
      for (const dep of node.deps) visit(dep);
    }
    visit(file);
    return built ? new Set() : inputs;
  };
}

export function selectTests(files, root) {
  const pending = new Set(files.map(file => file.replaceAll("\\", "/").replace(/^\.\//, "")));
  const selected = [];
  const original = new Set(pending);
  const dependencies = dependencyGraph(root);
  for (const name of standalone) {
    const file = "tests/" + name + ".test.mjs";
    const inputs = [...dependencies(file)];
    if (inputs.some(input => original.has(input))) {
      selected.push(file);
      for (const input of inputs) pending.delete(input);
    }
  }
  return { selected, unmatched: pending.size };
}

// Return line numbers and compiler codes only. Logs can contain private payloads.
export function failureIndex(log) {
  const hits = [];
  for (const [i, line] of log.split(/\r?\n/).entries()) {
    const code = line.match(/\berror (TS\d{3,6})\b/i);
    if (code || /^(?:✖|not ok |FAIL\b)|\b(?:\w*Error|ERR_[A-Z_]+)\b/.test(line))
      hits.push("L" + (i + 1) + (code ? " " + code[1] : ""));
    if (hits.length === 4) break;
  }
  return hits.join(", ");
}

export function lockIntegration(parent) {
  const path = join(parent, "integracao.lock");
  try {
    writeFileSync(path, String(process.pid), { flag: "wx" });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    const owner = readFileSync(path, "utf8");
    throw Error("Integração reservada. Confira integracao.lock e o PID " +
      (/^\d+$/.test(owner) ? owner : "indisponível") + " antes de repetir.");
  }
  return () => unlinkSync(path);
}
