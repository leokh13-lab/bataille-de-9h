import { genererCles, envoyer, deB64url } from "./push.js";
import { images } from "./images.js";
import { images2 } from "./images2.js";
import { forces } from "./forces.js";
import { lieux } from "./lieux.js";
import { questionDu, jouer, nommer, classement } from "./jeu.js";
import { HEURE, PREMIER_JOUR, aParis, jourCourant, decaler, batailleDu, numeroDu } from "./calendrier.js";

// Limite du forfait gratuit Cloudflare : 50 requêtes sortantes par exécution.
const MAX_ABONNES = 45;
const SERVICES_PUSH = [/\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

const json = (corps, status = 200) =>
  Response.json(corps, { status, headers: { "Cache-Control": "no-store" } });

// N'accepte que les vrais services de push, pour que personne ne fasse appeler
// une adresse arbitraire par le serveur.
export function abonnementValide(a) {
  try {
    const url = new URL(a.endpoint);
    return url.protocol === "https:" && a.endpoint.length < 1500
      && SERVICES_PUSH.some((s) => s.test(url.hostname))
      && deB64url(a.keys.p256dh).length === 65
      && deB64url(a.keys.auth).length === 16;
  } catch {
    return false;
  }
}

export function messageDu(jour) {
  const b = batailleDu(jour);
  return { titre: `⚔️ ${b.nom} (${b.annee})`, texte: b.accroche, jour };
}

// Une bataille n'est visible qu'une fois son jour venu.
export function visible(jour) {
  const valide = /^\d{4}-\d{2}-\d{2}$/.test(jour) && !Number.isNaN(Date.parse(jour)) && jour <= jourCourant(new Date());
  return valide ? batailleDu(jour) : null;
}

function archives() {
  const liste = [];
  for (let jour = jourCourant(new Date()); jour >= PREMIER_JOUR; jour = decaler(jour, -1)) {
    const b = batailleDu(jour);
    liste.push({ jour, nom: b.nom, annee: b.annee, lieu: b.lieu, image: (images[b.nom] ?? images2[b.nom])?.src });
  }
  return liste;
}

const html = (t) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Lien partagé : les messageries y lisent un aperçu de la bataille, puis on ouvre l'appli.
function apercu(jour, origine) {
  const b = visible(jour);
  if (!b) return Response.redirect(origine + "/", 302);
  const image = (images[b.nom] ?? images2[b.nom])?.src ?? "/icone-512.png";
  const cible = "/?jour=" + jour;
  return new Response(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${html(b.nom)}</title>
<meta name="robots" content="noindex"><meta name="viewport" content="width=device-width">
<meta property="og:type" content="article"><meta property="og:site_name" content="La Bataille de 9h">
<meta property="og:title" content="${html(`${b.nom} (${b.annee})`)}"><meta property="og:description" content="${html(b.accroche)}">
<meta property="og:image" content="${html(origine + image)}"><meta name="twitter:card" content="summary_large_image">
<script>location.replace("${cible}")</script></head><body><a href="${cible}">Lire la bataille</a></body></html>`,
  { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/bataille" && request.method === "GET") {
      const dernier = jourCourant(new Date());
      const jour = url.searchParams.get("jour") || dernier;
      const bataille = visible(jour);
      if (!bataille) return json({ erreur: "Pas de bataille à cette date." }, 404);
      const veille = decaler(jour, -1);
      const [latitude, longitude, article] = lieux[bataille.nom];
      return json({
        jour,
        bataille: { ...bataille, forces: forces[bataille.nom], image: images[bataille.nom], image2: images2[bataille.nom],
          latitude, longitude, article, carte: `/cartes/${String(numeroDu(jour)).padStart(3, "0")}.svg` },
        quiz: { ...questionDu(jour), compte: jour === dernier },
        precedent: batailleDu(veille) ? veille : null,
        suivant: jour < dernier ? decaler(jour, 1) : null,
      });
    }
    if (url.pathname === "/api/archives" && request.method === "GET") return json(archives());
    const partage = url.pathname.match(/^\/b\/([\d-]{10})$/);
    if (partage) return apercu(partage[1], url.origin);
    if (/^\/api\/(quiz|joueur|classement)$/.test(url.pathname) && request.method === "POST") return registre(env).fetch(request);
    if (url.pathname === "/api/cle" || url.pathname === "/api/abonnement") {
      return registre(env).fetch(request);
    }
    return json({ erreur: "Introuvable." }, 404);
  },

  async scheduled(event, env) {
    const { jour, heure } = aParis(new Date(event.scheduledTime));
    if (heure !== HEURE) return;
    if (!batailleDu(jour)) return console.warn("Plus de bataille à envoyer : compléter src/batailles.js");
    const r = await registre(env).fetch("https://interne/diffuser", { method: "POST", body: jour });
    console.log("Envoi du", jour, await r.text());
  },
};

const registre = (env) => env.ABONNES.get(env.ABONNES.idFromName("principal"));

// Objet unique qui garde les clés VAPID et la liste des abonnés.
export class Abonnes {
  constructor(state) {
    this.stockage = state.storage;
    state.blockConcurrencyWhile(async () => {
      this.cles = await this.stockage.get("cles");
      if (!this.cles) {
        this.cles = await genererCles();
        await this.stockage.put("cles", this.cles);
      }
    });
  }

  async fetch(request) {
    const { pathname, origin } = new URL(request.url);
    // Inaccessible du public : le Worker ne relaie que /api/cle et /api/abonnement.
    if (pathname === "/diffuser") return json(await this.diffuser(await request.text()));
    if (pathname === "/api/cle") return json({ cle: this.cles.publique });

    const corps = await request.json().catch(() => null);
    if (/^\/api\/(quiz|joueur|classement)$/.test(pathname)) return this.jeu(pathname, corps);
    if (request.method === "POST") return this.abonner(corps, origin);
    if (request.method === "DELETE" && typeof corps?.endpoint === "string") {
      await this.stockage.delete(await cleDe(corps.endpoint));
      return json({ ok: true });
    }
    return json({ erreur: "Requête invalide." }, 400);
  }

  async jeu(chemin, corps) {
    if (!/^[0-9a-f]{32}$/.test(corps?.joueur)) return json({ erreur: "Requête invalide." }, 400);
    try {
      if (chemin === "/api/joueur") await nommer(this.stockage, corps.joueur, corps.nom);
      const reponse = chemin === "/api/quiz"
        ? await jouer(this.stockage, corps, visible(corps.jour) && corps.jour === jourCourant(new Date()), !!visible(corps.jour)) : {};
      return json({ ...reponse, ...await classement(this.stockage, corps.joueur) });
    } catch (e) {
      if (!e.public) throw e;
      return json({ erreur: e.message }, 400);
    }
  }

  async abonner(corps, origine) {
    if (!abonnementValide(corps)) return json({ erreur: "Abonnement invalide." }, 400);
    const cle = await cleDe(corps.endpoint);
    const connu = await this.stockage.get(cle);
    // Déjà servi : pas de seconde bienvenue, sauf si la personne demande un essai.
    if (connu?.dernier && !corps.essai) return json({ ok: true });
    if (!connu && (await this.stockage.list({ prefix: "abo:" })).size >= MAX_ABONNES) {
      return json({ erreur: "La liste est complète." }, 409);
    }
    await this.stockage.put("origine", origine);
    const abonne = { endpoint: corps.endpoint, keys: { p256dh: corps.keys.p256dh, auth: corps.keys.auth } };
    await this.stockage.put(cle, abonne);
    const r = await this.notifier(cle, abonne, jourCourant(new Date()), origine);
    return r.ok ? json({ ok: true })
      : json({ erreur: `La notification n'est pas partie (${r.detail}).`, perime: r.perime }, 502);
  }

  async diffuser(jour) {
    const origine = await this.stockage.get("origine");
    const abonnes = [...await this.stockage.list({ prefix: "abo:" })].filter(([, a]) => a.dernier !== jour);
    const resultats = await Promise.all(abonnes.map(([cle, a]) => this.notifier(cle, a, jour, origine)));
    return { envoyees: resultats.filter((r) => r.ok).length, echecs: resultats.filter((r) => !r.ok).length };
  }

  async notifier(cle, abonne, jour, origine) {
    try {
      const r = await envoyer(abonne, messageDu(jour), this.cles, origine);
      if (r.ok) {
        // Relit avant d'écrire : la personne a pu se désabonner pendant l'envoi.
        if (await this.stockage.get(cle)) await this.stockage.put(cle, { ...abonne, dernier: jour });
        return { ok: true };
      }
      const detail = `${r.status} ${(await r.text()).slice(0, 200)}`.trim();
      console.error("Push refusé", detail);
      // 404 / 410 : l'appli a été supprimée du téléphone.
      const perime = r.status === 404 || r.status === 410;
      if (perime) await this.stockage.delete(cle);
      return { ok: false, perime, detail };
    } catch (e) {
      console.error("Push impossible", e.message);
      return { ok: false, perime: false, detail: e.message };
    }
  }
}

async function cleDe(endpoint) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  return "abo:" + [...new Uint8Array(h)].map((o) => o.toString(16).padStart(2, "0")).join("");
}
