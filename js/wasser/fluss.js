// Dünne Wasserschicht auf dem Boden der ganzen Wohnung, als Flachwassermodell auf der Karte aus karte.js.
// Der Strom über jede Kante folgt dem Gefälle, gebremst von Trägheit und Reibung. An trockenem Boden hält die Oberflächenspannung,
// Türspalte lassen nur wenig durch, Teppiche saugen sich voll, und durch die Fugen versickert ein Teil.
// Längen in Metern, Mengen nach außen in Litern, Zeit in simulierten Sekunden. Kein Tropfen geht verloren, siehe bilanz().
import { WAND, FLIESE, HOLZ, TEPPICH } from './karte.js?v=2b46968c2a';

const G = 9.81;
const RANDHOEHE = 0.0021;                                                     // so hoch steht Wasser am Rand, bevor es trockenen Boden benetzt
const SAUGT = 0.0055, SAUGTEMPO = 9e-5, KRIECHT = 1.1e-4;                      // Teppich: Liter je m² in m, Aufnahme in m/s, Ausbreitung in m²/s
const SICKERT = { [FLIESE]: 4e-7, [HOLZ]: 7.5e-6, [TEPPICH]: 9e-6 };       // m/s, bei Holz durch die Fugen. Angenommen, damit die Fläche begrenzt bleibt
const TROCKNET = 1.2e-6;                                                      // m/s, schneller als in Wirklichkeit

export function neuerFluss(karte) {
  const { nx, ny, N, zelle, art, tuer } = karte, F = zelle * zelle, TAKT = zelle * 1.3, f = () => new Float32Array(N);
  const tief = f(), grund = f(), halt = f(), qx = f(), qy = f(), satt = f(), feucht = f(), eng = f().fill(1), sicker = f();
  const links = new Int32Array(ny).fill(nx), rechts = new Int32Array(ny).fill(-1); // nasser Bereich je Zeile, nur dort wird gerechnet
  const vl = new Int32Array(ny), vr = new Int32Array(ny);
  let keim = 20251;
  const wurf = () => (keim = (keim * 16807) % 2147483647) / 2147483647, gitter = Array.from({ length: 4096 }, wurf);
  const rauschen = (x, y, w) => { const u = x / w + 40, v = y / w + 40, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), g = (p, q) => gitter[((q & 63) << 6) + (p & 63)]; return (g(i, j) * (1 - s) + g(i + 1, j) * s) * (1 - t) + (g(i, j + 1) * (1 - s) + g(i + 1, j + 1) * s) * t; };
  for (let c = 0; c < N; c++) {
    const x = (c % nx) * zelle, y = ((c / nx) | 0) * zelle, a = art[c];
    grund[c] = 0.0026 * rauschen(x, y, 1.5) + 0.0009 * rauschen(x, y, 0.45) + 0.0005 * x;  // kein Boden ist ganz eben, dieser fällt angenommen 0,5 mm je Meter nach Westen
    halt[c] = RANDHOEHE * (0.72 + 0.6 * rauschen(x, y, 0.22)) * (a === TEPPICH ? 0.25 : 1);
    sicker[c] = (SICKERT[a] ?? 0) * (0.5 + rauschen(x, y, 0.6));
  }
  const summe = { zu: 0, versickert: 0, verdunstet: 0 };
  let zeit = 0, rest = 0, n = 0, j0 = ny, j1 = -1, offen = new Array(karte.tueren.length).fill(1), quellen = [], menge = 0, imTeppich = 0, flaeche = 0, klamm = false; // klamm: Boden oder Teppich noch feucht

  // Eine geschlossene Tür lässt am Boden einen Spalt, dort kommt je Sekunde weniger durch. auf: 0 zu bis 1 offen, darf dem Türblatt folgen.
  const spalt = karte.tueren.map((_, t) => { const z = []; for (let c = 0; c < N; c++) if (tuer[c] === t) z.push(c); return z; });
  function stelleTuer(name, auf) { const t = karte.tueren.indexOf(name); if (offen[t] === +auf) return; offen[t] = +auf; for (const c of spalt[t]) eng[c] = 0.9 + 0.1 * auf; }

  function takt() {
    zeit += TAKT; n++;
    for (const q of quellen) { const m = q.fluss * TAKT / 1000; tief[q.zelle] += m / F; summe.zu += m; const j = (q.zelle / nx) | 0, i = q.zelle % nx; if (j < j0) j0 = j; if (j > j1) j1 = j; if (i < links[j]) links[j] = i; if (i > rechts[j]) rechts[j] = i; }
    if (j1 < j0) { if (klamm && n % 8 === 0) langsam(TAKT * 8); return; }    // auch ohne Pfütze trocknen Teppich und Boden weiter
    klamm = true;
    const von = Math.max(1, j0 - 1), bis = Math.min(ny - 2, j1 + 1), K = G * TAKT / zelle, V = TAKT / zelle;
    for (let j = von; j <= bis; j++) { vl[j] = Math.max(1, Math.min(links[j - 1], links[j], links[j + 1]) - 1); vr[j] = Math.min(nx - 2, Math.max(rechts[j - 1], rechts[j], rechts[j + 1]) + 1); }
    for (let j = von; j <= bis; j++) for (let c = j * nx + vl[j], e = j * nx + vr[j]; c <= e; c++) {
      const h = tief[c];
      if (art[c] === WAND) continue;
      for (let r = 0; r < 2; r++) {
        const d = r ? c + nx : c + 1, q = r ? qy : qx, k = tief[d];
        if (art[d] === WAND || (h <= 0 && k <= 0)) { q[c] = 0; continue; }
        const a = grund[c] + h, b = grund[d] + k, gef = a - b;
        // Benetzen: Erst wenn das Wasser davor hoch genug steht, läuft es in eine trockene Zelle.
        if ((k < 2e-5 && gef > 0 && h < halt[d]) || (h < 2e-5 && gef < 0 && k < halt[c])) { q[c] = 0; continue; }
        const hoch = Math.max(a, b) - Math.max(grund[c], grund[d]);
        if (hoch < 1e-5) { q[c] = 0; continue; }
        let s = (q[c] + K * hoch * gef) / (1 + TAKT * (3.6e-6 / (hoch * hoch) + 0.35)) * Math.min(eng[c], eng[d]);
        const max = (s > 0 ? h : k) * 0.22 / V;
        q[c] = s > max ? max : s < -max ? -max : s;
      }
    }
    let u = ny, o = -1;
    for (let j = von; j <= bis; j++) { const z = j * nx; let l = nx, r = -1; for (let c = z + vl[j], e = z + vr[j]; c <= e; c++) {
      if (art[c] === WAND) continue;
      let h = tief[c] + V * (qx[c - 1] - qx[c] + qy[c - nx] - qy[c]);
      if (h > 0) {
        if (r < 0) l = c - z; r = c - z;
        if (art[c] === TEPPICH) { const m = Math.min(h, SAUGTEMPO * TAKT * (1.03 - satt[c] / SAUGT), SAUGT - satt[c]); if (m > 0) { h -= m; satt[c] += m; } }
        const s = Math.min(h, sicker[c] * TAKT); h -= s; summe.versickert += s * F;
        const w = Math.min(h, TROCKNET * TAKT); h -= w; summe.verdunstet += w * F;
        if (feucht[c] < 1) feucht[c] = Math.min(1, feucht[c] + TAKT * 0.8);
      }
      tief[c] = h > 0 ? h : 0;
    } links[j] = l; rechts[j] = r; if (r >= 0) { if (j < u) u = j; o = j; } }
    j0 = u; j1 = o;
    if (n % 8 === 0) langsam(TAKT * 8);
  }
  // Kriechen im Teppich und Trocknen, das eilt nicht.
  function langsam(dt) {
    const D = KRIECHT * dt / F;
    klamm = false;
    for (let c = nx; c < N - nx; c++) {
      if (art[c] === TEPPICH) {
        for (const d of [c + 1, c + nx]) if (art[d] === TEPPICH) { const s = Math.abs(satt[c] - satt[d]) < 1e-7 ? 0 : D * (satt[c] - satt[d]) * Math.max(satt[c], satt[d]) / SAUGT * 3; satt[c] -= s; satt[d] += s; }
        if (satt[c] > 0) { const s = Math.min(satt[c], sicker[c] * 0.25 * dt * (satt[c] / SAUGT)), w = Math.min(satt[c] - s, TROCKNET * dt * 0.7); satt[c] -= s + w; summe.versickert += s * F; summe.verdunstet += w * F; }
      }
      if (feucht[c] > 0 && tief[c] <= 0) feucht[c] = Math.max(0, feucht[c] - dt / 260);
      if (satt[c] > 0 || feucht[c] > 0) klamm = true;
    }
  }
  function zaehle() { menge = imTeppich = flaeche = 0; for (let c = 0; c < N; c++) { if (tief[c] > 0) { menge += tief[c]; if (tief[c] > 2e-4) flaeche++; } imTeppich += satt[c]; } menge *= F * 1000; imTeppich *= F * 1000; flaeche *= F; }
  return {
    karte, tief, satt, feucht, qx, qy, SAUGT, TAKT, stelleTuer,
    get zeit() { return zeit; }, get tueren() { return offen; },
    // quellen: [{ x, y, fluss in Litern je Sekunde }]
    speise(liste) {
      quellen = [];
      for (const q of liste) { const c = karte.bei(q.x, q.y); if (q.fluss > 0 && c >= 0 && art[c] !== WAND) quellen.push({ zelle: c, fluss: q.fluss }); }
      return quellen.reduce((s, q) => s + q.fluss, 0);
    },
    schritt(dt) { rest += dt; while (rest >= TAKT) { rest -= TAKT; takt(); } },
    bilanz() { zaehle(); return { zugelaufen: summe.zu * 1000, boden: menge, teppich: imTeppich, versickert: summe.versickert * 1000, verdunstet: summe.verdunstet * 1000, flaeche }; },
    trocken: () => j1 < j0 && !satt.some((s) => s > 0) && !feucht.some((s) => s > 0),
    zurueck() { for (const a of [tief, qx, qy, satt, feucht]) a.fill(0); summe.zu = summe.versickert = summe.verdunstet = 0; quellen = []; zeit = rest = n = 0; links.fill(nx); rechts.fill(-1); j0 = ny; j1 = -1; klamm = false; },
  };
}
