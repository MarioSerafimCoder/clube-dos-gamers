import regularUrl from "@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf?url";
import boldUrl from "@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf?url";
import displayUrl from "@expo-google-fonts/pixelify-sans/700Bold/PixelifySans_700Bold.ttf?url";
import type { PdfFonts } from "./manual-pdf";

export async function loadPdfFonts(): Promise<PdfFonts> {
  const load = async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw Error("Não foi possível carregar as fontes do PDF.");
    return new Uint8Array(await response.arrayBuffer());
  };
  const [regular, bold, display] = await Promise.all([load(regularUrl), load(boldUrl), load(displayUrl)]);
  return { regular, bold, display };
}
