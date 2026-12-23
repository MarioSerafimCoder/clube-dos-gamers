import { z } from "zod";

const short = (max: number) => z.string().trim().max(max);
export const manualAsset = z.string().regex(/^[a-f0-9]{64}$/);
export const manualRevision = z.string().uuid();
export const manualImage = z.object({ asset: manualAsset, alt: short(240).min(1) });
export const manualBlock = z.object({ title: short(160), text: short(3000).min(1), emphasis: z.boolean().optional() });
export const manualChapter = z.object({
  slug: short(48).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  label: short(60).min(1),
  title: short(160).min(1),
  intro: short(600),
  theme: z.enum(["paper", "dark", "red"]),
  layout: z.enum(["cover", "article", "columns", "split", "closing"]),
  images: z.array(manualImage).max(3),
  blocks: z.array(manualBlock).max(20),
});
export const manualDocument = z.object({
  edition: short(40).min(1),
  chapters: z.array(manualChapter).min(3).max(32),
}).superRefine(({ chapters }, ctx) => {
  if (new Set(chapters.map(chapter => chapter.slug)).size !== chapters.length)
    ctx.addIssue({ code: "custom", message: "Os identificadores dos capítulos devem ser únicos", path: ["chapters"] });
  if (chapters.some(chapter => chapter.slug === "editar"))
    ctx.addIssue({ code: "custom", message: "Identificador reservado", path: ["chapters"] });
  if (chapters[0].layout !== "cover" || chapters.at(-1)?.layout !== "closing" ||
      chapters.slice(1, -1).some(chapter => chapter.layout === "cover" || chapter.layout === "closing"))
    ctx.addIssue({ code: "custom", message: "Mantenha uma capa e uma contracapa", path: ["chapters"] });
});
export type ManualDocument = z.infer<typeof manualDocument>;
export type ManualChapter = z.infer<typeof manualChapter>;
export type ManualImage = z.infer<typeof manualImage>;
export type ManualSnapshot = { id: string; created: number; summary: string; publishedAt: number | null; document: ManualDocument };
export type ManualHistory = { id: string; created: number; summary: string }[];
export function manualAssets(document: ManualDocument) {
  return [...new Set(document.chapters.flatMap(chapter => chapter.images.map(image => image.asset)))];
}
export const manualImagePath = (revision: string, asset: string) => `/api/manual/media/${revision}/${asset}`;
export const manualPackage = z.object({
  document: manualDocument,
  summary: short(200).min(1),
  assets: z.record(manualAsset, z.string().regex(/^[\w.-]{1,120}\.(webp|jpe?g)$/i)),
});
