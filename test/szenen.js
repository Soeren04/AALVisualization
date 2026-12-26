// Prüft an der echten Seite, was die Rechnung in ablaeufe.js nicht sieht: Wände, Schnitt und Kamera.
import { FILM } from '../js/sim/film.js?v=01ffa0b280';
const wahl = new URLSearchParams(location.search), handy = wahl.has('handy');
const faelle = [], pruef = (ok, text) => { faelle.push([ok, text]); document.querySelector('#liste').append(Object.assign(document.createElement('li'), { textContent: (ok ? 'ok: ' : 'FEHLER: ') + text, className: ok ? '' : 'nein' })); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const luft = () => new Promise((r) => { const k = new MessageChannel(); k.port1.onmessage = r; k.port2.postMessage(0); }); // setTimeout wartet im Hintergrund eine Sekunde

const rahmen = Object.assign(document.createElement('iframe'), { src: '../index.html', width: handy ? 390 : 1440, height: handy ? 844 : 860 });
document.body.append(rahmen);
for (let i = 0; i < 400 && !rahmen.contentWindow.wohnung; i++) await warte(250);
const f = rahmen.contentWindow, w = f.wohnung;
w.renderer.setAnimationLoop(null);
await w.figurDa; // Geprüft wird die richtige Figur, nicht der Platzhalter.
await warte(1500);
let T = f.performance.now();
const laufe = (n, ms = 50) => { for (let i = 0; i < n; i++) { T += ms; w.bildschritt(T); } };
const Vektor = w.kamera.position.constructor, Box = w.teile[0].box.constructor, figur = w.simulation.figur;
const strahl = w.auge; strahl.layers.enable(1); // auch, was im Bündel gezeichnet wird
const zuSehen = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
// Wie viel von ihr ist zu sehen? Strahlen von der Kamera zu Punkten am Körper, gegen Wände und Türen, so weit sie nicht weggeschnitten sind.
function sichtbar(box) {
  const [x0, y0, x1, y1] = w.lage().schnitt, waende = w.teile.filter((t) => t.s > 0.5 && ['WAND', 'STURZ', 'TUER'].includes(t.art)).map((t) => t.huelle), von = w.kamera.position, m = box.getCenter(new Vektor());
  let frei = 0, n = 0;
  for (let i = 0; i < 9; i++) for (const s of [-0.17, -0.09, 0, 0.09, 0.17]) {
    const liegt = figur.liegt, p = liegt ? m.clone() : new Vektor(m.x, box.min.y + 0.1 + (i / 8) * (box.max.y - box.min.y - 0.15), m.z);
    if (liegt) { p.x = box.min.x + ((i + 0.5) / 9) * (box.max.x - box.min.x); p.z += s; } else { const blick = p.clone().sub(von).normalize(); p.x += -blick.z * s; p.z += blick.x * s; }
    const richtung = p.clone().sub(von), weit = richtung.length();
    strahl.set(von, richtung.normalize()); strahl.near = 0; strahl.far = weit - 0.05;
    const zu = strahl.intersectObjects(waende, true).some(({ point: q, object: o }) => zuSehen(o) && q.x > x0 && q.x < x1 && -q.z > y0 && -q.z < y1);
    n++; if (!zu) frei++;
  }
  return frei / n;
}
function anfang(nr) { let a = 0.35; for (let i = 0; i < nr; i++) a += 2.65 + (FILM[i].vor ?? 0) + (FILM[i].laenger ?? 0); return a; }

for (const [nr, s] of FILM.entries()) {
  if (s.nah) continue; // nur der Schrank, ohne Margarete
  if (wahl.has('szene') && !wahl.get('szene').split(',').includes(s.id)) continue;
  const schritte = s.id === 'nachtlicht' ? 110 : 48, laenge = 2.65 + (s.vor ?? 0) + (s.laenger ?? 0), ab = s.id === 'herd' ? 0.7 : 0.92, stellen = Array.from({ length: schritte + 1 }, (_, i) => ab + (i / schritte) * (laenge - ab - 0.03));
  let geschnitten = [], versteckt = [], gesehen = 0, tuerFehlt = 0, zuFrueh = 0, durch = 0, zweimal = 0, imGang = 0;
  const bilder = { vor: [], zurueck: [] };
  // Auch auf dem Weg: Ist sie zu sehen, und steht die Tür offen, durch die sie geht?
  const unterwegs = () => {
    const x = figur.gruppe.position.x; if ([figur.haltungen.steht, figur.haltungen.liegt].some((h) => h.da > 0)) imGang++;
    if (s.id === 'tuer' && x < 0.35 && x > -0.6) { durch++; if (w.bewegung.teile.get('TUER_Wohnungstuer_Blatt').ist < 1) zuFrueh++; }
  };
  for (const richtung of ['vor', 'zurueck']) for (const v of richtung === 'vor' ? stellen : [...stellen].reverse()) {
    await luft(); // damit die Seite ansprechbar bleibt
    f.scrollTo(0, (anfang(nr) + v) * f.innerHeight); laufe(28);
    for (let i = 0, war = null; i < 200 && figur.filmzeit && (figur.filmzeit.t !== war || figur.kehrt); i++) { war = figur.filmzeit.t; laufe(3); unterwegs(); } // sie geht in ihrem Tempo nach, verglichen wird, wo sie ankommt
    const p = figur.gruppe.position, { steht, liegt } = figur.haltungen, da = [steht, liegt].filter((h) => h.da > 0);
    if (da.length > 1) zweimal++;
    bilder[richtung].push([p.x, p.z, figur.liegt ? 1 : 0]);
    for (const h of da) {
      const box = new Box().setFromObject(h.koerper), [x0, y0, x1, y1] = w.lage().schnitt;
      const ueber = Math.max(x0 - box.min.x, box.max.x - x1, y0 + box.max.z, -box.min.z - y1);
      if (ueber > 0) geschnitten.push(`${w.simulation.film.sek.toFixed(1)} um ${(ueber * 100).toFixed(1)} cm`);
      gesehen++;
      versteckt.push([sichtbar(box), w.simulation.film.sek.toFixed(1)]);
    }
    if (s.id === 'tuer') {
      const [x0, y0, x1, y1] = w.lage().schnitt, blatt = w.bewegung.teile.get('TUER_Wohnungstuer_Blatt');
      const noetig = w.teile.filter((t) => /Wohnungstuer/.test(t.name) || (t.art === 'WAND' && t.box.max.x < 0.05 && (Math.abs(-t.box.min.z - 3.45) < 0.03 || Math.abs(-t.box.max.z - 4.4) < 0.03)));
      if (noetig.length < 4 || noetig.some((t) => t.s < 1 || !t.huelle.visible) || y0 > 3.2 || y1 < 4.65 || x0 > -0.3 || x1 < 0.5) tuerFehlt++;
      if (p.x < 0.35 && p.x > -0.6) { durch++; if (blatt.ist < 1) zuFrueh++; }
    }
  }
  const schlecht = versteckt.reduce((a, b) => (b[0] < a[0] ? b : a), [1, '']);
  pruef(gesehen + imGang > 0, `${s.id}: Margarete ist zu sehen (${gesehen} von ${2 * stellen.length} Bildern${imGang ? `, dazu ${imGang} unterwegs` : ''})`);
  pruef(!geschnitten.length, `${s.id}: in keinem Bild vom Schnitt getroffen${geschnitten.length ? `, aber bei Sekunde ${geschnitten.slice(0, 6).join(', ')}` : ''}`);
  pruef(zweimal === 0, `${s.id}: nie stehend und liegend zugleich`);
  pruef(schlecht[0] >= 0.4, `${s.id}: hinter Wänden verschwindet sie nie (am wenigsten frei: ${Math.round(schlecht[0] * 100)} %${schlecht[1] ? ` bei Sekunde ${schlecht[1]}` : ''})`);
  const ungleich = bilder.vor.filter((b, i) => b.some((x, k) => Math.abs(x - bilder.zurueck.at(-1 - i)[k]) > 0.06)).length;
  pruef(ungleich === 0, `${s.id}: rückwärts steht sie an denselben Stellen${ungleich ? `, außer in ${ungleich} Bildern` : ''}`);
  if (s.id === 'tuer') {
    pruef(tuerFehlt === 0, `tuer: Tür, Sturz und beide Wandstücke stehen in jedem Bild${tuerFehlt ? `, fehlt in ${tuerFehlt}` : ''}`);
    pruef(durch > 0 && zuFrueh === 0, `tuer: Sie geht durch die ganz offene Tür (${durch} Bilder)`);
  }
  await luft();
}
// Der Schnitt darf in keinem Material der Figur stehen.
const stoffe = [figur.haltungen.steht, figur.haltungen.liegt].flatMap((h) => h.stoffe), probe = (m) => { const x = { fragmentShader: 'a #include <clipping_planes_fragment> b' }; m.onBeforeCompile(x); return !/clipping/.test(x.fragmentShader); };
pruef(stoffe.length > 0 && stoffe.every(probe), `Figur: keine der ${stoffe.length} Flächen kennt den Schnitt`);
const falsch = faelle.filter(([ok]) => !ok);
document.querySelector('#summe').textContent = falsch.length ? `${falsch.length} von ${faelle.length} Prüfungen fehlgeschlagen` : `Alle ${faelle.length} Prüfungen bestanden`;
window.ergebnis = { gesamt: faelle.length, falsch: falsch.map((x) => x[1]), alle: faelle.map((x) => x[1]) };
