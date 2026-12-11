import { xpThreshold, playerLevel } from "../shared/progression.ts";

const profiles = {
  Casual: { simple: [5, 5, 3, 1, 1, 2], relevant: [15, 10, 15] },
  Regular: { simple: [5, 5, 5, 5, 5, 5, 5, 5, 5, 10, 15, 3, 3, 3, 1, 1, 1, 1, 1, 1, 2, 2, 2], relevant: [15, 15, 30, 10, 25, 50] },
  "Muito ativo": { simple: [...Array(14).fill(5), ...Array(5).fill(15), ...Array(12).fill(3), ...Array(25).fill(1), ...Array(10).fill(2)], relevant: [15, 15, 15, 30, 30, 10, 10, 25, 15, 50, 75, 100, 150] },
  "Só recorrentes no limite": { simple: Array.from({ length: 7 }).flatMap(() => [5, 5, 15, 15, 15, ...Array(5).fill(3), ...Array(10).fill(1), ...Array(10).fill(2)]), relevant: [] },
};
const milestones = [10, 25, 50, 75, 100];
console.table(milestones.map((level) => ({ level, xp: xpThreshold(level) })));
console.table(Object.entries(profiles).map(([profile, actions]) => {
  let xp = 0, week = 0;
  const reached = { profile };
  for (const target of milestones) {
    while (playerLevel(xp).level < target) {
      week++;
      for (const [category, decay] of [["simple", .5], ["relevant", .15]]) {
        for (const base of actions[category]) {
          xp += Math.max(1, Math.round(base * (1 - decay * (playerLevel(xp).level - 1) / 99)));
        }
      }
    }
    reached[target] = week;
  }
  return reached;
}));
