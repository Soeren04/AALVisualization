// Sucht Margarete einen Weg um Möbel, Wände und offene Türblätter herum. Gerechnet wird nur einmal, wenn sie losgeht.
// Koordinaten wie in der Szene [x, z]. frei(x, z): der nächste Platz, an dem sie stehen kann. blaetter(): Rechtecke der Türblätter im Grundriss
import { plane } from './gang.js?v=a04224343d';
const ZELLE = 0.06, ZU = 0.09, RAND = 0.35, ARM = 0.33, // so weit von der Mitte bleibt ein Türblatt weg, damit auch der schwingende Arm vorbeikommt
  SEITEN = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.415], [1, -1, 1.415], [-1, 1, 1.415], [-1, -1, 1.415]];
const weit = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

// meide(x, z): Um wie viel ist sie dort einem Feuer zu nah? 0: weit genug weg
export function neueWegsuche({ frei, blaetter, meide = () => 0 }) {
  const fest = new Map();
  let tueren = [];
  // Um wie viel ist es hier zu eng? 0: rundherum genug Platz
  const moebel = (x, z) => weit([x, z], frei(x, z));
  const blatt = (x, z) => tueren.reduce((m, [a, b]) => Math.max(m, ARM - Math.hypot(a - x, b + z)), 0);
  const eng = (x, z) => Math.max(moebel(x, z), blatt(x, z), meide(x, z));
  const zelle = (i, j) => { const s = i * 4096 + j; let e = fest.get(s); if (e === undefined) fest.set(s, e = moebel(i * ZELLE, j * ZELLE)); return Math.max(e, blatt(i * ZELLE, j * ZELLE), meide(i * ZELLE, j * ZELLE)); };
  // An Anfang und Ziel darf es so eng sein, wie es dort eben ist.
  const grenze = (p, a, b) => 0.012 + (weit(p, a) < RAND ? eng(...a) : 0) + (weit(p, b) < RAND ? eng(...b) : 0);
  function gerade(a, b, von = a, bis = b) {
    const n = Math.max(1, Math.ceil(weit(a, b) / 0.04));
    for (let i = 1; i < n; i++) { const p = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]; if (eng(...p) > grenze(p, von, bis)) return false; }
    return true;
  }
  // Kürzester Weg auf einem Raster, enge Stellen zählen mehr
  function raster(a, b) {
    const s = [Math.round(a[0] / ZELLE), Math.round(a[1] / ZELLE)], e = [Math.round(b[0] / ZELLE), Math.round(b[1] / ZELLE)], nr = (i, j) => i * 4096 + j;
    const kosten = new Map([[nr(...s), 0]]), her = new Map(), zu = new Set(), haufen = [[0, ...s]];
    const rein = (x) => { let i = haufen.push(x) - 1; while (i) { const o = (i - 1) >> 1; if (haufen[o][0] <= x[0]) break; haufen[i] = haufen[o]; i = o; } haufen[i] = x; };
    const raus = () => { const o = haufen[0], x = haufen.pop(); if (haufen.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= haufen.length) break; if (haufen[c + 1]?.[0] < haufen[c][0]) c++; if (haufen[c][0] >= x[0]) break; haufen[i] = haufen[c]; i = c; } haufen[i] = x; } return o; };
    for (let runde = 0; haufen.length && runde < 20000; runde++) {
      const [, i, j] = raus(), k = nr(i, j);
      if (zu.has(k)) continue;
      zu.add(k);
      if (i === e[0] && j === e[1]) { const p = [b]; for (let q = her.get(k); q; q = her.get(nr(...q))) p.unshift([q[0] * ZELLE, q[1] * ZELLE]); p[0] = a; return p.length > 1 ? p : [a, b]; }
      for (const [di, dj, l] of SEITEN) {
        const x = i + di, y = j + dj, q = nr(x, y);
        if (zu.has(q)) continue;
        const p = [x * ZELLE, y * ZELLE], d = zelle(x, y);
        if (d > ZU && d > grenze(p, a, b)) continue;
        const c = kosten.get(k) + l * (1 + 25 * d);
        if (c < (kosten.get(q) ?? Infinity)) { kosten.set(q, c); her.set(q, [i, j]); rein([c + Math.hypot(x - e[0], y - e[1]), x, y]); }
      }
    }
    return null;
  }
  // Lässt jeden Punkt weg, an dem sie auch geradeaus vorbeikommt.
  function straffe(p) {
    const aus = [p[0]];
    for (let i = 0; i < p.length - 1;) { let j = p.length - 1; while (j > i + 1 && !gerade(p[i], p[j], p[0], p.at(-1))) j--; aus.push(p[j]); i = j; }
    return aus;
  }
  // Runde Ecken schneiden ab. Wo dafür kein Platz ist, wird die Kurve enger.
  function kurven(p) {
    const passt = (q) => plane(q).every((s) => s.every((o) => eng(o.x, o.z) <= grenze([o.x, o.z], p[0], p.at(-1)) + 0.03));
    for (const d of [0, 0.25, 0.15, 0.08]) {
      const q = !d ? p : p.flatMap((o, i) => { if (!i || i === p.length - 1) return [o]; const zu = (n) => { const l = weit(o, n), f = Math.min(d, l * 0.45) / (l || 1); return [o[0] + (n[0] - o[0]) * f, o[1] + (n[1] - o[1]) * f]; }; return [zu(p[i - 1]), o, zu(p[i + 1])]; });
      if (d === 0.08 || passt(q)) return q;
    }
  }
  // punkte: über diese Orte will sie, der erste ist ihr eigener Platz. Ergebnis: die Punkte danach
  return function suche(punkte) {
    if (punkte.length < 2) return [];
    tueren = blaetter().map(([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2]);
    const p = [punkte[0]];
    for (let i = 1; i < punkte.length; i++) { const a = punkte[i - 1], b = punkte[i]; p.push(...(gerade(a, b) ? [b] : (raster(a, b) ?? [a, b]).slice(1))); }
    return kurven(straffe(p)).slice(1);
  };
}
