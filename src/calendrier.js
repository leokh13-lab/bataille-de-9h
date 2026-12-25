import { batailles } from "./batailles.js";

export const HEURE = 9;
const PREMIER_JOUR = "2026-12-24";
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

// La bataille du jour n'est dévoilée qu'à 9h : avant, on reste sur celle de la veille.
export function jourCourant(date) {
  const { jour, heure } = aParis(date);
  return heure < HEURE ? decaler(jour, -1) : jour;
}

export function batailleDu(jour) {
  const n = Math.round((Date.parse(jour) - Date.parse(PREMIER_JOUR)) / JOUR_MS);
  return n >= 0 ? batailles[n % batailles.length] : null;
}
