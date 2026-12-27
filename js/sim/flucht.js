// Wo kommt Margarete noch hin, wenn es brennt? Sie geht nie durch das Feuer und nie nahe daran vorbei.
// Gerechnet wird auf demselben Raster wie der Brand (brand/feld.js), im Grundriss. Der Abstand zum Feuer läuft durch die Luft, nicht durch Wände.
import { Z, X0, Y0, NX, NY } from '../brand/feld.js?v=4bc7e20309';

const N = NX * NY, WEIT = 99, WUNSCH = 0.95, KNAPP = 0.7, // Meter zum Feuer: so viel braucht ein neuer Weg, so viel einer, den es schon gibt
  SEITEN = [[1, 1], [-1, 1], [NX, 1], [-NX, 1], [NX + 1, 1.415], [NX - 1, 1.415], [-NX + 1, 1.415], [-NX - 1, 1.415]];
export const GEFAHR = 0.5; // näher darf es ihr nicht kommen

// frei(x, z): der nächste Platz, an dem sie stehen kann. raumBei(x, y): Name des Raums. brand(): das Rechenmodell des Brands oder null
export function neueFlucht({ daten, frei, raumBei, brand, ausgang }) {
  const wand = new Uint8Array(N), platz = new Uint8Array(N), raum = new Array(N).fill(null);
  const abstand = new Float32Array(N).fill(WEIT), strecke = new Float32Array(N), her = new Int32Array(N);
  let stellen = [], bereit = false, hatteWeg = false, start = -1;
  const zelle = (x, y) => Math.max(1, Math.min(NX - 2, Math.floor((x - X0) / Z))) + Math.max(1, Math.min(NY - 2, Math.floor((y - Y0) / Z))) * NX;
  const mitte = (c) => [X0 + ((c % NX) + 0.5) * Z, Y0 + (((c / NX) | 0) + 0.5) * Z];

  function baue() {
    bereit = true;
    const kasten = [...daten.waende, ...daten.fenster.map((f) => f.rechteck)], [bx0, by0, bx1, by1] = daten.balkon;
    for (let c = 0; c < N; c++) {
      const [x, y] = mitte(c), i = c % NX, j = (c / NX) | 0;
      raum[c] = raumBei(x, y);
      const tuer = daten.tueren.some(([, x0, y0, x1, y1]) => x > x0 && x < x1 && y > y0 && y < y1), balkon = x > bx0 && x < bx1 && y >= by0 && y < by1;
      if (!i || !j || i === NX - 1 || j === NY - 1 || kasten.some(([x0, y0, x1, y1]) => x > x0 && x < x1 && y > y0 && y < y1) || (!tuer && !balkon && !raum[c])) { wand[c] = 1; continue; }
      const [a, b] = frei(x, -y);
      platz[c] = Math.hypot(a - x, -b - y) < 0.07 ? 1 : 0;
    }
  }
  // Breitet sich von mehreren Zellen aus. darf(von, nach): Geht es dort weiter?
  function flute(anfang, weite, darf, vorher = null) {
    weite.fill(WEIT);
    const stufen = []; // Zellen nach Entfernung, je 5 cm
    const lege = (c, d) => { weite[c] = d; (stufen[Math.round(d * 20)] ??= []).push(c); };
    for (const c of anfang) if (weite[c]) lege(c, 0);
    for (let s = 0; s < stufen.length; s++) for (const c of stufen[s] ?? []) {
      if (Math.round(weite[c] * 20) !== s) continue;
      for (const [n, l] of SEITEN) {
        const q = c + n, d = weite[c] + l * Z;
        if (wand[q] || d >= weite[q] - 1e-6 || (l > 1 && (wand[c + (n % NX === 1 || n % NX === 1 - NX ? 1 : -1)] || wand[c + (n > 0 ? NX : -NX)])) || !darf(c, q)) continue;
        lege(q, d);
        if (vorher) vorher[q] = c;
      }
    }
  }
  const genug = () => (hatteWeg ? KNAPP : WUNSCH);
  // Nah am Feuer darf sie nur weiter weg gehen.
  const darf = (c, q) => platz[q] && (abstand[q] >= genug() || abstand[q] > abstand[c]);
  function vonIhr(x, y) {
    let c = zelle(x, y);
    if (!platz[c]) { // Sie sitzt, liegt oder steht dicht an einem Möbel: der nächste Platz im selben Raum
      let best = 1.6;
      const r = raum[c];
      for (let i = 0; i < N; i++) if (platz[i] && (!r || raum[i] === r)) { const [a, b] = mitte(i), d = Math.hypot(a - x, b - y); if (d < best) { best = d; c = i; } }
    }
    her.fill(-1); start = c;
    flute([c], strecke, darf, her);
  }
  const kette = (ziel) => { const p = []; for (let c = ziel; c >= 0; c = her[c]) p.unshift(c); return p; };
  function sicht(a, b) {
    const [x0, y0] = mitte(a), [x1, y1] = mitte(b), n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.05), tief = Math.min(genug(), abstand[a], abstand[b]) - 0.02;
    for (let i = 1; i < n; i++) { const c = zelle(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n); if (!platz[c] || abstand[c] < tief) return false; }
    return true;
  }
  function punkte(ziel) {
    const p = kette(ziel), aus = [];
    for (let i = 0; i < p.length - 1;) { let j = p.length - 1; while (j > i + 1 && !sicht(p[i], p[j])) j--; aus.push(mitte(p[j])); i = j; }
    return aus;
  }
  // Die nächste Zelle zu einem Ort, die sie erreicht
  function erreicht(x, y, r = 0.45) {
    let best = r, c = -1;
    const n = Math.ceil(r / Z), m = zelle(x, y);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const q = m + i + j * NX; if (q < 0 || q >= N || strecke[q] >= WEIT) continue; const [a, b] = mitte(q), d = Math.hypot(a - x, b - y); if (d < best) { best = d; c = q; } }
    return c;
  }

  const m = {
    // Hier wurde Feuer gelegt, im Grundriss
    lege(x, y) { stellen.push([x, y]); },
    vergiss() { stellen = []; hatteWeg = false; abstand.fill(WEIT); },
    // x, y: ihr Platz. Danach gelten die Antworten unten.
    rechne(x, y) {
      if (!bereit) baue();
      const orte = new Set(stellen.map((p) => zelle(...p))), f = brand();
      if (f) for (const i of f.brennt) { const o = f.ort[i]; orte.add((o % NX) + ((o / (NX * (f.zustand.length / N))) | 0) * NX); }
      flute(orte, abstand, () => true);
      vonIhr(x, y);
      m.brennend = new Set([...orte].map((c) => raum[c]).filter(Boolean));
      m.raum = raum[zelle(x, y)] ?? raum[start];
      m.nah = abstand[zelle(x, y)];
      const c = erreicht(...ausgang);
      m.hinaus = c < 0 ? null : punkte(c);
      hatteWeg = !!m.hinaus;
    },
    brennend: new Set(), raum: null, nah: WEIT, hinaus: null,
    // Weg zu einem Ort oder null. Zuletzt kommt der Ort selbst.
    weg([x, y]) { const c = erreicht(x, y); return c < 0 ? null : [...punkte(c).slice(0, -1), [x, y]]; },
    // Liegt auf diesem Weg Feuer? p: Punkte ab ihrem Platz
    versperrt(p) {
      let war = abstand[zelle(...p[0])];
      for (let k = 1; k < p.length; k++) {
        const [x0, y0] = p[k - 1], [x1, y1] = p[k], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.08));
        for (let i = 1; i <= n; i++) { const d = abstand[zelle(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n)]; if (d < KNAPP - 0.1 && d < war - 0.06) return true; war = Math.max(war, d); }
      }
      return false;
    },
    abstand: (x, y) => abstand[zelle(x, y)],
    // Der Platz, der am weitesten weg vom Feuer ist: in ihrem Raum, solange es dort nicht brennt, sonst in einem anderen. null: Es gibt keinen.
    zuflucht() {
      const hier = m.raum && !m.brennend.has(m.raum);
      let best = 0, c = -1;
      for (let i = 0; i < N; i++) {
        if (strecke[i] >= WEIT || !raum[i] || m.brennend.has(raum[i]) || (hier && raum[i] !== m.raum)) continue;
        const wert = Math.min(abstand[i], 30) - strecke[i] * 0.15;
        if (wert > best) { best = wert; c = i; }
      }
      return c < 0 ? null : { raum: raum[c], platz: mitte(c) };
    },
  };
  return m;
}
