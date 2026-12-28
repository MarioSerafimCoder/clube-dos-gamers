import { randomUUID } from "node:crypto";

// Cada execução usa uma identidade sintética própria, inclusive em retestes.
export function uniqueTestEmail(email: string): string {
  const match = /^([a-z0-9._+-]+)@example\.test$/i.exec(email);
  if (!match) throw new Error("Use um endereço sintético em example.test.");
  return `${match[1]}-${randomUUID()}@example.test`;
}
