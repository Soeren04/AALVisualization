// Bereitet Möbel aus dem Modell auf: Standflächen für die Kollision und Wandschmuck je Wand.
import * as THREE from 'three';

const ZELLE = 0.05;

function* dreiecke(mesh) {
  const pos = mesh.geometry.attributes.position, idx = mesh.geometry.index;
  const n = idx ? idx.count : pos.count;
  const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < n; i += 3) {
    const e = [0, 1, 2].map((k) => (idx ? idx.getX(i + k) : i + k));
    e.forEach((v, k) => p[k].fromBufferAttribute(pos, v).applyMatrix4(mesh.matrixWorld));
    yield [p, e];
  }
}

// Alles, was zwischen Knöchel und Kopf im Weg steht, als Rechtecke [x0, y0, x1, y1] in 5-cm-Zellen.
export function standflaechen(objekte, unten = 0.1, oben = 1.7) {
  const zellen = new Map(); // Zeile -> Set von Spalten
  for (const o of objekte) o.traverse((m) => {
    if (!m.isMesh) return;
    for (const [[a, b, c]] of dreiecke(m)) {
      if (Math.max(a.y, b.y, c.y) < unten || Math.min(a.y, b.y, c.y) > oben) continue;
      const lang = Math.max(Math.hypot(a.x - b.x, a.z - b.z), Math.hypot(b.x - c.x, b.z - c.z), Math.hypot(c.x - a.x, c.z - a.z));
      const n = Math.max(1, Math.ceil(lang / (ZELLE * 0.8)));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const u = i / n, v = j / n, w = 1 - u - v;
        const h = a.y * u + b.y * v + c.y * w;
        if (h < unten || h > oben) continue;
        const sp = Math.floor((a.x * u + b.x * v + c.x * w) / ZELLE), ze = Math.floor(-(a.z * u + b.z * v + c.z * w) / ZELLE);
        if (!zellen.has(ze)) zellen.set(ze, new Set());
        zellen.get(ze).add(sp);
      }
    }
  });
  const fertig = [];
  let offen = new Map(); // "von,bis" -> Rechteck, das in der nächsten Zeile weiterwachsen kann
  let letzte = null;
  for (const ze of [...zellen.keys()].sort((a, b) => a - b)) {
    const spalten = [...zellen.get(ze)].sort((a, b) => a - b), neu = new Map();
    for (let i = 0; i < spalten.length;) {
      let j = i;
      while (spalten[j + 1] === spalten[j] + 1) j++;
      const k = `${spalten[i]},${spalten[j]}`;
      const r = (letzte === ze - 1 && offen.get(k)) || [spalten[i] * ZELLE, ze * ZELLE, (spalten[j] + 1) * ZELLE, 0];
      if (!r[3]) fertig.push(r);
      r[3] = (ze + 1) * ZELLE;
      neu.set(k, r);
      i = j + 1;
    }
    offen = neu;
    letzte = ze;
  }
  return fertig;
}

// Teilt ein Objekt in zusammenhängende Stücke und sortiert sie danach, an welcher Wand sie hängen.
// Ergebnis: Gruppen mit Weltkoordinaten, je Raum und Seite eine.
export function nachWand(objekt, raumVon, raeume) {
  const gruppen = new Map();
  objekt.traverse((m) => {
    if (!m.isMesh) return;
    const liste = [], eltern = new Map();
    const wurzel = (k) => { let r = k; while (eltern.get(r) !== r) r = eltern.get(r); while (eltern.get(k) !== r) { const n = eltern.get(k); eltern.set(k, r); k = n; } return r; };
    for (const [p, e] of dreiecke(m)) {
      const k = p.map((v) => `${Math.round(v.x * 2000)},${Math.round(v.y * 2000)},${Math.round(v.z * 2000)}`);
      for (const s of k) if (!eltern.has(s)) eltern.set(s, s);
      eltern.set(wurzel(k[0]), wurzel(k[1]));
      eltern.set(wurzel(k[1]), wurzel(k[2]));
      liste.push([e, k[0], new THREE.Box3().setFromPoints(p)]);
    }
    const stuecke = new Map();
    for (const [e, k, box] of liste) {
      const w = wurzel(k);
      if (!stuecke.has(w)) stuecke.set(w, { ecken: [], box: new THREE.Box3() });
      const s = stuecke.get(w);
      s.ecken.push(...e);
      s.box.union(box);
    }
    const je = new Map();
    for (const { ecken, box } of stuecke.values()) {
      const x = (box.min.x + box.max.x) / 2, y = -(box.min.z + box.max.z) / 2;
      const raum = raumVon(x, y) ?? objekt.userData.raum;
      if (!raeume[raum]) continue;
      const [x0, y0, x1, y1] = raeume[raum];
      const seite = [[box.min.x - x0, 'l'], [x1 - box.max.x, 'r'], [-box.max.z - y0, 'v'], [y1 + box.min.z, 'h']].sort((a, b) => a[0] - b[0])[0][1];
      const id = `${raum}-${seite}`;
      if (!je.has(id)) je.set(id, []);
      for (const v of ecken) je.get(id).push(v);
    }
    for (const [id, ecken] of je) {
      const g = new THREE.BufferGeometry();
      for (const [n, a] of Object.entries(m.geometry.attributes)) g.setAttribute(n, a);
      g.setIndex(ecken);
      const teil = new THREE.Mesh(g, m.material);
      m.matrixWorld.decompose(teil.position, teil.quaternion, teil.scale);
      Object.assign(teil, { castShadow: m.castShadow, receiveShadow: m.receiveShadow });
      if (!gruppen.has(id)) gruppen.set(id, new THREE.Group());
      gruppen.get(id).add(teil);
    }
  });
  return [...gruppen.values()];
}
