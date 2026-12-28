import { scene, lumiere } from "/scenes.js";

const $ = (id) => document.getElementById(id);
const CHAMPS = ["nom", "annee", "date", "lieu", "camps", "accroche", "contexte", "deroulement", "consequences", "anecdote"];
// Évite de couper « guillemets », ponctuation haute et milliers en bout de ligne.
const insecable = (t) => t.replace(/« /g, "«\u00a0").replace(/ ([»!?:;%])/g, "\u00a0$1").replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0");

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
  illustrerRecit(b);
  if (!b.image) return;
  const img = new Image();
  img.alt = "";
  img.style.objectPosition = b.image.cadrage || "50% 35%";
  img.onload = () => {
    if ($("nom").textContent !== b.nom) return; // on a déjà changé de jour
    $("image").replaceChildren(img);
    $("legende").textContent = b.image.legende === "Image" ? "Image du haut ·" : `Image du haut : ${b.image.legende} ·`;
    $("credit-lien").textContent = b.image.credit;
    $("credit-lien").href = b.image.page;
    $("credit").hidden = false;
  };
  img.src = b.image.src;
}

// La seconde image, au milieu du récit, avec sa légende et son crédit dessous.
function illustrerRecit(b) {
  const cadre = $("image2");
  cadre.hidden = true;
  cadre.replaceChildren();
  if (!b.image2) return;
  const img = new Image(b.image2.largeur, b.image2.hauteur);
  img.alt = "";
  img.onerror = () => { if (cadre.contains(img)) cadre.hidden = true; };
  const credit = document.createElement("a");
  Object.assign(credit, { href: b.image2.page, target: "_blank", rel: "noopener", textContent: b.image2.credit });
  const legende = document.createElement("figcaption");
  legende.append(b.image2.legende, " · ", credit);
  cadre.append(img, legende);
  cadre.hidden = false;
  img.src = b.image2.src;
}

// Une colonne par camp : nom, chefs, effectifs, pertes.
function comparer(forces) {
  forces.forEach((camp, colonne) => {
    document.querySelectorAll("table tr").forEach((ligne, i) => { ligne.children[colonne + 1].textContent = camp[i]; });
  });
}

async function afficher(jour) {
  try {
    const r = await fetch("/api/bataille" + (jour ? "?jour=" + encodeURIComponent(jour) : ""));
    const d = await r.json();
    if (!r.ok) throw new Error(d.erreur);
    for (const c of CHAMPS) $(c).textContent = c === "nom" ? d.bataille[c] : insecable(d.bataille[c]);
    comparer(d.bataille.forces);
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

function carte(titre, texte, { etapes = false, bouton = false, essai = false } = {}) {
  $("i-titre").textContent = titre;
  $("i-texte").textContent = texte;
  $("i-etapes").hidden = !etapes;
  $("activer").hidden = !bouton;
  $("essayer").hidden = !essai;
  $("inscription").hidden = false;
}

async function api(methode, corps) {
  const r = await fetch("/api/abonnement", {
    method: methode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps),
  });
  if (r.ok) return;
  const d = await r.json().catch(() => ({}));
  throw Object.assign(new Error(d.erreur || "Le serveur ne répond pas. Réessaie."), { perime: d.perime });
}

const octets = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
let sw, cle;

function proposer() {
  $("arreter").hidden = true;
  carte("Une bataille au réveil ?", "Chaque matin à 9h, heure de Paris, une grande bataille débarque sur ton écran. La première arrive tout de suite.", { bouton: true });
}

function enrole() {
  carte("Te voilà enrôlé", "La prochaine bataille arrive à 9h, heure de Paris. Un doute ? Fais un essai.", { essai: true });
  $("arreter").hidden = false;
}

const PARTIE = "C'est parti ! Si rien ne s'affiche d'ici dix secondes, regarde Réglages › Notifications › Bataille 9h, et coupe le mode Concentration.";

// L'inscription du téléphone est morte ou liée à une ancienne clé : on repart de zéro.
async function recommencer(abo) {
  await abo.unsubscribe();
  proposer();
  $("etat").textContent = "Ton inscription avait expiré. Touche « Activer » pour la refaire.";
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
  const sienne = abo.options?.applicationServerKey;
  if (sienne && String(new Uint8Array(sienne)) !== String(octets(cle))) return recommencer(abo);
  enrole();
  try {
    await api("POST", abo); // réinscrit l'appareil si le serveur l'avait perdu
  } catch (e) {
    if (e.perime) return recommencer(abo);
    $("etat").textContent = e.message;
  }
}

$("activer").onclick = async () => {
  $("activer").disabled = true;
  $("etat").textContent = "Activation…";
  try {
    if (await Notification.requestPermission() !== "granted") {
      throw new Error("Autorisation refusée. Tu peux la changer dans Réglages › Notifications.");
    }
    const abo = await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets(cle) });
    enrole();
    await api("POST", abo);
    $("etat").textContent = PARTIE;
  } catch (e) {
    $("etat").textContent = e.message;
  }
  $("activer").disabled = false;
};

$("essayer").onclick = async () => {
  $("essayer").disabled = true;
  $("etat").textContent = "Envoi…";
  let abo;
  try {
    abo = await sw.pushManager.getSubscription();
    if (!abo || Notification.permission !== "granted") {
      proposer();
      throw new Error("Les notifications ne sont plus actives. Touche « Activer ».");
    }
    await api("POST", { ...abo.toJSON(), essai: true });
    $("etat").textContent = PARTIE;
  } catch (e) {
    if (e.perime) await recommencer(abo);
    else $("etat").textContent = e.message;
  }
  $("essayer").disabled = false;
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
