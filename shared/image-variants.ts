// An optional trailing RIFF chunk. Old WebP decoders ignore it and still display
// the principal photograph; both representations occupy one existing D1 payload.
const name = (bytes: Uint8Array, start: number) => String.fromCharCode(...bytes.subarray(start, start + 4));
export function splitWebpVariants(bytes: Uint8Array, thumbnailOnly = false): { main: Uint8Array; thumbnail?: Uint8Array } | undefined {
  if (name(bytes, 0) !== "RIFF") return { main: bytes };
  if (bytes.length < 12 || name(bytes, 8) !== "WEBP") return;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(4, true) !== bytes.length - 8) return;
  for (let start = 12; start < bytes.length;) {
    if (start + 8 > bytes.length) return;
    const size = view.getUint32(start + 4, true), end = start + 8 + size + size % 2;
    if (end > bytes.length || !size) return;
    if (name(bytes, start) === "CDGT") {
      if (end !== bytes.length) return;
      const thumbnail = bytes.subarray(start + 8, start + 8 + size);
      if (thumbnailOnly) return { main: bytes, thumbnail };
      const main = bytes.slice(0, start);
      new DataView(main.buffer).setUint32(4, main.length - 8, true);
      return { main, thumbnail };
    }
    start = end;
  }
  return { main: bytes };
}
export function packWebpVariants(main: Uint8Array, thumbnail: Uint8Array) {
  const result = new Uint8Array(main.length + 8 + thumbnail.length + thumbnail.length % 2);
  result.set(main); result.set([67,68,71,84], main.length);
  new DataView(result.buffer).setUint32(main.length + 4, thumbnail.length, true);
  result.set(thumbnail, main.length + 8);
  new DataView(result.buffer).setUint32(4, result.length - 8, true);
  return result;
}
