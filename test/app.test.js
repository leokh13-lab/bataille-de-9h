import test from "node:test";
import assert from "node:assert/strict";
import { createECDH, randomBytes, webcrypto as wc } from "node:crypto";
import * as ece from "http_ece";
import worker, { Abonnes, abonnementValide, messageDu } from "../src/index.js";
import { DERNIER_JOUR, aParis, jourCourant, batailleDu, decaler } from "../src/calendrier.js";
import { batailles } from "../src/batailles.js";
import { existsSync } from "node:fs";
import { images } from "../src/images.js";
import { images2 } from "../src/images2.js";
import { forces } from "../src/forces.js";
import { deB64url } from "../src/push.js";

function telephone(id) {
  const ecdh = createECDH("prime256v1"); ecdh.generateKeys();
  const auth = randomBytes(16);
  return { ecdh, auth, abo: { endpoint: "https://web.push.apple.com/" + id,
    keys: { p256dh: ecdh.getPublicKey("base64url"), auth: auth.toString("base64url") } } };
}

async function registre() {
  const m = new Map();
  let pret;
  const storage = {
    get: async (k) => m.get(k), put: async (k, v) => void m.set(k, v), delete: async (k) => m.delete(k),
    list: async ({ prefix }) => new Map([...m].filter(([k]) => k.startsWith(prefix))),
  };
  const r = new Abonnes({ storage, blockConcurrencyWhile: (f) => (pret = f()) });
  await pret;
  return { r, m };
}
const poster = (r, abo, method = "POST") =>
  r.fetch(new Request("https://appli.exemple/api/abonnement", { method, body: JSON.stringify(abo) }));

function simulerPush(t, statut) {
  const appels = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    appels.push({ url, init });
    return new Response(null, { status: statut(url) });
  });
  return appels;
}

test("9h à Paris, été comme hiver", () => {
  assert.equal(aParis(new Date("2027-01-15T08:00:00Z")).heure, 9);
  assert.equal(aParis(new Date("2027-07-15T07:00:00Z")).heure, 9);
  assert.equal(jourCourant(new Date("2027-01-15T07:59:00Z")), "2027-01-14");
  assert.equal(jourCourant(new Date("2027-01-15T08:00:00Z")), "2027-01-15");
});

test("le planning n'envoie qu'au créneau de 9h", async () => {
  const jours = [];
  const env = { ABONNES: { idFromName: (n) => n, get: () => ({ fetch: async (_, i) => { jours.push(i.body); return new Response("ok"); } }) } };
  for (const h of ["2027-01-15T07:00Z", "2027-01-15T08:00Z", "2027-04-15T07:00Z", "2027-04-15T08:00Z"])
    await worker.scheduled({ scheduledTime: Date.parse(h) }, env);
  assert.deepEqual(jours, ["2027-01-15", "2027-04-15"]);
});

test("batailles complètes, uniques, messages assez courts", () => {
  assert.equal(new Set(batailles.map((b) => b.nom)).size, batailles.length);
  batailles.forEach((b, i) => {
    for (const [k, v] of Object.entries(b)) assert.ok(v?.length, `${b.nom} : ${k}`);
    assert.equal(Object.keys(b).length, 10);
    assert.ok(b.accroche.length <= 120, b.nom);
    assert.equal(batailleDu(decaler("2026-12-24", i)), b);
  });
  assert.equal(batailleDu("2026-12-23"), null);
});

test("images : bataille connue, fichier présent, crédit et source", () => {
  const noms = new Set(batailles.map((b) => b.nom));
  for (const [nom, i] of [...Object.entries(images), ...Object.entries(images2)]) {
    assert.ok(noms.has(nom), nom);
    assert.ok(existsSync(`public${i.src}`), nom);
    assert.ok(i.legende && /^.+, .+$/.test(i.credit), nom);
    assert.match(i.page, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/, nom);
  }
});

test("secondes images : dimensions et légende propre", () => {
  for (const [nom, i] of Object.entries(images2)) {
    assert.ok(i.largeur > 0 && i.hauteur > 0, nom);
    assert.notEqual(i.src, images[nom]?.src, nom);
    assert.notEqual(i.page, images[nom]?.page, `${nom} : deux fois la même image`);
  }
});

test("forces en présence : deux camps complets pour chaque bataille", async () => {
  assert.deepEqual(Object.keys(forces), batailles.map((b) => b.nom));
  for (const [nom, camps] of Object.entries(forces)) {
    assert.equal(camps.length, 2, nom);
    for (const camp of camps) {
      assert.equal(camp.length, 4, nom);
      for (const c of camp) assert.ok(c.length > 1 && c.length < 100, `${nom} : ${c}`);
    }
  }
  const { bataille } = await (await worker.fetch(new Request("https://x/api/bataille?jour=2026-12-24"), {})).json();
  assert.deepEqual(bataille.forces, forces[bataille.nom]);
});

test("après la dernière bataille : aucune répétition, aucun envoi", async () => {
  assert.equal(batailles.length, 365);
  assert.equal(DERNIER_JOUR, "2027-12-23");
  assert.equal(batailleDu(decaler(DERNIER_JOUR, 1)), null);
  assert.equal(jourCourant(new Date("2028-08-01T12:00:00Z")), DERNIER_JOUR);
  const jours = [];
  const env = { ABONNES: { idFromName: (n) => n, get: () => ({ fetch: async (_, i) => { jours.push(i.body); return new Response("ok"); } }) } };
  for (const h of ["2027-12-23T08:00Z", "2027-12-24T08:00Z"]) await worker.scheduled({ scheduledTime: Date.parse(h) }, env);
  assert.deepEqual(jours, [DERNIER_JOUR]);
});

test("l'API ne dévoile pas les jours futurs", async () => {
  const appel = (q) => worker.fetch(new Request("https://x/api/bataille" + q), {});
  assert.equal((await appel("?jour=2999-01-01")).status, 404);
  assert.equal((await appel("?jour=2026-99-99")).status, 404);
  assert.equal((await worker.fetch(new Request("https://x/diffuser", { method: "POST" }), {})).status, 404);
});

test("refuse les adresses qui ne sont pas des services de push", () => {
  const { abo } = telephone("a");
  assert.ok(abonnementValide(abo));
  for (const endpoint of ["https://exemple.com/x", "http://web.push.apple.com/x", "https://push.apple.com.pirate.fr/x"])
    assert.ok(!abonnementValide({ ...abo, endpoint }));
  assert.ok(!abonnementValide(null));
});

test("inscription : message déchiffrable par le téléphone et signature valide", async (t) => {
  const { r } = await registre();
  const tel = telephone("a");
  const appels = simulerPush(t, () => 201);
  assert.equal((await poster(r, tel.abo)).status, 200);
  assert.equal((await poster(r, tel.abo)).status, 200);
  assert.equal(appels.length, 1, "pas de seconde bienvenue");

  const { body, headers } = appels[0].init;
  const clair = ece.decrypt(Buffer.from(body), { version: "aes128gcm", privateKey: tel.ecdh, authSecret: tel.auth.toString("base64url") });
  assert.deepEqual(JSON.parse(clair), messageDu(jourCourant(new Date())));

  const [, jwt, k] = headers.Authorization.match(/^vapid t=(.+), k=(.+)$/);
  const [h, p, s] = jwt.split(".");
  const cle = await wc.subtle.importKey("raw", deB64url(k), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  assert.ok(await wc.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, cle, deB64url(s), Buffer.from(h + "." + p)));
  const infos = JSON.parse(Buffer.from(p, "base64url"));
  assert.equal(infos.aud, "https://web.push.apple.com");
  assert.equal(infos.sub, "https://appli.exemple");
});

test("essai : renvoie une notification, et dit pourquoi quand ça échoue", async (t) => {
  const { r } = await registre();
  const { abo } = telephone("a");
  let statut = 403;
  const appels = simulerPush(t, () => statut);
  const rate = await poster(r, abo);
  assert.equal(rate.status, 502);
  assert.match((await rate.json()).erreur, /403/);
  statut = 201;
  assert.equal((await poster(r, abo)).status, 200);
  assert.equal(appels.length, 2, "une bienvenue ratée est retentée");
  await poster(r, { ...abo, essai: true });
  assert.equal(appels.length, 3);
  statut = 410;
  assert.equal((await (await poster(r, { ...abo, essai: true })).json()).perime, true);
});

test("diffusion : sans doublon, rattrape les échecs, oublie les applis supprimées", async (t) => {
  const { r, m } = await registre();
  let statuts = {};
  const appels = simulerPush(t, (u) => statuts[u.split("/").pop()] ?? 201);
  for (const id of ["ok", "panne", "parti"]) await poster(r, telephone(id).abo);
  appels.length = 0;
  statuts = { panne: 500, parti: 410 };
  assert.deepEqual(await r.diffuser("2027-02-01"), { envoyees: 1, echecs: 2 });
  statuts = {};
  assert.deepEqual(await r.diffuser("2027-02-01"), { envoyees: 1, echecs: 0 });
  assert.equal(appels.length, 4);
  assert.equal([...m.keys()].filter((k) => k.startsWith("abo:")).length, 2);
});

test("désinscription", async (t) => {
  const { r } = await registre();
  simulerPush(t, () => 201);
  const { abo } = telephone("a");
  await poster(r, abo);
  assert.equal((await poster(r, { endpoint: abo.endpoint }, "DELETE")).status, 200);
  assert.deepEqual(await r.diffuser("2027-02-01"), { envoyees: 0, echecs: 0 });
});
