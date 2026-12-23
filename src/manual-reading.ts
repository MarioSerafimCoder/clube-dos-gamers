import type { ManualChapter } from "../shared/manual";

export const normalizeReadingText = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function readingMatch(text: string, query: string) {
  const needle = normalizeReadingText(query.trim());
  if (!needle) return null;
  let normalized = "";
  const positions: number[] = [];
  let offset = 0;
  for (const char of text) {
    const part = normalizeReadingText(char);
    normalized += part;
    for (let i = 0; i < part.length; i++) positions.push(offset);
    offset += char.length;
  }
  const index = normalized.indexOf(needle);
  if (index < 0) return null;
  const start = positions[index], last = positions[index + needle.length - 1];
  const end = last + (text.codePointAt(last)! > 0xffff ? 2 : 1);
  return { start, end };
}

export function chapterSearch(chapter: ManualChapter, query: string) {
  if (!query.trim()) return { matches: true, snippet: "", blockIndex: -1 };
  if ([chapter.title, chapter.label].some(field => readingMatch(field, query))) return { matches: true, snippet: "", blockIndex: -1 };
  const fields = [{ text: chapter.intro, index: -1 }, ...chapter.blocks.flatMap((block, index) => [
    { text: block.title, index }, { text: block.text, index },
  ])];
  for (const { text: field, index } of fields) {
    const match = readingMatch(field, query);
    if (!match) continue;
    const start = Math.max(0, match.start - 38), end = Math.min(field.length, match.end + 55);
    return { matches: true, blockIndex: index, snippet: (start ? "…" : "") + field.slice(start, end).replace(/\s+/g, " ") + (end < field.length ? "…" : "") };
  }
  return { matches: false, snippet: "", blockIndex: -1 };
}
