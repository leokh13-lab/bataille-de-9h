// Lecture hors connexion : on préfère toujours le réseau, et on garde une copie au cas où.
const COPIES = "copies-1", MEDIAS = "medias-1", MAX_MEDIAS = 90;
const COQUILLE = ["/", "/app.js", "/scenes.js", "/style.css", "/manifest.webmanifest", "/icone-192.png"];
const media = (url) => /^\/(img|cartes)\//.test(url.pathname);

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(COPIES).then((c) => c.addAll(COQUILLE)));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

async function garderMedia(url) {
  const c = await caches.open(MEDIAS);
  const connu = await c.match(url);
  if (connu) return connu;
  const r = await fetch(url);
  if (r.ok) {
    await c.put(url, r.clone());
    const cles = await c.keys();
    await Promise.all(cles.slice(0, Math.max(0, cles.length - MAX_MEDIAS)).map((k) => c.delete(k)));
  }
  return r;
}

async function garder(requete, cle) {
  const r = await fetch(requete);
  if (r.ok) {
    const c = await caches.open(COPIES);
    await c.put(cle, r.clone());
    // La bataille du jour doit aussi se retrouver par sa date.
    if (cle === "/api/bataille") await c.put("/api/bataille?jour=" + (await r.clone().json()).jour, r.clone());
  }
  return r;
}

// Réseau lent (métro) : au bout de 4 secondes, la copie passe devant.
async function repondre(requete, cle) {
  const reseau = garder(requete, cle);
  const copie = await (await caches.open(COPIES)).match(cle);
  if (!copie) return reseau;
  return Promise.race([reseau.catch(() => copie), new Promise((ok) => setTimeout(ok, 4000, copie))]);
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (media(url)) return e.respondWith(garderMedia(url.pathname));
  if (e.request.mode === "navigate") {
    if (url.pathname === "/") e.respondWith(repondre(e.request, "/"));
    return;
  }
  if (COQUILLE.includes(url.pathname)) e.respondWith(repondre(e.request, url.pathname));
  else if (/^\/api\/(bataille|archives)$/.test(url.pathname)) e.respondWith(repondre(e.request, url.pathname + url.search));
});

// À la réception, on range la bataille du jour : elle s'ouvrira même sans réseau.
async function preparer() {
  const { bataille: b } = await (await garder("/api/bataille", "/api/bataille")).json();
  await Promise.all([b.carte, b.image?.src, b.image2?.src].filter(Boolean).map(garderMedia));
}

self.addEventListener("push", (e) => {
  const m = e.data ? e.data.json() : { titre: "La Bataille de 9h", texte: "Ta bataille du jour est arrivée." };
  const montrer = self.registration.showNotification(m.titre, {
    body: m.texte, icon: "/icone-192.png", data: { jour: m.jour },
  });
  e.waitUntil(Promise.all([montrer, preparer().catch(() => {})]));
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
