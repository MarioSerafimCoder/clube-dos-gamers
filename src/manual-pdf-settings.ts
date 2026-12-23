export const paperSizes = { A5: [148, 210], A4: [210, 297], A6: [105, 148], Carta: [215.9, 279.4] } as const;
export type PdfSettings = { size: keyof typeof paperSizes | "Personalizado"; width: number; height: number; bleed: number; cropMarks: boolean };
export const defaultPdfSettings: PdfSettings = { size: "A5", width: 148, height: 210, bleed: 3, cropMarks: false };
const mm = (value: number) => value * 72 / 25.4;
export function pdfDimensions(settings: PdfSettings) {
  const [width, height] = settings.size === "Personalizado" ? [settings.width, settings.height] : paperSizes[settings.size];
  if (![width, height, settings.bleed].every(Number.isFinite) || width < 80 || width > 420 || height < 100 || height > 594 || settings.bleed < 0 || settings.bleed > 10)
    throw Error("Informe dimensões válidas e sangria entre 0 e 10 mm.");
  const bleed = mm(settings.bleed), outer = settings.cropMarks ? mm(6) : 0;
  return { width: mm(width), height: mm(height), bleed, outer, inset: outer + bleed,
    mediaWidth: mm(width) + 2 * (bleed + outer), mediaHeight: mm(height) + 2 * (bleed + outer) };
}
