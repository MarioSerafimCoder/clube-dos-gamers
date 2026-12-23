import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";

// TypeScript's strict checks run separately. Validate the plain JS scripts and
// service worker with Node without introducing a linter dependency.
function check(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) check(path);
    else if (/\.(?:mjs|js)$/.test(entry.name)) execFileSync(process.execPath, ["--check", path], { stdio: "inherit" });
  }
}
for (const directory of ["scripts", "tests", "public"]) check(directory);
