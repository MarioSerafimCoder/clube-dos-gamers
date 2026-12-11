import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { badgeCatalog, playerLevel, xpThreshold } from "../shared/progression.ts";

const migrations = new URL("../migrations/", import.meta.url);
const db = new DatabaseSync(":memory:");
for (const file of readdirSync(migrations).filter(file => file.endsWith(".sql")).sort()) {
  db.exec(readFileSync(new URL(file, migrations), "utf8"));
}
const rules = new Map(db.prepare("SELECT kind,base,scope,quota,cap,decay FROM xp_rules").all()
  .map(rule => [rule.kind, rule]));
for (const {level, threshold} of db.prepare("SELECT level,threshold FROM xp_curve").all()) {
  assert.equal(xpThreshold(level), threshold);
}
assert.equal(xpThreshold(100), 36_636);
db.close();

// Sessions per week and cadence of the events that require a real club activity.
const profiles = {
  Casual: { weekdays: [0, 5], active: 1, feed: { comment: 1, like: 2, save: 1 },
    personal: ["try"], personalWeeks: 4, cycleEvery: 2, attendEvery: 3, nominations: 1, voteEvery: 6 },
  Regular: { weekdays: [0, 1, 3, 5, 6], active: 3, feed: { post: 1, photo: 1, comment: 4, like: 10, save: 2, favorite: 2 },
    personal: ["try", "finish", "rate"], personalWeeks: 2, cycleEvery: 1, attendEvery: 2, nominations: 2, voteEvery: 3, finishMonthly: true, score: true },
  "Muito ativo": { weekdays: [0, 1, 2, 3, 4, 5, 6], active: 7, feed: { post: 3, photo: 2, comment: 18, like: 35, save: 7, favorite: 5 },
    personal: ["try", "finish", "rate", "review"], personalWeeks: 1, cycleEvery: 1, attendEvery: 1, nominations: 3, voteEvery: 2, finishMonthly: true, score: true, contribute: true },
  "Encontros e jogo do mês": { weekdays: [1, 5], active: 1, feed: { comment: 1, like: 2 },
    personal: [], cycleEvery: 1, attendEvery: 1, nominations: 3, voteEvery: 3, finishMonthly: true, score: true, contribute: true },
  "Só interações cotidianas": { weekdays: [0, 1, 2, 3, 4, 5, 6], active: 7,
    feed: { post: 2, photo: 1, comment: 14, like: 28, save: 4, favorite: 4 }, personal: [], nominations: 0 },
};
const targets = [10, 25, 50, 75, 100];
const replacement = { cycle_try: "try", cycle_finish: "finish" };

function simulate(profile, withBadges) {
  const facts = new Map([["registered", new Set([1])]]);
  if (withBadges && profile.cycleEvery) facts.set("character", new Set([1]));
  const earned = new Set(), events = new Map(), cyclesByGame = new Set(), quotas = new Map();
  const milestones = {};
  let xp = 0, badgeXp = 0, day = 0, month = 0;
  function record(metric, ref) {
    if (!facts.has(metric)) facts.set(metric, new Set());
    facts.get(metric).add(ref);
  }
  function award(kind, ref, game = ref) {
    const rule = rules.get(kind);
    assert.ok(rule, "Regra ausente na base de dados: " + kind);
    const quotaKey = rule.scope + ":" + rule.quota + ":" + (rule.scope === "daily" ? day : month);
    const used = quotas.get(quotaKey) ?? 0;
    const key = kind + ":" + ref;
    if (events.has(key) || cyclesByGame.has(key) || (rule.scope !== "once" && used >= rule.cap)) return;
    const previous = replacement[kind];
    const difference = previous ? events.get(previous + ":" + game) ?? 0 : 0;
    const points = Math.max(1, Math.round(rule.base * (1 - rule.decay * (playerLevel(xp).level - 1) / 99)) - difference);
    events.set(key, points);
    if (previous) cyclesByGame.add(previous + ":" + game);
    if (rule.scope !== "once") quotas.set(quotaKey, used + 1);
    xp += points;
  }
  function recordPlay(game, platform, genre, finished = false) {
    record("played", game);
    record("platforms", platform);
    record("genres", genre);
    if (finished) record("finished", game);
  }
  const yearZero = Date.UTC(2027, 0, 1);
  for (day = 0; day < 365 * 50 && !milestones[100]; day++) {
    const date = new Date(yearZero + day * 86_400_000);
    month = (date.getUTCFullYear() - 2027) * 12 + date.getUTCMonth() + 1;
    const week = Math.floor(day / 7), weekday = day % 7;
    const visit = profile.weekdays.indexOf(weekday);
    if (visit !== -1) {
      award("visit", day);
      if (visit < profile.active) award("active", day);
      for (const [kind, weekly] of Object.entries(profile.feed)) {
        const count = Math.floor(weekly / profile.weekdays.length) + Number(visit < weekly % profile.weekdays.length);
        for (let index = 0; index < count; index++) award(kind, day + ":" + kind + ":" + index);
      }
    }
    if (profile.personal.length && weekday === profile.weekdays.at(-1) && week % profile.personalWeeks === 0) {
      const game = "p" + week;
      for (const kind of profile.personal) award(kind, game);
      recordPlay(game, week % 11, week % 9, profile.personal.includes("finish"));
      if (profile.personal.includes("rate")) record("ratings", game);
      if (profile.personal.includes("review")) record("reviews", game);
    }
    const game = "club-" + month;
    const dayOfMonth = date.getUTCDate();
    const playing = month % profile.cycleEvery === 0;
    if (dayOfMonth === 4) {
      for (let slot = 0; slot < profile.nominations; slot++) award("nominate", month + ":" + slot);
    }
    if (dayOfMonth === 5 && month % profile.voteEvery === 0) {
      award("vote", month);
      record("votes", month);
    }
    if (playing && dayOfMonth === 8) {
      // A quarter of the current titles were first tried in the personal collection.
      if (profile.personal.length && month % 4 === 0) award("try", game);
      award("cycle_try", month + ":" + game, game);
      record("cycles", month);
      recordPlay(game, month % 8, month % 9);
    }
    if (playing && profile.finishMonthly && dayOfMonth === 17) {
      award("cycle_finish", month + ":" + game, game);
      award("rate", game);
      recordPlay(game, month % 8, month % 9, true);
      record("ratings", game);
    }
    if (dayOfMonth === 22 && month % profile.attendEvery === 0) {
      award("attend", month);
      if (profile.contribute) {
        award("contribute", month);
        record("meetings", month);
      }
      if (profile.score && playing) award("final_score", month);
    }
    if (withBadges) {
      for (const badge of badgeCatalog) {
        if (earned.has(badge.code) || (facts.get(badge.metric)?.size ?? 0) < badge.target) continue;
        earned.add(badge.code);
        badgeXp += badge.xp;
        xp += badge.xp;
      }
    }
    for (const target of targets) if (!milestones[target] && xp >= xpThreshold(target)) milestones[target] = day + 1;
  }
  return { ...Object.fromEntries(targets.map(target => [target, milestones[target] ?? "—"])), badgeXp };
}

console.table(targets.map(level => ({ level, xp: xpThreshold(level) })));
console.log("Dias corridos a partir da entrada no clube. Início do calendário simulado em janeiro de 2027.");
console.table(Object.entries(profiles).flatMap(([profile, cadence]) => [false, true].map(withBadges => ({
  profile, conquistas: withBadges ? "sim" : "não", ...simulate(cadence, withBadges),
}))));
