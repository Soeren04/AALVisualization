// Bewegliche Teile des Modells: Türen, Klappen, Schubladen, Schalter.
// Wie schnell und wie weich, steht für jede Art in bewegungsart.js, hier hängt es am Modell.
// Achse, Winkel und Zug stehen in userData und meinen die Achsen des Modells: z zeigt nach oben, y nach hinten.
import * as THREE from 'three';
import { artVon, dauerVon, neuerLauf, plane, halte, geh, lage, klinkeUnten, folge, ARTEN } from './bewegungsart.js?v=01ffa0b280';

const TEIL = /^(MOEBEL|DETAIL|GERAET|TUER|FENSTER)_/;
const ACHSEN = { x: [1, 0, 0], y: [0, 0, -1], z: [0, 1, 0] };

// Der Drücker steckt im Modell im Beschlag des Türblatts. Hier wird er herausgelöst und bekommt eine eigene Achse.
// Ergebnis: neue Netze. t.klinken: [Drehgruppe, Winkel ganz unten]
function loeseKlinken(t) {
  const neu = [], netze = [];
  t.o.traverse((m) => { if (m.isMesh && m.geometry.index && /Metall|Messing/.test(m.material.name)) netze.push(m); });
  for (const m of netze) {
    const g = m.geometry, p = g.attributes.position, index = g.index, wort = new Map(), chef = [];
    const wurzelVon = (i) => { while (chef[i] !== i) i = chef[i] = chef[chef[i]]; return i; };
    const ecke = Array.from({ length: p.count }, (_, i) => {
      const w = `${Math.round(p.getX(i) * 5000)},${Math.round(p.getY(i) * 5000)},${Math.round(p.getZ(i) * 5000)}`;
      if (!wort.has(w)) { wort.set(w, chef.length); chef.push(chef.length); }
      return wort.get(w);
    });
    for (let i = 0; i < index.count; i += 3) for (const k of [1, 2]) chef[wurzelVon(ecke[index.getX(i + k)])] = wurzelVon(ecke[index.getX(i)]);
    const stuecke = new Map();
    for (let i = 0; i < index.count; i++) {
      const e = index.getX(i), w = wurzelVon(ecke[e]);
      if (!stuecke.has(w)) stuecke.set(w, { ecken: [], k: new THREE.Box3() });
      stuecke.get(w).ecken.push(e);
      stuecke.get(w).k.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, e));
    }
    const rest = [];
    for (const { ecken, k } of stuecke.values()) {
      const g0 = k.getSize(new THREE.Vector3()), steht = g0.y > g0.x;
      if (Math.max(g0.x, g0.y) < 0.09 || g0.z < 0.03 || k.min.y < 0.8 || k.max.y > 1.3) { rest.push(...ecken); continue; }
      // Achse: am Hals des Drückers, liegend am Ende weg von den Bändern, stehend am oberen Ende
      const dick = Math.min(g0.x, g0.y) / 2, achse = new THREE.Vector3(steht ? (k.min.x + k.max.x) / 2 : k.max.x - dick, k.max.y - dick, (k.min.z + k.max.z) / 2);
      const platz = new Map(), idx = ecken.map((e) => platz.get(e) ?? platz.set(e, platz.size).get(e)), form = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(g.attributes)) {
        const feld = new a.array.constructor(platz.size * a.itemSize), ziel = new THREE.BufferAttribute(feld, a.itemSize, a.normalized);
        for (const [von, nach] of platz) for (let c = 0; c < a.itemSize; c++) ziel.setComponent(nach, c, a.getComponent(von, c));
        form.setAttribute(name, ziel);
      }
      form.setIndex(idx);
      form.translate(-achse.x, -achse.y, -achse.z);
      const netz = new THREE.Mesh(form, m.material), dreh = new THREE.Group();
      Object.assign(netz, { name: `${t.name}_Klinke`, castShadow: m.castShadow, receiveShadow: m.receiveShadow });
      dreh.position.copy(achse);
      dreh.add(netz);
      m.add(dreh);
      t.klinken.push([dreh, steht ? -Math.PI / 2 : (36 * Math.PI) / 180]);
      neu.push(netz);
    }
    if (rest.length === index.count) continue;
    m.geometry = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) m.geometry.setAttribute(name, a);
    m.geometry.setIndex(rest);
  }
  return neu;
}

// Ein Tuch über dem Griff bleibt senkrecht, wenn die Klappe aufgeht. Hängt es dabei tiefer als der Boden, liegt es unten in Falten auf.
// Ergebnis: danach aufzurufen, sobald sich o gedreht hat, oder null
function neuesTuch(o) {
  const c = o.children.find((k) => k.userData.lotrecht);
  if (!c) return null;
  const ruhe = o.quaternion.clone().multiply(c.quaternion), hoehe = o.getWorldPosition(new THREE.Vector3()).y, p = new THREE.Vector3(), q = new THREE.Quaternion();
  const lang = c.getWorldPosition(new THREE.Vector3()).y - new THREE.Box3().setFromObject(c).min.y;
  return () => {
    c.quaternion.copy(q.copy(o.quaternion).invert().multiply(ruhe));
    const kurz = Math.max(0.05, Math.min(1, (hoehe + p.copy(c.position).applyQuaternion(o.quaternion).y - 0.004) / lang));
    c.scale.set(1 + 0.9 * (1 - kurz), kurz, 1);
  };
}

// ruhig(): Will jemand keine Bewegung sehen, springt jedes Teil gleich an sein Ziel.
export function neueBewegung(wurzel, { ruhig = () => false } = {}) {
  const teile = new Map(), vonObjekt = new Map(), netze = [];
  wurzel.updateMatrixWorld(true);
  wurzel.traverse((o) => {
    const u = o.userData, dreht = u.winkel_zu !== undefined && u.winkel_offen !== undefined;
    // Der Fenstergriff gehört zu seinem Flügel und dreht sich vorher.
    const fluegel = dreht && /^FENSTER_.*_Griff$/.test(o.name) ? vonObjekt.get(o.parent) : null;
    if (fluegel) { fluegel.klinken.push([o, ((u.winkel_zu - u.winkel_offen) * Math.PI) / 180]); fluegel.druck ??= { x: fluegel.start, v: 0 }; stelleKlinke(fluegel); return; }
    if (u.schwingt || (!dreht && !Array.isArray(u.zug))) return;
    const start = u.zustand === 'offen' ? 1 : 0, tuer = /^TUER_(.+)_Blatt/.exec(o.name)?.[1] ?? null;
    const kasten = new THREE.Box3().setFromObject(o), groesse = kasten.getSize(new THREE.Vector3()).toArray(), merkmal = { name: o.name, tuer, dreht, groesse, achse: u.achse, wasser: u.wasser, schaltet: !!u.schaltet };
    let bringe;
    if (dreht) {
      const achse = new THREE.Vector3(...(ACHSEN[u.achse] ?? ACHSEN.z));
      const winkel = (a) => ((u.winkel_zu + (u.winkel_offen - u.winkel_zu) * a) * Math.PI) / 180;
      const basis = new THREE.Quaternion().setFromAxisAngle(achse, -winkel(start)).multiply(o.quaternion);
      const tuch = neuesTuch(o);
      bringe = (a) => { o.quaternion.setFromAxisAngle(achse, winkel(a)).multiply(basis); tuch?.(); };
      const mitte = o.parent.worldToLocal(kasten.getCenter(new THREE.Vector3())).sub(o.position), hoehe = (a) => mitte.clone().applyAxisAngle(achse, winkel(a) - winkel(start)).y;
      Object.assign(merkmal, { winkel: Math.abs(u.winkel_offen - u.winkel_zu), hub: hoehe(1) - hoehe(0) });
    } else {
      const zug = new THREE.Vector3(u.zug[0], u.zug[2], -u.zug[1]), basis = o.position.clone().addScaledVector(zug, -start);
      bringe = (a) => o.position.copy(basis).addScaledVector(zug, a);
      Object.assign(merkmal, { weg: zug.length(), hoch: Math.abs(zug.y) > Math.max(Math.abs(zug.x), Math.abs(zug.z)) });
    }
    let oberst = o;
    while (oberst.parent && TEIL.test(oberst.parent.name)) oberst = oberst.parent;
    const art = artVon(merkmal), dauern = dauerVon(art, merkmal), klein = dreht ? merkmal.winkel < 20 : merkmal.weg < 0.05;
    // Eine Zugkette hängt in Ruhe immer oben, der Zug ist nur zwischendurch zu sehen.
    const stelle = ARTEN[art].federt ? (a) => bringe(16 * a * a * (1 - a) * (1 - a)) : bringe;
    // ist: wie weit offen, 0 bis 1. In Ruhe genau soll.
    const t = { name: o.name, o, start, ist: start, soll: start, stelle, dreht, tuer, art, dauern, dauer: dauern.auf, klein, winkel: dreht ? u.winkel_offen - u.winkel_zu : 0, oberst, davor: [], vorn: [], zwilling: null, lauf: neuerLauf(start), neu: false, wach: false, klinken: [], druck: null };
    if (ARTEN[art].klinke) {
      netze.push(...loeseKlinken(t));
      if (t.klinken.length) { t.druck = { x: klinkeUnten(t.lauf, art) ? 1 : 0, v: 0 }; stelleKlinke(t); }
    }
    if (ARTEN[art].federt) stelle(start);
    teile.set(o.name, t);
    vonObjekt.set(o, t);
  });
  function stelleKlinke(t) { for (const [g, w] of t.klinken) g.rotation.z = w * t.druck.x; }

  // Was hinter einer Klappe steckt (Rost, Innenschublade), fährt vor dem Schließen zurück. Kleine Fächer wie am Dosierer stören nicht.
  const kaesten = new Map(), kasten = (t) => kaesten.get(t) ?? kaesten.set(t, new THREE.Box3().setFromObject(t.o)).get(t);
  for (const p of teile.values()) {
    if (p.start || !['schranktuer', 'kuehlschrank', 'bullauge', 'klappe'].includes(p.art)) continue;
    for (const q of teile.values()) {
      if (q === p || q.oberst !== p.oberst || q.start || q.klein) continue;
      let kind = false;
      for (let o = q.o.parent; o; o = o.parent) if (o === p.o) kind = true;
      if (kind || kasten(q).getSize(new THREE.Vector3()).length() < 0.12) continue;
      const a = kasten(p), mitte = kasten(q).getCenter(new THREE.Vector3()), g = a.getSize(new THREE.Vector3());
      const duenn = g.x < g.z ? 'x' : 'z', breit = duenn === 'x' ? 'z' : 'x';
      if (mitte.y > a.min.y && mitte.y < a.max.y && mitte[breit] > a.min[breit] && mitte[breit] < a.max[breit]
        && Math.max(a.min[duenn] - mitte[duenn], mitte[duenn] - a.max[duenn]) < 0.7) p.davor.push(q);
    }
  }
  // Die Brille geht nur mit dem Deckel hoch und liegt vor ihm unten.
  for (const p of teile.values()) if (/_Deckel$/.test(p.name)) { const q = teile.get(p.name.replace('_Deckel', '_Brille')); if (q && !p.davor.includes(q)) p.davor.push(q); }
  for (const p of teile.values()) for (const q of p.davor) q.vorn.push(p);
  // Zwei Flügel nebeneinander, die gegeneinander aufgehen: Der zweite folgt einen Moment später.
  for (const p of teile.values()) {
    if (p.art !== 'schranktuer' || p.zwilling) continue;
    for (const q of teile.values()) {
      if (q === p || q.art !== p.art || q.zwilling || q.oberst !== p.oberst || q.winkel * p.winkel > 0) continue;
      const a = kasten(p), b = kasten(q), [x, y, z] = ['x', 'y', 'z'].map((k) => Math.max(a.min[k], b.min[k]) - Math.min(a.max[k], b.max[k]));
      if (Math.abs(a.min.y - b.min.y) < 0.03 && y < 0 && Math.max(x, z) < 0.03) { p.zwilling = q; q.zwilling = p; break; }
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
  let nachsehen = true;
  function zeigeInhalt() {
    if (!nachsehen) return false;
    let neu = nachsehen = false;
    for (const f of faecher.values()) {
      if (!f.tueren.length) continue;
      const offen = f.tueren.some((t) => t.ist > 0 || t.soll > 0);
      if (f.offen === offen) continue;
      f.offen = offen; neu = true;
      for (const o of f.inhalt) {
        o.visible = offen || melde.gehalten(o);
        if (!offen && o.visible) { f.offen = null; nachsehen = true; } // liegt noch in der Hand, später noch einmal nachsehen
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

  // Nur was sich bewegt, wird gerechnet.
  const wach = [];
  const wecke = (t) => { if (!t.wach) { t.wach = true; wach.push(t); } };
  let gesprungen = false;
  function springe(t, anteil) {
    const l = t.lauf;
    t.ist = t.soll = anteil;
    l.x = l.ziel = lage(anteil); l.v = 0; l.laeuft = l.haelt = t.neu = false;
    t.stelle(l.x);
    if (!t.druck) return;
    // Folgt die Tür dem Scrollen, geht die Klinke am Anfang herunter und wieder hoch.
    t.druck.x = ARTEN[t.art].klinke === 'dreh' ? (anteil > 0 ? 1 : 0) : anteil < 0.32 ? lage(Math.min(1, anteil / 0.08)) * (1 - lage(Math.max(0, Math.min(1, (anteil - 0.16) / 0.16)))) : 0;
    t.druck.v = 0;
    stelleKlinke(t);
  }
  // Geht nicht, solange etwas im Weg ist: beim Schließen, was noch heraussteht, beim Öffnen die Tür davor.
  function versperrt(t) {
    if (lage(t.soll) < t.lauf.x) { for (const q of t.davor) if (q.ist > 0.03) return true; } else for (const p of t.vorn) if (p.ist < 0.85) return true;
    return false;
  }
  // zu: wird gerufen, wenn ein Teil ganz geschlossen ist. gehalten: Liegt das Ding gerade in der Hand?
  // laut(teil, was, kraft): zum richtigen Zeitpunkt, was ist 'griff', 'gleitet', 'los', 'anschlag' oder 'zu'
  const melde = { zu: null, laut: null, gehalten: () => false };
  zeigeInhalt();
  return {
    teile, vonObjekt, melde,
    netze, // aus dem Modell herausgelöste Teile, zum Zeichnen und Anklicken
    // anteil: 0 zu, 1 offen
    stelle(name, anteil, sofort = false) {
      const t = teile.get(name);
      if (!t) return;
      if (!sofort && t.soll === anteil) return;
      nachsehen = true;
      const auf = anteil > t.ist;
      if (anteil < t.ist) for (const q of t.davor) this.stelle(q.name, 0);
      if (sofort) { springe(t, anteil); return; }
      if (auf) for (const p of t.vorn) if (p.soll < 1) this.stelle(p.name, 1);
      if (ruhig()) {
        const war = t.ist;
        springe(t, anteil);
        gesprungen = true;
        if (anteil === 0 && war > 0) { melde.zu?.(t); melde.laut?.(t, 'zu', 1); }
        return;
      }
      t.soll = anteil; t.neu = true;
      wecke(t);
    },
    // Ergebnis: 0 nichts bewegt sich, 1 Kleinteile, 2 der Schatten muss neu
    schritt(dt) {
      let was = zeigeInhalt() || gesprungen ? 2 : 0;
      gesprungen = false;
      for (let i = wach.length - 1; i >= 0; i--) {
        const t = wach[i], l = t.lauf;
        let geht = false;
        if (l.laeuft || t.ist !== t.soll) {
          was = Math.max(was, 1);
          geht = true;
          if (versperrt(t)) {
            if (l.laeuft && !l.haelt) halte(l);
            t.neu = true;
          } else if (t.neu || !l.laeuft) {
            const ziel = lage(t.soll);
            t.neu = false;
            if (Math.abs(ziel - l.x) < 0.002 && Math.abs(l.v) < 0.05) { l.x = ziel; l.v = 0; l.laeuft = false; } else {
              const z = t.zwilling?.lauf, zugleich = z?.laeuft && z.auf === ziel > l.x && z.t >= 0 && z.t < 0.12 && !l.v;
              plane(l, t.art, t.dauern, ziel, zugleich ? 0.13 : 0);
            }
          }
          if (l.laeuft) geh(l, dt); else l.ereignis = null;
          if (l.ereignis) melde.laut?.(t, l.ereignis !== 'schlag' ? l.ereignis : l.auf ? 'anschlag' : 'zu', Math.min(1, Math.abs(l.weg)));
          // Erst in Ruhe steht genau der Sollwert da.
          t.ist = l.laeuft || t.neu ? Math.max(1e-6, Math.min(1 - 1e-6, l.x)) : t.soll;
          t.stelle(l.x);
          if (t.tuer) was = 2;
          if (!l.laeuft && !t.neu) {
            was = 2; nachsehen = true;
            if (t.ist === 0) melde.zu?.(t);
          }
        }
        if (t.druck) {
          if (folge(t.druck, klinkeUnten(l, t.art) ? 1 : 0, ARTEN[t.art].klinke === 'dreh' ? 14 : 26, dt)) geht = true;
          stelleKlinke(t);
          if (geht) was = Math.max(was, 1);
        }
        if (!geht) { t.wach = false; wach[i] = wach[wach.length - 1]; wach.pop(); }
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
