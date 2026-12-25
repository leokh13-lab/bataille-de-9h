// Illustration dessinée pour chaque bataille : un décor selon l'époque et le terrain,
// une lumière et une composition qui varient d'une bataille à l'autre.
const LUMIERES = [
  { ciel: ["#f7b267", "#f4845f"], loin: "#d9705a", mi: "#9c3f4a", pres: "#3d1f33", astre: "#fff0c9" }, // crépuscule
  { ciel: ["#bfe3e0", "#f6d9a8"], loin: "#8fb7ae", mi: "#4f7f7a", pres: "#1d3a40", astre: "#fff7dc" }, // aube claire
  { ciel: ["#22305c", "#7a5c91"], loin: "#544f86", mi: "#322f5e", pres: "#141733", astre: "#f3ecd2" }, // nuit
  { ciel: ["#e9c46a", "#f3e2b3"], loin: "#d3a354", mi: "#a5662f", pres: "#4a2418", astre: "#fffbe6" }, // plein soleil
  { ciel: ["#9fb3c1", "#dfe4e2"], loin: "#8a9ca8", mi: "#566a78", pres: "#232f3a", astre: "#f7f7f0" }, // brume d'hiver
];

const NAVALES = /Lépante|Trafalgar|Midway|Salamine|Actium|Tsushima|Armada|Aboukir|Jutland|Navarin|Myeongnyang|Aigos|Égates|Falaise rouge|Dan-no-ura|vents divins|Bạch|L'Écluse|Hansando|Medway|Hougue|Cardinaux|Tchesmé|Chesapeake|Saintes|Copenhague|Hampton|Lissa|Mers el|Tarente|Bismarck|Corail|Leyte|Atlantique|Pearl|sicile|Dunkerque|Gallipoli/i;
const VILLES = /siège|chute|prise (?!de la smala|d'Aqaba)|Stalingrad|Berlin|Orléans|Constantinople|Verdun|Alésia|Jérusalem|Rome|Tyr|Acre|Bagdad|Rhodes|Metz|Vienne|Kazan|Malte|Leyde|Rochelle|Magdebourg|Maastricht|Toulon|Saragosse|Missolonghi|Sébastopol|Vicksburg|Belfort|Plevna|Khartoum|Port-Arthur|Tobrouk|Léningrad|Paris|Varsovie|Alamo|Massada|Numance|Beauvais|Calais|Château|Syracuse|Xiangyang|Tenochtitlan|Belgrade|Grenade|Osaka|Carthage|Antioche|Sumter|Puebla/i;

function hasard(texte) {
  let h = 2166136261;
  for (const c of texte) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const an = (b) => { const n = parseInt(b.annee.match(/\d+/)[0], 10); return /av\./.test(b.annee) ? -n : n; };
const g = (x, y, s, d) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(3)})">${d}</g>`;

// Un relief : une ligne de crête souple jusqu'au bas du cadre.
function relief(r, y, haut, couleur) {
  let d = `M-10 ${y}`;
  for (let x = -10; x < 810; x += 205) d += ` c60 ${(-haut * r()).toFixed(0)} 130 ${(-haut * r()).toFixed(0)} 205 ${((r() - .5) * 14).toFixed(0)}`;
  return `<path d="${d} V460 H-10Z" fill="${couleur}"/>`;
}

const corps = (c) => `<circle cy="-46" r="6" fill="${c}"/><path d="M-7-39h14l3 21-4 1 3 17h-6l-3-15-4 15h-6l3-18-3-1z" fill="${c}"/>`;
const SOLDATS = {
  antique: (c, a) => corps(c) + `<path d="M-3-56q8-7 13 5l-4 5q-2-7-9-6z" fill="${a}"/><circle cx="7" cy="-28" r="12" fill="${a}"/><circle cx="7" cy="-28" r="4" fill="${c}"/><path d="M-9 0L-3-92" stroke="${c}" stroke-width="2.4"/><path d="M-3-92l-3-2 5-12 2 13z" fill="${c}"/>`,
  medieval: (c, a) => corps(c) + `<path d="M-6-46a6 8 0 0112 0v5H-6z" fill="${c}"/><path d="M0-37h16v15q-2 9-8 12-6-3-8-12z" fill="${a}"/><path d="M8-37v27M0-26h16" stroke="${c}" stroke-width="2"/><path d="M-9 0V-96" stroke="${c}" stroke-width="2.6"/><path d="M-13-84l4-16 4 16z" fill="${c}"/>`,
  asie: (c, a) => corps(c) + `<path d="M-15-47q15-17 30 0z" fill="${a}"/><path d="M-11-36h22l4 11h-30z" fill="${a}"/><path d="M-9 0V-94" stroke="${c}" stroke-width="2.4"/><path d="M-9-94q9-7 7-19-10 6-10 19z" fill="${c}"/>`,
  mousquet: (c, a) => corps(c) + `<path d="M-7-50h14v-14H-7z" fill="${c}"/><path d="M4-64l2-9 2 10z" fill="${a}"/><path d="M-7-38l14 19M7-38L-7-19" stroke="${a}" stroke-width="2.5"/><path d="M11-8L18-78" stroke="${c}" stroke-width="2.8"/>`,
  moderne: (c, a) => corps(c) + `<path d="M-10-47q1-10 10-10t10 10z" fill="${c}"/><path d="M-8-38h-6v15h6z" fill="${a}"/><path d="M-4-20L22-42" stroke="${c}" stroke-width="3.2"/>`,
};

function drapeau(c, a, forme) {
  const toile = forme === "asie" ? "M2-150h17v62H2z" : "M2-150q18-9 32 0t30-1v33q-16 8-30 0t-32 2z";
  return `<path d="M0 0V-154" stroke="${c}" stroke-width="3"/><path d="${toile}" fill="${a}"/>`;
}

const canon = (c, a) => `<path d="M-8-22L52-42l3 9L-4-8z" fill="${c}"/><circle cx="4" cy="-14" r="15" fill="none" stroke="${c}" stroke-width="4"/><path d="M4-29V1M-11-14h30M-46 0L4-14" stroke="${c}" stroke-width="3"/><circle cx="4" cy="-14" r="3" fill="${a}"/>`;
const char = (c, a) => `<path d="M-62-10q0-12 12-12H50q12 0 12 12T50 2h-100q-12 0-12-12z" fill="${c}"/><path d="M-52-22l10-13h80l14 13z" fill="${c}"/><path d="M-24-35l6-17h34l8 17z" fill="${c}"/><path d="M12-46h68v5H12z" fill="${c}"/>${[-44, -22, 0, 22, 44].map((x) => `<circle cx="${x}" cy="-10" r="7" fill="${a}" opacity=".55"/>`).join("")}`;
const avion = (c) => `<path d="M-30 0q30-9 52-3l10-10 4 1-4 14q-30 7-62-2zM-8-1l-14 17h8L8 0z" fill="${c}"/>`;

function forteresse(e, c, a) {
  if (e === "moderne") return [0, 46, 104, 150, 214].map((x, i) => `<path d="M${x} 0V${[-88, -132, -70, -112, -60][i]}l12 9 9-14 13 16 ${i % 2 ? "8-6" : "8 10"}V0z" fill="${c}"/><path d="M${x + 9}-48h8v13h-8zM${x + 25}-48h8v13h-8z" fill="${a}" opacity=".85"/>`).join("");
  if (e === "antique") return `<path d="M0 0v-9h190V0zM8-9v-7h174v7zM10-86h170v-9H10zM4-95h182L95-134z" fill="${c}"/>${[16, 45, 74, 103, 132, 160].map((x) => `<path d="M${x}-16h13v-70h-13z" fill="${c}"/>`).join("")}`;
  if (e === "asie") return [0, 1, 2].map((i) => `<path d="M${i * 24 + 14} ${-i * 42}v-30h${152 - i * 48}v30z" fill="${c}"/><path d="M${i * 24 - 6} ${-i * 42 - 28}q26-4 34-17h${124 - i * 48}q8 13 34 17z" fill="${c}"/><path d="M${i * 24 + 40} ${-i * 42 - 8}v-13h${100 - i * 48}v13z" fill="${a}" opacity=".6"/>`).join("");
  const tour = (x, h, l) => `<path d="M${x} 0v${-h}h${l * .2}v8h${l * .2}v-8h${l * .2}v8h${l * .2}v-8h${l * .2}V0z" fill="${c}"/><path d="M${x + l / 2 - 3} ${-h + 24}h6v15h-6z" fill="${a}"/>`;
  return tour(0, 104, 42) + `<path d="M40 0v-60h12v7h12v-7h12v7h12v-7h12v7h12v-7h14V0z" fill="${c}"/>` + tour(124, 138, 48) + `<path d="M170 0v-54h50V0z" fill="${c}"/>` + tour(214, 88, 36) + `<path d="M72 0v-22a10 10 0 0120 0V0z" fill="${a}"/>`;
}

function navire(e, c, a) {
  if (e === "antique") return `<path d="M-90-12q10 26 34 26H66q24-2 30-44-12 10-22 14l-150 2z" fill="${c}"/><path d="M-6-16V-104" stroke="${c}" stroke-width="4"/><path d="M-50-98q46 10 90 0 8 32 0 62-44-9-90 0 8-32 0-62z" fill="${a}"/>${[...Array(11)].map((_, i) => `<path d="M${-58 + i * 11}-2l-9 28" stroke="${c}" stroke-width="2"/>`).join("")}`;
  if (e === "asie") return `<path d="M-84-24q6 38 30 38H58q22-6 30-42l-26 8H-58z" fill="${c}"/><path d="M-30-20v-96M34-18v-78" stroke="${c}" stroke-width="4"/><path d="M-62-112q36-14 56 0l6 84h-60zM12-94q24-10 40 0l5 66H10z" fill="${a}"/><path d="M-60-90h54M-60-68h56M-60-46h58M12-74h42M12-52h44" stroke="${c}" stroke-width="2"/>`;
  if (e === "moderne") return `<path d="M-150-14H146L122 14h-250z" fill="${c}"/><path d="M-40-14v-22h20v-24h18v-26h10v26h16v24h26v22zM-104-14v-12h36v12zM66-14v-12h36v12z" fill="${c}"/><path d="M-100-24l-34-8M98-24l34-8M4-86v-26" stroke="${c}" stroke-width="4"/><path d="M4-112h20v10H4z" fill="${a}"/>`;
  return `<path d="M-100-30q4 44 26 44H70q22-2 34-50l-22 8H-78z" fill="${c}"/><path d="M-80-12H82" stroke="${a}" stroke-width="5" stroke-dasharray="7 9"/><path d="M-52-24v-130M4-24v-156M56-26v-120M92-36l40-22" stroke="${c}" stroke-width="4"/>${[[-52, -148, 26], [4, -174, 32], [56, -140, 24]].map(([x, y, l]) => `<path d="M${x - l * .7} ${y}h${l * 1.4}q8 22 ${l * .3} 44H${x - l}q8-22 ${l * .3}-44zM${x - l} ${y + 50}h${l * 2}q8 26 4 52H${x - l - 4}q8-26 4-52z" fill="#fff" opacity=".82"/>`).join("")}<path d="M4-180h26l-7 7 7 7H4z" fill="${a}"/>`;
}

export const lumiere = (b) => LUMIERES[Math.floor(hasard(b.nom)() * LUMIERES.length)];

export function scene(b) {
  const r = hasard(b.nom), a = an(b);
  const asie = /Japon|Chine|Corée|Viêt/.test(b.lieu) && a < 1880;
  const e = asie ? "asie" : a < 700 ? "antique" : a < 1550 ? "medieval" : a < 1890 ? "mousquet" : "moderne";
  const l = lumiere(b), vif = l === LUMIERES[0] ? "#ffd166" : "#d62839";
  const sx = 130 + r() * 540, sy = 70 + r() * 90;
  let s = `<circle cx="${sx.toFixed(0)}" cy="${sy.toFixed(0)}" r="${(34 + r() * 26).toFixed(0)}" fill="${l.astre}"/>`;
  const fumee = (x, y) => [0, 1, 2, 3].map((i) => `<circle cx="${(x + i * 24 - r() * 12).toFixed(0)}" cy="${(y - i * 26).toFixed(0)}" r="${17 + i * 10}" fill="${l.ciel[1]}" opacity="${(.6 - i * .11).toFixed(2)}"/>`).join("");

  if (NAVALES.test(b.nom)) {
    const mer = (y, c) => `<path d="M-10 ${y}${" q25-9 50 0t50 0".repeat(9)} V460H-10Z" fill="${c}"/>`;
    s += relief(r, 262, 60, l.loin) + mer(268, l.loin);
    for (const x of [90, 330, 610]) s += g(x + r() * 90, 284, .36 + r() * .14, navire(e, l.mi, l.loin));
    s += fumee(240 + r() * 300, 262) + mer(296, l.mi);
    if (e === "moderne" && a > 1935) for (let i = 0; i < 5; i++) s += g(110 + i * 128 + r() * 50, 60 + r() * 110, .7 + r() * .5, avion(l.pres));
    s += g(370 + r() * 50, 352, e === "moderne" ? 1.15 : 1.12, navire(e, l.pres, vif)) + g(640 + r() * 50, 338, .74, navire(e, l.pres, vif)) + mer(362, l.pres);
  } else {
    s += relief(r, 250, 110, l.loin);
    const ville = VILLES.test(b.nom);
    if (ville) s += g(260 + r() * 200, 306, 1.18, forteresse(e, l.mi, l.astre));
    s += fumee(110 + r() * 160, 292) + fumee(540 + r() * 130, 286) + relief(r, 296, 40, l.mi);
    // L'armée d'en face, au loin
    if (!ville) for (let i = 0; i < 34; i++) s += g(120 + i * 17 + r() * 7, 314 + r() * 8, .34, SOLDATS[e](l.pres, l.loin));
    if (e === "moderne" && a > 1935) for (let i = 0; i < 4; i++) s += g(120 + i * 150 + r() * 60, 60 + r() * 90, .7 + r() * .4, avion(l.mi));
    s += relief(r, 372, 26, l.pres);
    if (e === "moderne" && a > 1916) s += g(560 + r() * 90, 372, 1.1, char(l.pres, l.mi));
    else if (e === "mousquet" || e === "moderne") s += g(590 + r() * 70, 374, 1.15, canon(l.pres, vif));
    const n = e === "moderne" ? 7 : 11, x0 = 60 + r() * 50;
    if (e !== "moderne") s += g(x0 + 150, 388, 1.12, drapeau(l.pres, vif, e));
    for (let i = 0; i < n; i++) s += g(x0 + i * (e === "moderne" ? 62 : 40) + r() * 8, 384 + r() * 12, 1 + r() * .16, SOLDATS[e](l.pres, vif));
    s += `<path d="M-10 384q200-14 410 0t420-4V460H-10Z" fill="${l.pres}"/>`;
  }
  const id = "c" + Math.floor(r() * 1e9);
  return `<svg viewBox="0 0 800 440" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${l.ciel[0]}"/><stop offset="1" stop-color="${l.ciel[1]}"/></linearGradient></defs><path d="M0 0h800v440H0z" fill="url(#${id})"/>${s}</svg>`;
}
