self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
// A sessão e os dados privados exigem conexão. Só a página de indisponibilidade é sintética.
self.addEventListener("fetch", (event) => {
  if (
    event.request.mode === "navigate" &&
    new URL(event.request.url).pathname === "/"
  ) {
    event.respondWith(
      fetch(event.request).catch(
        () =>
          new Response("Clube dos Gamers — conecte-se para acessar o clube.", {
            headers: { "Content-Type": "text/plain;charset=utf-8" },
          }),
      ),
    );
  }
});
