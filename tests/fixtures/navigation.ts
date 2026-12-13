import type { Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
const person = (id = "navigation-a") => ({ id, name: id, nickname: null, profile: "{}", avatar: null, cover: null });
const progress = { xp: 0, level: 1, title: "Jogador", badgeCount: 0, badgeCodes: [], credential: { number: 1, joined: 1700000000 } };
const publication = (id: number, author = "navigation-a") => ({ id, author, authorName: author, body: "Navigation publication " + id, images: id === 1 ? [1] : [], mentions: [], likes: 0, comments: 0, created: 1700000000 + id });
const game = (id: number) => ({ id, game: id, title: "Navigation game " + id, platform: "SNES", genre: "RPG", year: 1995, month: "2017-03", details: "{}", participants: 0, activeMembers: 1, participation: "{}", rating: null });

export async function fixture(page: Page) {
  const calls: string[] = [];
  const state = { owner: "navigation-a", denied: 0, membership: false, delayProgress: false, release: (() => {}) as () => void, lateStatus: 200,
    likes: 0, saved: false, comments: 0, deleted: [] as number[] };
  const photo = await readFile("tests/fixtures/gameplay.png");
  await page.addInitScript(() => {
    const created = new Set<string>(), revoked = new Set<string>();
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = blob => { const url = create(blob); created.add(url); return url; };
    URL.revokeObjectURL = url => { revoked.add(url); revoke(url); };
    Object.assign(window, { navigationURLs: { created, revoked } });
  });
  await page.route("**/api/**", async route => {
    const url = new URL(route.request().url()), path = url.pathname;
    calls.push(route.request().method() + " " + path + url.search);
    const json = (value: unknown, status = 200) => route.fulfill({ status, json: value });
    if (path === "/api/me") return json({ ...person(state.owner), role: "member", status: "active" });
    if (path === "/api/auth/sign-in/email") { state.owner = "navigation-b"; return json({}); }
    if (path === "/api/auth/sign-out") return json({});
    if (path === "/api/providers") return json({});
    if (path === "/api/images/1") return route.fulfill({ contentType: "image/png", body: photo });
    if (path === "/api/posts") return json({ items: [publication(1, url.searchParams.get("author") ?? state.owner), ...Array.from({ length: 15 }, (_, i) => publication(i + 2, url.searchParams.get("author") ?? state.owner))]
      .filter(post => !state.deleted.includes(post.id)).map(post => ({ ...post, likes: state.likes, likedByMe: state.likes > 0, comments: state.comments, savedByMe: state.saved })), next: null, revision: 1 });
    if (path === "/api/posts/1/like") { state.likes = route.request().method() === "PUT" ? 1 : 0; return json({ likes: state.likes, likedByMe: state.likes > 0 }); }
    if (path === "/api/posts/1/save") { state.saved = route.request().method() === "PUT"; return json({ saved: state.saved }); }
    if (path === "/api/posts/1/comments") {
      if (route.request().method() === "POST") { state.comments++; return json({ id: 123, comments: state.comments }); }
      return json([]);
    }
    if (path === "/api/posts/1" && route.request().method() === "DELETE") { state.deleted.push(1); return json({ changes: 1 }); }
    if (path === "/api/posts/updates") return json({ revision: 1, posts: [], deleted: [], reset: false });
    if (/\/progress-summary$/.test(path)) {
      if (state.delayProgress && path.includes("navigation-a")) {
        await new Promise<void>(resolve => { state.release = resolve; });
        return json(state.lateStatus === 200 ? progress : { error: "Expired old response" }, state.lateStatus).catch(() => {});
      }
      return json(progress);
    }
    if (path === "/api/members") return json([person(state.owner), person("other-a"), person("other-b")]);
    if (/^\/api\/members\/[^/]+$/.test(path)) return json(person(path.split("/").at(-1)));
    if (path === "/api/club/month") return state.denied ? json({ error: "Access denied", ...(state.membership ? { code: "member_inactive" } : {}) }, state.denied) : json({ cycle: null, meeting: null, poll: null, draw: null });
    if (path === "/api/cycles/current") return json(game(1));
    if (/^\/api\/(?:games|cycles)\/\d+$/.test(path)) return json(game(Number(path.split("/").at(-1))));
    if (path === "/api/catalog") return json({ enabled: false });
    if (path === "/api/collection") {
      const before = Number(url.searchParams.get("before")) || 0;
      return json({ items: Array.from({ length: 30 }, (_, i) => ({ id: before + i + 1, provider: "club", cycle: null, title: "Navigation game " + (before + i + 1), cover: null, status: null, wishlist: 0, favorite: 1, rating: null, review: null })), next: before ? null : 30, counts: { all: 60, favorite: 60, want: 0 } });
    }
    if (path === "/api/archive") return json(Array.from({ length: 30 }, (_, i) => game(url.searchParams.has("before") ? 100 + i : i + 1)));
    if (path === "/api/game-lists") return json({ items: [] });
    if (path === "/api/progression/summary") return json({ xp: 0 });
    if (/^\/api\/(notifications|celebrations|settings|cycles\/open|polls|games|hall)$/.test(path)) return json([]);
    if (/\/achievements$|\/history$|\/meetings$/.test(path)) return json([]);
    return json(null);
  });
  return { calls, state };
}
