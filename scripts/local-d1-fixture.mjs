// @ts-check
import { readFile, readdir } from "node:fs/promises";

/** @param {{ prepare(sql: string): unknown; batch(statements: unknown[]): Promise<unknown> }} db */
export async function applyLocalMigrations(db) {
  for (const file of (await readdir("migrations")).sort()) {
    const sql = await readFile("migrations/" + file, "utf8");
    const statements = sql.trim().split(/;\r?\n(?=(?:CREATE|INSERT|ALTER|DROP|UPDATE sqlite_sequence|UPDATE member_credentials) )/);
    await db.batch(statements.map(statement => db.prepare(statement)));
  }
}
