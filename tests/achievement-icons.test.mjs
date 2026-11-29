import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { test } from "node:test";

const root = process.cwd();
const assets = path.join(root, "public/assets/achievements");
const sharp = createRequire(createRequire(import.meta.url).resolve("miniflare"))("sharp");

test("56 ícones locais cobrem exatamente o catálogo por código persistente", async () => {
  const source = await readFile(path.join(root, "shared/achievement-icons.ts"), "utf8");
  const sheets = [...source.matchAll(/const spriteSheet\d+ = \[([\s\S]*?)\] as const;/g)];
  assert.equal(sheets.length, 2, "as duas pranchetas devem estar mapeadas");
  const mapped = sheets.flatMap(([, body]) => [...body.matchAll(/"([^\"]+)"/g)].map(([, code]) => code));
  assert.equal(mapped.length, 56);
  assert.equal(new Set(mapped).size, 56, "nenhum código duplicado");

  const { badgeCatalog } = await import("../shared/progression.ts");
  const catalogCodes = badgeCatalog.map(({ code }) => code);
  assert.equal(catalogCodes.length, 56, "a progressão permanece com as 56 conquistas originais");
  assert.equal(new Set(catalogCodes).size, 56, "o catálogo não deve conter códigos duplicados");
  assert.deepEqual([...mapped].sort(), [...catalogCodes].sort(), "o manifesto não deve alterar nem omitir códigos da progressão");
  const files = (await readdir(assets)).filter((name) => name.endsWith(".png")).sort();
  assert.equal(files.length, 56, "56 arquivos PNG locais");
  assert.deepEqual(files.map((name) => name.slice(0, -4)).sort(), [...mapped].sort());

  let totalBytes = 0;
  for (const file of files) {
    const filePath = path.join(assets, file);
    const bytes = await readFile(filePath);
    totalBytes += bytes.byteLength;
    assert.ok(bytes.byteLength > 0, `${file} não está vazio`);
    const image = sharp(filePath);
    const metadata = await image.metadata();
    assert.equal(metadata.width, 128, `${file} largura`);
    assert.equal(metadata.height, 128, `${file} altura`);
    assert.equal(metadata.hasAlpha, true, `${file} precisa de canal alfa`);
    const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let transparent = 0, visible = 0;
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
      const alpha = data[(y * info.width + x) * info.channels + 3];
      if (alpha === 0) transparent++;
      else visible++;
      if (x === 0 || y === 0 || x === info.width - 1 || y === info.height - 1)
        assert.equal(alpha, 0, `${file} deve manter a margem externa transparente`);
    }
    assert.ok(visible > 0, `${file} deve conter pixels visíveis`);
    assert.ok(transparent / (info.width * info.height) >= 0.1, `${file} parece ter fundo opaco`);
  }
  assert.ok(totalBytes < 1_500_000, "assets devem permanecer leves");

  const icon = await readFile(path.join(root, "src/achievement-icon.tsx"), "utf8");
  const journey = await readFile(path.join(root, "src/journey.tsx"), "utf8");
  const css = await readFile(path.join(root, "src/style.css"), "utf8");
  assert.match(icon, /achievementIcon\(code\)/, "componente resolve por identificador, não por índice");
  assert.match(journey, /locked=\{!badge\.earned\}/, "estado bloqueado acompanha a conquista");
  assert.match(journey, /badge\.progress\} max=\{badge\.target\}/, "indicador de progresso existente é mantido");
  assert.match(css, /\.achievement-icon\.is-locked img/, "estado bloqueado tem tratamento visual");
  assert.match(css, /\.achievement-icon\.is-recent/, "desbloqueio recente tem tratamento visual");
  assert.match(css, /prefers-reduced-motion: reduce/, "animação respeita movimento reduzido");
});
