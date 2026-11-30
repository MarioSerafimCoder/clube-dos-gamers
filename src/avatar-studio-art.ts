import { studioOptions, type StudioCharacter } from "../shared/avatar-studio";
import { drawStudioSpriteCharacter, loadStudioSpriteAtlases, usesStudioSprites, type StudioSpriteAtlases } from "./avatar-studio-sprites";

type Point = readonly [number, number];
const skin = ["#ffe0d0","#f9d4ac","#fabb9c","#eeb084","#cfab77","#d49466","#bf8953","#ad6a4f","#935d42","#7d493f","#613837","#4e3033"];
export const hairPalette = ["#292437","#47303a","#87483b","#bb583a","#e5ad58","#c1c9da","#784d93","#d9678d","#79a185","#364977","#368985","#ecd4a3"];
const iris = ["#683e2f", "#4688bd", "#558b61", "#856abc", "#bb8238"];
const ink = "#252134";
const tops = ["#537ac5","#db5967","#54876a","#8161b6","#8799b8","#dfddd5","#785776","#266c7a","#ac7d4a","#4c7190","#b77664","#678fa7"];
const bottoms = ["#466180","#65735a","#b1655b","#73507d","#464260","#9d8065"];
const skies = ["#34314b","#423058","#344940","#2c355c","#573949","#24454b","#805063","#4b4968"];

const hairLines: Record<StudioCharacter["hairStyle"], Point[]> = {
  crop: [[12,17],[13,10],[18,7],[29,7],[35,10],[36,16],[30,13],[23,14],[19,12],[15,18]],
  swept: [[12,19],[12,11],[18,6],[24,5],[33,7],[37,13],[37,20],[30,17],[27,11],[22,16],[16,18]],
  spikes: [[11,18],[12,11],[9,7],[16,8],[15,3],[22,7],[25,2],[28,7],[35,4],[34,10],[39,9],[36,20],[31,14],[26,16],[23,11],[17,17]],
  waves: [[11,20],[9,14],[11,10],[15,8],[16,5],[22,4],[26,6],[31,5],[35,8],[38,13],[36,20],[32,15],[29,17],[25,12],[20,16],[16,14],[14,20]],
  bob: [[10,30],[10,13],[13,8],[19,5],[30,5],[36,8],[39,14],[38,30],[34,31],[33,17],[28,15],[24,11],[20,16],[15,18],[15,31]],
  braids: [[11,20],[12,12],[16,8],[23,6],[30,7],[36,11],[38,19],[34,18],[31,12],[25,15],[20,10],[16,16],[15,22]],
  hawk: [[13,17],[14,12],[19,10],[17,4],[23,5],[22,1],[28,3],[32,7],[35,13],[35,17],[30,14],[25,16],[21,12],[17,16]],
  cloud: [[10,17],[8,13],[10,9],[13,7],[14,4],[19,3],[22,4],[25,2],[29,4],[33,3],[36,6],[39,7],[41,12],[39,18],[34,20],[31,15],[24,17],[20,14],[15,18]],
  tail: [[12,19],[11,13],[15,8],[23,5],[31,6],[36,10],[37,17],[33,16],[30,12],[25,13],[19,17],[16,17],[14,21]],
  bun: [[11,19],[11,14],[15,10],[19,8],[17,5],[19,2],[24,1],[29,2],[31,6],[29,9],[35,11],[37,16],[35,20],[30,15],[23,13],[18,17],[15,21]],
  long: [[10,28],[9,16],[11,10],[16,6],[22,4],[29,5],[35,8],[39,14],[39,26],[36,32],[33,30],[34,18],[29,13],[23,11],[19,16],[15,19],[15,29]],
  shaved: [],
};

const poses = [
  // Arms, weight, gaze and brow define the stance before any animation runs.
  { arms: 3, head: 0, blink: 3900, pace: 1220, cheer: 5, weight: 1, gaze: 0, brow: -1, left: 0, right: 4 },
  { arms: 0, head: 0, blink: 5200, pace: 1600, cheer: 3, weight: 0, gaze: 0, brow: 0, left: 0, right: 0 },
  { arms: 2, head: 1, blink: 4700, pace: 980, cheer: 7, weight: -1, gaze: -1, brow: 1, left: 2, right: 3 },
  { arms: 4, head: -1, blink: 2900, pace: 850, cheer: 9, weight: 1, gaze: 1, brow: -2, left: 5, right: 1 },
  { arms: -2, head: 1, blink: 2500, pace: 1500, cheer: 2, weight: -1, gaze: -1, brow: -1, left: 2, right: 2 },
  { arms: 2, head: -1, blink: 5600, pace: 1250, cheer: 4, weight: 2, gaze: 1, brow: 1, left: 0, right: 3 },
  { arms: -1, head: 1, blink: 6300, pace: 1800, cheer: 3, weight: -1, gaze: 1, brow: 0, left: 1, right: 0 },
  { arms: 3, head: -1, blink: 3600, pace: 780, cheer: 8, weight: 0, gaze: 0, brow: -2, left: 3, right: 5 },
];

function shade(color: string, amount: number) {
  return "#" + [1, 3, 5].map((offset) =>
    Math.min(255, Math.max(0, parseInt(color.slice(offset, offset + 2), 16) + amount)).toString(16).padStart(2, "0"),
  ).join("");
}

function drawStudioProcedural(ctx: CanvasRenderingContext2D, character: StudioCharacter, time = 0, action?: StudioCharacter["animation"], face = false) {
  const c = character;
  const mood = poses[studioOptions.personality.indexOf(c.personality)];
  const skinTone = skin[studioOptions.skin.indexOf(c.skin)];
  const hair = hairPalette[studioOptions.hairColor.indexOf(c.hairColor)];
  const shirt = tops[studioOptions.top.indexOf(c.top)];
  const pants = bottoms[studioOptions.bottom.indexOf(c.bottom)];
  const bg = skies[studioOptions.backdrop.indexOf(c.backdrop)];
  const shape = studioOptions.shape.indexOf(c.shape);
  const spread = [0, -2, 3, 0][shape];
  const hem = [0, 1, 0, 2][shape];
  const move = action ?? c.animation;
  const step = Math.floor(time / 140);
  const bounce = time && Math.floor(time / mood.pace) % 2 ? 1 : 0;
  const nod = move === "nod" && step % 8 >= 3 && step % 8 <= 5 ? 2 : 0;
  const dance = move === "dance" && time ? [0, 2, 0, -2][step % 4] : 0;
  const blink = time > 0 && (move === "blink" ? time % 850 > 700 : time % mood.blink > mood.blink - 130);
  const lift = time && ["wave", "cheer", "victory", "surprise"].includes(move) ? Math.max(0, mood.cheer + [0, 3, 5, 1][step % 4]) : 0;
  let dx = 0;
  let dy = 0;

  function rect(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(x + dx, y + dy, w, h);
  }

  // Fill horizontal integer runs so outlines stay sharp at every scale.
  function poly(color: string, points: readonly Point[]) {
    for (let y = Math.min(...points.map((p) => p[1])); y < Math.max(...points.map((p) => p[1])); y++) {
      const intersections: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const [x1, y1] = points[i];
        const [x2, y2] = points[(i + 1) % points.length];
        if ((y1 > y + 0.5) === (y2 > y + 0.5)) continue;
        intersections.push(x1 + (x2 - x1) * (y + 0.5 - y1) / (y2 - y1));
      }
      intersections.sort((a, b) => a - b);
      for (let i = 0; i < intersections.length; i += 2) {
        rect(Math.round(intersections[i]), y, Math.round(intersections[i + 1]) - Math.round(intersections[i]), 1, color);
      }
    }
  }

  ctx.resetTransform();
  ctx.clearRect(0, 0, 96, 96);
  ctx.setTransform(face ? 3 : 2, 0, 0, face ? 3 : 2, face ? -24 : 0, face ? -3 : 0);
  if (c.backdrop !== "plain") {
    rect(0, 0, 48, 48, bg);
    const accent = shade(bg, 15);
    if (c.backdrop === "forest") {
      for (const x of [2, 11, 33, 45]) poly(accent, [[x,5],[x-7,32],[x+7,32]]);
    } else if (c.backdrop === "moon" || c.backdrop === "sunset") {
      poly(shade(bg, 36), [[32,6],[40,6],[44,10],[44,17],[40,21],[32,21],[28,17],[28,10]]);
    } else {
      const spacing = c.backdrop === "grid" ? 7 : 11;
      for (let y = 4; y < 44; y += spacing) for (let x = (y % 2 ? 0 : 4); x < 48; x += spacing)
        rect(x, y, c.backdrop === "brick" ? 8 : 2, 1, accent);
    }
    rect(0, 42, 48, 6, shade(bg, -10));
  }
  poly(shade(bg, -11), [[9,45],[15,43],[34,43],[41,45],[35,47],[14,47]]);
  dx = dance;
  const rear = ["bob", "braids", "tail", "long"].includes(c.hairStyle);
  if (rear) {
    const end = c.hairStyle === "bob" ? 29 : 35;
    poly(ink, [[11,12],[35,10],[40,15],[42,end-3],[38,end],[32,end-3],[15,end],[9,end-2],[8,21]]);
    poly(shade(hair,-17), [[12,14],[34,12],[38,17],[40,end-3],[35,end-2],[31,end-5],[14,end-1],[10,end-3]]);
    if (c.hairStyle === "braids") for (const x of [11,35]) for (let y = 22; y < end; y += 3) rect(x+(y%2),y,3,1,shade(hair,34));
    if (c.hairStyle === "tail") rect(35,15,4,2,"#e8a86b");
  }
  const shorts = c.bottom === "shorts";
  for (const x of [17-spread,26+spread]) {
    rect(x-1,36+hem,8,8-hem,ink);
    rect(x,36+hem,6,7-hem,pants);
    rect(x+4,37+hem,2,4-hem,shade(pants,-19));
    if (shorts) rect(x,40+hem,6,3-hem,skinTone);
    const shoe = ["#eee0ca","#8a624e","#ab6d4e","#bd4b60","#754e57"][studioOptions.shoes.indexOf(c.shoes)];
    const boot = c.shoes === "boots" || c.shoes === "high-tops";
    poly(ink, [[x-1,boot?40:42],[x+6,boot?40:42],[x+8,44],[x+8,46],[x-2,46],[x-2,43]]);
    rect(x-1,44,8,1,shoe);
    if (boot) rect(x,41,5,3,shoe);
    if (c.shoes === "sneakers" || c.shoes === "high-tops") rect(x+1,43,3,1,"#f5d8af");
    if (c.shoes === "sandals") rect(x,42,5,2,skinTone);
  }
  if (c.bottom === "kilt") poly(pants, [[17,35],[31,35],[35,42],[13,42]]);
  if (c.bottom === "cargo") for (const x of [16-spread,30+spread]) rect(x,38,3,3,shade(pants,20));
  dy = -bounce;
  for (const side of [-1,1]) {
    const x = 24 + side*(8+spread);
    const up = (side === 1 ? lift + mood.right : mood.left + (move === "cheer" ? lift : 0));
    const hand = x + side * (4 + Math.max(-2,mood.arms));
    poly(ink, [[x-3,28],[x+3,28],[hand+3,37-up],[hand+2,40-up],[hand-3,40-up],[hand-4,36-up]]);
    poly(shirt, [[x-2,29],[x+2,29],[hand+2,35-up],[hand-3,35-up]]);
    rect(hand-2,36-up,4,3,skinTone);
    rect(hand+1,37-up,1,2,shade(skinTone,-36));
  }
  poly(ink, [[16-spread,27],[32+spread,27],[35+spread,34],[33+spread,39+hem],[15-spread,39+hem],[13-spread,34]]);
  poly(shirt, [[17-spread,28],[31+spread,28],[34+spread,34],[32+spread,38+hem],[16-spread,38+hem],[14-spread,34]]);
  rect(17-spread,37+hem,15+spread*2,1,shade(shirt,-28));
  rect(17-spread,31,2,4,shade(shirt,25));
  rect(29+spread,32,2,5,shade(shirt,-20));
  rect(22,27,5,3,shade(skinTone,-28));
  switch (c.top) {
    case "arcade": rect(21,32,7,4,"#f4ca75"); rect(23,31,3,6,"#f4ca75"); rect(23,33,3,2,"#75436a"); break;
    case "jersey": rect(18,29,2,7,"#f5e4cd"); rect(28,29,2,7,"#f5e4cd"); rect(22,33,5,1,ink); rect(25,34,1,3,ink); break;
    case "ranger": poly("#d4a566",[[18,28],[21,28],[31,37],[27,38]]); rect(28,35,5,3,"#785337"); break;
    case "robe": poly(shirt,[[17,35],[31,35],[34,43],[14,43]]); rect(23,30,2,11,"#d7ac67"); rect(17,36,14,1,"#ac875d"); break;
    case "armor": poly("#c0c5d3",[[17,29],[31,29],[30,35],[24,38],[18,35]]); rect(21,31,6,2,"#e8dbaf"); rect(22,33,4,2,"#7e8aa8"); break;
    case "sailor": poly("#526caa",[[17,29],[31,29],[24,35]]); rect(23,32,2,5,"#dc7477"); break;
    case "punk": poly("#db9771",[[17,29],[20,28],[28,35],[26,37]]); rect(20,36,8,1,"#d6adc6"); break;
    case "tech": rect(19,30,2,6,"#59d4cb"); rect(20,35,8,1,"#59d4cb"); rect(27,32,4,3,"#273e55"); break;
    case "vest": rect(22,29,5,9,"#eed4b0"); rect(20,33,2,3,"#7b534a"); rect(27,33,2,3,"#7b534a"); break;
    case "overalls": rect(19,28,2,7,"#edd19a"); rect(27,28,2,7,"#edd19a"); rect(20,33,9,5,"#617da6"); rect(22,34,5,2,"#375b79"); break;
    case "apron": poly("#eac38f",[[20,30],[28,30],[30,40],[18,40]]); rect(22,35,5,3,"#a56072"); rect(26,33,2,2,"#557c85"); break;
    case "hoodie": rect(21,29,1,5,"#e2bd90"); rect(27,29,1,5,"#e2bd90"); rect(20,35,9,2,shade(shirt,-30)); break;
  }
  dx = dance + mood.weight;
  dy = mood.head + nod - bounce;
  poly(ink, [[13,11],[18,7],[30,7],[35,10],[37,18],[39,19],[38,24],[35,26],[31,30],[20,31],[15,28],[12,24],[10,23],[10,19],[12,18]]);
  poly(skinTone, [[14,12],[18,8],[30,8],[34,11],[36,19],[38,20],[37,23],[34,24],[31,29],[21,30],[16,27],[13,23],[11,22],[11,20],[14,19]]);
  poly(shade(skinTone,-30),[[31,10],[34,12],[36,19],[38,20],[37,23],[34,24],[31,29],[21,30],[18,28],[30,27],[33,23],[33,17]]);
  rect(13,21,2,2,shade(skinTone,-18));
  rect(15,24,3,1,shade(skinTone,-12));
  rect(31,24,2,1,shade(skinTone,-19));
  const eyeColor = iris[studioOptions.iris.indexOf(c.iris)];
  for (const x of [16,27]) {
    const right = x === 27;
    const browY = (c.brow === "arch" ? 16 : 17) + (right && mood.brow > 0 ? 1 : Math.min(0, mood.brow));
    rect(x,browY,5,c.brow === "bold" ? 2 : 1,shade(hair,-10));
    if (c.brow === "arch" || c.brow === "slant") rect(x+(right ? 4 : 0),browY-1,2,1,hair);
    if (blink || c.eyes === "mirth") { rect(x,21,5,1,ink); rect(x+1,20,3,1,ink); continue; }
    const eyeY = c.eyes === "sleepy" || c.eyes === "keen" ? 20 : 18;
    const eyeHeight = c.eyes === "round" || c.eyes === "bright" ? 6 : c.eyes === "sleepy" ? 3 : 5;
    poly(ink, [[x,eyeY+1],[x+1,eyeY],[x+5,eyeY],[x+6,eyeY+2],[x+5,eyeY+eyeHeight],[x+1,eyeY+eyeHeight]]);
    rect(x+1,eyeY+1,4,eyeHeight-2,"#f8ede5");
    const pupil = x+2+mood.gaze;
    rect(pupil,eyeY+1,2,eyeHeight-2,shade(eyeColor,-36));
    rect(pupil,eyeY+eyeHeight-2,2,1,shade(eyeColor,38));
    if (eyeHeight > 3) rect(pupil,eyeY+1,1,1,"#fffaf0");
  }
  rect(23,22,c.nose === "wide" ? 4 : 2,1,shade(skinTone,-46));
  if (c.nose === "bridge") rect(24,20,1,2,shade(skinTone,-28));
  if (c.beard === "full" || c.beard === "stubble") poly(shade(hair,c.beard === "full" ? 4 : 42),[[15,23],[18,26],[21,26],[24,25],[29,26],[34,23],[32,28],[29,30],[21,30],[17,27]]);
  if (c.beard === "mustache") { rect(20,24,9,2,hair); rect(22,23,5,1,hair); }
  if (c.beard === "goatee") poly(hair,[[21,26],[28,26],[27,32],[23,33]]);
  const mouth = move === "surprise" && lift ? "open" : move === "cheer" && lift ? "grin" : c.mouth;
  rect(22,26,mouth === "grin" ? 6 : 4,mouth === "open" ? 3 : 1,"#703b4c");
  if (mouth === "smile" || mouth === "grin") rect(26,25,2,1,"#703b4c");
  if (mouth === "grin") rect(23,26,4,1,"#ffe2c6");
  if (mouth === "smirk") { rect(25,25,4,1,"#703b4c"); rect(21,26,2,1,"#703b4c"); }
  if (mouth === "pout") rect(23,25,2,1,"#703b4c");
  if (c.glasses !== "none") {
    rect(14,19,21,1,ink);
    for (const x of [15,27]) {
      rect(x,20,7,4,c.glasses === "visor" ? "#368b9d" : ink);
      rect(x+1,20,5,3,c.glasses === "visor" ? "#7be0dc" : shade(skinTone,-24));
      rect(x+3,20,1,3,c.glasses === "visor" ? "#3798a7" : eyeColor);
      if (c.glasses === "round") rect(x+1,23,5,1,"#ba9a62");
    }
  }
  const hairShape = hairLines[c.hairStyle];
  if (hairShape.length && c.head !== "helmet" && c.head !== "hood") {
    poly(ink,hairShape);
    poly(hair,hairShape.map(([x,y]) => [x+(x<24?1:-1),y+(y<12?1:-1)]));
    if (["swept", "bob", "long", "tail", "waves"].includes(c.hairStyle)) {
      const fringe: Point[] = [[15,10],[20,8],[28,7],[26,11],[22,14],[18,17],[14,19],[15,16],[12,17]];
      poly(shade(hair,-29), fringe);
      poly(hair, [[15,10],[22,8],[28,7],[23,12],[18,15],[15,17]]);
      poly(shade(hair,25), [[17,11],[24,8],[22,11],[17,14],[15,15]]);
      poly(shade(hair,49), [[18,11],[24,9],[19,12],[16,14]]);
    }
    const strands = c.hairStyle === "cloud" ? [13,17,22,27,32] : [16,21,26,31];
    for (const x of strands) {
      const y = c.hairStyle === "hawk" ? 9 : x < 20 ? 11 : 9;
      rect(x,y,3,1,shade(hair,37));
      rect(x-1,y+1,2,1,shade(hair,21));
    }
  }
  switch (c.head) {
    case "cap": poly(ink,[[11,13],[13,7],[18,4],[28,4],[34,8],[36,13],[42,14],[42,16],[28,17],[22,14]]); poly("#b14b5f",[[13,12],[15,7],[20,5],[27,5],[33,9],[34,13],[25,14]]); rect(22,7,4,3,"#f6bf78"); rect(28,14,12,1,"#db7986"); break;
    case "headphones": poly(ink,[[10,19],[10,10],[14,5],[20,3],[29,3],[35,6],[39,12],[39,22],[36,23],[36,11],[32,6],[17,6],[13,11],[13,20]]); rect(9,16,5,8,"#b372b7"); rect(36,16,5,8,"#b372b7"); rect(10,18,2,4,"#ed97ab"); rect(37,18,2,4,"#ed97ab"); break;
    case "hood": poly("#315065",[[10,22],[8,15],[11,7],[17,2],[29,2],[36,6],[40,14],[38,23],[34,20],[34,13],[30,9],[17,9],[14,13],[14,21]]); poly("#478399",[[10,13],[13,6],[18,3],[27,3],[32,5],[26,5],[17,6],[13,12]]); break;
    case "wizard": poly(ink,[[7,13],[14,11],[19,4],[27,0],[34,1],[31,5],[35,12],[42,14],[40,17],[8,16]]); poly("#7357a1",[[10,13],[16,12],[22,4],[31,1],[29,6],[33,12],[39,14],[38,15],[10,15]]); rect(17,11,16,2,"#ad7f70"); rect(23,10,4,3,"#f9ca83"); break;
    case "helmet": poly(ink,[[10,22],[10,11],[14,5],[21,3],[29,3],[35,6],[39,12],[38,22],[34,25],[33,17],[16,17],[15,24]]); poly("#7e8aa7",[[11,20],[12,11],[17,6],[22,4],[29,4],[35,8],[38,13],[36,21],[34,17],[33,14],[16,14],[15,20]]); rect(17,7,9,2,"#d5d2c9"); rect(22,3,4,10,"#c0a582"); break;
    case "beret": poly(ink,[[11,12],[12,8],[18,5],[21,3],[24,3],[25,5],[32,5],[38,8],[37,12],[33,14],[14,14]]); poly("#b86876",[[13,11],[15,8],[21,6],[31,6],[36,9],[34,12],[15,13]]); rect(18,8,9,1,"#e29492"); break;
    case "laurel":
      for (const x of [12, 31]) {
        poly(ink, [[x,16],[x-2,10],[x,6],[x+5,8],[x+6,13],[x+4,17]]);
        poly("#b6b16a", [[x,15],[x-1,10],[x,8],[x+4,9],[x+5,13],[x+3,16]]);
        rect(x+1,10,2,2,"#e8cd7d");
      }
      break;
    case "crown": poly(ink,[[13,11],[12,4],[18,7],[24,1],[30,7],[36,4],[35,12]]); poly("#ecc477",[[14,10],[14,6],[18,9],[24,3],[30,9],[34,6],[34,11]]); rect(23,7,3,3,"#dc6f83"); break;
  }

  dx = dance;
  dy = 0;
  const gear = c.gear;
  if (gear !== "none") {
    const x = gear === "staff" || gear === "brush" ? 41 : gear === "shield" ? 5 : 35;
    const y = 35 - lift;
    if (gear === "staff" || gear === "brush") {
      rect(x,y-10,3,19,ink); rect(x+1,y-9,1,17,"#c18b63");
      poly(gear === "staff" ? "#83d8d1" : "#dfa382",[[x-1,y-9],[x-2,y-14],[x+2,y-16],[x+5,y-13],[x+3,y-9]]);
    } else if (gear === "guitar") {
      poly(ink,[[24,37],[30,33],[34,33],[42,25],[45,27],[35,37],[34,41],[29,44],[24,42]]);
      poly("#d77c67",[[25,38],[29,35],[32,35],[41,27],[43,27],[33,38],[32,42],[28,43],[25,41]]);
      rect(28,39,4,1,"#f4cf91");
    } else if (gear === "shield") {
      poly(ink,[[x-2,y-5],[x+11,y-5],[x+10,y+3],[x+5,y+8],[x,y+4]]);
      poly("#bd865a",[[x,y-4],[x+9,y-4],[x+8,y+3],[x+5,y+6],[x+2,y+3]]);
      rect(x+4,y-3,2,7,"#f2cb7c");
    } else if (gear === "trophy") {
      poly(ink,[[x-2,y-6],[x+11,y-6],[x+9,y],[x+6,y+2],[x+6,y+4],[x+9,y+4],[x+9,y+6],[x,y+6],[x,y+4],[x+3,y+4],[x+3,y+2],[x,y]]);
      poly("#edbc68",[[x,y-5],[x+9,y-5],[x+8,y-1],[x+5,y+1],[x+5,y+5],[x+3,y+5],[x+4,y],[x+1,y-1]]);
    } else {
      const color = gear === "book" ? "#aa6583" : gear === "map" ? "#ecd49e" : gear === "satchel" ? "#ba835a" : "#8091ad";
      const wide = gear === "controller" || gear === "handheld";
      rect(x-1,y-1,wide ? 12 : 9,gear === "book" ? 10 : 7,ink);
      rect(x,y,wide ? 10 : 7,gear === "book" ? 8 : 5,color);
      if (wide) { rect(x+1,y+2,3,1,ink); rect(x+2,y+1,1,3,ink); rect(x+7,y+2,2,1,"#f2bd83"); }
      if (gear === "camera") { rect(x+3,y+1,3,3,"#3c5064"); rect(x+4,y+1,1,1,"#b5e2e0"); }
      if (gear === "map" || gear === "book") { rect(x+3,y,1,5,shade(color,-45)); rect(x+1,y+2,2,1,shade(color,-67)); }
    }
  }
  ctx.resetTransform();
}

export { loadStudioSpriteAtlases, usesStudioSprites, type StudioSpriteAtlases };

export function drawStudio(
  ctx: CanvasRenderingContext2D,
  character: StudioCharacter,
  time = 0,
  action?: StudioCharacter["animation"],
  face = false,
  atlases?: StudioSpriteAtlases,
  detail?: "torso" | "bottom",
) {
  if (atlases && usesStudioSprites(character)) drawStudioSpriteCharacter(ctx, character, atlases, time, action, face, detail);
  else drawStudioProcedural(ctx, character, time, action, face);
}
