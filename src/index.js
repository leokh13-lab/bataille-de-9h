import { genererCles, envoyer, deB64url } from "./push.js";
import { images } from "./images.js";
import { images2 } from "./images2.js";
import { forces } from "./forces.js";
import { HEURE, aParis, jourCourant, decaler, batailleDu } from "./calendrier.js";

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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/bataille" && request.method === "GET") {
      const dernier = jourCourant(new Date());
      const jour = url.searchParams.get("jour") || dernier;
      const valide = /^\d{4}-\d{2}-\d{2}$/.test(jour) && !Number.isNaN(Date.parse(jour)) && jour <= dernier;
      const bataille = valide ? batailleDu(jour) : null;
      if (!bataille) return json({ erreur: "Pas de bataille à cette date." }, 404);
      const veille = decaler(jour, -1);
      return json({
        jour,
        bataille: { ...bataille, forces: forces[bataille.nom], image: images[bataille.nom], image2: images2[bataille.nom] },
        precedent: batailleDu(veille) ? veille : null,
        suivant: jour < dernier ? decaler(jour, 1) : null,
      });
    }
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
    if (request.method === "POST") return this.abonner(corps, origin);
    if (request.method === "DELETE" && typeof corps?.endpoint === "string") {
      await this.stockage.delete(await cleDe(corps.endpoint));
      return json({ ok: true });
    }
    return json({ erreur: "Requête invalide." }, 400);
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
