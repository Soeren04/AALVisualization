// Zerlegt ein großes Möbel in Bruchstücke, bevor es einstürzt. Türen, Klappen und Schubladen werden eigene Stücke, der Korpus zerfällt
// unregelmäßig. Alle Stücke stecken je Oberfläche in einem gemeinsamen Netz mit demselben Material wie vorher: Solange nichts bricht,
// sieht man keinen Unterschied, und die Grafikkarte muss nichts neu übersetzen.
import * as THREE from 'three';
import { Z, X0, Y0, H0, NX, NH } from './feld.js?v=21f9cb56fc';

const REIHE = NX, EBENE = NX * NH, KANTE = 0.17;                               // längere Dreiecksseiten werden geteilt, damit Bruchkanten fein werden
const wurf = () => Math.random();

export const istGross = (e) => !e.hart && ((e.art === 'MOEBEL' && e.hoch > 0.35 && e.zellen.length >= 90) || (!!e.tuer && e.zellen.length >= 60)) && !/Vorhang|Fensterdeko|Teppich|Laeufer|Lampe|lampe|Pflanze|Kuebel|Blumen/.test(e.name);

// aussehen(n): { material, farbe } des gebündelten Netzes oder null. nummer(): freie Zeile im Lagebild oder 0
export function* zerlege(e, { aussehen, nummer }) {
  // ---------- Zellen auf Stücke verteilen ----------
  const M = Array.from(e.zellen, (i) => new THREE.Vector3(X0 + (i % NX + 0.5) * Z, H0 + ((i / REIHE | 0) % NH + 0.5) * Z, -(Y0 + ((i / EBENE | 0) + 0.5) * Z))), wem = new Int16Array(M.length).fill(-1), plan = [];
  const kasten = new THREE.Box3(), k2 = new THREE.Box3(), mass = new THREE.Vector3();
  for (const a of e.glieder) {
    kasten.makeEmpty();
    for (const z of e.netze) if (z.nr === a.nr) kasten.union(k2.copy(z.n.geometry.boundingBox).applyMatrix4(z.lage));
    if (kasten.isEmpty() || kasten.getSize(mass).length() < 0.35) continue;
    plan.push({ glied: a, box: kasten.clone().expandByScalar(0.03), mitte: kasten.getCenter(new THREE.Vector3()) });
  }
  M.forEach((m, n) => { for (let p = 0; p < plan.length; p++) if (plan[p].box.containsPoint(m)) { wem[n] = p; break; } });
  const glieder = plan.length, uebrig = M.map((_, n) => n).filter((n) => wem[n] < 0), zahl = Math.max(2, Math.min(7, Math.round(uebrig.length / 105)));
  // Keime möglichst weit auseinander, mit etwas Zufall
  const keime = uebrig.length ? [M[uebrig[(wurf() * uebrig.length) | 0]].clone()] : [], abstand = new Float32Array(M.length).fill(1e9);
  while (keime.length && keime.length < zahl) {
    const letzter = keime.at(-1);
    let best = -1, weit = -1;
    for (const n of uebrig) { abstand[n] = Math.min(abstand[n], M[n].distanceTo(letzter)); const d = abstand[n] * (0.7 + 0.5 * wurf()); if (d > weit) { weit = d; best = n; } }
    keime.push(M[best].clone());
  }
  for (const m of keime) plan.push({ glied: null, mitte: m });
  yield;
  // Verzerrte Entfernung: Die Bruchkanten laufen krumm.
  const s1 = wurf() * 9, stueckVon = (x, y, z) => {
    const a = x + 0.07 * Math.sin(y * 11 + s1) + 0.035 * Math.sin(z * 27 + y * 13), b = y + 0.08 * Math.sin(x * 9 + z * 12 + s1) + 0.03 * Math.sin(x * 31), c = z + 0.07 * Math.sin(y * 10 - s1) + 0.035 * Math.sin(x * 24 + y * 17);
    let best = 0, nah = 1e9;
    for (let k = 0; k < keime.length; k++) { const q = keime[k], d = (a - q.x) ** 2 + (b - q.y) ** 2 + (c - q.z) ** 2; if (d < nah) { nah = d; best = k; } }
    return glieder + best;
  };
  uebrig.forEach((n) => { wem[n] = stueckVon(M[n].x, M[n].y, M[n].z); });
  const stuecke = [];
  for (const p of plan) {
    const nr = nummer();
    if (!nr) return null;                                                      // kein Platz mehr, dann fällt es im Ganzen
    stuecke.push({ e, nr, nummern: [nr], name: e.name, glied: p.glied, zellen: [], box: new THREE.Box3(), nachbarn: new Set(), phase: 0, k: null, folgt: null, art2: 'faellt', schnitt: 0, a: 0, b: 0, seite: [1, 0], brand: 0, senke: 0, t: 0, geprallt: false, verlegt: false, heim: null, M: new THREE.Matrix4(), frist: 0, stamm: false });
  }
  const zelleZu = new Map();
  M.forEach((m, n) => { const s = Math.max(0, wem[n]); stuecke[s].zellen.push(e.zellen[n]); zelleZu.set(e.zellen[n], s); });
  for (const [i, s] of zelleZu) for (const n of [1, REIHE, EBENE]) { const t = zelleZu.get(i + n); if (t !== undefined && t !== s) { stuecke[s].nachbarn.add(t); stuecke[t].nachbarn.add(s); } }
  yield;

  // ---------- Dreiecke teilen und einsortieren ----------
  const koerbe = new Map(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let arbeit = 0;
  for (const { n, lage, nr } of e.netze) {
    if (Array.isArray(n.material)) continue;
    const g = n.geometry, a = Object.entries(g.attributes).filter(([k]) => k !== 'teil'), wie = aussehen(n), spiegelt = lage.determinant() < 0;
    if (a.some(([, x]) => x.isInterleavedBufferAttribute)) continue;
    const form = a.map(([k, x]) => k + x.itemSize).sort().join(), wort = `${(wie?.material ?? n.material).uuid}|${n.castShadow}|${n.receiveShadow}|${form}`;
    if (!koerbe.has(wort)) koerbe.set(wort, { n, wie, a: a.map(([k, x]) => [k, x.itemSize]).sort((p, q) => (p[0] < q[0] ? -1 : 1)), teile: new Map() });
    const korb = koerbe.get(wort), breite = korb.a.reduce((s, [, x]) => s + x, 0), oP = korb.a.reduce(([s, f], [k, x]) => (k === 'position' ? [s, s] : [s + x, f]), [0, 0])[1];
    const farbe = wie?.farbe ?? null, ecken = [], zahl = g.attributes.position.count, glied = plan.findIndex((p) => p.glied?.nr === nr);
    nm.getNormalMatrix(lage);
    for (let i = 0; i < zahl; i++) {
      const w = [];
      for (const [k, x] of korb.a) {
        const q = g.attributes[k];
        if (k === 'position' || k === 'normal') { v.fromBufferAttribute(q, i); if (k === 'position') v.applyMatrix4(lage); else v.applyMatrix3(nm).normalize(); w.push(v.x, v.y, v.z); } else for (let c = 0; c < x; c++) w.push(q.getComponent(i, c));
      }
      ecken.push(w);
    }
    const nimm = (A, B, C) => {
      const s = glied >= 0 ? glied : keime.length ? stueckVon((A[oP] + B[oP] + C[oP]) / 3, (A[oP + 1] + B[oP + 1] + C[oP + 1]) / 3, (A[oP + 2] + B[oP + 2] + C[oP + 2]) / 3) : 0;
      const schluessel = farbe ? `${s}|${farbe.getHexString()}` : `${s}`;
      let t = korb.teile.get(schluessel);
      if (!t) korb.teile.set(schluessel, t = { s, farbe, werte: [], index: [], platz: new Map() });
      for (const E of spiegelt ? [A, C, B] : [A, B, C]) {
        let p = t.platz.get(E);
        if (p === undefined) { t.platz.set(E, p = t.platz.size); for (let c = 0; c < breite; c++) t.werte.push(E[c]); stuecke[s].box.expandByPoint(v.set(E[oP], E[oP + 1], E[oP + 2])); }
        t.index.push(p);
      }
    };
    const lang = (A, B) => (A[oP] - B[oP]) ** 2 + (A[oP + 1] - B[oP + 1]) ** 2 + (A[oP + 2] - B[oP + 2]) ** 2, mitte = (A, B) => A.map((x, c) => (x + B[c]) / 2);
    const teile = (A, B, C, tiefe) => {
      arbeit++;
      const x = lang(A, B), y = lang(B, C), z = lang(C, A), m = Math.max(x, y, z);
      if (glied >= 0 || m < KANTE * KANTE || tiefe > 11) nimm(A, B, C);
      else if (m === x) { const D = mitte(A, B); teile(A, D, C, tiefe + 1); teile(D, B, C, tiefe + 1); }
      else if (m === y) { const D = mitte(B, C); teile(A, B, D, tiefe + 1); teile(A, D, C, tiefe + 1); }
      else { const D = mitte(C, A); teile(A, B, D, tiefe + 1); teile(D, B, C, tiefe + 1); }
    };
    const idx = g.index, m = idx ? idx.count : zahl;
    arbeit += zahl / 4;
    for (let t = 0; t < m; t += 3) {
      if (idx) teile(ecken[idx.getX(t)], ecken[idx.getX(t + 1)], ecken[idx.getX(t + 2)], 0); else teile(ecken[t], ecken[t + 1], ecken[t + 2], 0);
      if (arbeit > 500) { arbeit = 0; yield; }
    }
  }

  // ---------- Netze ----------
  const gruppe = new THREE.Group(), netze = [];
  for (const korb of koerbe.values()) {
    const formen = [];
    let E = 0, I = 0;
    for (const t of korb.teile.values()) {
      const zahl = t.platz.size, breite = t.werte.length / zahl, g = new THREE.BufferGeometry();
      let o = 0;
      for (const [k, x] of korb.a) {
        const d = new Float32Array(zahl * x);
        for (let i = 0; i < zahl; i++) for (let c = 0; c < x; c++) d[i * x + c] = t.werte[i * breite + o + c];
        g.setAttribute(k, new THREE.BufferAttribute(d, x)); o += x;
      }
      g.setAttribute('teil', new THREE.BufferAttribute(new Uint16Array(zahl).fill(stuecke[t.s].nr), 1));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(t.index), 1));
      formen.push([t, g]); E += zahl; I += t.index.length;
      t.werte = t.platz = null;
      yield;
    }
    if (korb.wie) {
      const b = new THREE.BatchedMesh(formen.length, E, I, korb.wie.material);
      b.sortObjects = b.perObjectFrustumCulled = false; b.frustumCulled = false; b.matrixAutoUpdate = false;
      b.castShadow = korb.n.castShadow; b.receiveShadow = korb.n.receiveShadow; b.renderOrder = korb.n.renderOrder;
      for (const [t, g] of formen) { const id = b.addInstance(b.addGeometry(g)); b.setColorAt(id, t.farbe); netze.push({ s: t.s, b, id }); }
      gruppe.add(b);
      yield;
    } else {
      for (const [t, g] of formen) { const m = new THREE.Mesh(g, korb.n.material); m.matrixAutoUpdate = false; m.frustumCulled = false; m.castShadow = korb.n.castShadow; m.receiveShadow = korb.n.receiveShadow; m.renderOrder = korb.n.renderOrder; gruppe.add(m); netze.push({ s: t.s, m }); }
    }
  }
  for (const s of stuecke) {
    if (s.box.isEmpty()) for (const i of s.zellen) s.box.expandByPoint(v.set(X0 + (i % NX + 0.5) * Z, H0 + ((i / REIHE | 0) % NH + 0.5) * Z, -(Y0 + ((i / EBENE | 0) + 0.5) * Z)));
    const { min, max } = s.box;
    s.leer = s.box.isEmpty();
    s.zellen = Int32Array.from(s.zellen);
    s.fuss = new THREE.Vector3((min.x + max.x) / 2, min.y, (min.z + max.z) / 2); s.unten = min.y; s.hoch = max.y - min.y; s.hx = (max.x - min.x) / 2; s.hz = (max.z - min.z) / 2;
    s.stamm = !s.leer && !s.glied && (s.unten < e.box.min.y + 0.1);
    s.schwelle = (s.glied ? 0.2 : 0.3) + 0.12 * wurf();                       // Türen fallen früher ab
    s.rest = 0.3 + 0.16 * wurf();
    s.netze = netze.filter((x) => stuecke[x.s] === s);
  }
  gruppe.visible = false; gruppe.name = 'Bruch';
  return {
    gruppe, stuecke, gezeigt: false,
    lege(s, M2) { for (const x of s.netze) if (x.b) x.b.setMatrixAt(x.id, M2); else { x.m.matrix.copy(M2); x.m.matrixWorldNeedsUpdate = true; } },
    zeige(s, an) { for (const x of s.netze) if (x.b) x.b.setVisibleAt(x.id, an); else x.m.visible = an; },
    weg() { gruppe.removeFromParent(); for (const m of gruppe.children) { if (m.isBatchedMesh) m.dispose(); else m.geometry.dispose(); } },
  };
}
