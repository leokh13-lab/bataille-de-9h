// Envoi Web Push : signature VAPID (RFC 8292) et chiffrement aes128gcm (RFC 8291),
// uniquement avec WebCrypto pour tourner sur Cloudflare Workers sans dépendance.

const enc = new TextEncoder();
const EC = { name: "ECDH", namedCurve: "P-256" };
const DSA = { name: "ECDSA", namedCurve: "P-256" };

export function b64url(data) {
  const bytes = new Uint8Array(data);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function deB64url(s) {
  return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
}

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) { out.set(p, i); i += p.length; }
  return out;
}

export async function genererCles() {
  const paire = await crypto.subtle.generateKey(DSA, true, ["sign", "verify"]);
  return {
    publique: b64url(await crypto.subtle.exportKey("raw", paire.publicKey)),
    privee: await crypto.subtle.exportKey("jwk", paire.privateKey),
  };
}

async function hkdf(sel, secret, info, longueur) {
  const cle = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: sel, info }, cle, longueur * 8));
}

export async function chiffrer(texte, { p256dh, auth }) {
  const clientBrut = deB64url(p256dh);
  const client = await crypto.subtle.importKey("raw", clientBrut, EC, false, []);
  const paire = await crypto.subtle.generateKey(EC, true, ["deriveBits"]);
  const serveurBrut = new Uint8Array(await crypto.subtle.exportKey("raw", paire.publicKey));
  const partage = await crypto.subtle.deriveBits({ name: "ECDH", public: client }, paire.privateKey, 256);

  const ikm = await hkdf(deB64url(auth), partage,
    concat(enc.encode("WebPush: info\0"), clientBrut, serveurBrut), 32);
  const sel = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sel, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(sel, ikm, enc.encode("Content-Encoding: nonce\0"), 12);

  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const chiffre = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce }, aes, concat(enc.encode(texte), new Uint8Array([2]))));

  const entete = new Uint8Array(5);
  new DataView(entete.buffer).setUint32(0, 4096);
  entete[4] = serveurBrut.length;
  return concat(sel, entete, serveurBrut, chiffre);
}

export async function enteteVapid(endpoint, cles, contact, maintenant = Date.now()) {
  const jwtPartie = (o) => b64url(enc.encode(JSON.stringify(o)));
  const corps = jwtPartie({ typ: "JWT", alg: "ES256" }) + "." + jwtPartie({
    aud: new URL(endpoint).origin,
    exp: Math.floor(maintenant / 1000) + 12 * 3600,
    sub: contact,
  });
  const cle = await crypto.subtle.importKey("jwk", cles.privee, DSA, false, ["sign"]);
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, cle, enc.encode(corps));
  return `vapid t=${corps}.${b64url(signature)}, k=${cles.publique}`;
}

export async function envoyer(abonnement, message, cles, contact) {
  return fetch(abonnement.endpoint, {
    method: "POST",
    redirect: "manual",
    headers: {
      Authorization: await enteteVapid(abonnement.endpoint, cles, contact),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "43200",
      Urgency: "high",
    },
    body: await chiffrer(JSON.stringify(message), abonnement.keys),
  });
}
