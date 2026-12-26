// Verbindet das Wasser mit der Wohnung: Hähne, Stöpsel und Becken stehen als Eigenschaften im Modell.
// Gerechnet wird in hydraulik.js mit der Uhr der Simulation, gezeichnet in Echtzeit: die Becken in bild_a.js, geglättet in wanne.js,
// der nasse Boden der ganzen Wohnung in boden.js.
import * as THREE from 'three';
import { neueHydraulik } from './hydraulik.js?v=01ffa0b280';
import { neuesWasserbild } from './bild_a.js?v=01ffa0b280';
import { neueWannen } from './wanne.js?v=01ffa0b280';
import { neuerBoden } from './boden.js?v=01ffa0b280';
import { klang } from '../klang.js?v=01ffa0b280';

const MENGE = { Wanne: 0.2, Waschbecken: 0.08, Spuele: 0.12 }; // Liter je Sekunde
const LITER = { Wanne: 180, Waschbecken: 6, Spuele: 14, WC: 3 };   // bis zur Kante
const WASCHTISCH = [-0.17, -0.25, 0.23, 0.25]; // der Kasten, an dem es herunterläuft, gemessen vom Abfluss
const SIEB = 0.25; // Der Siebkorb der Spüle hebt sich nur ein Stück, wenn er offen ist
const ORT = { Wanne: 'die Badewanne', Waschbecken: 'das Waschbecken', Spuele: 'die Spüle' };

const oberstes = (o) => { let r = o; for (; o; o = o.parent) if (/^MOEBEL_/.test(o.name)) r = o; return r; };

export function neuesWasser({ szene, kamera, renderer, bewegung, melder, zielbild, daten, netze, ferne = new Set(), ruhig = () => false }) {
  const becken = {}, auslaesse = {}, griffe = new Map(), stopfen = new Map(), spuelung = new Set(), v = new THREE.Vector3();
  const kaesten = {};
  szene.updateMatrixWorld(true);
  szene.traverse((o) => {
    const u = o.userData;
    if (u.wasser === 'becken') kaesten[o.name.replace(/^.*_/, '')] = o;
    if (u.wasser === 'becken') becken[o.name.replace(/^.*_/, '')] = { umriss: u.umriss, boden_z: u.boden_z, rand_z: u.rand_z, abfluss: u.abfluss, liter: LITER[o.name.replace(/^.*_/, '')] ?? 10 };
    if (u.wasser === 'auslass') { o.getWorldPosition(v); auslaesse[o.name] = { becken: u.becken, ort: [v.x, -v.z, v.y], menge: MENGE[u.becken] ?? 0.1 }; }
    if (!bewegung.teile.has(o.name)) return;
    if (u.wasser === 'spuelung') spuelung.add(o.name);
    if (u.wasser === 'griff') griffe.set(o.name, u.auslass);
    if (u.wasser === 'stoepsel') stopfen.set(o.name, { becken: u.becken, offen: /Siebkorb/.test(o.name) ? SIEB : 1, zu: 0 });
  });
  for (const n in auslaesse) if (!becken[auslaesse[n].becken]) delete auslaesse[n];
  if (!Object.keys(auslaesse).length) return null;
  // Die Zugstange am Waschtisch geht hoch, wenn der Stopfen heruntergeht. Der Griff am Überlauf hebt den Stöpsel der Wanne.
  for (const [n, s] of stopfen) if (/Zugstange/.test(n)) { s.offen = 0; s.zu = 1; }
  if (becken.Waschbecken && bewegung.teile.has('MOEBEL_Waschbecken_Stopfen')) stopfen.set('MOEBEL_Waschbecken_Stopfen', { becken: 'Waschbecken', offen: 1, zu: 0 });
  if (becken.Wanne && bewegung.teile.has('MOEBEL_Wanne_Ueberlaufgriff')) stopfen.set('MOEBEL_Wanne_Ueberlaufgriff', { becken: 'Wanne', offen: 1, zu: 0 });

  // Bad, Türöffnung und Flur, dazu Wanne und Waschtisch, an denen es herunterläuft
  const rund = (x) => Math.round(x * 100) / 100, flaechen = [daten.raeume.Bad, daten.tueren.find(([n]) => n === 'T_Bad').slice(1), daten.raeume.Flur], koerper = [];
  if (becken.Wanne) { const { min, max } = new THREE.Box3().setFromObject(oberstes(kaesten.Wanne)); koerper.push([min.x, -max.z, max.x, -min.z].map(rund)); }
  if (becken.Waschbecken) koerper.push(WASCHTISCH.map((w, i) => rund(w + becken.Waschbecken.abfluss[i % 2])));

  const h = neueHydraulik({ becken, auslaesse, boden: flaechen, sperren: koerper, melder }), stand = h.stand, hoerer = [];
  const boden = neuerBoden({ szene, renderer, daten, netze, ferne, bewegung, stand, melder, ruhig });
  const bild = neuesWasserbild({ szene, kamera, renderer, becken, auslaesse, boden: flaechen, sperren: koerper, zielbild, mitPfuetze: false }), wannen = neueWannen({ stand, bild, becken, auslaesse });
  szene.add(bild.gruppe);
  let wach = false, reste = 0;
  h.hoere((e) => { if (e.art === 'trocken') boden.zurueck(); for (const f of hoerer) f(e); });

  const inhalt = (b) => becken[b].liter;
  // So stehen die Stöpsel: Wanne zu, Waschbecken und Spüle offen.
  function stelleStopfen(b, sofort = false) {
    const zu = stand.becken[b].stoepsel;
    for (const [n, s] of stopfen) if (s.becken === b) { const wo = zu ? s.zu : s.offen; if (sofort) bewegung.teile.get(n).start = wo; bewegung.stelle(n, wo, sofort); }
  }
  for (const b in becken) stelleStopfen(b, true);

  const laeuft = () => Object.values(stand.auslass).some((a) => a.an || a.fluss > 0) || Object.values(stand.becken).some((b) => b.liter > 0 && (!b.stoepsel || b.ueberlauf > 0)) || (stand.pfuetze?.menge ?? 0) > 0;
  const wecke = () => { wach = true; reste = 3; };
  const griffAn = (auslass) => [...griffe].some(([n, a]) => a === auslass && bewegung.teile.get(n).soll > 0.5);

  return {
    stand, boden, laeuft, hoere: (f) => hoerer.push(f),
    gehoert: (name) => griffe.has(name) || stopfen.has(name) || spuelung.has(name),
    text(name) {
      if (spuelung.has(name)) return 'Spülen';
      if (griffe.has(name)) return `Wasserhahn ${bewegung.teile.get(name).soll > 0.5 ? 'zudrehen' : 'aufdrehen'}`;
      const s = stopfen.get(name);
      return s && `Stöpsel ${stand.becken[s.becken].stoepsel ? 'ziehen' : 'einsetzen'}`;
    },
    // Klick auf Hahn oder Stöpsel. Ergebnis: Satz für das Protokoll
    klick(name) {
      if (spuelung.has(name)) {
        bewegung.stelle(name, 1);
        setTimeout(() => bewegung.stelle(name, 0), 400);
        klang.dauer('wasser', true, 'wc')?.regle(1, 0.8);
        setTimeout(() => klang.dauer('wasser', true, 'wc')?.regle(0.35, 0.3), 3500);
        setTimeout(() => klang.dauer('wasser', false, 'wc'), 7000);
        return '';
      }
      if (griffe.has(name)) {
        const auslass = griffe.get(name), war = griffAn(auslass), b = auslaesse[auslass].becken;
        bewegung.stelle(name, bewegung.teile.get(name).soll > 0.5 ? 0 : 1);
        const an = griffAn(auslass);
        h.hahn(auslass, an); wecke();
        return an === war ? '' : an ? `Margarete lässt Wasser in ${ORT[b] ?? 'das Becken'} laufen.` : 'Der Wasserhahn ist zu.';
      }
      const { becken: b } = stopfen.get(name);
      h.stoepsel(b); stelleStopfen(b); wecke();
      return `Der Stöpsel ist ${stand.becken[b].stoepsel ? 'drin' : 'gezogen'}.`;
    },
    // Stopfen hinein und Hahn auf.
    dreheAuf(b) { if (!stand.becken[b].stoepsel) { h.stoepsel(b); stelleStopfen(b); } const n = [...griffe].find(([, a]) => auslaesse[a]?.becken === b)?.[0]; return n && bewegung.teile.get(n).soll < 0.5 ? this.klick(n) : ''; },
    alleZu() { for (const [n, a] of griffe) { bewegung.stelle(n, 0); h.hahn(a, false); } wecke(); },
    wische() { h.wische(); boden.zurueck(ruhig()); wecke(); },
    get nass() { return (stand.pfuetze?.menge ?? 0) > 0; },
    // Randvoll oder schon auf dem Boden, und es läuft weiter
    get laeuftUeber() { return ['Wanne', 'Waschbecken'].some((b) => stand.becken[b]?.zulauf > 0 && stand.becken[b].liter > inhalt(b) - 0.5); },
    get schwappt() { return Object.values(stand.becken).some((b) => b.ueberlauf > 0.002); },
    get offen() { return Object.values(stand.auslass).some((a) => a.an); },
    // Sekunden, bis ein Becken überläuft: { becken, rest } oder null
    bisVoll() {
      let best = null;
      for (const b in becken) {
        const z = stand.becken[b], netto = z.zulauf - z.ablauf;
        if (netto < 0.005 || z.ueberlauf > 0) continue;
        const rest = (inhalt(b) - z.liter) / netto;
        if (rest > 0 && (!best || rest < best.rest)) best = { becken: b, rest };
      }
      return best;
    },
    // Rechnet mit der Uhr der Simulation weiter.
    rechne(dt) { if (laeuft() || reste > 0) { reste = laeuft() ? 3 : reste - dt; h.schritt(dt); } boden.rechne(dt); },
    // Zeichnet in Echtzeit. Ergebnis: bewegt sich etwas?
    schritt(dt) {
      if (!wach) { boden.bereite(); return false; }
      const regt = wannen.schritt(dt), an = boden.schritt(dt) || regt;
      let fluss = 0, voll = 0;
      for (const [n, a] of Object.entries(stand.auslass)) { const b = auslaesse[n].becken; if (a.anteil > fluss) { fluss = a.anteil; voll = Math.min(1, stand.becken[b].liter / inhalt(b)); } }
      if (fluss > 0) klang.dauer('wasser', true)?.regle(fluss, voll); else klang.dauer('wasser', false);
      wach = an || laeuft() || boden.rege;
      return an;
    },
    qualitaet(q) { bild.qualitaet(q); boden.qualitaet(q); },
    passe: () => bild.passe(), // nach einem Stilwechsel
    // Alles wieder trocken. Sofort nur, wenn das Bild ohnehin wechselt, sonst läuft das Wasser sichtbar ab.
    zurueck(sofort = false) {
      const gleich = sofort || ruhig();
      wannen.merke(); h.zurueck(); wannen.zurueck(gleich); boden.zurueck(gleich);
      klang.dauer('wasser', false); reste = 0;
      if (gleich) wach = false;
      for (const b in becken) stelleStopfen(b, true);
    },
  };
}
