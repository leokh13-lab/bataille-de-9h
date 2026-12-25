self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  const m = e.data ? e.data.json() : { titre: "La Bataille de 9h", texte: "Ta bataille du jour est arrivée." };
  e.waitUntil(self.registration.showNotification(m.titre, {
    body: m.texte, icon: "/icone-192.png", tag: "bataille-" + m.jour, data: { jour: m.jour },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const jour = e.notification.data?.jour;
  e.waitUntil((async () => {
    const [page] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (page) {
      page.postMessage({ jour });
      return page.focus();
    }
    return self.clients.openWindow(jour ? "/?jour=" + jour : "/");
  })());
});
