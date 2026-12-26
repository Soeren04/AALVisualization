// Teilt die Wohnung in brennbare Teile und merkt sich ihre Ruhelage. Entwurf und Webseite benutzen dasselbe.
//   const teile = neueTeile({ szene, netze, daten, haengt, … });   nach dem Bildstil, vor dem Bündeln
//   teile.vorBild(moebel);                                       vor jedem Bild, wenn alles an seinem Platz steht
import * as THREE from 'three';

const ART = /^(WAND|TUER|FENSTER|MOEBEL|DETAIL|GERAET|DECKE|STURZ)_/, BRENNBAR = new Set(['MOEBEL', 'DETAIL', 'GERAET', 'TUER', 'FENSTER']);
const METALLEN = /Heizkoerper|Backofen|Kochfeld|Kuehlschrank|Waschmaschine|_Wanne/, WEICHES = /Stoff|Wolle|Papier|Karton|Frottee/;
const TUERBLATT = /^TUER_(.+)_Blatt$/, TEXEL = 5;
export const STUECKE = 700;                                                   // so viele Bruchstücke haben gleichzeitig Platz

// Je Nummer fünf Bildpunkte: drei Zeilen Weltlage → Ruhelage, dann Schwund und Schnitthöhen, dann die Seite, die zuerst nachgibt, und die Art.
function neuesLagebild(zahl) {
  const werte = new Float32Array(TEXEL * zahl * 4), arten = new Float32Array(zahl), bild = new THREE.DataTexture(werte, TEXEL, zahl, THREE.RGBAFormat, THREE.FloatType);
  function ruhend(n) { const o = n * TEXEL * 4; werte.fill(0, o, o + TEXEL * 4); werte[o] = werte[o + 5] = werte[o + 10] = 1; werte[o + 13] = werte[o + 14] = -9; werte[o + 19] = arten[n]; }
  for (let n = 0; n < zahl; n++) ruhend(n);
  bild.needsUpdate = true;
  // 1: brennt nicht und verrußt nur, 2: Wand oder Decke, 3: Bruchstück. Mit 0.4 dazu verkohlt es nur und bekommt keine Löcher.
  const setzeArt = (n, a) => { arten[n] = a; werte[n * TEXEL * 4 + 19] = a; bild.needsUpdate = true; };
  return { bild, werte, ruhend, setzeArt, zahl };
}

// haengt(o, mitte): Hängt das Teil an einer Wand? beweglich(o): Türen, Klappen, Schubladen. heben(o): Dinge, die man herausnimmt
export function neueTeile({ szene, netze, haengt, beweglich = (o) => o.userData.winkel_offen !== undefined || !!o.userData.zug, heben = () => false }) {
  szene.updateMatrixWorld(true);
  // Einheiten sind die obersten benannten Teile: ein Sofa, ein Buch, eine Zarge, ein Türblatt.
  const einheiten = [], vonObjekt = new Map();
  (function suche(o) {
    const art = ART.exec(o.name)?.[1];
    if (art && (o.visible || o.userData.hinter)) {
      const e = { o, art, name: o.name, netze: [], nummern: [], weiche: new Set(), starr: [], verdeckt: [], glieder: [], phase: 0, box: new THREE.Box3(), lage: o.matrixWorld.clone(), innere: o.matrix.clone() };
      einheiten.push(e); vonObjekt.set(o, e);
      if (art === 'TUER') o.traverse((k) => { if (k !== o && TUERBLATT.test(k.name)) suche(k); });
      return;
    }
    o.children.forEach(suche);
  })(szene);
  einheiten.sort((a, b) => a.name.localeCompare(b.name));

  // Beweglich ist auch, was zu einer Einheit gehört: Schranktüren, Schubladen, Dinge, die man herausnimmt. Ihre Kohle wandert mit.
  const anker = [], nummer = new Map(), nimm = (o, e) => { const a = { o, e, nr: anker.length + 1, lage: e.o === o ? e.lage : o.matrixWorld.clone(), war: new Float64Array(16).fill(NaN) }; anker.push(a); nummer.set(o, a); e.nummern.push(a.nr); return a; };
  for (const e of einheiten) e.nr = nimm(e.o, e).nr;
  for (const e of einheiten) {
    if (!heben(e.o)) e.starr.push(e.o);
    (function geh(o) {
      if (o !== e.o) {
        if (vonObjekt.has(o)) return;
        if (beweglich(o) || heben(o)) { const a = nimm(o, e); if (!heben(o)) { e.starr.push(o); e.glieder.push(a); } }
      }
      if (o.userData.hinter) e.verdeckt.push(o);
      // Handtücher und Papier an Heizkörper und Backofen brennen, auch wenn das Metall nur verrußt.
      if (o.isMesh && o !== e.o && METALLEN.test(e.name) && (/tuch/i.test(o.name) || WEICHES.test([o.material].flat()[0].name ?? '')) && !nummer.has(o)) e.weiche.add(nimm(o, e).nr);
      if (o.isMesh) e.netze.push({ n: o, lage: o.matrixWorld.clone(), nr: 0 });
      o.children.forEach(geh);
    })(e.o);
    const k = new THREE.Box3();
    for (const z of e.netze) {
      const { n, lage } = z;
      for (let o = n; o; o = o.parent) if (nummer.has(o)) { z.nr = nummer.get(o).nr; break; }
      if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
      e.box.union(k.copy(n.geometry.boundingBox).applyMatrix4(lage));
    }
    e.brennbar = BRENNBAR.has(e.art) && !e.o.userData.ausblick && !/Ausblick/.test(e.name) && !e.box.isEmpty();
    e.wand = ['MOEBEL', 'DETAIL', 'GERAET'].includes(e.art) && haengt(e.o, e.box.getCenter(new THREE.Vector3()));
    const blatt = TUERBLATT.exec(e.name)?.[1];
    if (blatt) { e.tuer = blatt; e.haeltAn = vonObjekt.get(e.o.parent) ?? null; }
  }

  // Nummer an jede Ecke, damit der Shader die Ruhelage findet. Die übrigen Daten teilen sich die Netze weiter.
  const formen = new Map(), felder = new Map();
  for (const n of netze) {
    let nr = 0;
    for (let o = n; o; o = o.parent) if (nummer.has(o)) { nr = nummer.get(o).nr; break; }
    const g = n.geometry, wort = `${g.id}|${nr}`, zahl = g.attributes.position.count, w2 = `${zahl}|${nr}`;
    if (!formen.has(wort)) {
      const neu = new THREE.BufferGeometry();
      if (!felder.has(w2)) felder.set(w2, new THREE.BufferAttribute(new Uint16Array(zahl).fill(nr), 1));
      for (const k of ['name', 'index', 'userData', 'groups', 'drawRange', 'morphAttributes', 'morphTargetsRelative', 'boundingBox', 'boundingSphere']) neu[k] = g[k];
      for (const [name, a] of Object.entries(g.attributes)) neu.setAttribute(name, a);
      neu.setAttribute('teil', felder.get(w2));
      formen.set(wort, neu);
    }
    n.geometry = formen.get(wort);
  }

  const lagebild = neuesLagebild(anker.length + 1 + STUECKE), _m = new THREE.Matrix4();
  for (const e of einheiten) if (/^(WAND|DECKE|STURZ)$/.test(e.art)) for (const nr of e.nummern) lagebild.setzeArt(nr, 2);
  return {
    einheiten, vonObjekt, anker, lagebild,
    // Nach dem Zurücksetzen stimmen die Zeilen des Lagebilds nicht mehr mit dem überein, was zuletzt gemerkt wurde.
    vergiss() { for (const a of anker) a.war.fill(NaN); },
    vorBild(moebel) {
      let neu = false;
      const { werte } = lagebild;
      for (const a of anker) {
        const m = a.o.matrixWorld.elements, { war } = a;
        let gleich = true;
        for (let i = 0; i < 16; i++) if (war[i] !== m[i]) { gleich = false; war[i] = m[i]; }
        if (gleich) continue;
        neu = true;
        const r = _m.copy(a.o.matrixWorld).invert().premultiply(a.lage).elements, o = a.nr * TEXEL * 4;
        for (let z = 0; z < 3; z++) for (let s = 0; s < 4; s++) werte[o + z * 4 + s] = r[s * 4 + z];
        if (a.e.o === a.o) moebel.verschoben(a.e);
      }
      if (neu) lagebild.bild.needsUpdate = true;
    },
  };
}
