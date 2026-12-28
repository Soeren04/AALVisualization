// Verbindet den Brand mit der Wohnung der Webseite. Er ist reine Darstellung: Wann ein Melder anschlägt, entscheidet weiter sim/rauch.js.
//
//   const brand = neuerAnschluss({ … });     // nach dem Bildstil und vor dem Bündeln, erweitert alle Materialien
//   brand.bereiteVor();                      // rechnet und lädt im Leerlauf, sobald die Seite steht
//   brand.entzuende(x, y, hoehe);            // Ist noch nicht alles bereit, brennt bis dahin das einfache Feuer.
//   brand.schritt(dt, { echt, innen, nacht, sie });
//   brand.einfach                            // 1: Es brennt das einfache Feuer, 0: der Brand. Dazwischen lösen sie sich weich ab.
//   brand.vorBild();                         // vor jedem Bild, wenn alle Teile an ihrem Platz stehen
//   brand.loesche();  brand.zurueck(sofort);  brand.qualitaet('hoch');
import { neueHaut, neueFeuerstelle } from './brand.js?v=a04224343d';
import { neueTeile } from './teile.js?v=a04224343d';
import { neuerWaechter } from './waechter.js?v=a04224343d';

// schattenNeu(): zeichnet die Schatten der ganzen Wohnung neu, wenn etwas fällt oder verschwindet. lichter(): alle Punktlichter oder null, solange sie noch nicht stehen. haengt(o, mitte): Hängt das Teil an einer Wand? ferne: Materialien der Landschaft, sie brennen nicht
export function neuerAnschluss({ szene, kamera, renderer, daten, netze, bewegung, dinge, leuchten, stil, ferne = new Set(), ruhig, handy, haengt, lichter, aussehen, schattenNeu }) {
  const heben = (o) => dinge.vonObjekt.get(o)?.o === o && dinge.vonObjekt.get(o).art === 'heben';
  const teile = neueTeile({ szene, netze, haengt, heben, beweglich: (o) => bewegung.vonObjekt.has(o) }), { einheiten, vonObjekt } = teile, haut = neueHaut(teile.lagebild);
  for (const n of netze) for (const m of [n.material].flat()) if (m.isMeshStandardMaterial && !ferne.has(m)) haut.erweitere(m);

  // Mit Wasser und Brand binden manche Materialien 17 Bilder, davon höchstens 14 im Fragmentshader. three.js zählt beide Stufen zusammen,
  // misst sie aber an der Grenze für eine und warnt sonst bei jedem Aufruf. Gemeinsam sind mindestens 32 erlaubt.
  const gl = renderer.getContext();
  renderer.capabilities.maxTextures = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS);

  // ---------- Was beim Brechen mitgeht ----------
  const inEinheit = (o, e) => { for (; o; o = o.parent) if (vonObjekt.has(o)) return vonObjekt.get(o) === e; return false; };
  const lampenVon = new Map(), schirmVon = new Map();
  for (const e of einheiten) {
    const l = leuchten.lampen.filter((x) => inEinheit(x.o, e)), d = [...new Set(dinge.vonObjekt.values())].filter((x) => x.art === 'schirm' && inEinheit(x.o, e));
    if (l.length) lampenVon.set(e, l);
    if (d.length) schirmVon.set(e, d);
  }
  const offen = (o) => o.userData.hinter.split(',').some((n) => { const t = bewegung.teile.get(n.trim()); return t && (t.ist > 0 || t.soll > 0); });
  let ausgegangen = [];
  // Zerbrochene Lampen und Fernseher gehen aus, nach dem Zurücksetzen brennen die Lampen wieder.
  function gebrochen(e, an) {
    if (an) {
      const l = lampenVon.get(e)?.filter((x) => x.an) ?? [];
      if (l.length) { leuchten.schalte(l, false); ausgegangen.push(...l); }
      for (const d of schirmVon.get(e) ?? []) if (d.an) dinge.klick(d);
    } else if (ausgegangen.length) { leuchten.schalte(ausgegangen, true); ausgegangen = []; }
  }
  // Der Brand macht auch sichtbar, was in Schränken steckt. Danach gilt wieder, ob die Tür davor offen ist.
  function verdecke() { for (const e of einheiten) for (const o of e.verdeckt) o.visible = offen(o); }
  const inHand = () => dinge.inHand?.o ?? null;
  const einheitVon = new Map([...dinge.vonObjekt.keys()].map((o) => { let k = o; while (k && !vonObjekt.has(k)) k = k.parent; return [o, vonObjekt.get(k)]; }));
  // Was aus einem zerbrochenen Möbel in der Hand liegt, muss vor dem Aufräumen zurück.
  function legeAb() { if (inHand() && einheitVon.get(inHand())?.huelle) dinge.lege(true); }

  // aussehen(n): Material und Farbe, mit denen das gebündelte Netz gezeichnet wird. Die Bruchstücke benutzen sie weiter.
  const feuer = neueFeuerstelle({
    haut, teile, szene, kamera, renderer, daten, stil, aussehen, lichter, ruhig, schattenNeu, gebrochen, festgehalten: (e) => inHand() === e.o,
    vorAnfang() { legeAb(); verdecke(); }, tuerZu: (e) => bewegung.teile.get(e.name).ist < 0.1,
  });

  // Weich, solange man es sieht, sonst sofort. sofort: beim Wechsel in den Film
  function zurueck(sofort = false) {
    if (!feuer.frisch) {
      legeAb();
      for (const e of einheiten) if (e.huelle) for (const o of e.starr) { const t = bewegung.vonObjekt.get(o); if (t) bewegung.stelle(t.name, t.start, true); }
    }
    feuer.zurueck(sofort);
  }

  // ---------- Leistung ----------
  let soll = 4, grenze = 5, stufe = -1, aufgegeben = false, einfach = 1, gezeichnet = false;
  const stelleStufe = () => { const n = Math.min(soll, grenze); if (n !== stufe) feuer.stufe(stufe = n); };
  const waechter = neuerWaechter({
    senke() { if (stufe <= 0) return false; grenze = stufe - 1; stelleStufe(); return true; },
    gibAuf() { aufgegeben = true; zurueck(); }, // Beim nächsten Feuer bekommt der Brand eine neue Chance, dann gleich in der schlichtesten Stufe.
  });

  return {
    einheiten, waechter, bereiteVor: feuer.bereiteVor,
    get einfach() { return einfach; }, get stufe() { return stufe; }, get aufgegeben() { return aufgegeben; }, get zone() { return feuer.zone; },
    get brand() { return feuer.brand; }, get laeuft() { return feuer.laeuft; }, get frisch() { return feuer.frisch; }, get glut() { return feuer.glut; },
    steht: (name) => !einheiten.some((e) => e.phase && name.startsWith(e.name)),
    entzuende(x, y, h, r) { if (feuer.frisch) aufgegeben = false; if (!aufgegeben) feuer.entzuende(x, y, h, r); },
    vorBild() { gezeichnet = true; feuer.vorBild(); },
    loesche: feuer.loesche,
    // echt: vergangene Zeit, dt: null, wenn die Simulation steht. sie(): Platz von Margarete { x, y, traegt, weg } oder null, traegt: Sie liegt oder sitzt.
    schritt(dt, { echt, ...lage }) {
      const lodert = feuer.schritt(Math.min(0.1, dt), { ...lage, echt: Math.min(0.1, echt) }), da = !aufgegeben && !feuer.frisch;
      if (gezeichnet) { gezeichnet = false; waechter.bild(echt, da && lodert); }
      einfach = Math.max(0, Math.min(1, einfach + (da ? -echt / 2.5 : echt / 1.2)));
      return lodert;
    },
    zurueck,
    qualitaet(q) { soll = { hoch: 4, mittel: 3, niedrig: handy ? 1 : 2 }[q]; stelleStufe(); waechter.neu(1); },
  };
}
