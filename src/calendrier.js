import { batailles } from "./batailles.js";

export const HEURE = 9;
export const PREMIER_JOUR = "2026-12-24";
const JOUR_MS = 86400000;

const format = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris", hourCycle: "h23",
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit",
});

export function aParis(date) {
  const p = Object.fromEntries(format.formatToParts(date).map((x) => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, heure: Number(p.hour) };
}

export function decaler(jour, n) {
  return new Date(Date.parse(jour) + n * JOUR_MS).toISOString().slice(0, 10);
}

// Dernier jour couvert : ensuite, l'appli reste dessus et n'envoie plus rien, plutôt que de se répéter.
export const DERNIER_JOUR = decaler(PREMIER_JOUR, batailles.length - 1);

// La bataille du jour n'est dévoilée qu'à 9h : avant, on reste sur celle de la veille.
export function jourCourant(date) {
  const { jour, heure } = aParis(date);
  const devoile = heure < HEURE ? decaler(jour, -1) : jour;
  return devoile > DERNIER_JOUR ? DERNIER_JOUR : devoile;
}

export const numeroDu = (jour) => Math.round((Date.parse(jour) - Date.parse(PREMIER_JOUR)) / JOUR_MS);

export function batailleDu(jour) {
  return batailles[numeroDu(jour)] ?? null;
}
