export function downloadQR(container: string, number?: number) {
  const svg = document.getElementById(container)?.querySelector("svg");
  if (!svg) return;
  const copy = svg.cloneNode(true) as SVGElement;
  copy.removeAttribute("style");
  copy.setAttribute("width", "512");
  copy.setAttribute("height", "512");
  const markup = new XMLSerializer().serializeToString(copy);
  const url = URL.createObjectURL(new Blob([markup], {type:"image/svg+xml;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = `clube-dos-gamers-membro-${number == null ? "qr" : String(number).padStart(4, "0")}.svg`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}
