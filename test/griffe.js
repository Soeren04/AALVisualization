// Prüft an der echten Seite, wie Margarete etwas anfasst: Die Hand liegt am Griff, solange sich eine Tür oder Schublade bewegt, und das Blatt trifft sie nicht.
// Dazu die Wege in der freien Ansicht: Sie geht nicht durch Wände, Möbel und Türblätter. ?nur=vitrine,anrichte prüft einzelne Tätigkeiten
import { neuerMesser } from './mess.js?v=171e6b2ddc';
import { TAETIGKEITEN } from '../js/sim/leerlauf.js?v=171e6b2ddc';
const wahl = new URLSearchParams(location.search), nur = wahl.get('nur')?.split(',');
const faelle = [], pruef = (ok, text) => { faelle.push([!!ok, text]); document.querySelector('#liste').append(Object.assign(document.createElement('li'), { textContent: (ok ? 'ok: ' : 'FEHLER: ') + text, className: ok ? '' : 'nein' })); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const rahmen = Object.assign(document.createElement('iframe'), { src: '../index.html#umsehen', width: 1024, height: 768 });
document.body.append(rahmen);
for (let i = 0; i < 400 && !rahmen.contentWindow.wohnung; i++) await warte(250);
const f = rahmen.contentWindow, w = f.wohnung;
w.renderer.setAnimationLoop(null);
await w.figurDa; await warte(500);
const M = neuerMesser(f), sim = w.simulation, cm = (m) => `${(m * 100).toFixed(1)} cm`;
const griff = (await f.eval(`import('${new URL('../js/sim/griffe.js', location.href)}')`)).neueGriffe(w.bewegung);

for (const [ort, { liste }] of Object.entries(TAETIGKEITEN)) for (const { id, teil, hahn } of liste) {
  const name = teil ?? hahn;
  if (!name || (nur && !nur.includes(id))) continue;
  sim.frei(11 * 3600);
  sim.setze(ort); sim.leerlauf.wuensche(id);
  let dabei = false;
  const b = await M.beobachte(M.neuesTeil(name), griff(name), { bis: () => { const tut = sim.leerlauf.taetigkeit?.id === id; dabei ||= tut; return dabei && !tut; } });
  const was = `${ort}, ${id}`;
  pruef(b.auf > 0.1 && b.zu, `${was}: ${teil ? `öffnet zu ${Math.round(b.auf * 100)} % und schließt wieder` : 'dreht auf und wieder zu'}`);
  pruef(b.abstand <= 0.02 && b.ohne === 0, `${was}: Hand am Griff, solange er sich bewegt, höchstens ${cm(b.abstand)} daneben${b.ohne ? `, ${b.ohne} Bilder ohne Hand` : ''}`);
  if (teil) pruef(b.luft > 0, `${was}: Das Blatt trifft sie nicht, am engsten ${cm(b.luft)} (${b.luftWo})`);
}
// Dauerlauf durch alle Zimmer: Wie nah kommt ihr ein Türblatt, das sich gerade bewegt oder offen steht? Auch durch Möbel und Wände geht sie nicht.
if (!nur || nur.includes('tueren')) {
  const blaetter = [...w.bewegung.teile.values()].filter((t) => t.art === 'zimmertuer').map((t) => M.neuesTeil(t.name));
  const eng = Object.fromEntries(blaetter.map((b) => [b.name, { luft: 9, wo: '', auf: 0 }]));
  // Der Unterarm, dessen Hand gerade die Klinke hält, darf am Blatt sein.
  const schau = () => { const clip = M.k.oben()?.name ?? '', ohne = /^tuer_/.test(clip) ? `lowerarm_${clip.at(-1)}` : null; for (const b of blaetter) { const e = eng[b.name], a = b.t.lauf.x; e.auf = Math.max(e.auf, a); const [m, wo] = M.luft(b, ohne); if (m < e.luft) { e.luft = m; e.wo = wo; } } };
  sim.frei(11 * 3600);
  const ORTE = { Flur: [3.8, 3.95], Kueche: [1.9, 2.2], Bad: [7.45, 1.7], Gaestezimmer: [5.3, 1.9], Schlafzimmer: [6.05, 7.1], Wohnzimmer: [2.5, 7.5] };
  sim.setze('wohnzimmer');
  let von = 'Wohnzimmer';
  for (const raum of ['Flur', 'Kueche', 'Flur', 'Bad', 'Flur', 'Gaestezimmer', 'Flur', 'Schlafzimmer', 'Wohnzimmer', 'Kueche', 'Bad', 'Schlafzimmer', 'Gaestezimmer', 'Wohnzimmer', 'Flur']) {
    const [x, y] = ORTE[raum], l = M.k.laeufer;
    const e = await M.geheMit(() => sim.schicke(raum, x, y), () => Math.hypot(l.x - x, -l.z - y) < 0.3 && !M.fig.beschaeftigt, { sek: 45, je: schau });
    pruef(e.da && e.fest > 0, `${von} nach ${raum}: ${e.da ? 'kommt an' : 'kommt nicht an'}, von der Körpermitte bis zu Wand oder Möbel mindestens ${cm(e.fest)}`);
    von = raum;
  }
  // Nachts zur Wohnungstür hinaus und wieder herein
  sim.frei(3 * 3600); sim.setze('flur'); sim.erlebe('tuer');
  const vorn = eng.TUER_Wohnungstuer_Blatt;
  await M.geheMit(() => {}, () => vorn.auf > 0.9 && !blaetter.find((b) => b.name === 'TUER_Wohnungstuer_Blatt').t.lauf.x, { sek: 240, je: schau });
  pruef(vorn.auf > 0.9, 'Nachts zur Wohnungstür hinaus: Sie macht die Tür auf');
  for (const [name, e] of Object.entries(eng)) pruef(e.luft > 0, `${name}: Das Blatt trifft sie nie, am engsten ${cm(e.luft)} (${e.wo}), geöffnet bis ${Math.round(e.auf * 100)} %`);
}
const falsch = faelle.filter(([ok]) => !ok);
document.querySelector('#summe').textContent = falsch.length ? `${falsch.length} von ${faelle.length} Prüfungen fehlgeschlagen` : `Alle ${faelle.length} Prüfungen bestanden`;
window.ergebnis = { gesamt: faelle.length, falsch: falsch.map(([, t]) => t), alle: faelle.map(([, t]) => t) };
