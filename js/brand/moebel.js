// Was mit einem Möbel geschieht, wenn der Brand ihm den Halt nimmt. Große Möbel zerfallen in Stücke (bruch.js): Türen fallen ab, dann
// bricht der Korpus dort, wo er am weitesten verbrannt ist, und was keinen Halt mehr hat, stürzt nach. Kleines bleibt ganz: Bei Stühlen
// und Hockern geben die Beine nach, Hängendes löst sich, was auf einem Möbel steht, fällt mit. Die Bewegung rechnet koerper.js.
//
// Der Baum des Modells bleibt unberührt, bis etwas bricht. Erst dann hängt das Teil in einer eigenen Hülle, und seine Lage darin ändert
// sich nicht. Beim Zurücksetzen kommt es einfach wieder an seinen Platz, es kann also nichts verrutschen.
import * as THREE from 'three';
import { neueKoerper, TEILSCHRITT } from './koerper.js?v=357d32128a';
import { Z, X0, Y0, H0, NX, NH, NY, zelle } from './feld.js?v=357d32128a';
import { zerlege, istGross } from './bruch.js?v=357d32128a';
import { STUECKE } from './teile.js?v=357d32128a';

const wurf = () => Math.random();
const weich = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const STOFFBAHN = /Vorhang|Fensterdeko/, SEITEN = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const VERBRENNT = 16;                                                         // Sekunden vom Liegen bis zur Asche
const TEXEL = 5;

// splitter(e, anteil, wucht): Beim Brechen und beim Aufprall fliegen Trümmer und Funken.
// gebrochen(e, an): ein Teil verliert den Halt oder steht wieder. zone: was frei bleibt (zone.js). festgehalten(e): in der Hand
// Eine Funktion*, damit die Vorbereitung kein Bild aufhält
export function* neueMoebel({ feld, daten, szene, lagebild, splitter, ruhig, gebrochen: melde, zone, festgehalten, aussehen }) {
  const N = NX * NH * NY, REIHE = NX, EBENE = NX * NH, liste = [], v = new THREE.Vector3(), { bild, werte, ruhend } = lagebild;
  for (const e of feld.brennbar) {
    const { min, max } = e.box, eltern = e.o.parent, fuss = new THREE.Vector3((min.x + max.x) / 2, min.y, (min.z + max.z) / 2);
    e.brennt = e.zellen.length > 0;
    if (e.hart) for (const nr of e.nummern) if (!e.weiche.has(nr)) lagebild.setzeArt(nr, /Fliesenspiegel/.test(e.name) ? 2 : 1);
    if (!e.brennt) continue;
    if (e.platte) for (const nr of e.nummern) lagebild.setzeArt(nr, 0.4);
    // start: der Fuß im Raum der Eltern. platz: Ruhelage der Eltern, eine weggeschnittene Wand staucht sie
    const platz = e.lage.clone().multiply(e.innere.clone().invert());
    liste.push(Object.assign(e, {
      huelle: null, nest: null, eltern, fuss, platz, start: fuss.clone().applyMatrix4(platz.clone().invert()), unten: min.y, hoch: max.y - min.y, hx: (max.x - min.x) / 2, hz: (max.z - min.z) / 2, inhalt: e.verdeckt.slice(),
      traeger: null, last: [], innen: false, phase: 0, t: 0, k: null, folgt: null, art2: '', schnitt: 0, a: 0, b: 0, ab: 0, hang: 0, seite: [1, 0], beine: null, brand: 0, senke: 0, geprallt: false, heim: null, bewegt: false,
    }));
  }
  for (let n = lagebild.zahl - STUECKE; n < lagebild.zahl; n++) lagebild.setzeArt(n, 3);
  const ZERLEGT = 3;                                                          // phase: 0 steht, 1 fällt oder liegt, 2 ist weg, 3 besteht aus Stücken
  for (const e of liste) e.gross = istGross(e);
  const vonNr = new Map(liste.map((e) => [e.nr, e]));
  yield;
  for (const e of liste) {
    if (e.haeltAn && vonNr.has(e.haeltAn.nr)) { e.traeger = e.haeltAn; e.traeger.last.push(e); } // fällt die Zarge, fällt das Türblatt mit
    if (e.wand || e.unten < 0.06 || e.art === 'TUER' || e.art === 'FENSTER') continue;
    let best = 0.12; const mx = e.fuss.x, mz = e.fuss.z;
    for (const f of liste) {
      if (f === e || f.box.min.y > e.unten - 0.02 || mx < f.box.min.x || mx > f.box.max.x || mz < f.box.min.z || mz > f.box.max.z) continue;
      const d = f.box.max.y >= e.unten ? 0.05 + 0.02 * Math.min(1, f.box.max.y - e.unten) : e.unten - f.box.max.y;
      if (d < best) { best = d; e.traeger = f; }
    }
    if (e.traeger) { e.traeger.last.push(e); e.innen = e.unten < e.traeger.box.max.y - 0.04; }
  }
  yield;
  // Träger zuerst, damit alles darauf ihre neue Lage kennt.
  const tiefe = (e) => { let n = 0; for (let f = e.traeger; f && n < 9; f = f.traeger) n++; return n; };
  const reihe = [...liste].sort((a, b) => tiefe(a) - tiefe(b));

  const vor = new Float32Array(lagebild.werte.length / (TEXEL * 4) * 12);        // Ruhelage → Weltlage, für Flammen und Trümmer
  const stehe = (n) => { vor.fill(0, n * 12, n * 12 + 12); vor[n * 12] = vor[n * 12 + 5] = vor[n * 12 + 10] = 1; };
  for (let n = 0; n * 12 < vor.length; n++) stehe(n);

  yield;
  // ---------- Oberkanten der stehenden Möbel im Raster ----------
  const besitzer = new Uint16Array(N), kante = new Float32Array(N), teilVon = new Uint16Array(N), innenIn = (e, x, z) => x > e.box.min.x + 0.01 && x < e.box.max.x - 0.01 && z > e.box.min.z + 0.01 && z < e.box.max.z - 0.01;
  for (const e of [...liste].sort((a, b) => a.hx * a.hz - b.hx * b.hz)) for (let n = 0; n < e.zellen.length; n++) { besitzer[e.zellen[n]] = e.nr; kante[e.zellen[n]] = e.kante[n]; }
  // Tragen können nur stehende Möbel. Lampen, Vorhänge und Türen hielten einen fallenden Schrank nicht auf.
  for (const e of liste) e.traegt = e.art === 'MOEBEL' && !e.wand && e.unten < 0.06 && e.hoch > 0.25 && Math.min(e.hx, e.hz) > 0.13 && !/lampe|baum|Garderobe|Waeschekorb/.test(e.name);
  // Trägt das Möbel an dieser Zelle noch?
  const steht = (e, c) => !e.phase || (e.phase === ZERLEGT && !teilVon[c]);
  const treffer = { nr: 0, tief: 0 };
  function stuetze(x, y, z, k) {
    const i = (x - X0) / Z | 0, h = (y - H0) / Z | 0, j = (-z - Y0) / Z | 0;
    if (i < 0 || j < 0 || i >= NX || j >= NY || h < 0) return null;
    for (let m = h; m <= h + 1 && m < NH; m++) {
      const c = i + m * REIHE + j * EBENE, nr = besitzer[c];
      if (!nr) continue;
      const e = vonNr.get(nr), tief = kante[c] - y;
      if (!steht(e, c) || k.ohne === nr || !e.traegt || e.hx * e.hz * 2.2 < k.hx * k.hz || tief <= 0 || tief > 0.12 || !innenIn(e, x, z)) continue;
      treffer.nr = nr; treffer.tief = tief;
      return treffer;
    }
    return null;
  }
  // Nächste Fläche unter einem Punkt, auf der Trümmer liegen bleiben. Ohne Möbel darunter der Boden
  function darunter(x, y, h) {
    const i = (x - X0) / Z | 0, j = (y - Y0) / Z | 0;
    if (i >= 0 && j >= 0 && i < NX && j < NY) for (let m = Math.min(NH - 1, (h + 0.03 - H0) / Z | 0); m > 0; m--) {
      const c = i + m * REIHE + j * EBENE, nr = besitzer[c];
      if (nr && steht(vonNr.get(nr), c) && vonNr.get(nr).traegt && kante[c] < h + 0.03 && innenIn(vonNr.get(nr), x, -y)) return kante[c];
    }
    return y > 9.04 ? -0.01 : 0;
  }
  // Was liegt, stapelt sich: Die nächsten Stücke kommen darauf zur Ruhe und nicht darin.
  const haufen = new Float32Array(NX * NY);
  const hoehe = (x, z) => { const i = (x - X0) / Z | 0, j = (-z - Y0) / Z | 0; return i < 0 || j < 0 || i >= NX || j >= NY ? 0 : haufen[i + j * NX]; };
  function haeufe(e) {
    const { R, x, z, ox, oy, oz, hx, hy, hz } = e.k, weit = (n) => Math.abs(R[n]) * hx + Math.abs(R[n + 1]) * hy + Math.abs(R[n + 2]) * hz, X = weit(0), Y = weit(3), W = weit(6);
    const mx = x + R[0] * ox + R[1] * oy + R[2] * oz, mz = z + R[6] * ox + R[7] * oy + R[8] * oz;
    for (let j = Math.max(0, (-mz - W - Y0) / Z | 0); j <= Math.min(NY - 1, (-mz + W - Y0) / Z | 0); j++) for (let i = Math.max(0, (mx - X - X0) / Z | 0); i <= Math.min(NX - 1, (mx + X - X0) / Z | 0); i++) {
      const a = Math.abs(X0 + (i + 0.5) * Z - mx) / X, b = Math.abs(-(Y0 + (j + 0.5) * Z) - mz) / W;
      if (a < 1 && b < 1) haufen[i + j * NX] = Math.min(0.45, haufen[i + j * NX] + 0.5 * Y * (1 - 0.6 * Math.max(a, b)));
    }
  }
  yield;
  const welt = neueKoerper({ daten, stuetze, hoehe, zone });
  // Ort aus der Ruhelage dorthin, wo das Teil gerade steht. Nur Türen stehen vor dem Brechen woanders.
  const dort = (e, x, y, z) => { const p = e.nr * 12; return e.bewegt ? v.set(vor[p] * x + vor[p + 1] * y + vor[p + 2] * z + vor[p + 3], vor[p + 4] * x + vor[p + 5] * y + vor[p + 6] * z + vor[p + 7], vor[p + 8] * x + vor[p + 9] * y + vor[p + 10] * z + vor[p + 11]) : v.set(x, y, z); };

  // ---------- Wohin fällt es? ----------
  // Dorthin, wo Platz ist, bevorzugt über die schmale Kante und zur Seite, die stärker verbrannt ist.
  function richtung(e) {
    let sx = 0, sz = 0, summe = 0.001;
    for (const i of e.zellen) { const w = feld.weg[i]; sx += w * (X0 + (i % NX + 0.5) * Z - e.fuss.x); sz += w * (-(Y0 + ((i / EBENE | 0) + 0.5) * Z) - e.fuss.z); summe += w; }
    sx /= summe * (e.hx + 0.05); sz /= summe * (e.hz + 0.05);
    const hoehe = Math.min(2.2, Math.max(0.35, e.unten + e.hoch * 0.4)), weit = Math.max(0.5, e.hoch);
    let best = -1e9;
    for (const s of SEITEN) {
      const halb = s[0] ? e.hx : e.hz, breit = s[0] ? e.hz : e.hx;
      let platz = 0;
      for (let w = halb + 0.03; w < halb + weit; w += 0.08) {
        const { x, z } = dort(e, e.fuss.x + s[0] * w, hoehe, e.fuss.z + s[1] * w);
        if (zone.bei(x, -z) < 0) break;                                        // nicht auf Margarete und nicht in ihren Weg
        if (x < 0 || x > 8.6 || z > 0 || z < -10.4 || welt.wand(x, hoehe, z)) break;
        const c = zelle(x, hoehe, -z), f = besitzer[c] && vonNr.get(besitzer[c]), steht = f && f !== e && !f.phase && f.traegt;
        if (steht && f.hoch > 1.1) break;
        platz += steht ? 0.04 : 0.08;                                          // auf etwas Niedriges fällt es weniger gern
      }
      const punkte = 1.6 * Math.min(1, platz / weit) + 0.7 * (s[0] ? s[0] * sx : s[1] * sz) + 0.8 * (1 - halb / (halb + breit)) + 0.05 * wurf();
      if (punkte > best) { best = punkte; e.seite = s; }
    }
    return e.seite;
  }
  // Höhe der Beine: So weit hinauf füllt das Teil weniger als die Hälfte seiner Fläche.
  function beinhoehe(e) {
    const voll = new Float32Array(NH);
    for (const i of e.zellen) voll[(i / REIHE | 0) % NH]++;
    const grenze = Math.max(...voll) * 0.5;
    for (let k = 0; k < NH; k++) if (voll[k] >= grenze) return Math.max(0, H0 + k * Z - e.unten);
    return 0;
  }

  // ---------- Der Halt geht verloren ----------
  const _q = new THREE.Quaternion();
  let aktiv = [], dran = 0, faellig = 0, bewegt = 0;
  const quader = (e, unten, mehr) => { const oben = e.unten + e.hoch, u0 = welt.boden(e.fuss.z); return welt.neu({ mx: e.fuss.x, my: (unten + oben) / 2, mz: e.fuss.z, hx: e.hx, hy: (oben - unten) / 2, hz: e.hz, grund: Math.min(0, e.unten - u0), ...mehr }); };
  // Worauf Margarete liegt oder sitzt und was an ihrem Weg steht, das hält. Nur was darauf stand, fällt trotzdem.
  const haelt = (e) => zone.da && !e.traeger?.phase && zone.trifft(e.box);
  const _d = new THREE.Matrix4();
  function huelleFuer(e, frei) {
    e.huelle = new THREE.Group(); e.nest = new THREE.Group(); e.nest.matrixAutoUpdate = false;
    // Das Teil selbst bleibt starr, auch wenn sich seine Tür noch drehen will.
    for (const o of e.starr) { o.updateMatrix(); o.matrixAutoUpdate = false; }
    if (!e.starr.includes(e.o)) e.o.updateMatrix();
    // nest gleicht aus, was die Hülle vorgibt: In Ruhe steht das Teil genau dort, wo es vorher stand.
    e.nest.matrix.copy(e.lage).multiply(_d.copy(e.o.matrix).invert());
    if (frei) { e.huelle.position.copy(e.fuss); e.nest.matrix.premultiply(_d.makeTranslation(-e.fuss.x, -e.fuss.y, -e.fuss.z)); szene.add(e.huelle); }
    else { e.huelle.position.copy(e.start); e.nest.matrix.copy(_d.makeTranslation(-e.start.x, -e.start.y, -e.start.z)); e.eltern.add(e.huelle); }
    e.huelle.add(e.nest); e.nest.add(e.o);
  }
  function brich(e) {
    if (e.phase || festgehalten(e) || haelt(e)) return;
    if (e.hart && !(e.traeger?.phase && !traegt(e))) return;                    // fällt nur, wenn darunter nichts mehr ist
    if (e.gross && !ruhig()) { if (e.bruch) zeigeStuecke(e, true); else if (e.bruch !== null) baue(e); if (e.bruch !== null) return; } // noch nicht zerlegt: gleich
    Object.assign(e, { phase: 1, t: 0, k: null, folgt: null, schnitt: 0, a: 0, b: 0, hang: 0, beine: null, brand: 0, senke: 0, geprallt: false, ruht: false });
    for (const i of e.zellen) if (!e.hart || feld.hart[i]) teilVon[i] = e.nr;
    if (!e.hart) feld.zerfalle(e.zellen);
    const f = e.traeger, amBoden = e.unten < 0.06, schmal = Math.min(e.hx, e.hz) * 2;
    // Mit einer weggeschnittenen Außenwand (dann ist es nicht zu sehen) oder flach am Boden: verbrennt an Ort und Stelle.
    e.eltern.updateWorldMatrix(true, false);
    const fort = e.eltern.matrixWorld.elements[5] < 0.99;
    melde(e, true);
    if (e.art === 'TUER') feld.versetze(e, []);                                 // die Öffnung ist frei
    huelleFuer(e, !fort && !ruhig());                                           // liegt jetzt im Raum und nicht mehr an der Wand
    if (fort || ruhig() || (amBoden && e.hoch < 0.04)) e.art2 = 'bleibt';
    else {
      if (f && e.innen && f.phase === 1 && (f.k || f.folgt)) { e.art2 = 'folgt'; e.folgt = f; } else loese(e, amBoden, schmal);
    }
    setze(e);
    if (!fort && !ruhig() && !e.hart) splitter(e, 0.35, 0.6);
    aktiv = reihe.filter((x) => x.phase === 1);
    for (const x of e.last) brich(x);
  }
  function loese(e, amBoden, schmal) {
    const s = richtung(e), halb = s[0] ? e.hx : e.hz, tuch = STOFFBAHN.test(e.name), f = e.traeger;
    if (tuch || (amBoden && !e.wand && e.art !== 'TUER' && !(e.hoch > 1 && e.hoch > 1.5 * schmal) && e.hoch < 2.5 * schmal)) {
      // Beine (oder die untere Schicht) brennen weg, erst auf der einen, dann auf der anderen Seite.
      e.art2 = tuch ? 'tuch' : 'sackt';
      const bein = beinhoehe(e);
      e.schnitt = tuch ? e.hoch * 0.8 : bein > 0.12 ? Math.min(bein, e.hoch - 0.06) : Math.min(0.15, e.hoch * 0.28);
      e.dauer = tuch ? 1.5 : 0.18 + 0.22 * Math.min(1, e.schnitt);
      e.ab = tuch ? 0.12 : 0.36 * Math.sqrt(e.schnitt / 0.4) + 0.12 + 0.15 * wurf();
      e.hang = tuch ? 1.35 : 0;
      e.k = quader(e, e.unten + e.schnitt);
      if (!tuch) {
        e.beine = [];
        for (const i of [-1, 1]) for (const m of [-1, 1]) { e.beine.push([e.k.P.length + 1, i * s[0] + m * s[1] > 0]); e.k.P.push(i * e.hx * 0.94, 0, m * e.hz * 0.94); }
        beineKuerzen(e);
      } else { const k = e.k; k.vx = s[0] * 0.15; k.vz = s[1] * 0.15; }
    } else if (amBoden || e.wand || e.art === 'FENSTER' || e.art === 'TUER') {
      // Der Schwerpunkt liegt knapp vor der Unterkante: Das Teil neigt sich erst langsam und wird dann immer schneller.
      const steht = amBoden, raus = e.hoch > 1.4 * halb ? halb + (steht ? 0.045 + 0.02 * wurf() : 0.01) : 0;
      e.art2 = 'kippt';
      e.k = quader(e, e.unten, { sx: s[0] * raus, sz: s[1] * raus, sy: steht ? -0.06 * e.hoch : 0, rand: e.art === 'TUER' || e.art === 'FENSTER' ? 0.02 : 0 });
      const stoss = steht ? 0.06 : e.art === 'FENSTER' ? 0.5 : 0.35;
      e.k.wx = s[1] * stoss; e.k.wz = -s[0] * stoss;
      if (!steht) {
        const schub = e.art === 'FENSTER' ? 1.1 : 0.3 + 0.2 * wurf(), roll = (wurf() - 0.5) * (e.hoch < 1 ? 2.4 : 0.4);
        e.k.vx = s[0] * schub; e.k.vz = s[1] * schub; e.k.wx += s[0] * roll; e.k.wz += s[1] * roll;
      }
    } else {
      e.art2 = 'faellt';
      e.k = quader(e, e.unten);
      const klein = e.hart && e.hoch > 0.25 ? 0.05 : f && f.phase ? 0.35 : 1;      // Schweres sackt gerade nach unten
      e.k.vx = (wurf() - 0.5) * 0.5 * klein; e.k.vz = (wurf() - 0.5) * 0.5 * klein;
      e.k.wx = (wurf() - 0.5) * 3 * klein; e.k.wy = (wurf() - 0.5) * 2 * klein; e.k.wz = (wurf() - 0.5) * 3 * klein;
      if (f && f.phase === 1 && f.k) e.k.traeger = f.k;
    }
    if (e.bewegt) wieEsSteht(e);
    welt.dulde(e.k);
  }
  // Eine offene Tür fällt dort, wo sie steht.
  function wieEsSteht(e) {
    const { k } = e, p = e.nr * 12;
    dort(e, k.x, k.y, k.z); k.x = v.x; k.y = v.y; k.z = v.z;
    _q.setFromRotationMatrix(_d.set(vor[p], vor[p + 1], vor[p + 2], 0, vor[p + 4], vor[p + 5], vor[p + 6], 0, vor[p + 8], vor[p + 9], vor[p + 10], 0, 0, 0, 0, 1));
    k.qx = _q.x; k.qy = _q.y; k.qz = _q.z; k.qw = _q.w; welt.drehung(k);
    v.set(k.vx, k.vy, k.vz).applyQuaternion(_q); k.vx = v.x; k.vy = v.y; k.vz = v.z;
    v.set(k.wx, k.wy, k.wz).applyQuaternion(_q); k.wx = v.x; k.wy = v.y; k.wz = v.z;
  }
  // Die Stützpunkte wandern mit dem Rest der Beine nach oben. Ist ein Bein weg, liegt dort das Teil selbst auf.
  function beineKuerzen(e) { const { k } = e; for (const [n, zuerst] of e.beine) { const a = zuerst ? e.a : e.b; k.P[n] = a >= 1 ? NaN : k.oy - k.hy - e.schnitt * (1 - a); } }

  function loslassen(e) {
    // Was im Schrank stand, wird beim Aufprall oder in Schräglage herausgeworfen und bringt seinen Schwung mit.
    let f = e.folgt; while (f.folgt) f = f.folgt;
    const t = f.k, k = quader(e, e.unten), o = f.nr * 12, x = k.x, y = k.y, z = k.z;
    k.x = vor[o] * x + vor[o + 1] * y + vor[o + 2] * z + vor[o + 3]; k.y = vor[o + 4] * x + vor[o + 5] * y + vor[o + 6] * z + vor[o + 7]; k.z = vor[o + 8] * x + vor[o + 9] * y + vor[o + 10] * z + vor[o + 11];
    if (t) {
      const a = k.x - t.x, b = k.y - t.y, c = k.z - t.z;
      k.qx = t.qx; k.qy = t.qy; k.qz = t.qz; k.qw = t.qw; welt.drehung(k);
      k.vx = t.vx + t.wy * c - t.wz * b; k.vy = t.vy + t.wz * a - t.wx * c; k.vz = t.vz + t.wx * b - t.wy * a;
      k.wx = t.wx + (wurf() - 0.5); k.wy = t.wy + (wurf() - 0.5); k.wz = t.wz + (wurf() - 0.5);
    }
    k.dulde = 0.05;
    e.k = k; e.folgt = null; e.art2 = 'faellt';
  }

  // Stürzt etwas Großes auf ein kleineres Möbel, geht das mit zu Bruch und steht nicht darin.
  function erdruecke(e) {
    const { R, x, y, z, ox, oy, oz, hx, hy, hz } = e.k;
    for (const f of liste) {
      if (f.phase || f.hart || !f.traegt || f.hoch > 1.3 || f.hx * f.hz * 1.1 > hx * Math.max(hy, hz)) continue;
      const a = f.fuss.x - x, b = Math.min(f.hoch * 0.6, y) - y, c = f.fuss.z - z;
      if (Math.abs(R[0] * a + R[3] * b + R[6] * c - ox) < hx && Math.abs(R[2] * a + R[5] * b + R[8] * c - oz) < hz && Math.abs(R[1] * a + R[4] * b + R[7] * c - oy) < hy + 0.3) gebrochen.push(f);
    }
  }
  const gebrochen = [];
  function schritt1(e, h) {
    e.t += h;
    const { k } = e;
    if (e.folgt) {
      const f = e.folgt, t = f.k;
      if (f.phase === 2 || (f.art2 === 'kippt' && t && (t.R[4] < 0.8 || (t.stoss > 1 && e.t > 0.2) || t.schlaeft)) || (f.art2 === 'faellt' && !f.folgt && t)) loslassen(e);
      return;
    }
    if (!k) return;
    if (e.schnitt && e.b < 1) {
      e.a = Math.min(1, e.t / e.dauer); e.b = Math.max(0, Math.min(1, (e.t - e.ab) / e.dauer));
      if (e.beine) beineKuerzen(e);
      if (e.t < e.hang) return;
    }
    if (k.traeger && e.traeger.phase > 1) { k.traeger = null; k.schlaeft = false; k.ruhe = 0; }
    if (k.schlaeft) {
      if ((k.auf && vonNr.get(k.auf).phase && vonNr.get(k.auf).phase !== ZERLEGT) || (k.traeger && !k.traeger.schlaeft)) { k.schlaeft = false; k.ruhe = 0; } else return;
    }
    welt.teil(k, h);
    if (k.stoss > 1.1 && !e.geprallt) { e.geprallt = true; setze(e); if (!e.hart) splitter(e, 0.65, Math.min(3, k.stoss)); if (!e.e && (k.R[4] < 0.6 || e.beine)) erdruecke(e); }
  }

  // ---------- Große Möbel in Stücken ----------
  const NUMMERN = lagebild.zahl - STUECKE;
  let vergeben = NUMMERN, bau = null, schlange = [], stuecke = [];             // stuecke: lose, fallend oder liegend
  const nummer = () => (vergeben < lagebild.zahl ? vergeben++ : 0);
  function baue(e) { if (!schlange.includes(e) && bau?.e !== e) schlange.push(e); }
  // Zerlegt im Hintergrund, höchstens ms Millisekunden je Bild.
  function vorbereite(ms) {
    if (!bau && !schlange.length) return;
    const bis = performance.now() + ms;
    do {
      if (!bau) { const e = schlange.shift(); if (!e) return; if (e.phase) continue; bau = { e, lauf: zerlege(e, { aussehen, nummer }) }; }
      const x = bau.lauf.next();
      if (x.done) { bau.e.bruch = x.value; bau = null; }
    } while (performance.now() < bis);
  }
  const _M = new THREE.Matrix4(), _I = new THREE.Matrix4();
  // Welt ← Ruhe eines Stücks in Netz und Lagebild schreiben
  function schreibe(s) {
    const p = s.nr * 12, o = s.nr * TEXEL * 4;
    _M.set(vor[p], vor[p + 1], vor[p + 2], vor[p + 3], vor[p + 4], vor[p + 5], vor[p + 6], vor[p + 7], vor[p + 8], vor[p + 9], vor[p + 10], vor[p + 11], 0, 0, 0, 1);
    s.e.bruch.lege(s, _M);
    const m = _I.copy(_M).invert().elements;
    for (let z = 0; z < 3; z++) for (let c = 0; c < 4; c++) werte[o + z * 4 + c] = m[c * 4 + z];
    bild.needsUpdate = true;
  }
  function zeigeStuecke(e) {
    if (e.phase) return;
    const { bruch } = e;
    e.phase = ZERLEGT; bruch.gezeigt = true;
    for (const s of bruch.stuecke) {
      stehe(s.nr); ruhend(s.nr);
      if (e.platte) werte[s.nr * TEXEL * 4 + 19] = 3.4;
      if (s.leer) { s.phase = 2; continue; }
      // Eine offene Tür steht schon woanders, ihr Stück übernimmt die Lage.
      const a = s.glied?.o ?? e.o, lage = s.glied?.lage ?? e.lage;
      _M.copy(lage).invert().premultiply(a.matrixWorld);
      const m = _M.elements, p = s.nr * 12;
      if (!eins(_M)) { s.bewegt = true; for (let z = 0; z < 3; z++) for (let c = 0; c < 4; c++) vor[p + z * 4 + c] = m[c * 4 + z]; }
      schreibe(s);
    }
    richtung(e);
    szene.add(bruch.gruppe); bruch.gruppe.visible = true; e.sichtbar = e.o.visible; e.o.visible = false;
    if (e.art === 'TUER') feld.versetze(e, []);
  }
  // s verliert den Halt. e.seite zeigt in den Raum: Dorthin fallen die Stücke, denn hinter dem Möbel ist die Wand.
  function lose(s) {
    const { e } = s, [sx, sz] = e.seite;
    Object.assign(s, { phase: 1, t: 0 });
    for (const i of s.zellen) teilVon[i] = s.nr;
    if (e.platte) s.rest = 0.3;
    feld.zerfalle(s.zellen, s.rest);
    const oben = s.unten > 0.5, k = s.k = welt.neu({ mx: s.fuss.x, my: s.unten + s.hoch / 2, mz: s.fuss.z, hx: Math.max(0.01, s.hx * 0.92), hy: Math.max(0.01, s.hoch / 2), hz: Math.max(0.01, s.hz * 0.92), grund: Math.min(0, s.unten - welt.boden(s.fuss.z)) });
    const schub = s.glied ? 0.55 : 0.12 + 0.4 * wurf(), roll = s.glied ? 0.9 : 0.25 + 0.9 * wurf();
    k.vx = sx * schub + (wurf() - 0.5) * 0.25; k.vz = sz * schub + (wurf() - 0.5) * 0.25;
    k.wx = sz * roll + (wurf() - 0.5) * 0.7; k.wz = -sx * roll + (wurf() - 0.5) * 0.7; k.wy = (wurf() - 0.5) * 0.8;
    if (!oben && !s.glied) { k.wx *= 0.5; k.wz *= 0.5; }
    k.ohne = e.nr;
    if (s.bewegt) wieEsSteht(s);
    welt.dulde(k);
    if (!e.gemeldet) { e.gemeldet = true; melde(e, true); }
    splitter(s, 0.5, 0.7);
    stuecke.push(s);
    for (const x of stuecke) if (x.k?.auf === e.nr) { x.k.schlaeft = false; x.k.ruhe = 0; }
    for (const x of aktiv) if (x.k?.auf === e.nr) { x.k.schlaeft = false; x.k.ruhe = 0; }
    for (const f of e.last) if (!f.phase && !traegt(f)) brich(f);
  }
  // Steht unter f noch ein Stück seines Trägers?
  function traegt(f) {
    const t = f.traeger;
    if (!t.phase) return true;
    if (t.phase !== ZERLEGT) return false;
    const i = zelle(f.fuss.x, f.unten - 0.05, -f.fuss.z);
    let da = false;
    for (const d of [0, -REIHE, 1, -1, EBENE, -EBENE, REIHE]) if (besitzer[i + d] === t.nr) { if (!teilVon[i + d]) return true; da = true; }
    return !da && t.bruch.stuecke.some((s) => !s.phase && s.unten < f.unten && Math.abs(s.fuss.x - f.fuss.x) < s.hx && Math.abs(s.fuss.z - f.fuss.z) < s.hz);
  }
  // Fragt, welche Stücke noch halten: Sie müssen selbst fest genug sein und über andere bis zum Boden oder zur Wand reichen.
  function pruefe(e, dt) {
    const S = e.bruch.stuecke, weg = S.reduce((n, s) => n + (s.phase ? 1 : 0), 0) / S.length;
    // Vom Hängeschrank bleibt kein einzelner Fetzen an der Wand.
    const fest = S.filter((s) => !s.phase && (s.stamm || (e.wand && !s.glied && weg < 0.6))), gehalten = new Set(fest);
    for (let n = 0; n < fest.length; n++) for (const m of fest[n].nachbarn) { const t = S[m]; if (!t.phase && !gehalten.has(t)) { gehalten.add(t); fest.push(t); } }
    for (const s of S) {
      if (s.phase) continue;
      let summe = 0;
      for (const i of s.zellen) summe += feld.weg[i];
      if (summe / Math.max(1, s.zellen.length) > (e.platte ? 0.16 : s.schwelle) * (1 - 0.45 * weg)) lose(s);
      else if (!gehalten.has(s) && (s.frist += dt) > 0.05 + 0.25 * wurf()) lose(s);
    }
  }
  // Liegt schon etwas dort, wo Margarete jetzt entlanggeht, zerfällt es in gut einer Sekunde.
  const raeumt = (k) => zone.da && zone.bei(k.x, -k.z) < Math.min(0.3, Math.max(k.hx, k.hz));
  function stueckSchritt(dt) {
    let faellt = false;
    for (const s of stuecke) {
      const { k } = s, liegt = k.schlaeft;
      if (!liegt) { faellt = true; bewegt++; if (feld.geloescht && s.t > 10) k.schlaeft = true; }
      else if (!s.gehaeuft) { s.gehaeuft = true; haeufe(s); }
      if (liegt && raeumt(k)) { if (s.brand < 1.6) { s.brand += dt; s.offen = true; werte[s.nr * TEXEL * 4 + 19] = 3; } }
      else if (liegt && !feld.geloescht && s.brand < s.rest) { s.brand = Math.min(s.rest, s.brand + dt / VERBRENNT); s.senke = 0.35 * Math.min(0.25, s.hoch) * weich(0.1, s.rest, s.brand); s.offen = true; }
      if (!liegt || s.offen) { setze(s); s.offen = false; }
    }
    return faellt;
  }

  // Schwund und Schnitt für den Shader, auch für bewegliche Teile daran. rest: was beim Zurücksetzen davon noch zu sehen ist
  function zeige(e, rest) {
    for (const nr of e.nummern) {
      const o = nr * TEXEL * 4;
      werte[o + 12] = e.brand * rest; werte[o + 13] = e.a ? e.unten + e.schnitt * e.a * rest : -9; werte[o + 14] = e.b ? e.unten + e.schnitt * e.b * rest : -9;
      werte[o + 16] = e.seite[0]; werte[o + 17] = e.seite[1]; werte[o + 18] = e.seite[0] * e.fuss.x + e.seite[1] * e.fuss.z;
    }
    bild.needsUpdate = true;
  }
  // Lage aus dem Körper in Hülle und Flammen übernehmen
  function setze(e) {
    const p = e.nr * 12;
    let f = e; while (f.folgt) f = f.folgt;
    const k = f.k;
    if (k) {
      const { R } = k, cx = f.fuss.x - k.ox, cz = f.fuss.z - k.oz, cy = f.unten + f.hoch - k.hy - k.oy, y = k.y - f.senke;  // Schwerpunkt in Ruhe
      const tx = k.x - (R[0] * cx + R[1] * cy + R[2] * cz), ty = y - (R[3] * cx + R[4] * cy + R[5] * cz), tz = k.z - (R[6] * cx + R[7] * cy + R[8] * cz);
      vor[p] = R[0]; vor[p + 1] = R[1]; vor[p + 2] = R[2]; vor[p + 3] = tx; vor[p + 4] = R[3]; vor[p + 5] = R[4]; vor[p + 6] = R[5]; vor[p + 7] = ty; vor[p + 8] = R[6]; vor[p + 9] = R[7]; vor[p + 10] = R[8]; vor[p + 11] = tz;
      if (e.e) { schreibe(e); zeige(e, 1); return; }
      const { x, y: h, z } = e.fuss;
      e.huelle.position.set(R[0] * x + R[1] * h + R[2] * z + tx, R[3] * x + R[4] * h + R[5] * z + ty, R[6] * x + R[7] * h + R[8] * z + tz);
      e.huelle.quaternion.set(k.qx, k.qy, k.qz, k.qw);
    }
    zeige(e, 1);
  }
  const liegt = (e) => { for (let f = e; f; f = f.folgt) if (!f.folgt) return f.art2 === 'bleibt' || (f.k && f.k.schlaeft); return true; };

  function schritt(dt) {
    // Jedes Teil wird fünfmal je Sekunde gefragt, ob es noch hält.
    faellig = Math.min(liste.length, faellig + dt * 5 * liste.length);
    for (; faellig >= 1; faellig--) {
      const e = liste[dran = (dran + 1) % liste.length];
      if (e.phase === ZERLEGT) { pruefe(e, 0.2); continue; }
      if (e.phase || festgehalten(e)) continue;
      if (e.hart) { if (e.traeger?.phase && !traegt(e)) brich(e); continue; }
      let summe = 0;
      for (const i of e.zellen) summe += feld.weg[i];
      const anteil = summe / e.zellen.length;
      if (anteil > 0.12 && e.inhalt.length) { for (const o of e.inhalt) o.visible = true; e.inhalt = []; } // durch die Löcher sieht man hinein
      if (e.gross && !ruhig()) {
        if (e.bruch === undefined && anteil > 0.004) baue(e);
        if (e.bruch) { if (anteil > 0.03) brich(e); continue; }
        if (e.bruch === undefined) continue;
      }
      if (anteil > (e.platte ? 0.2 : 0.36) || (e.wand && anteil > 0.26) || (e.traeger && e.traeger.phase && !traegt(e))) brich(e);
    }
    bewegt = 0;
    if (!aktiv.length && !stuecke.length) return false;
    const n = Math.max(1, Math.ceil(dt / (dt > 0.13 ? 1 / 75 : TEILSCHRITT) - 1e-6)), h = dt / n;
    for (let m = 0; m < n; m++) { for (const e of aktiv) schritt1(e, h); for (const s of stuecke) if (!s.k.schlaeft || s.k.auf) schritt1(s, h); }
    while (gebrochen.length) brich(gebrochen.pop());
    let fertig = false, faellt = stueckSchritt(dt);
    for (const e of aktiv) {
      const ruht = liegt(e);
      if (e.hart && ruht && e.ruht) continue;                                  // liegt verrußt da und bleibt
      e.ruht = ruht;
      if (!ruht) { faellt = true; if (e.hoch > 0.25) bewegt++; if (feld.geloescht && e.t > 10 && e.k) e.k.schlaeft = true; }
      const weg = ruht && e.k && !e.hart && raeumt(e.k);
      if (weg) e.brand = Math.min(1, e.brand + dt);
      if ((ruht || e.t > 8) && !feld.geloescht && !e.hart) {                                // Gelöschtes bleibt verkohlt liegen
        e.brand = Math.min(e.platte ? 0.3 : 1, e.brand + dt / VERBRENNT);
        e.senke = 0.3 * Math.min(0.2, e.hoch) * weich(0.35, 1, e.brand);         // sinkt in die eigene Asche
      }
      if (!ruht || !feld.geloescht || weg) setze(e);
      if (e.brand >= 1) { e.phase = 2; e.huelle.visible = false; fertig = true; }
    }
    if (fertig) aktiv = aktiv.filter((e) => e.phase === 1);
    return faellt || (!feld.geloescht && aktiv.some((e) => !e.hart || !e.ruht));
  }

  // Zelle in Weltlage, im Grundriss (x, y, Höhe). ziel: Array
  function ortVon(i, ziel) {
    const x = X0 + (i % NX + 0.5) * Z, y = Y0 + ((i / EBENE | 0) + 0.5) * Z, h = H0 + ((i / REIHE | 0) % NH + 0.5) * Z, p = teilVon[i] * 12;
    if (!p) { ziel[0] = x; ziel[1] = y; ziel[2] = h; } else bewege(p, x, y, h, ziel);
    return ziel;
  }
  function bewege(p, x, y, h, ziel) { ziel[0] = vor[p] * x + vor[p + 1] * h - vor[p + 2] * y + vor[p + 3]; ziel[1] = -(vor[p + 8] * x + vor[p + 9] * h - vor[p + 10] * y + vor[p + 11]); ziel[2] = vor[p + 4] * x + vor[p + 5] * h - vor[p + 6] * y + vor[p + 7]; }
  const _o = [0, 0, 0];
  // Feuerschein, Funken und Asche kommen von dort, wo das Teil jetzt liegt.
  function verlege() {
    for (const s of stuecke) if (!(s.verlegt && s.k.schlaeft)) { ortZellen(s); s.verlegt = s.k.schlaeft; }
    for (const e of aktiv) if (e.art2 !== 'bleibt' && !(e.verlegt && liegt(e))) {
      ortZellen(e);
      e.verlegt = liegt(e);
    }
  }
  function ortZellen(e) {
    for (const i of e.zellen) {
      ortVon(i, _o);
      feld.ort[i] = Math.max(1, Math.min(NX - 2, (_o[0] - X0) / Z | 0)) + Math.max(1, Math.min(NH - 2, (_o[2] - H0) / Z | 0)) * REIHE + Math.max(1, Math.min(NY - 2, (_o[1] - Y0) / Z | 0)) * EBENE;
    }
  }

  // ---------- Zurück an den Platz ----------
  const W = new THREE.Matrix4(), Q0 = new THREE.Quaternion(), S = new THREE.Vector3();
  let heimweg = [], heimstuecke = [];
  function sammle() {
    heimweg = liste.filter((e) => e.phase && e.phase !== ZERLEGT);
    heimstuecke = stuecke;
    for (const s of stuecke) { const p = s.nr * 12, { x, y, z } = s.fuss, { k } = s; s.heim = { p: new THREE.Vector3(vor[p] * x + vor[p + 1] * y + vor[p + 2] * z + vor[p + 3], vor[p + 4] * x + vor[p + 5] * y + vor[p + 6] * z + vor[p + 7], vor[p + 8] * x + vor[p + 9] * y + vor[p + 10] * z + vor[p + 11]), q: new THREE.Quaternion(k.qx, k.qy, k.qz, k.qw), brand: s.brand }; }
    stuecke = [];
    for (const e of heimweg) {
      e.heim = { p: e.huelle.position.clone(), q: e.huelle.quaternion.clone(), brand: e.brand, a: e.a, b: e.b, frei: e.art2 !== 'bleibt' };
      e.phase = 0; e.huelle.visible = true;
    }
    aktiv = [];
  }
  // f: Weg von 0 bis 1, rest: was vom Brand noch zu sehen ist, von 1 bis 0
  function heim(f, rest) {
    for (const s of heimstuecke) {
      const { p, q } = s.heim, { x, y, z } = s.fuss;
      v.lerpVectors(p, s.fuss, f); _q.slerpQuaternions(q, Q0, f);
      W.makeRotationFromQuaternion(_q);
      const m = W.elements, tief = v.y - Math.abs(m[1]) * s.hx - Math.abs(m[9]) * s.hz + Math.min(0, m[5] * s.hoch), b = s.nr * 12;
      v.y += Math.max(0, Math.min(0, s.unten) - tief) * weich(0, 0.25, f) * weich(0, 0.02, 1 - f);
      for (let c = 0; c < 3; c++) { for (let d = 0; d < 3; d++) vor[b + c * 4 + d] = m[d * 4 + c]; vor[b + c * 4 + 3] = v.getComponent(c) - (m[c] * x + m[4 + c] * y + m[8 + c] * z); }
      schreibe(s); zeige(s, rest);
    }
    for (const e of heimweg) {
      const { p, q, a, b, frei } = e.heim;
      if (frei) {
        const u = e.huelle;
        e.eltern.updateWorldMatrix(true, false);
        v.copy(e.start).applyMatrix4(e.eltern.matrixWorld);
        const hoch = e.eltern.matrixWorld.elements[5];                         // Ist die Außenwand gerade weggeschnitten, verschwindet das Teil mit ihr.
        u.position.lerpVectors(p, v, f); u.quaternion.slerpQuaternions(q, Q0, f); u.scale.set(1, 1 + (hoch - 1) * f, 1);
        W.makeRotationFromQuaternion(u.quaternion);
        const m = W.elements, unten = Math.min(a, b) * e.schnitt * rest;
        const tief = u.position.y - Math.abs(m[1]) * e.hx - Math.abs(m[9]) * e.hz + Math.min(m[5] * unten, m[5] * e.hoch) * u.scale.y;
        u.position.y += Math.max(0, Math.min(0, e.unten) - tief) * weich(0, 0.25, f) * weich(0, 0.02, 1 - f);
      }
      zeige(e, rest);
    }
  }
  function anfang() {
    bau = null; schlange = []; stuecke = []; heimstuecke = []; haufen.fill(0);
    for (let n = NUMMERN; n < vergeben; n++) { ruhend(n); stehe(n); }
    vergeben = NUMMERN;
    for (const e of liste) {
      if (e.phase === ZERLEGT) { e.o.visible = e.sichtbar; if (e.gemeldet) melde(e, false); }
      e.bruch?.weg(); e.bruch = undefined; e.gemeldet = false;
      if (e.huelle) {
        e.eltern.add(e.o); e.huelle.removeFromParent(); e.huelle = e.nest = null;
        for (const o of e.starr) { o.matrixAutoUpdate = true; o.updateMatrix(); }
        melde(e, false);
      }
      Object.assign(e, { phase: 0, t: 0, k: null, folgt: null, art2: '', schnitt: 0, a: 0, b: 0, brand: 0, senke: 0, heim: null, beine: null, verlegt: false, geprallt: false, bewegt: false, inhalt: e.verdeckt.slice() });
      for (const nr of e.nummern) ruhend(nr);
      stehe(e.nr);
      if (e.art === 'TUER') feld.versetze(e, null);
      for (const i of e.zellen) feld.ort[i] = i;
    }
    teilVon.fill(0); aktiv = []; gebrochen.length = 0; heimweg = []; dran = faellig = bewegt = 0; bild.needsUpdate = true;
  }

  // ---------- Was sich ohne Feuer bewegt ----------
  // Türen gehen auf, Wände versinken mit allem, was an ihnen hängt. Flammen und Feuerschein kommen mit.
  const D = new THREE.Matrix4(), eins = (m) => { const { elements: a } = m; for (let i = 0; i < 16; i++) if (Math.abs(a[i] - (i % 5 ? 0 : 1)) > 1e-4) return false; return true; };
  // e steht nach matrixWorld an einer neuen Stelle
  function verschoben(e) {
    if (e.phase === ZERLEGT) { if (e.wand) e.bruch.gruppe.visible = e.eltern.matrixWorld.elements[5] > 0.5; return; } // versinkt die Wand, verschwinden ihre Stücke
    if (!vonNr.has(e.nr) || (e.phase && (e.k || e.folgt || e.heim)) || festgehalten(e)) return;
    D.copy(e.lage).invert().premultiply(e.o.matrixWorld);
    const steht = eins(D), p = e.nr * 12, m = D.elements;
    if (steht && !e.bewegt) return;
    e.bewegt = !steht;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) vor[p + r * 4 + c] = m[c * 4 + r];
    for (const i of e.zellen) { teilVon[i] = steht && !e.phase ? 0 : e.nr; if (steht) feld.ort[i] = i; }
    if (steht) stehe(e.nr); else ortZellen(e);
    if (e.art === 'TUER' && !e.phase) {
      const nach = steht ? null : Int32Array.from(e.zellen, (i) => feld.ort[i]);
      feld.versetze(e, nach);
    }
  }

  return { liste, vorbereite, get stuecke() { return stuecke.length; }, schritt, brich, ortVon, bewege, teilVon, verlege, verschoben, darunter, sammle, heim, anfang, get aktiv() { return aktiv.length + stuecke.length; }, get bewegt() { return bewegt; } };
}
