// Prüft an der echten Seite, wie Margarete etwas anfasst: Die Hand liegt am Griff, solange sich eine Tür oder Schublade bewegt, und das Blatt trifft sie nicht.
// Dazu die Wege in der freien Ansicht: Sie geht nicht durch Wände, Möbel und Türblätter. ?nur=vitrine,anrichte prüft einzelne Tätigkeiten
import { neuerMesser } from './mess.js?v=eb0553fb48';
import { TAETIGKEITEN } from '../js/sim/leerlauf.js?v=eb0553fb48';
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
const falsch = faelle.filter(([ok]) => !ok);
document.querySelector('#summe').textContent = falsch.length ? `${falsch.length} von ${faelle.length} Prüfungen fehlgeschlagen` : `Alle ${faelle.length} Prüfungen bestanden`;
window.ergebnis = { gesamt: faelle.length, falsch: falsch.map(([, t]) => t), alle: faelle.map(([, t]) => t) };
