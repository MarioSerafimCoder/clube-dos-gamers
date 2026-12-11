import { readFile, writeFile } from "node:fs/promises";
import { consoleThemes, consoleThemeTokens, modernThemeTokens } from "../shared/appearance.ts";

const target = new URL("../src/console-theme-tokens.css", import.meta.url);
const lines = ["/* Generated from shared/appearance.ts. Do not edit by hand. */"];
for (const [id, theme] of Object.entries(consoleThemes)) {
  for (const mode of ["light", "dark"]) {
    lines.push(`:root[data-console-theme="${id}"][data-appearance-mode="${mode}"] {`);
    for (const [key, value] of Object.entries(consoleThemeTokens(id, mode))) lines.push(`  ${key}: ${value};`);
    lines.push(`  color-scheme: ${mode};`, "}");
  }
  lines.push(`:root[data-console-theme="${id}"] { --console-theme-year: "${theme.year}"; }`);
}
for (const mode of ["light", "dark"]) {
  lines.push(`:root[data-console-theme="modern"][data-appearance-mode="${mode}"] {`);
  for (const [key, value] of Object.entries(modernThemeTokens(mode))) lines.push(`  ${key}: ${value};`);
  lines.push(`  color-scheme: ${mode};`, "}");
}
const generated = lines.join("\n") + "\n";
if (process.argv.includes("--check")) {
  const current = await readFile(target, "utf8").catch(() => "");
  if (current !== generated) {
    console.error("src/console-theme-tokens.css is out of date. Run pnpm themes:generate.");
    process.exitCode = 1;
  }
} else {
  await writeFile(target, generated);
}
