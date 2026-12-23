import assert from "node:assert/strict";
import test from "node:test";
import { chapterSearch, readingMatch } from "../src/manual-reading.ts";

const chapter = { title: "Sua coleção física", label: "Collectibles", intro: "", blocks: [{ title: "Carta", text: "Guarde sua coleção no álbum digital." }] };

test("pesquisa local encontra acentos e preserva a grafia original", () => {
  const match = readingMatch("Álbum de coleção", "colecao");
  assert.equal("Álbum de coleção".slice(match.start, match.end), "coleção");
  assert.equal(readingMatch("Manual", " "), null);
  assert.equal(readingMatch("Manual", "ausente"), null);
});

test("resultado identifica o bloco e evita repetir títulos", () => {
  assert.equal(chapterSearch(chapter, "collect").blockIndex, -1);
  assert.equal(chapterSearch(chapter, "coleção").snippet, "");
  const result = chapterSearch(chapter, "album");
  assert.equal(result.blockIndex, 0);
  assert.match(result.snippet, /álbum/);
  assert.equal(chapterSearch(chapter, "ausente").matches, false);
});
