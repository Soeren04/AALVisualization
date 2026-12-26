// Übergelaufenes Wasser auf dem Boden der ganzen Wohnung. Reine Darstellung: Mengen, Zeiten und der Melder kommen aus hydraulik.js,
// hier entsteht nur, was man sieht (karte.js, fluss.js, nass.js). Türen, Teppiche und Möbelfüße kommen aus dem Modell.
//
//   const boden = neuerBoden({ … });                       // nach dem Bildstil, vor dem Bündeln und bevor sich Wände senken
//   boden.rechne(simuliert);                               // sammelt nur
//   boden.schritt(echt);                                   // einmal je Bild, rechnet höchstens HOECHSTZEIT. Ergebnis: Bewegt sich etwas?
import * as THREE from 'three';
import { neueKarte, WAND, TEPPICH } from './karte.js?v=2dbea4fb4c';
import { neuerFluss } from './fluss.js?v=2dbea4fb4c';
import { neuesNass } from './nass.js?v=2dbea4fb4c';
import { fingerabdruck } from '../buendeln.js?v=2dbea4fb4c';

const STUFEN = { niedrig: { zelle: 0.06, takt: 2, hoechstzeit: 2.2 }, mittel: { zelle: 0.05, takt: 3, hoechstzeit: 3 }, hoch: { zelle: 0.05, takt: 4, hoechstzeit: 3 } }; // hoechstzeit: Millisekunden je Bild für den Fluss
const ANKUNFT = 2.1;                                                          // Sekunden, bis die gezeichnete Bahn vom Rand den Boden erreicht
const HOECHSTENS = 600;                                                       // so viele simulierte Sekunden darf der Fluss zurückliegen

export function neuerBoden({ szene, renderer, daten, netze, ferne, bewegung, stand, melder, ruhig }) {
  const nass = neuesNass({ renderer, ruhig }), stuecke = [], fuss = new Set();
  const [B, T] = daten.innenmass, raum = Object.values(daten.raeume).find((r) => melder && melder[0] > r[0] && melder[0] < r[2] && melder[1] > r[1] && melder[1] < r[3]);

  // Was steht wo auf dem Boden? Gleich beim Aufbau gemerkt, denn später senkt die Schnittansicht ganze Wände samt ihren Möbeln.
  {
    const je = new Map(), k = new THREE.Box3(), oberstes = (o) => { let r = null; for (; o; o = o.parent) if (/^(MOEBEL|DETAIL)_/.test(o.name)) r = o; return r; };
    szene.updateMatrixWorld(true);
    for (const n of netze) {
      const m = n.material;
      if (Array.isArray(m) || ferne.has(m)) continue;
      if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
      k.copy(n.geometry.boundingBox).applyMatrix4(n.matrixWorld);
      if (k.min.y > 0.16 || k.max.y < -0.05 || k.max.x < -0.3 || k.min.x > B + 0.3 || k.max.z < -T - 0.3 || k.min.z > 0.3) continue;
      if (m.isMeshStandardMaterial && !m.transparent && !(m.transmission > 0) && !m.emissiveMap) fuss.add(m);
      const o = k.min.y < 0.035 && oberstes(n);
      if (!o) continue;
      if (!je.has(o)) { je.set(o, { name: o.name, tief: Infinity, netze: [] }); stuecke.push(je.get(o)); }
      const s = je.get(o);
      s.tief = Math.min(s.tief, k.min.y); s.netze.push({ geometrie: n.geometry, lage: n.matrixWorld.clone() });
    }
    // Gleiche Oberflächen stecken später in einem Bündel und müssen denselben Shader haben.
    const abdruecke = new Set([...fuss].map((m) => fingerabdruck(m)));
    for (const n of netze) { const m = n.material; if (!Array.isArray(m) && m.isMeshStandardMaterial && !ferne.has(m) && !fuss.has(m) && abdruecke.has(fingerabdruck(m))) fuss.add(m); }
    for (const m of fuss) nass.erweitere(m);
  }

  const stellen = stand.ueberlaufstellen.map((s) => ({ s, x: 0, y: 0, film: 0, seit: 0, fluss: 0 })), tueren = [];
  let stufe = STUFEN.hoch, zelle = 0, fluss = null, karte, mindest, paare;     // mindest: Tiefe aus der Hydraulik im Raum des Melders
  let bau = null, fuer = 0;                                                    // die Karte im Entstehen
  let offen = 0, gang = 1, da = 0, kommt = false, war = null, uhr = 0, stille = 9, geplant = false;

  // zeit(): wie viele Millisekunden bleiben. Ergebnis: Ist die Karte fertig?
  function baue(zeit = () => Infinity) {
    if (fluss && zelle === stufe.zelle) return true;
    if (!bau || fuer !== stufe.zelle) { fuer = stufe.zelle; bau = neueKarte({ daten, stuecke, zelle: fuer }); }
    let q;
    do { if (zeit() < 1.5) return false; q = bau.next(); } while (!q.done);
    bau = null; zelle = fuer;
    karte = q.value; fluss = neuerFluss(karte);
    mindest = new Float32Array(karte.N); war = new Float32Array(karte.N); paare = null;
    for (const k of stellen) {
      // Vor der Kante liegt die erste freie Zelle manchmal ein Stück weiter draußen.
      for (let w = 0.06; w < 0.4; w += 0.02) { k.x = k.s.x + k.s.nx * w; k.y = k.s.y + k.s.ny * w; const c = karte.bei(k.x, k.y); if (c >= 0 && karte.art[c] !== WAND) break; }
    }
    tueren.length = 0;
    for (const t of bewegung.teile.values()) if (t.tuer && karte.tueren.includes(`T_${t.tuer}`)) tueren.push([`T_${t.tuer}`, t]);
    nass.verbinde(fluss, mindest);
    return true;
  }
  // Solange der Melder nass meldet, steht in seinem Raum auch sichtbar Wasser: so tief wie in der Hydraulik. Zur Tür hin läuft das aus.
  function gleicheAb() {
    const p = stand.pfuetze;
    if (!raum || !(p.menge > 0 && da > 0)) { if (kommt) { mindest.fill(0); kommt = false; } return; }
    kommt = true;
    if (!paare) {
      paare = [];
      const { nx, ny, x0, y0, art } = karte, luecken = daten.tueren.filter(([, a, b, c, d]) => a < raum[2] + 0.2 && c > raum[0] - 0.2 && b < raum[3] + 0.2 && d > raum[1] - 0.2);
      for (let c = 0; c < karte.N; c++) {
        const x = x0 + ((c % nx) + 0.5) * zelle, y = y0 + (((c / nx) | 0) + 0.5) * zelle;
        if (art[c] === WAND || art[c] === TEPPICH || x < raum[0] || x > raum[2] || y < raum[1] || y > raum[3]) continue;
        const u = (x - p.x0) / p.zelle - 0.5, v = (y - p.y0) / p.zelle - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
        if (i < 0 || j < 0 || i > p.nx - 2 || j > p.ny - 2) continue;
        const weg = Math.min(1, ...luecken.map(([, l, o, r, q]) => Math.hypot(Math.max(l - x, 0, x - r), Math.max(o - y, 0, y - q)) / 0.45));
        paare.push([c, j * p.nx + i, a, b, weg * weg * (3 - 2 * weg)]);
      }
    }
    const t = p.tiefe, n = p.nx;
    for (const [c, q, a, b, g] of paare) mindest[c] = da * g * ((t[q] * (1 - a) + t[q + 1] * a) * (1 - b) + (t[q + n] * (1 - a) + t[q + n + 1] * a) * b);
  }
  // Hat sich seit einer Sekunde etwas getan? Steht das Wasser, stehen auch die Wellen, und es muss nichts gezeichnet werden.
  function horche(dt) {
    if ((uhr += dt) < 1) return;
    uhr = 0;
    let viel = 0;
    const { tief, satt } = fluss;
    for (let c = 0; c < karte.N; c++) { const s = Math.max(tief[c], mindest[c]) + satt[c], d = Math.abs(s - war[c]); if (d > viel) viel = d; }
    if (viel < 4e-5) { stille++; return; }
    stille = 0;
    for (let c = 0; c < karte.N; c++) war[c] = Math.max(tief[c], mindest[c]) + satt[c];
  }
  const trocken = () => !(stand.pfuetze.menge > 0) && !(offen > 0.5) && stellen.every((k) => k.film <= 0 && !(k.s.fluss > 0)) && (!fluss || fluss.trocken());
  let rege = false, pruefe = 0;

  return {
    nass, stoffe: fuss, get fluss() { return fluss; }, get karte() { return karte; }, get offen() { return offen; }, stuecke,
    get rege() { return rege || nass.an; },
    // Karte und Fluss entstehen, wenn gerade nichts zu tun ist, spätestens mit dem ersten Wasser.
    bereite() {
      if (geplant || (fluss && zelle === stufe.zelle)) return;
      geplant = true;
      const warte = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 150 }) : (f) => setTimeout(f, 60);
      const los = () => {
        const ende = performance.now() + 6;
        if (rege || nass.an || baue(() => ende - performance.now())) geplant = false; else warte(los);
      };
      setTimeout(() => warte(los), 1500);
    },
    rechne(dt) {
      let neu = false;
      for (const k of stellen) if (k.s.fluss > 0) { k.film += k.s.fluss * dt; neu = true; }
      if (neu || stand.pfuetze.menge > 0) rege = true;
      if (!rege) return;
      offen += dt;
      if (offen > HOECHSTENS) { const m = HOECHSTENS / offen; for (const k of stellen) k.film *= m; offen = HOECHSTENS; } // was in der übersprungenen Zeit lief, ist längst verteilt
    },
    schritt(dt) {
      if (!rege && !nass.an) return false;
      if (!rege) return nass.schritt(dt, gang, false, false, gleicheAb);
      if (!fluss) baue();
      for (const [n, t] of tueren) fluss.stelleTuer(n, t.ist);
      let ab = false;
      for (const k of stellen) {
        k.seit = k.film > 0 || k.s.fluss > 0 ? k.seit + dt : 0;
        if (k.seit > ANKUNFT) ab = true;
      }
      if (ab || stand.melder.nass) da = Math.min(1, da + dt / 0.6);
      // Das Wasser aus dem Überlauf kommt mit dem gezeichneten Strahl unten an und verteilt sich auf die Rechenzeit.
      const t0 = performance.now(), traege = Math.max(0.6, 1.2 * gang), H = fluss.TAKT;
      let lief = 0, vorher = t0, lang = 0;                                     // lang: der längste Takt in diesem Bild
      while (offen >= H) {
        const an = [];
        for (const k of stellen) if (k.film > 0 && k.seit > ANKUNFT) { const m = k.film < 1e-5 ? k.film : k.film * Math.min(1, H / traege); k.film -= m; k.fluss = m / H; an.push(k); }
        fluss.speise(an); fluss.schritt(H);
        offen -= H; lief += H;
        const t = performance.now(); lang = Math.max(lang, t - vorher); vorher = t;
        if (t - t0 + lang > stufe.hoechstzeit) break;
      }
      if (lief > 0 && gang < 0.02) stille = 0;                                 // nach einer Pause geht es sofort weiter
      if (dt > 0) gang += (lief / dt - gang) * (1 - Math.exp(-dt * 3));
      horche(dt);
      if ((pruefe -= dt) <= 0) { pruefe = 0.5; if (trocken()) { rege = false; offen = da = 0; } }
      return nass.schritt(dt, gang, rege, stille < 4 && gang > 0.02, gleicheAb);
    },
    qualitaet(q) { stufe = STUFEN[q] ?? STUFEN.hoch; nass.stufe(stufe.takt); }, // ein anderes Raster gilt erst, wenn der Boden wieder trocken ist
    // Nimmt alles Wasser weg, sichtbar weich oder sofort.
    zurueck(sofort = false) {
      for (const k of stellen) k.film = k.seit = k.fluss = 0;
      offen = da = 0; rege = false; stille = 0; gang = 1;
      if (fluss) { fluss.zurueck(); mindest.fill(0); war.fill(0); }
      nass.zurueck(sofort);
    },
  };
}
