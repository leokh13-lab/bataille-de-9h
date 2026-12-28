import { quiz } from "./quiz.js";
import { batailleDu, numeroDu } from "./calendrier.js";

const MAX_JOUEURS = 200;
const refus = (message) => Object.assign(new Error(message), { public: true });

// Place de la bonne réponse : change d'un jour à l'autre, mais reste la même pour tout le monde.
export const placeDu = (jour) => ((numeroDu(jour) * 7 + 3) % 11) % 3;

export function questionDu(jour) {
  const [question, bonne, ...choix] = quiz[batailleDu(jour).nom];
  choix.splice(placeDu(jour), 0, bonne);
  return { question, choix };
}

async function joueur(stockage, id) {
  const connu = await stockage.get("joueur:" + id);
  if (connu) return connu;
  if ((await stockage.list({ prefix: "joueur:" })).size >= MAX_JOUEURS) throw refus("Le classement est complet.");
  return { nom: "", points: 0, joues: 0, dernier: null };
}

// Seule la première réponse, donnée le jour même, compte pour le classement.
export async function jouer(stockage, { joueur: id, jour, choix }, compte, existe) {
  if (!existe || ![0, 1, 2].includes(choix)) throw refus("Requête invalide.");
  const bonne = placeDu(jour);
  if (!compte) return { bonne, choix };
  const j = await joueur(stockage, id);
  if (j.dernier === jour) return { bonne, choix: j.choix };
  await stockage.put("joueur:" + id, {
    ...j, dernier: jour, choix, joues: j.joues + 1, points: j.points + (choix === bonne ? 1 : 0),
  });
  return { bonne, choix };
}

// Un nom vide retire du classement.
export async function nommer(stockage, id, brut) {
  const nom = String(brut ?? "").replace(/[\p{C}\s]+/gu, " ").trim();
  if ([...nom].length > 20) throw refus("20 caractères maximum.");
  const pareil = (a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }) === 0;
  for (const [cle, j] of await stockage.list({ prefix: "joueur:" })) {
    if (nom && cle !== "joueur:" + id && pareil(j.nom, nom)) throw refus("Ce prénom est déjà pris.");
  }
  await stockage.put("joueur:" + id, { ...await joueur(stockage, id), nom });
}

export async function classement(stockage, id) {
  const tous = [...await stockage.list({ prefix: "joueur:" })];
  const moi = tous.find(([cle]) => cle === "joueur:" + id)?.[1];
  return {
    nom: moi?.nom ?? "", points: moi?.points ?? 0, joues: moi?.joues ?? 0,
    classement: tous.filter(([, j]) => j.nom && j.joues)
      .sort(([, a], [, b]) => b.points - a.points || a.joues - b.joues || a.nom.localeCompare(b.nom, "fr"))
      .map(([cle, j]) => ({ nom: j.nom, points: j.points, joues: j.joues, moi: cle === "joueur:" + id })),
  };
}
