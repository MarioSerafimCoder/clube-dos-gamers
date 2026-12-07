const CACHE = "clube-dos-gamers-static-v4";
const CATALOG_IMAGES = "clube-dos-gamers-igdb-images-v1";
const imageValidity = 30 * 86400000;
const maxCatalogImages = 120;
let imageWrites = Promise.resolve();
function igdbImage(request, url) {
  return request.mode === "cors" && request.destination === "image" &&
    url.origin === "https://images.igdb.com" && !url.search &&
    /^\/igdb\/image\/upload\/t_(cover_small|cover_big|screenshot_med|screenshot_huge)\/[a-z0-9]+\.jpg$/.test(url.pathname);
}
async function catalogImage(request, event) {
  const cache = await caches.open(CATALOG_IMAGES).catch(() => undefined);
  const hit = await cache?.match(request).catch(() => undefined);
  if (hit && Date.now() - Number(hit.headers.get("X-Club-Cached-At")) < imageValidity) {
    // Cache API insertion order implements bounded LRU without changing freshness.
    imageWrites = imageWrites.then(async () => { await cache.delete(request); await cache.put(request, hit.clone()); }).catch(() => {});
    event.waitUntil(imageWrites);
    return hit;
  }
  async function refresh() {
    const response = await fetch(request, { cache: "no-cache", credentials: "omit", redirect: "follow" });
    if (!response.ok) return response;
    if (!cache || response.type !== "cors" || !response.headers.get("Content-Type")?.startsWith("image/")) return response;
    const copy = response.clone();
    imageWrites = imageWrites.then(async () => {
      const blob = await copy.blob();
      if (blob.size > 2_000_000) return;
      const keys = await cache.keys();
      for (const key of keys.slice(0, Math.max(0, keys.length - maxCatalogImages + 1))) await cache.delete(key);
      await cache.put(request, new Response(blob, {
        headers: { "Content-Type": blob.type, "X-Club-Cached-At": String(Date.now()) },
      }));
    }).catch(() => {});
    event.waitUntil(imageWrites);
    return response;
  }
  if (!hit) return refresh();
  event.waitUntil(refresh().catch(() => {}));
  return hit;
}
const SHELL = ["/offline", "/offline.css", "/design/retro-crt.svg"];
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith("clube-dos-gamers-static-") && key !== CACHE,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (request.method === "GET" && igdbImage(request, url)) {
    event.respondWith(catalogImage(request, event));
    return;
  }
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/cdn-cgi/")
  )
    return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("/offline")));
    return;
  }
  if (!/^\/(assets\/|design\/|icon|offline\.|theme-bootstrap\.js$)/.test(url.pathname)) return;
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          const type = response.headers.get("Content-Type") || "";
          const valid = url.pathname.endsWith(".js") ? /javascript/.test(type)
            : url.pathname.endsWith(".css") ? /text\/css/.test(type)
            : /^(image\/|font\/|application\/font)/.test(type);
          if (response.ok && valid && response.type !== "opaque") {
            const copy = response.clone();
            event.waitUntil(
              caches.open(CACHE).then((cache) => cache.put(request, copy)),
            );
          }
          return response;
        }),
    ),
  );
});
self.addEventListener("message", (event) => {
  if (event.data?.type === "LOGOUT")
    event.waitUntil(
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter(
                (key) =>
                  key.startsWith("clube-dos-gamers-") &&
                  key !== CATALOG_IMAGES &&
                  !key.startsWith("clube-dos-gamers-static-"),
              )
              .map((key) => caches.delete(key)),
          ),
        ),
    );
});

self.addEventListener("push", (event) => {
  const fallback = "Você tem uma novidade no clube.";
  let data;
  try { data = event.data?.json(); } catch { /* Generic copy. */ }
  event.waitUntil(self.registration.showNotification("Clube dos Gamers", {
    body: typeof data?.body === "string" ? data.body.slice(0, 140) : fallback,
    tag: typeof data?.tag === "string" ? data.tag.slice(0, 40) : "clube",
    icon: "/icon.svg",
    data: { path: typeof data?.path === "string" && /^\/#\/(?:ciclo\/\d+|encontro\/\d+|desafios\/\d+|jogos\/votacoes)$/.test(data.path)
      ? data.path : "/#/notificacoes" },
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const path = new URL(event.notification.data?.path || "/#/notificacoes", self.location.origin).href;
    const client = (await self.clients.matchAll({ type: "window" })).find((page) => new URL(page.url).origin === self.location.origin);
    if (client) {
      await client.navigate(path);
      await client.focus();
    } else await self.clients.openWindow(path);
  })());
});
