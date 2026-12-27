// Legt Feuer in jedem Raum, während Margarete in jedem Raum ist, und prüft, dass sie nie durch das Feuer oder dicht daran vorbeigeht. ?in=bad,flur und ?feuer=Kueche: nur diese Räume
const [nur, brennen] = ['in', 'feuer'].map((n) => new URLSearchParams(location.search).get(n)?.split(',')), warte = (ms) => new Promise((r) => setTimeout(r, ms));
const faelle = [], pruef = (ok, text) => { faelle.push([!!ok, text]); document.querySelector('#liste').append(Object.assign(document.createElement('li'), { textContent: (ok ? 'ok: ' : 'FEHLER: ') + text, className: ok ? '' : 'nein' })); };
const rahmen = Object.assign(document.createElement('iframe'), { src: '../index.html#umsehen', width: 1024, height: 768 });
document.body.append(rahmen);
for (let i = 0; i < 400 && !rahmen.contentWindow.wohnung; i++) await warte(250);
const f = rahmen.contentWindow, w = f.wohnung, sim = w.simulation, fehler = [];
f.addEventListener('error', (e) => fehler.push(e.message)); f.addEventListener('unhandledrejection', (e) => fehler.push(String(e.reason)));
await w.figurDa;
for (let i = 0; i < 400 && !w.brand?.brand; i++) await warte(250); // der Brand rechnet sich im Leerlauf bereit
pruef(w.brand.brand, 'der Brand ist bereit');
w.renderer.setAnimationLoop(null); w.renderer.render = () => {};
const kanal = new MessageChannel(); let weiter; kanal.port1.onmessage = () => weiter();
const atme = () => new Promise((r) => { weiter = r; kanal.port2.postMessage(0); });
let T = f.performance.now();
const p = sim.figur.gruppe.position, s = () => sim.logik.s, NX = 93, NH = 27;
const bild = async () => { T += 40; w.bildschritt(T); await atme(); };
// Meter bis zur nächsten brennenden Stelle in ihrem Raum
function naechstes(raum) {
  const [x0, y0, x1, y1] = w.daten.raeume[raum] ?? w.daten.balkon, feld = w.brand.brand?.feld;
  let best = 99;
  if (!feld) return best;
  const { brennt, ort } = feld;
  for (const i of brennt) { const o = ort[i], x = -0.35 + ((o % NX) + 0.5) * 0.1, y = -0.35 + (((o / (NX * NH)) | 0) + 0.5) * 0.1; if (x > x0 && x < x1 && y > y0 && y < y1) best = Math.min(best, Math.hypot(x - p.x, y + p.z)); }
  return best;
}
const FEUER = { Wohnzimmer: [1.9, 7, 0.4], Flur: [3.4, 4.1, 0.05], Kueche: [0.4, 1.45, 0.9], Gaestezimmer: [5.4, 0.7, 0.7], Bad: [7.0, 2.6, 0.45], Schlafzimmer: [6.0, 7.2, 0.4] };
const IHR = { bett: 'Schlafzimmer', wohnzimmer: 'Wohnzimmer', kueche: 'Kueche', bad: 'Bad', gaestezimmer: 'Gaestezimmer', flur: 'Flur', balkon: 'Balkon' };
const versperrt = { bett: ['Flur'], bad: ['Flur'], gaestezimmer: ['Flur'], wohnzimmer: [], kueche: [], flur: [], balkon: [] };
for (const [ort, ihrRaum] of Object.entries(IHR)) {
  if (nur && !nur.includes(ort)) continue;
  for (const [raum, [x, y, h]] of Object.entries(FEUER)) {
    if (brennen && !brennen.includes(raum)) continue;
    sim.stelleZurueck(); sim.zufall.rest = 1e9; sim.setze(ort);
    for (let i = 0; i < 25; i++) await bild();
    for (let i = 0; i < 1500 && !w.brand.brand?.frisch; i++) { await bild(); await warte(5); } // nach dem Zurücksetzen baut sich der Brand neu auf
    const l = sim.logik; sim.legeFeuer(x, y, h, raum);
    let nah = 99, zeit = 0, raeume = new Set(), aus = null;
    for (let i = 0; i < 25 * 200 && !aus; i++) {
      await bild(); zeit = i / 25;
      if (sim.logik !== l) aus = 'zurückgesetzt'; else if (p.x < -0.3) aus = 'draußen'; else if (!sim.brennt) aus = 'Feuer aus';
      else { const r = Object.entries(w.daten.raeume).find(([, [a, b, c, d]]) => p.x > a && p.x < c && -p.z > b && -p.z < d)?.[0] ?? (-p.z > 9 ? 'Balkon' : null); if (r) { raeume.add(r); nah = Math.min(nah, naechstes(r)); } }
    }
    const blieb = [...raeume].join() === ihrRaum;
    pruef((aus || versperrt[ort].includes(raum)) && nah >= 0.45 && !(raum === ihrRaum && aus === 'Feuer aus') && (!versperrt[ort].includes(raum) || (aus !== 'draußen' && blieb)),
      `Sie ist hier: ${ihrRaum}, Feuer: ${raum}. ${aus ?? 'noch drin'} nach ${zeit.toFixed(0)} s, war in ${[...raeume].join(', ')}, nächstes Feuer ${nah.toFixed(2)} m`);
  }
}
pruef(!fehler.length, `keine Fehler ${fehler.join()}`);
const falsch = faelle.filter(([ok]) => !ok);
document.querySelector('#summe').textContent = falsch.length ? `${falsch.length} von ${faelle.length} Prüfungen fehlgeschlagen` : `Alle ${faelle.length} Prüfungen bestanden`;
window.ergebnis = { gesamt: faelle.length, falsch: falsch.map(([, t]) => t), alle: faelle.map(([ok, t]) => (ok ? '' : '!! ') + t) };
