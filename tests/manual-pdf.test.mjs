import assert from "node:assert/strict";
import test from "node:test";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { readFile } from "node:fs/promises";
import { createManualPdf } from "../src/manual-pdf.ts";
import { defaultPdfSettings, pdfDimensions } from "../src/manual-pdf-settings.ts";

const chapter = (slug, layout, blocks = []) => ({ slug, layout, label: "Clube dos Gamers", title: "Capítulo " + slug, intro: "Introdução à edição.", theme: "paper", images: [], blocks });
const snapshot = { id: "fixture", created: 0, publishedAt: null, summary: "Teste", document: { edition: "Edição 001", chapters: [chapter("capa", "cover"), chapter("texto", "article", [{ title: "Regras", text: "Informação para os jogadores. ".repeat(500) }]), chapter("fim", "closing")] } };
const shortSnapshot = { ...snapshot, publishedAt: 1798369200, document: { ...snapshot.document, chapters: [chapter("capa", "cover"), chapter("texto", "article", [{ title: "Regras", text: "Informação para os jogadores." }]), chapter("fim", "closing")] } };

// Standard fonts encode the drawText operands as WinAnsi hexadecimal strings.
function pageText(pdf, page) {
  const contents = page.node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray().map(ref => pdf.context.lookup(ref)) : [contents];
  return streams.map(stream => {
    assert.ok(stream instanceof PDFRawStream);
    const decoded = Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1");
    return Array.from(decoded.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g), match => Buffer.from(match[1], "hex").toString("latin1")).join("\n");
  }).join("\n");
}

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
  const text = pdf.getPages().map(page => pageText(pdf, page));
  assert.match(text[0], /MANUAL DO\nJOGADOR/);
  assert.match(text[1], /Capítulo texto/);
  assert.doesNotMatch(text.join("\n"), /sumário/i);
  for (let index = 1; index < text.length - 1; index++) assert.equal(text[index].split("\n").at(-1), String(index + 1));
});

test("PDF curto contém capa, capítulo e contracapa em sequência, sem sumário", async () => {
  const pdf = await PDFDocument.load(await createManualPdf(shortSnapshot, defaultPdfSettings));
  assert.equal(pdf.getPageCount(), 3);
  const [cover, body, closing] = pdf.getPages().map(page => pageText(pdf, page));
  assert.match(cover, /MANUAL DO\nJOGADOR/);
  assert.match(cover, /Atualizado em /);
  assert.match(body, /Capítulo texto/);
  assert.match(body, /Informação para os jogadores\./);
  assert.equal(body.split("\n").at(-1), "2");
  assert.match(closing, /CAPÍTULO FIM/);
  assert.doesNotMatch([cover, body, closing].join("\n"), /sumário/i);
});

test("PDF incorpora fontes do texto e títulos", async () => {
  const fonts = {
    regular: await readFile("node_modules/@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf"),
    bold: await readFile("node_modules/@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf"),
    display: await readFile("node_modules/@expo-google-fonts/pixelify-sans/700Bold/PixelifySans_700Bold.ttf"),
  };
  const bytes = await createManualPdf(shortSnapshot, defaultPdfSettings, undefined, fonts);
  assert.ok(bytes.length > 1000);
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 3);
  const embedded = pdf.context.enumerateIndirectObjects().filter(([, object]) => object instanceof PDFDict && object.has(PDFName.of("FontFile2")));
  assert.equal(embedded.length, 3);
});
