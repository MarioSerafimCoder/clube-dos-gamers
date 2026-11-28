const day = 86_400_000;
export const catalogValidity = {
  search: day,
  popularity: day,
  metadata: 30 * day,
  filters: 30 * day,
  config: day,
} as const;

export function normalizeCatalogTerm(term: string) {
  return term.normalize("NFC").replace(/[\p{C}"\\;]/gu, " ").replace(/\s+/g, " ").trim();
}
