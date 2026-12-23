import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

// Static paths shared by versions must rotate with their content. Hashed bundles
// keep their own bounded cache. Private artwork is never part of either cache.
export async function staticVersion(directory) {
  const hash = createHash("sha256");
  async function visit(relative = "") {
    const entries = await readdir(resolve(directory, relative), { withFileTypes: true });
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name, "en"))) {
      const name = relative ? relative + "/" + entry.name : entry.name;
      if (name === "assets/collectibles") continue;
      if (entry.isDirectory()) {
        await visit(name);
        continue;
      }
      if (!/^(assets\/|brand\/|design\/|icon|offline\.|theme-bootstrap\.js$)/.test(name) ||
          /^assets\/[^/]+-[a-zA-Z0-9_-]{8,}\.[a-z0-9]+$/.test(name)) continue;
      hash.update(JSON.stringify(name));
      hash.update(createHash("sha256").update(await readFile(resolve(directory, name))).digest());
    }
  }
  await visit();
  return hash.digest("hex").slice(0, 16);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.dirname, "version-service-worker.mjs")) {
  const directory = resolve(process.argv[2] ?? "dist");
  const path = resolve(directory, "sw.js");
  const source = await readFile(path, "utf8");
  const version = await staticVersion(directory);
  const updated = source.replace(/const CACHE = "clube-dos-gamers-static-v\d+";/,
    'const CACHE = "clube-dos-gamers-static-' + version + '";');
  if (updated === source) throw Error("Versão base do service worker não encontrada.");
  await writeFile(path, updated);
}
