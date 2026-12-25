import { scene, lumiere } from "/scenes.js";

const $ = (id) => document.getElementById(id);
const CHAMPS = ["nom", "annee", "date", "lieu", "camps", "accroche", "contexte", "deroulement", "consequences", "anecdote"];

/* ---------- La bataille ---------- */
let voisins = {};

// Un tableau ou une photo d'époque quand il y en a un, sinon l'illustration dessinée.
function illustrer(b) {
  const l = lumiere(b), style = document.documentElement.style;
  style.setProperty("--nuit", l.pres);
  style.setProperty("--ton", l.mi);
  style.setProperty("--clair", l.loin);
  document.querySelector("meta[name=theme-color]").content = l.pres;
  $("image").innerHTML = scene(b); // SVG construit par nos soins, sans texte extérieur
  $("credit").hidden = true;
  if (!b.image) return;
  const img = new Image();
  img.alt = "";
  img.style.objectPosition = b.image.cadrage || "50% 35%";
  img.onload = () => {
    if ($("nom").textContent !== b.nom) return; // on a déjà changé de jour
    $("image").replaceChildren(img);
    $("credit-lien").textContent = b.image.credit;
    $("credit-lien").href = b.image.page;
    $("credit").hidden = false;
  };
  img.src = b.image.src;
}

async function afficher(jour) {
  try {
    const r = await fetch("/api/bataille" + (jour ? "?jour=" + encodeURIComponent(jour) : ""));
    const d = await r.json();
    if (!r.ok) throw new Error(d.erreur);
    for (const c of CHAMPS) $(c).textContent = d.bataille[c];
    illustrer(d.bataille);
    $("annee").classList.toggle("long", d.bataille.annee.length > 5);
    $("jour").textContent = new Date(d.jour + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    voisins = d;
    $("precedent").hidden = !d.precedent;
    $("suivant").hidden = !d.suivant;
    $("bataille").hidden = $("titre").hidden = $("nav").hidden = false;
    $("erreur").hidden = true;
    scrollTo(0, 0);
  } catch (e) {
    $("erreur").textContent = e instanceof TypeError ? "Pas de connexion. Vérifie ton réseau puis rouvre l'appli." : e.message;
    $("erreur").hidden = false;
  }
}
$("precedent").onclick = () => afficher(voisins.precedent);
$("suivant").onclick = () => afficher(voisins.suivant);

/* ---------- Les notifications ---------- */
const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const installee = navigator.standalone || matchMedia("(display-mode: standalone)").matches;

function carte(titre, texte, { etapes = false, bouton = false } = {}) {
  $("i-titre").textContent = titre;
  $("i-texte").textContent = texte;
  $("i-etapes").hidden = !etapes;
  $("activer").hidden = !bouton;
  $("inscription").hidden = false;
}

async function api(methode, corps) {
  const r = await fetch("/api/abonnement", {
    method: methode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps),
  });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erreur || "Le serveur ne répond pas. Réessaie.");
}

const octets = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
let sw, cle;

function proposer() {
  $("arreter").hidden = true;
  carte("Une bataille au réveil ?", "Chaque matin à 9h, heure de Paris, une grande bataille débarque sur ton écran. La première arrive tout de suite.", { bouton: true });
}

async function initialiser() {
  if (iphone && !installee) return carte("Reçois-en une chaque matin", "Installe d'abord l'appli : l'iPhone l'exige pour les notifications (iOS 16.4 ou plus récent).", { etapes: true });
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    return carte("Notifications indisponibles", iphone ? "Mets ton iPhone à jour : il faut iOS 16.4 ou plus récent." : "Ce navigateur ne gère pas les notifications. Tu peux quand même lire les batailles ici.");
  }
  await navigator.serviceWorker.register("/sw.js");
  sw = await navigator.serviceWorker.ready;
  navigator.serviceWorker.addEventListener("message", (e) => afficher(e.data.jour));
  // Chargée d'avance : iOS exige que la demande d'autorisation suive directement le toucher.
  cle = (await (await fetch("/api/cle")).json()).cle;

  if (Notification.permission === "denied") {
    return carte("Notifications bloquées", "Réactive-les dans Réglages › Notifications › Bataille 9h.");
  }
  const abo = await sw.pushManager.getSubscription();
  if (!abo) return proposer();
  $("arreter").hidden = false;
  await api("POST", abo).catch(() => {}); // réinscrit l'appareil si le serveur l'avait perdu
}

$("activer").onclick = async () => {
  $("activer").disabled = true;
  $("etat").textContent = "Activation…";
  try {
    if (await Notification.requestPermission() !== "granted") {
      throw new Error("Autorisation refusée. Tu peux la changer dans Réglages › Notifications.");
    }
    const abo = await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets(cle) });
    await api("POST", abo);
    carte("Te voilà enrôlé", "La prochaine bataille arrive à 9h, heure de Paris.");
    $("etat").textContent = "";
    $("arreter").hidden = false;
  } catch (e) {
    $("etat").textContent = e.message;
  }
  $("activer").disabled = false;
};

$("arreter").onclick = async () => {
  try {
    const abo = await sw.pushManager.getSubscription();
    if (abo) { await api("DELETE", { endpoint: abo.endpoint }); await abo.unsubscribe(); }
    proposer();
    $("etat").textContent = "Notifications arrêtées.";
  } catch (e) {
    proposer();
    $("etat").textContent = e.message;
  }
};

$("partager").onclick = async () => {
  const lien = { title: "La Bataille de 9h", text: "Une grande bataille de l'histoire, racontée chaque matin à 9h. Ça se lit le temps d'un café.", url: location.origin };
  try {
    if (navigator.share) await navigator.share(lien);
    else { await navigator.clipboard.writeText(lien.url); $("partager").textContent = "Lien copié"; }
  } catch { /* partage annulé */ }
};

afficher(new URLSearchParams(location.search).get("jour"));
initialiser().catch(() => carte("Connexion impossible", "Rouvre l'appli dans un instant pour gérer les notifications."));
// Une appli iOS reste ouverte en arrière-plan : on rafraîchit si on y revient un autre jour.
let vuLe = new Date().toDateString();
document.addEventListener("visibilitychange", () => {
  const ajd = new Date().toDateString();
  if (!document.hidden && ajd !== vuLe) { vuLe = ajd; afficher(); }
});
