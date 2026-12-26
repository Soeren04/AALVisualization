// Was Margarete über die Türen wissen muss: wo die Öffnung ist, auf welcher Seite die Angel sitzt, wo die Klinke gerade ist.
import * as THREE from 'three';
import { lage } from '../bewegungsart.js?v=b622c64f30';

const WEIT = 100; // Grad: So weit öffnet sie eine Tür, dafür sind ihre Bewegungen gemacht.

// daten: Grundriss, bewegung: bewegliche Teile. Koordinaten der Szene, die Seite einer Tür ist 1 oder -1 entlang ihrer Normalen.
export function neueTueren(daten, bewegung) {
  const V = THREE.Vector3, HOCH = new V(0, 1, 0), liste = [], griffe = new Map();
  for (const [name, x0, y0, x1, y1] of daten.tueren) {
    const t = bewegung.teile.get(`TUER_${name.replace('T_', '')}_Blatt`);
    if (!t?.klinken.length) continue;
    t.o.updateWorldMatrix(true, true);
    const quer = x1 - x0 > y1 - y0, angel = t.o.getWorldPosition(new V()), x = (x0 + x1) / 2, z = -(y0 + y1) / 2, nx = quer ? 0 : 1, nz = quer ? 1 : 0;
    const zu = -(t.winkel * Math.PI / 180) * t.lauf.x;
    // Mitte jedes Drückers bei geschlossener Tür
    const klinken = t.klinken.map(([g]) => {
      const netz = g.children[0]; netz.geometry.computeBoundingBox();
      const mitte = netz.geometry.boundingBox.getCenter(new V()), ort = netz.localToWorld(mitte.clone()).sub(angel).applyAxisAngle(HOCH, zu).add(angel);
      return { netz, mitte, ort, seite: Math.sign((ort.x - x) * nx + (ort.z - z) * nz) || 1 };
    });
    const weg = klinken[0].ort.clone().sub(angel).applyAxisAngle(HOCH, t.winkel * Math.PI / 360);
    liste.push({ name: t.name, x, z, nx, nz, breite: quer ? x1 - x0 : y1 - y0, angel, auf: Math.sign(weg.x * nx + weg.z * nz) || 1 });
    const halb = Math.min(1, WEIT / Math.abs(t.winkel));
    let a = 0, b = 1; // Sollwert, bei dem das Blatt dort steht
    for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (lage(m) < halb) a = m; else b = m; }
    griffe.set(t.name, { t, klinken, angel, halb, soll: halb === 1 ? 1 : b });
  }
  const bei = (name, seite) => { const { klinken } = griffe.get(name); return klinken.find((k) => k.seite === seite) ?? klinken[0]; };
  return {
    liste,
    offen: (n) => { const g = griffe.get(n); return Math.min(1, g.t.lauf.x / g.halb); }, // 1: weit genug zum Hindurchgehen
    vonIhr: (n) => { const g = griffe.get(n); return !g.t.lauf.laeuft && Math.abs(g.t.lauf.x - g.halb) < 0.01; }, // steht so, wie sie sie aufmacht
    soll: (n) => griffe.get(n).t.soll,
    dauer: (n, zu = false) => { const g = griffe.get(n); return g.t.dauern[zu ? 'zu' : 'auf'] * Math.sqrt(g.halb); },
    oeffne: (n) => bewegung.stelle(n, griffe.get(n).soll),
    schliesse: (n) => bewegung.stelle(n, 0),
    // Um wie viel die Klinke gerade neben der Stelle ist, an der sie bei grad Grad offen wäre
    daneben(n, seite, grad, ziel) { const { t, angel } = griffe.get(n), k = bei(n, seite); k.netz.updateWorldMatrix(true, false); return k.netz.localToWorld(ziel.copy(k.mitte)).sub(k.ort.clone().sub(angel).applyAxisAngle(HOCH, Math.sign(t.winkel) * grad * Math.PI / 180).add(angel)); },
    klinke: (n, seite) => bei(n, seite).ort, // bei geschlossener Tür
    klinkeJetzt(n, seite, ziel) { const k = bei(n, seite); k.netz.updateWorldMatrix(true, false); return k.netz.localToWorld(ziel.copy(k.mitte)); }, // sie bewegt sich mit dem Blatt
  };
}
