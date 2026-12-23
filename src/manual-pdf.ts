import { PDFDocument, StandardFonts, rgb, pushGraphicsState, popGraphicsState, rectangle, clip, endPath, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { manualImagePath, type ManualSnapshot } from "../shared/manual.ts";
import { pdfDimensions, type PdfSettings } from "./manual-pdf-settings.ts";

const mm = (value: number) => value * 72 / 25.4;

type Dimensions = ReturnType<typeof pdfDimensions>;
export type PdfFonts = { regular: Uint8Array; bold: Uint8Array; display: Uint8Array };
const ink = rgb(.10, .09, .08), paper = rgb(.96, .94, .91), red = rgb(.53, .13, .15), gold = rgb(1, .77, .28), white = rgb(1, 1, 1);

function safeText(text: string, font: PDFFont) {
  return Array.from(text.replace(/\t/g, " ")).map(char => {
    try { font.encodeText(char); return char; } catch { return "?"; }
  }).join("");
}
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of safeText(paragraph, font).split(/\s+/).filter(Boolean)) {
      const candidate = line ? line + " " + word : word;
      if (font.widthOfTextAtSize(candidate, size) <= width) { line = candidate; continue; }
      if (line) { lines.push(line); line = ""; }
      for (const char of word) {
        if (line && font.widthOfTextAtSize(line + char, size) > width) { lines.push(line); line = ""; }
        line += char;
      }
    }
    if (line || !paragraph) lines.push(line);
  }
  return lines.length ? lines : [""];
}

async function readImage(path: string): Promise<Uint8Array> {
  const response = await fetch(path, { credentials: "same-origin" });
  if (!response.ok) throw Error("Não foi possível carregar uma ilustração do manual.");
  const blob = await response.blob();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return bytes;
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, 3000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Conversão de imagem indisponível.");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(Error("Falha ao converter imagem.")), "image/jpeg", .95));
    return new Uint8Array(await jpeg.arrayBuffer());
  } finally { bitmap.close(); }
}

async function readBrand(): Promise<Uint8Array> {
  const image = new Image();
  image.src = "/brand/arcade-dark.svg";
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = Math.round(720 * image.naturalHeight / image.naturalWidth);
  const context = canvas.getContext("2d");
  if (!context) throw Error("Não foi possível preparar o logotipo.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(Error("Não foi possível preparar o logotipo.")), "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}

function preparePage(page: PDFPage, d: Dimensions, settings: PdfSettings, background: ReturnType<typeof rgb>) {
  const { width, height, bleed, outer, inset } = d;
  page.setTrimBox(inset, inset, width, height);
  page.setBleedBox(outer, outer, width + 2 * bleed, height + 2 * bleed);
  page.drawRectangle({ x: outer, y: outer, width: width + 2 * bleed, height: height + 2 * bleed, color: background });
  if (!settings.cropMarks) return;
  const gap = mm(1), length = mm(3);
  for (const x of [inset, inset + width]) {
    page.drawLine({ start: { x, y: outer - gap }, end: { x, y: outer - gap - length }, thickness: .35, color: ink });
    page.drawLine({ start: { x, y: inset + height + bleed + gap }, end: { x, y: inset + height + bleed + gap + length }, thickness: .35, color: ink });
  }
  for (const y of [inset, inset + height]) {
    page.drawLine({ start: { x: outer - gap, y }, end: { x: outer - gap - length, y }, thickness: .35, color: ink });
    page.drawLine({ start: { x: inset + width + bleed + gap, y }, end: { x: inset + width + bleed + gap + length, y }, thickness: .35, color: ink });
  }
}

export async function createManualPdf(snapshot: ManualSnapshot, settings: PdfSettings, imageReader: (path: string) => Promise<Uint8Array> = readImage, fonts?: PdfFonts) {
  const d = pdfDimensions(settings), pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const regular = fonts ? await pdf.embedFont(fonts.regular) : await pdf.embedFont(StandardFonts.Helvetica);
  const bold = fonts ? await pdf.embedFont(fonts.bold) : await pdf.embedFont(StandardFonts.HelveticaBold);
  const display = fonts ? await pdf.embedFont(fonts.display) : bold;
  const brand = typeof document !== "undefined" ? await pdf.embedPng(await readBrand()) : undefined;
  pdf.setTitle("Manual do Jogador | Clube dos Gamers"); pdf.setSubject(snapshot.document.edition);
  const updated = snapshot.publishedAt ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeZone: "America/Fortaleza" }).format(new Date(snapshot.publishedAt * 1000)) : "";
  const images = new Map<string, PDFImage>();
  for (const chapter of snapshot.document.chapters) for (const image of chapter.images) {
    if (!images.has(image.asset)) images.set(image.asset, await pdf.embedJpg(await imageReader(manualImagePath(snapshot.id, image.asset))));
  }
  const newPage = (color: ReturnType<typeof rgb>) => {
    const page = pdf.addPage([d.mediaWidth, d.mediaHeight]); preparePage(page, d, settings, color); return page;
  };
  const x = d.inset + mm(10), usable = d.width - mm(20), top = d.inset + d.height - mm(10), bottom = d.inset + mm(13);
  const special = (chapter: ManualSnapshot["document"]["chapters"][number], cover: boolean) => {
    const lines = cover ? [] : [chapter.intro, ...chapter.blocks.flatMap(block => [block.title, block.text])]
      .filter(Boolean).flatMap(value => wrap(value, regular, 10, usable - 16));
    const panelHeight = lines.length * 14 + 16;
    if (!cover && panelHeight > d.height * .32) return false;
    const page = newPage(ink), image = images.get(chapter.images[0]?.asset);
    if (image) {
      const w = d.width + 2 * d.bleed, h = d.height + 2 * d.bleed;
      const scale = Math.max(w / image.width, h / image.height);
      page.pushOperators(pushGraphicsState(), rectangle(d.outer, d.outer, w, h), clip(), endPath());
      page.drawImage(image, { x: d.outer + (w - image.width * scale) / 2, y: d.outer + (h - image.height * scale) / 2, width: image.width * scale, height: image.height * scale });
      page.pushOperators(popGraphicsState());
    }
    page.drawRectangle({ x: d.outer, y: top - mm(40), width: d.width + 2 * d.bleed, height: mm(50), color: ink, opacity: .68 });
    const heading = cover ? "MANUAL DO JOGADOR" : chapter.title.toUpperCase();
    const kicker = safeText(chapter.label.toUpperCase(), bold);
    page.drawText(kicker, { x: cover ? x + (usable - bold.widthOfTextAtSize(kicker, 9)) / 2 : x, y: top - 10, size: 9, font: bold, color: gold });
    let y = top - 36;
    const size = d.width < mm(120) ? 23 : 32;
    const headingLines = cover ? ["MANUAL DO", "JOGADOR"] : wrap(heading, display, size, usable);
    for (const [index, line] of headingLines.entries()) {
      const lineSize = cover ? Math.min(size * 1.12, usable / display.widthOfTextAtSize(line, 1)) : size;
      const left = cover ? x + (usable - display.widthOfTextAtSize(line, lineSize)) / 2 : x;
      page.drawText(line, { x: left, y, size: lineSize, font: display, color: cover && index === 1 ? gold : white });
      y -= lineSize * 1.05;
    }
    page.drawRectangle({ x: d.outer, y: d.outer, width: d.width + 2 * d.bleed, height: mm(13) + d.bleed, color: ink, opacity: .8 });
    if (cover && brand) {
      const width = Math.min(mm(38), usable * .6), height = width * brand.height / brand.width;
      page.drawImage(brand, { x: d.inset + (d.width - width) / 2, y: d.inset + mm(14), width, height });
    }
    const edition = safeText("CLUBE DOS GAMERS | " + snapshot.document.edition, bold);
    const editionSize = Math.min(8, usable / bold.widthOfTextAtSize(edition, 1));
    const editionX = cover ? d.inset + (d.width - bold.widthOfTextAtSize(edition, editionSize)) / 2 : x;
    page.drawText(edition, { x: editionX, y: d.inset + mm(4), size: editionSize, font: bold, color: gold });
    if (cover) return true;
    if (lines.length) {
      const panelBottom = d.inset + mm(13);
      page.drawRectangle({ x: d.outer, y: panelBottom, width: d.width + 2 * d.bleed, height: panelHeight, color: ink, opacity: .86 });
      lines.forEach((line, i) => page.drawText(line, { x, y: panelBottom + panelHeight - 14 - i * 14, size: 10, font: regular, color: white }));
    }
    return true;
  };
  special(snapshot.document.chapters[0], true);
  const entries = snapshot.document.chapters.slice(1).map(chapter => ({ chapter, lines: wrap(chapter.title, regular, 11, usable - mm(15)), page: 0 }));
  const tocPages: PDFPage[] = [];
  let toc = newPage(paper), ty = top;
  tocPages.push(toc);
  const tocHeading = () => { toc.drawText("SUMÁRIO", { x, y: top - 15, size: 22, font: display, color: red }); ty = top - 42; };
  tocHeading();
  if (updated) {
    toc.drawText(safeText(`Atualizado em ${updated}`, regular), { x, y: top - 32, size: 9, font: regular, color: ink });
    ty -= 12;
  }
  const tocPositions: { page: PDFPage; y: number }[] = [];
  for (const entry of entries) {
    const height = entry.lines.length * 14 + 10;
    if (ty - height < bottom) { toc = newPage(paper); tocPages.push(toc); tocHeading(); }
    tocPositions.push({ page: toc, y: ty });
    for (const line of entry.lines) { toc.drawText(line, { x, y: ty, size: 11, font: regular, color: ink }); ty -= 14; }
    ty -= 10;
  }
  const contentPages: PDFPage[] = [];
  for (const entry of entries) {
    const chapter = entry.chapter;
    entry.page = pdf.getPageCount() + 1;
    if (chapter.layout === "closing" && special(chapter, false)) continue;
    const bg = chapter.theme === "dark" ? ink : chapter.theme === "red" ? red : paper;
    const fg = chapter.theme === "paper" ? ink : white, accent = chapter.theme === "paper" ? red : gold;
    let page: PDFPage, y: number;
    const next = () => { page = newPage(bg); contentPages.push(page); y = top; };
    next();
    const text = (value: string, font: PDFFont, size: number, color: ReturnType<typeof rgb>, leading: number) => {
      for (const line of wrap(value, font, size, usable)) {
        if (y! - leading < bottom) next();
        if (line) page!.drawText(line, { x, y: y! - size, size, font, color });
        y! -= leading;
      }
    };
    text(chapter.label.toUpperCase(), bold, 9, accent, 13); y! -= 5;
    const headingSize = d.width < mm(120) ? 17 : 21;
    text(chapter.title, display, headingSize + 2, fg, (headingSize + 2) * 1.2); y! -= 7;
    if (chapter.intro) { text(chapter.intro, regular, 10, fg, 14); y! -= 8; }
    const pictures = chapter.layout === "closing" ? [] : chapter.images.map(picture => images.get(picture.asset)!);
    if (pictures.length) {
      const bodyHeight = chapter.blocks.reduce((total, block) => total +
        (block.title ? wrap(block.title, bold, 11, usable).length * 14 + 2 : 0) +
        wrap(block.text, regular, 10, usable).length * 13 + 5, 0);
      const maxHeight = Math.max(mm(25), Math.min(mm(52), y! - bottom - bodyHeight - 12));
      const gap = 8, cell = (usable - gap * (pictures.length - 1)) / pictures.length;
      const sizes = pictures.map(image => {
        const scale = Math.min(cell / image.width, maxHeight / image.height);
        return { image, width: image.width * scale, height: image.height * scale };
      });
      const rowHeight = Math.max(...sizes.map(size => size.height));
      if (y! - rowHeight - 8 < bottom) next();
      const rowWidth = sizes.reduce((total, size) => total + size.width, 0) + gap * (sizes.length - 1);
      let left = x + (usable - rowWidth) / 2;
      for (const size of sizes) {
        page!.drawImage(size.image, { x: left, y: y! - (rowHeight + size.height) / 2, width: size.width, height: size.height });
        left += size.width + gap;
      }
      y! -= rowHeight + 9;
    }
    for (const block of chapter.blocks) {
      const firstLine = (block.title ? 16 : 0) + 13;
      if (y! - firstLine < bottom) next();
      if (block.title) { text(block.title, bold, 11, accent, 14); y! -= 2; }
      text(block.text, regular, 10, fg, 13); y! -= 5;
    }
  }
  entries.forEach((entry, index) => {
    const pos = tocPositions[index];
    pos.page.drawText(String(entry.page), { x: x + usable - mm(10), y: pos.y, size: 10, font: bold, color: red });
  });
  const numbered = new Set([...tocPages, ...contentPages]);
  pdf.getPages().forEach((page, index) => {
    if (!numbered.has(page)) return;
    const isContent = contentPages.includes(page);
    // Keep the footer legible on dark chapter backgrounds.
    const color = isContent ? rgb(.55, .50, .45) : red;
    page.drawText("CLUBE DOS GAMERS", { x, y: d.inset + mm(5), size: 7, font: bold, color });
    page.drawText(String(index + 1), { x: x + usable - mm(8), y: d.inset + mm(5), size: 8, font: bold, color });
  });
  return pdf.save();
}
