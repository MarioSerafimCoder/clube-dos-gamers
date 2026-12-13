import { packWebpVariants } from "../shared/image-variants";
const maxBytes = 512 * 1024;
function encode(canvas: HTMLCanvasElement, mime: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));
}
async function removeEncoderMetadata(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (blob.type === "image/webp") {
    const view = new DataView(bytes.buffer);
    for (let start = 12; start + 8 <= bytes.length;) {
      const name = String.fromCharCode(...bytes.subarray(start, start + 4));
      const size = view.getUint32(start + 4, true);
      const end = start + 8 + size + (size % 2);
      if ((name === "VP8 " || name === "VP8L") && end <= bytes.length) {
        const header = bytes.slice(0, 12);
        new DataView(header.buffer).setUint32(4, 4 + end - start, true);
        return new Blob([header, bytes.slice(start, end)], { type: blob.type });
      }
      start = end;
    }
    throw Error("Não foi possível preparar o WebP");
  }
  const chunks = [bytes.slice(0, 2)];
  for (let start = 2; start + 4 <= bytes.length;) {
    const marker = bytes[start + 1];
    if (marker === 218) {
      chunks.push(bytes.slice(start));
      return new Blob(chunks, { type: blob.type });
    }
    const size = bytes[start + 2] * 256 + bytes[start + 3];
    const end = start + 2 + size;
    if (end > bytes.length || size < 2) break;
    if (marker < 225 || marker === 238 || (marker > 239 && marker !== 254))
      chunks.push(bytes.slice(start, end));
    start = end;
  }
  throw Error("Não foi possível preparar o JPEG");
}
async function openImage(file: File) {
  if (file.size > 12 * 1024 * 1024)
    throw Error("Escolha uma foto menor que 12 MiB");
  return createImageBitmap(file).catch(() => {
    throw Error("Não foi possível abrir a imagem selecionada");
  });
}
async function compressBitmap(image: ImageBitmap, mime: string, maxSide: number, budget: number): Promise<Blob> {
    const canvas = document.createElement("canvas");
    const screenshot = ["image/png", "image/webp"].includes(mime);
    for (let side = maxSide; side >= Math.min(320, maxSide); side = Math.floor(side * 0.78)) {
      const scale = Math.min(1, side / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of screenshot ? [1, 0.94, 0.86, 0.78] : [0.88, 0.78, 0.67]) {
        const encoded = await encode(canvas, "image/webp", quality);
        const blob = encoded?.type === "image/png" ? await encode(canvas, "image/jpeg", quality) : encoded;
        if (blob && blob.size <= budget) return removeEncoderMetadata(blob);
      }
    }
    throw Error("Não foi possível comprimir a imagem");
}
export async function compressImage(file: File, maxSide = 1920): Promise<Blob> {
  const image = await openImage(file);
  try { return await compressBitmap(image, file.type, maxSide, maxBytes); } finally { image.close(); }
}
export async function compressPublication(file: File): Promise<Blob> {
  const image = await openImage(file);
  try {
    const thumbnail = await compressBitmap(image, file.type, 192, 32768).catch(() => undefined);
    const main = await compressBitmap(image, file.type, file.type === "image/jpeg" ? 1280 : 1920, maxBytes-(thumbnail?.size ?? 0)-9);
    if (!thumbnail || main.type !== "image/webp" || thumbnail.type !== "image/webp") return main;
    const packed = packWebpVariants(new Uint8Array(await main.arrayBuffer()), new Uint8Array(await thumbnail.arrayBuffer()));
    return new Blob([packed], { type: "image/webp" });
  } finally { image.close(); }
}
export async function uploadPublication(file: File, progress?: (amount: number) => void) {
  const generation = privateGeneration();
  const blob = await compressPublication(file); assertPrivateGeneration(generation);
  return sendImage(blob, progress);
}
export function sendImage(blob: Blob, onProgress?: (amount: number) => void) {
  return new Promise<number>((resolve, reject) => {
    const generation = privateGeneration(), signal = privateSignal();
    const request = new XMLHttpRequest();
    request.open("POST", "/api/images");
    request.responseType = "json";
    request.timeout = 30000;
    request.setRequestHeader("Content-Type", blob.type);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    request.onload = () => {
      try { assertPrivateGeneration(generation); } catch (error) { reject(error); return; }
      if (request.status === 201 && Number.isInteger(request.response?.id)) {
        onProgress?.(1);
        resolve(request.response.id);
      } else reject(Error(request.response?.error ?? "Falha no envio da imagem"));
    };
    request.onerror = request.ontimeout = () => reject(Error("Conexão interrompida ao enviar a imagem"));
    const abort = () => request.abort();
    signal.addEventListener("abort", abort, { once: true });
    request.onabort = () => reject(new DOMException("Envio cancelado", "AbortError"));
    request.onloadend = () => signal.removeEventListener("abort", abort);
    request.send(blob);
  });
}
export async function upload(file: FormDataEntryValue | null, progress?: (amount: number) => void, maxSide = 1920) {
  if (!(file instanceof File) || !file.size) return undefined;
  const generation = privateGeneration();
  const blob = await compressImage(file, maxSide);
  assertPrivateGeneration(generation);
  return sendImage(blob, progress);
}
import { assertPrivateGeneration, privateGeneration, privateSignal } from "./private-session";
