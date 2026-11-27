export async function compressImage(file: File): Promise<Blob> {
  if (file.size > 12 * 1024 * 1024)
    throw Error("Escolha uma foto menor que 12 MiB");
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    for (let side = 1280; side >= 320; side = Math.floor(side * 0.75)) {
      const scale = Math.min(1, side / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.72),
      );
      if (blob && blob.size <= 98304) return blob;
    }
    throw Error("Não foi possível comprimir a imagem");
  } finally {
    image.close();
  }
}
