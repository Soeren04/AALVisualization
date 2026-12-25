// Bewegliche Teile des Modells: Türen, Klappen, Schubladen, Schalter.
// Achse, Winkel und Zug stehen in userData und meinen die Achsen des Modells: z zeigt nach oben, y nach hinten.
import * as THREE from 'three';

const TEIL = /^(MOEBEL|DETAIL|GERAET|TUER|FENSTER)_/;
const ACHSEN = { x: [1, 0, 0], y: [0, 0, -1], z: [0, 1, 0] };

export function neueBewegung(wurzel) {
  const teile = new Map(), vonObjekt = new Map();
  wurzel.updateMatrixWorld(true);
  wurzel.traverse((o) => {
    const u = o.userData, dreht = u.winkel_zu !== undefined && u.winkel_offen !== undefined;
    if (u.schwingt || (!dreht && !Array.isArray(u.zug))) return;
    const start = u.zustand === 'offen' ? 1 : 0, tuer = /^TUER_(.+)_Blatt/.exec(o.name)?.[1] ?? null;
    let stelle, dauer;
    if (dreht) {
      const achse = new THREE.Vector3(...(ACHSEN[u.achse] ?? ACHSEN.z));
      const winkel = (a) => ((u.winkel_zu + (u.winkel_offen - u.winkel_zu) * a) * Math.PI) / 180;
      const basis = new THREE.Quaternion().setFromAxisAngle(achse, -winkel(start)).multiply(o.quaternion);
      stelle = (a) => o.quaternion.setFromAxisAngle(achse, winkel(a)).multiply(basis);
      dauer = tuer ? 1.35 : Math.abs(u.winkel_offen - u.winkel_zu) < 20 ? 0.12 : 0.95;
    } else {
      const zug = new THREE.Vector3(u.zug[0], u.zug[2], -u.zug[1]), basis = o.position.clone().addScaledVector(zug, -start);
      stelle = (a) => o.position.copy(basis).addScaledVector(zug, a);
      dauer = zug.length() < 0.05 ? 0.2 : 0.85;
    }
    let oberst = o;
    while (oberst.parent && TEIL.test(oberst.parent.name)) oberst = oberst.parent;
    const t = { name: o.name, o, start, ist: start, soll: start, stelle, dreht, tuer, dauer, oberst, davor: [] };
    teile.set(o.name, t);
    vonObjekt.set(o, t);
  });

  // Was hinter einer Klappe steckt (Rost, Innenschublade), fährt vor dem Schließen zurück. Kleine Fächer wie am Dosierer stören nicht.
  const kaesten = new Map(), kasten = (t) => kaesten.get(t) ?? kaesten.set(t, new THREE.Box3().setFromObject(t.o)).get(t);
  for (const p of teile.values()) {
    if (!p.dreht || p.tuer || p.start) continue;
    for (const q of teile.values()) {
      if (q === p || q.oberst !== p.oberst || q.start || q.dauer < 0.5) continue;
      let kind = false;
      for (let o = q.o.parent; o; o = o.parent) if (o === p.o) kind = true;
      if (kind || kasten(q).getSize(new THREE.Vector3()).length() < 0.12) continue;
      const a = kasten(p), mitte = kasten(q).getCenter(new THREE.Vector3()), g = a.getSize(new THREE.Vector3());
      const duenn = g.x < g.z ? 'x' : 'z', breit = duenn === 'x' ? 'z' : 'x';
      if (mitte.y > a.min.y && mitte.y < a.max.y && mitte[breit] > a.min[breit] && mitte[breit] < a.max[breit]
        && Math.max(a.min[duenn] - mitte[duenn], mitte[duenn] - a.max[duenn]) < 0.7) p.davor.push(q);
    }
  }

  // Was in Schränken und Schubladen liegt, wird nur gezeichnet, solange sie offen sind oder sich bewegen.
  // hinter nennt die Tür, bei zwei Flügeln beide, durch Komma getrennt.
  const faecher = new Map();
  wurzel.traverse((o) => {
    const { hinter } = o.userData;
    if (!hinter) return;
    if (!faecher.has(hinter)) faecher.set(hinter, { tueren: hinter.split(',').map((n) => teile.get(n.trim())).filter(Boolean), inhalt: [], offen: null });
    faecher.get(hinter).inhalt.push(o);
  });
  function zeigeInhalt() {
    let neu = false;
    for (const f of faecher.values()) {
      if (!f.tueren.length) continue;
      const offen = f.tueren.some((t) => t.ist > 0 || t.soll > 0);
      if (f.offen === offen) continue;
      f.offen = offen; neu = true;
      for (const o of f.inhalt) {
        o.visible = offen || melde.gehalten(o);
        if (!offen && o.visible) f.offen = null; // liegt noch in der Hand, später noch einmal nachsehen
      }
    }
    return neu;
  }

  // Grundlinie eines Türblatts, daraus entstehen die Hindernisse beim Laufen.
  const _m = new THREE.Matrix4(), _b = new THREE.Box3(), _v = new THREE.Vector3();
  function blatt(t) {
    if (t.blatt) return t.blatt;
    const inv = t.o.matrixWorld.clone().invert(), k = new THREE.Box3();
    t.o.traverse((m) => {
      if (!m.isMesh) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      k.union(_b.copy(m.geometry.boundingBox).applyMatrix4(_m.multiplyMatrices(inv, m.matrixWorld)));
    });
    const x = (k.min.x + k.max.x) / 2, z = (k.min.z + k.max.z) / 2, laengs = k.max.x - k.min.x > k.max.z - k.min.z;
    return (t.blatt = laengs ? [[k.min.x, z], [k.max.x, z]] : [[x, k.min.z], [x, k.max.z]]);
  }

  const setze = (t) => t.stelle(t.ist * t.ist * t.ist * (t.ist * (6 * t.ist - 15) + 10));
  // zu: wird gerufen, wenn ein Teil ganz geschlossen ist. gehalten: Liegt das Ding gerade in der Hand?
  const melde = { zu: null, gehalten: () => false };
  zeigeInhalt();
  return {
    teile, vonObjekt, melde,
    // anteil: 0 zu, 1 offen
    stelle(name, anteil, sofort = false) {
      const t = teile.get(name);
      if (!t) return;
      t.soll = anteil;
      if (anteil < t.ist) for (const q of t.davor) q.soll = 0;
      if (sofort) { t.ist = anteil; setze(t); }
    },
    // Ergebnis: 0 nichts bewegt sich, 1 Kleinteile, 2 der Schatten muss neu
    schritt(dt) {
      let was = zeigeInhalt() ? 2 : 0;
      for (const t of teile.values()) {
        if (t.ist === t.soll) continue;
        was = Math.max(was, 1);
        if (t.soll < t.ist && t.davor.some((q) => q.ist > 0.03)) continue;
        const weg = dt / t.dauer;
        t.ist = t.ist < t.soll ? Math.min(t.soll, t.ist + weg) : Math.max(t.soll, t.ist - weg);
        setze(t);
        if (t.tuer || t.ist === t.soll) was = 2;
        if (t.ist === 0) melde.zu?.(t);
      }
      return was;
    },
    zurueck(sofort = false) { for (const t of teile.values()) this.stelle(t.name, t.start, sofort); },
    // Türblätter als kleine Quadrate [x0, y0, x1, y1]. Wer gerade in einem Blatt steht, kommt frei heraus.
    sperren({ x, y }) {
      const liste = [];
      for (const t of teile.values()) {
        if (!t.tuer) continue;
        const [a, b] = blatt(t);
        t.o.updateWorldMatrix(true, false);
        const stuecke = [];
        for (let i = 0; i <= 8; i++) {
          _v.set(a[0] + ((b[0] - a[0]) * i) / 8, 0, a[1] + ((b[1] - a[1]) * i) / 8).applyMatrix4(t.o.matrixWorld);
          stuecke.push([_v.x - 0.05, -_v.z - 0.05, _v.x + 0.05, -_v.z + 0.05]);
        }
        const drin = stuecke.some(([x0, y0, x1, y1]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)) < 0.17);
        if (!drin) liste.push(...stuecke);
      }
      return liste;
    },
  };
}
