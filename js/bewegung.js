// Bewegliche Teile des Modells: Türen, Klappen, Schubladen.
// Achse, Winkel und Zug stehen in userData und meinen die Achsen des Modells: z zeigt nach oben, y nach hinten.
import * as THREE from 'three';

const ACHSEN = { x: [1, 0, 0], y: [0, 0, -1], z: [0, 1, 0] };
const TEMPO = 1.6; // ganze Wege je Sekunde

export function neueBewegung(wurzel) {
  const teile = new Map();
  wurzel.traverse((o) => {
    const u = o.userData, dreht = u.winkel_zu !== undefined && u.winkel_offen !== undefined;
    if (!dreht && !Array.isArray(u.zug)) return;
    const start = u.zustand === 'offen' ? 1 : 0;
    let stelle;
    if (dreht) {
      const achse = new THREE.Vector3(...(ACHSEN[u.achse] ?? ACHSEN.z));
      const winkel = (a) => ((u.winkel_zu + (u.winkel_offen - u.winkel_zu) * a) * Math.PI) / 180;
      const basis = new THREE.Quaternion().setFromAxisAngle(achse, -winkel(start)).multiply(o.quaternion);
      stelle = (a) => o.quaternion.setFromAxisAngle(achse, winkel(a)).multiply(basis);
    } else {
      const zug = new THREE.Vector3(u.zug[0], u.zug[2], -u.zug[1]), basis = o.position.clone().addScaledVector(zug, -start);
      stelle = (a) => o.position.copy(basis).addScaledVector(zug, a);
    }
    teile.set(o.name, { name: o.name, o, start, ist: start, soll: start, stelle });
  });
  const setze = (t) => t.stelle(t.ist * t.ist * (3 - 2 * t.ist));
  return {
    teile,
    // anteil: 0 zu, 1 offen
    stelle(name, anteil, sofort = false) {
      const t = teile.get(name);
      if (!t) return;
      t.soll = anteil;
      if (sofort) { t.ist = anteil; setze(t); }
    },
    schritt(dt) {
      let bewegt = false;
      for (const t of teile.values()) {
        if (t.ist === t.soll) continue;
        t.ist = t.ist < t.soll ? Math.min(t.soll, t.ist + dt * TEMPO) : Math.max(t.soll, t.ist - dt * TEMPO);
        setze(t);
        bewegt = true;
      }
      return bewegt;
    },
    zurueck(sofort = false) { for (const t of teile.values()) this.stelle(t.name, t.start, sofort); },
  };
}
