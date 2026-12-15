import { collectibleNumber } from "../shared/collectibles";

const encoder = new TextEncoder();
const svgNamespace = "http://www.w3.org/2000/svg";

export function printableCard(svg: SVGSVGElement, edition: number, serial: number) {
  const label = `Clube dos Gamers · Edição ${collectibleNumber(edition)} · Exemplar ${collectibleNumber(serial)}`;
  const document = svg.ownerDocument;
  const root = document.createElementNS(svgNamespace, "svg");
  root.setAttribute("viewBox", "0 0 320 350");
  root.setAttribute("width", "320");
  root.setAttribute("height", "350");
  const background = document.createElementNS(svgNamespace, "rect");
  background.setAttribute("width", "320");
  background.setAttribute("height", "350");
  background.setAttribute("fill", "#fff");
  const code = svg.cloneNode(true) as SVGSVGElement;
  code.setAttribute("width", "320");
  code.setAttribute("height", "320");
  const title = document.createElementNS(svgNamespace, "title");
  title.textContent = label;
  const text = document.createElementNS(svgNamespace, "text");
  text.setAttribute("x", "160");
  text.setAttribute("y", "337");
  text.setAttribute("text-anchor", "middle");
  text.setAttribute("font-family", "sans-serif");
  text.setAttribute("font-size", "12");
  text.setAttribute("fill", "#000");
  text.textContent = label;
  for (const child of [title, background, code, text]) root.appendChild(child);
  return new XMLSerializer().serializeToString(root);
}

export function downloadCollectible(name: string, contents: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function crc32(data: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// O lote tem no máximo 50 arquivos pequenos. ZIP no modo store dispensa um
// compressor e mantém um arquivo SVG independente por exemplar.
export function collectibleZip(files: { name: string; svg: string }[]) {
  const local: BlobPart[] = [];
  const central: BlobPart[] = [];
  let offset = 0;
  let centralSize = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = encoder.encode(file.svg);
    const crc = crc32(data);
    const record = new DataView(new ArrayBuffer(30));
    record.setUint32(0, 0x04034b50, true);
    record.setUint16(4, 20, true);
    record.setUint16(12, 33, true); // 1980-01-01 (data DOS mínima).
    record.setUint32(14, crc, true);
    record.setUint32(18, data.length, true);
    record.setUint32(22, data.length, true);
    record.setUint16(26, name.length, true);
    const directory = new DataView(new ArrayBuffer(46));
    directory.setUint32(0, 0x02014b50, true);
    directory.setUint16(4, 20, true);
    new Uint8Array(directory.buffer).set(new Uint8Array(record.buffer, 4, 24), 6);
    directory.setUint32(42, offset, true);
    local.push(record.buffer, name, data);
    central.push(directory.buffer, name);
    offset += 30 + name.length + data.length;
    centralSize += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...local, ...central, end.buffer], { type: "application/zip" });
}
