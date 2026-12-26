// Zeichnet die Wohnung mit wenigen Aufrufen: Alle Teile mit gleicher Oberfläche stecken in einem gemeinsamen Netz,
// ihre Farbe bekommt jedes Teil einzeln mit. Der Baum des Modells bleibt, wie er ist, und gibt weiter vor, was wo
// steht und was zu sehen ist. Angeklickt werden die echten Teile, gezeichnet wird das Bündel.
import * as THREE from 'three';

const EINZELN = 1, IM_BUENDEL = 2, IN_HAND = 4; // Masken der Ebenen 0, 1 und 2
const WEISS = new THREE.Color(1, 1, 1);

// Alles, was das Aussehen bestimmt, außer der Farbe.
export function fingerabdruck(m) {
  const t = [m.type, !!m.userData.boden]; // der Fußboden spiegelt
  for (const [k, v] of Object.entries(m)) {
    if (['uuid', 'name', 'color', 'userData', 'version', '_listeners'].includes(k)) continue;
    t.push(`${k}=${v === null || typeof v !== 'object' ? v : v.isTexture ? v.uuid : v.isColor ? v.getHexString() + v.r : v.toArray ? v.toArray() : JSON.stringify(v)}`);
  }
  return t.join();
}

// Teilstücke geteilter Netze schleppen alle Punkte ihrer Nachbarn mit, die bleiben hier weg.
function verdichte(g) {
  const alt = g.index.array;
  if (alt.length >= g.attributes.position.count) return g;
  const platz = new Map(), index = new Uint32Array(alt.length), neu = new THREE.BufferGeometry();
  for (let i = 0; i < alt.length; i++) {
    let n = platz.get(alt[i]);
    if (n === undefined) platz.set(alt[i], n = platz.size);
    index[i] = n;
  }
  for (const [name, a] of Object.entries(g.attributes)) {
    const ziel = new a.array.constructor(platz.size * a.itemSize);
    for (const [von, nach] of platz) for (let k = 0; k < a.itemSize; k++) ziel[nach * a.itemSize + k] = a.array[von * a.itemSize + k];
    neu.setAttribute(name, new THREE.BufferAttribute(ziel, a.itemSize, a.normalized));
  }
  return neu.setIndex(new THREE.BufferAttribute(index, 1));
}

// eigene: Materialien, die sich im Lauf ändern (Geräte, Leuchtmittel)
export function neueBuendel({ szene, netze, eigene }) {
  const gruppe = new THREE.Group(), vonNetz = new Map();
  let koerbe = [];
  szene.add(gruppe);

  function baue() {
    entferne();
    szene.updateMatrixWorld(true);
    const gruppen = new Map(), abdruecke = new Map();
    for (const m of netze) {
      const x = m.material, g = m.geometry;
      if (Array.isArray(x) || x.transparent || x.transmission > 0 || !g.index || m.isSkinnedMesh || m.matrixWorld.determinant() <= 0) continue;
      if (Object.keys(g.morphAttributes).length || Object.values(g.attributes).some((a) => a.isInterleavedBufferAttribute)) continue;
      const eigen = eigene.has(x);
      if (!abdruecke.has(x)) abdruecke.set(x, eigen || !x.color ? x.uuid : fingerabdruck(x));
      const form = Object.keys(g.attributes).sort().map((n) => n + g.attributes[n].itemSize + g.attributes[n].normalized).join();
      const wort = [abdruecke.get(x), m.castShadow, m.receiveShadow, m.renderOrder, form].join('|');
      if (!gruppen.has(wort)) gruppen.set(wort, { liste: [], eigen: eigen || !x.color });
      gruppen.get(wort).liste.push(m);
    }
    for (const { liste, eigen } of gruppen.values()) {
      const vorbild = liste[0], formen = new Map();
      let ecken = 0, stellen = 0;
      for (const m of liste) {
        if (formen.has(m.geometry)) continue;
        const g = verdichte(m.geometry);
        formen.set(m.geometry, { g, id: -1 });
        ecken += g.attributes.position.count; stellen += g.index.count;
      }
      let stoff = vorbild.material;
      if (!eigen) {
        stoff = vorbild.material.clone();
        stoff.color.copy(WEISS);
        if (stoff.metalness === 0) stoff.metalnessMap = null;
      }
      const netz = new THREE.BatchedMesh(liste.length, ecken, stellen, stoff);
      netz.castShadow = vorbild.castShadow; netz.receiveShadow = vorbild.receiveShadow; netz.renderOrder = vorbild.renderOrder;
      netz.matrixAutoUpdate = false;
      netz.sortObjects = netz.perObjectFrustumCulled = false; // beides lädt je Bild neue Listen hoch und kostet mehr, als es spart
      const korb = { netz, eigen, liste: [], hand: 0, neu: true };
      for (const m of liste) {
        const f = formen.get(m.geometry);
        if (f.id < 0) f.id = netz.addGeometry(f.g);
        const e = { m, korb, id: netz.addInstance(f.id), material: m.material, farbe: eigen ? WEISS : m.material.color.clone(), zeigen: true, hand: false, lage: new Float32Array(16).fill(NaN) };
        netz.setColorAt(e.id, e.farbe);
        m.layers.mask = IM_BUENDEL;
        korb.liste.push(e);
        vonNetz.set(m, e);
      }
      koerbe.push(korb);
      gruppe.add(netz);
    }
  }
  function entferne() {
    for (const k of koerbe) { gruppe.remove(k.netz); k.netz.dispose(); if (!k.eigen) k.netz.material.dispose(); }
    for (const m of vonNetz.keys()) if (m.layers.mask === IM_BUENDEL) m.layers.mask = EINZELN;
    vonNetz.clear();
    koerbe = [];
  }

  const zuSehen = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const _f = new THREE.Color();
  return {
    gruppe, baue, vonNetz,
    get zahl() { return koerbe.length; },
    // Vor jedem Bild: Lage und Sichtbarkeit der Einzelteile übernehmen. Wer gerade ein anderes Material trägt, wird einzeln gezeichnet.
    gleicheAb() {
      szene.updateMatrixWorld();
      for (const k of koerbe) {
        k.hand = 0;
        for (const e of k.liste) {
          const { m } = e, eigenes = m.material === e.material, hand = m.layers.mask === IN_HAND, da = zuSehen(m), zeigen = da && eigenes && !hand;
          if (!hand) m.layers.mask = eigenes ? IM_BUENDEL : EINZELN;
          e.hand = hand && da && eigenes;
          if (e.hand) k.hand++;
          if (zeigen !== e.zeigen) { e.zeigen = zeigen; k.netz.setVisibleAt(e.id, zeigen); }
          if (!zeigen && !e.hand) continue;
          const neu = m.matrixWorld.elements, alt = e.lage;
          for (let i = 0; i < 16; i++) {
            if (Math.abs(alt[i] - neu[i]) < 1e-6) continue;
            alt.set(neu);
            k.netz.setMatrixAt(e.id, m.matrixWorld);
            k.neu = true;
            break;
          }
        }
        if (k.neu) { k.neu = false; k.netz.computeBoundingSphere(); }
      }
    },
    // Zweiter Durchgang: nur, was in der Hand liegt.
    hand(an) {
      for (const k of koerbe) {
        if (!k.hand) continue;
        for (const e of k.liste) k.netz.setVisibleAt(e.id, an ? e.hand : e.zeigen);
        k.netz.layers.mask = an ? IN_HAND : EINZELN;
        k.netz.receiveShadow = !an && k.liste[0].m.receiveShadow;
      }
    },
    // Hebt ein Teil hervor. Ergebnis: false, wenn es nicht im Bündel steckt
    betone(m, an) {
      const e = vonNetz.get(m);
      if (!e) return false;
      _f.copy(e.farbe);
      if (an) _f.setRGB(_f.r * 1.04 + 0.015, _f.g * 1.3 + 0.04, _f.b * 1.32 + 0.05);
      e.korb.netz.setColorAt(e.id, _f);
      return true;
    },
  };
}
