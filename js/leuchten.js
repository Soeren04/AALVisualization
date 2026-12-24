// Lampen und Schalter. Wenige feste Lichtquellen wandern zu den eingeschalteten Lampen,
// die der Kamera am nächsten sind. So bleibt die Zahl der Lichter für die Grafikkarte immer gleich.
import * as THREE from 'three';

const LAMPE = /Deckenleuchte|Pendelleuchte|Stehlampe|Tischlampe|Nachttischlampe|Leselampe|Schreibtischlampe/;
const GLUEHT = /^MAT_Licht_|Lampenschirm|MAT_Orientierungslicht/;
const kurz = (s) => s.replace(/^Lampe\s+/, '').toLowerCase();

export function neueLeuchten({ szene, kamera, bewegung, welt, raumVon }) {
  const lampen = [], vonObjekt = new Map(), lichter = []; // vonObjekt: Lampe, leuchtendes Teil oder Schalter -> [Lampen]
  const gruppe = new THREE.Group();
  gruppe.visible = false;
  let faktor = 1, neu = true;

  szene.traverse((o) => {
    const u = o.userData;
    const nachName = u.leuchte === undefined && /^(MOEBEL|DETAIL)_/.test(o.name) && LAMPE.test(o.name) && !LAMPE.test(o.parent?.name ?? '');
    if (!u.leuchte && !nachName) return;
    const l = { o, namen: new Set([kurz(o.name)]), an: false, glut: 0, stoffe: [], decke: /Decken|Pendel/.test(o.name) };
    const box = new THREE.Box3(), stuecke = [];
    o.traverse((m) => {
      if (m.userData.leuchtet_bei) { l.namen.add(kurz(m.userData.leuchtet_bei)); stuecke.push(m); }
      if (!m.isMesh) return;
      const alle = [m.material].flat();
      if (!alle.some((x) => GLUEHT.test(x.name) && x.emissive)) return;
      const eigene = alle.map((x) => {
        if (!GLUEHT.test(x.name) || !x.emissive) return x;
        const k = x.clone();
        l.stoffe.push({ m: k, farbe: k.emissive.clone(), kraft: k.emissiveIntensity });
        if (x.name.startsWith('MAT_Licht_')) l.namen.add(kurz(x.name.slice(10)));
        return k;
      });
      m.material = Array.isArray(m.material) ? eigene : eigene[0];
      box.expandByObject(m);
      stuecke.push(m);
    });
    if (!l.stoffe.length) return;
    // Eine Stehlampe ist ganz anklickbar, bei einem Schrank mit Leuchte nur das Leuchtende.
    const g = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    for (const k of LAMPE.test(o.name) || Math.max(g.x, g.z) < 0.6 ? [o] : stuecke) vonObjekt.set(k, [l]);
    l.ort = Array.isArray(u.lampe) ? welt(...u.lampe) : box.getCenter(new THREE.Vector3());
    if (!u.lampe && l.decke) l.ort.y -= 0.12;
    l.raum = u.raum ?? raumVon(l.ort.x, -l.ort.z);
    l.farbe = new THREE.Color(u.licht_farbe ? `#${String(u.licht_farbe).replace('#', '')}` : '#ffd9a4');
    l.kraft = Math.min(1.5, Math.max(0.45, (u.watt ?? (l.decke ? 60 : 30)) / 45));
    lampen.push(l);
  });

  // Schalter: ausdrücklich zugeordnet, sonst die Deckenlampen des Raums.
  const schalter = [];
  szene.traverse((o) => {
    const ziel = o.userData.schaltet;
    let liste = ziel ? lampen.filter((l) => l.namen.has(kurz(ziel))) : [];
    const raum = /^MOEBEL_([A-Za-z]+)_Lichtschalter(_\d+)?$/.exec(o.name)?.[1];
    if (!liste.length && raum) liste = lampen.filter((l) => l.raum === raum && l.decke);
    if (liste.length) { vonObjekt.set(o, liste); schalter.push([o, liste]); }
  });
  const wippen = schalter.flatMap(([o, liste]) => {
    const t = [];
    o.traverse((k) => { const b = bewegung.vonObjekt.get(k); if (b) t.push([b, liste]); });
    return t;
  });

  function schalte(liste, an = !liste.some((l) => l.an)) {
    for (const l of liste) l.an = an;
    for (const [t, von] of wippen) bewegung.stelle(t.name, von.some((l) => l.an) ? 1 : 0);
    neu = true;
  }

  return {
    lampen, vonObjekt, schalte, gruppe,
    aus() { if (lampen.some((l) => l.an)) schalte(lampen, false); },
    // f: Tag schwächer, Nacht voll
    tageszeit(f) { faktor = f; neu = true; },
    baue(anzahl, schatten) {
      for (const p of lichter.splice(0)) { p.shadow.map?.dispose(); gruppe.remove(p); }
      for (let i = 0; i < anzahl; i++) {
        const p = new THREE.PointLight(0xffd9a4, 0, 9, 1.5);
        p.castShadow = schatten;
        p.shadow.mapSize.setScalar(512);
        Object.assign(p.shadow, { bias: -0.004, normalBias: 0.03 });
        p.shadow.camera.near = 0.12;
        lichter.push(p);
        gruppe.add(p);
      }
      neu = true;
    },
    // Ergebnis: 0 ruhig, 1 neu zeichnen, 2 auch der Schatten
    schritt(dt) {
      let was = 0;
      for (const l of lampen) {
        const soll = l.an ? 1 : 0;
        if (l.glut === soll) continue;
        l.glut = l.glut < soll ? Math.min(soll, l.glut + dt * 7) : Math.max(soll, l.glut - dt * 5);
        for (const { m, farbe, kraft } of l.stoffe) { m.emissive.copy(farbe).lerp(l.farbe, l.glut); m.emissiveIntensity = kraft + (1.5 - kraft) * l.glut; }
        neu = true;
        was = 1;
      }
      const an = lampen.filter((l) => l.glut > 0);
      if (!neu && an.length <= lichter.length) return was;
      neu = false;
      gruppe.visible = an.length > 0;
      an.sort((a, b) => a.ort.distanceToSquared(kamera.position) - b.ort.distanceToSquared(kamera.position));
      // Wer schon ein Licht hat, behält es, sonst springen die Schatten.
      const dran = an.slice(0, lichter.length), frei = lichter.filter((p) => !dran.includes(p.userData.lampe));
      for (const l of dran) {
        if (lichter.some((p) => p.userData.lampe === l)) continue;
        const p = frei.shift();
        p.userData.lampe = l;
        p.position.copy(l.ort);
        p.color.copy(l.farbe);
        was = 2;
      }
      for (const p of lichter) {
        const l = p.userData.lampe, k = l && dran.includes(l) ? l.glut * l.kraft * 6 * faktor : 0;
        if (p.intensity !== k) { p.intensity = k; was = Math.max(was, 1); }
        if (!k) p.userData.lampe = null;
      }
      return was;
    },
  };
}
