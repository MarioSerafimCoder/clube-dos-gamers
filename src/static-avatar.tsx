import { useEffect, useState } from "react";
import { migrateAvatar } from "../shared/avatar-pack";
import type { SavedCharacter } from "../shared/character";
import { composePack, drawPack } from "./avatar-pack-renderer";
const portraits = new Map<string, Promise<string>>();
function portrait(character: SavedCharacter) {
  const key = JSON.stringify(character);
  let result = portraits.get(key);
  if (!result) {
    const recipe = migrateAvatar(character);
    result = composePack(recipe).then(sheet => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 96;
      drawPack(canvas, sheet, recipe, 0, true);
      return canvas.toDataURL("image/png");
    }).catch(error => { portraits.delete(key); throw error; });
    if (portraits.size >= 100) portraits.delete(portraits.keys().next().value!);
    portraits.set(key, result);
  }
  return result;
}
export default function StaticAvatar({ character }: { character: SavedCharacter }) {
  const [source, setSource] = useState<string>();
  const key = JSON.stringify(character);
  useEffect(() => {
    let active = true;
    setSource(undefined);
    void portrait(character).then(value => { if (active) setSource(value); }).catch(() => {});
    return () => { active = false; };
  }, [key]);
  return source ? <img src={source} width={96} height={96} className="pixel-character" alt="" decoding="async" /> : null;
}
