import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import { readFile } from "node:fs/promises";
import { createManualPdf } from "../src/manual-pdf.ts";
import { defaultPdfSettings, pdfDimensions } from "../src/manual-pdf-settings.ts";

const chapter = (slug, layout, blocks = []) => ({ slug, layout, label: "Clube dos Gamers", title: "Capítulo " + slug, intro: "Introdução à edição.", theme: "paper", images: [], blocks });
const snapshot = { id: "fixture", created: 0, publishedAt: null, summary: "Teste", document: { edition: "Edição 001", chapters: [chapter("capa", "cover"), chapter("texto", "article", [{ title: "Regras", text: "Informação para os jogadores. ".repeat(500) }]), chapter("fim", "closing")] } };

test("A5 padrão e dimensões de sangria e marcas", () => {
  const d = pdfDimensions(defaultPdfSettings);
  assert.equal(Math.round(d.width * 25.4 / 72), 148);
  assert.equal(Math.round(d.mediaWidth * 25.4 / 72), 154);
  assert.throws(() => pdfDimensions({ ...defaultPdfSettings, bleed: 11 }));
  assert.throws(() => pdfDimensions({ ...defaultPdfSettings, size: "Personalizado", width: 1 }));
});

test("PDF tem páginas, corte e sangria configurados e pagina texto longo", async () => {
  const settings = { ...defaultPdfSettings, size: "A6", cropMarks: true };
  const pdf = await PDFDocument.load(await createManualPdf(snapshot, settings));
  assert.ok(pdf.getPageCount() > 4);
  const page = pdf.getPage(0), d = pdfDimensions(settings);
  assert.equal(page.getTrimBox().width, d.width);
  assert.equal(page.getTrimBox().height, d.height);
  assert.ok(Math.abs(page.getBleedBox().width - d.width - 2 * d.bleed) < .001);
  assert.ok(Math.abs(page.getSize().width - d.mediaWidth) < .001);
});

test("PDF incorpora fontes do texto e títulos", async () => {
  const fonts = {
    regular: await readFile("node_modules/@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf"),
    bold: await readFile("node_modules/@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf"),
    display: await readFile("node_modules/@expo-google-fonts/pixelify-sans/700Bold/PixelifySans_700Bold.ttf"),
  };
  const bytes = await createManualPdf(snapshot, defaultPdfSettings, undefined, fonts);
  assert.ok(bytes.length > 1000);
  assert.ok((await PDFDocument.load(bytes)).getPageCount() >= 4);
});
