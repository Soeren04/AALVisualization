// Scrollt in jeder Szene zufällig hin und her und misst dabei, wohin die Füße zeigen und wohin sie geht.
import { FILM } from '../js/sim/film.js?v=b622c64f30';
const wahl = new URLSearchParams(location.search), DURCHGAENGE = +(wahl.get('lauf') ?? 3), BILD = 1 / 30;
let falsch = 0, gesamt = 0;
const pruef = (ok, text) => { gesamt++; if (!ok) falsch++; document.querySelector('#liste').append(Object.assign(document.createElement('li'), { textContent: (ok ? 'ok: ' : 'FEHLER: ') + text, className: ok ? '' : 'nein' })); };
const luft = () => new Promise((r) => { const k = new MessageChannel(); k.port1.onmessage = r; k.port2.postMessage(0); });
let saat = 7; const zufall = () => (saat = (saat * 16807) % 2147483647) / 2147483647; // immer dieselbe Folge

const rahmen = Object.assign(document.createElement('iframe'), { src: '../index.html', width: 480, height: 400 }); // klein, gemessen wird am Skelett
document.body.append(rahmen);
for (let i = 0; i < 400 && !rahmen.contentWindow.wohnung; i++) await new Promise((r) => setTimeout(r, 250));
const f = rahmen.contentWindow, w = f.wohnung;
w.renderer.setAnimationLoop(null);
await w.figurDa;
const figur = w.simulation.figur, K = figur.koerper.knochen, V = w.kamera.position.constructor, ort = (n) => K[n].getWorldPosition(new V());
let T = f.performance.now() + 100;
const kreis = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));

let anfang = 0.35;
for (const s of FILM) {
  const ab = anfang, laenge = 2.65 + (s.vor ?? 0) + (s.laenger ?? 0); anfang += laenge;
  if (s.folgt || (wahl.has('szene') && !wahl.get('szene').split(',').includes(s.id))) continue;
  let rueckwaerts = [], sprung = [], ruck = [], haengt = [];
  for (let n = 0; n < DURCHGAENGE; n++) {
    let u = 0.1, war = null, zahl = 0;
    const bild = () => {
      f.scrollTo(0, (ab + u) * f.innerHeight); T += BILD * 1000; w.bildschritt(T);
      const z = figur.filmzeit; if (z?.plan.szene !== s) { war = null; return; }
      const p = figur.gruppe.position, liegt = figur.liegt, r = figur.koerper.laeufer.r, wo = `${n + 1}. Durchgang, Sekunde ${z.sek.toFixed(1)}`;
      if (war && !liegt && !war.liegt) {
        const dx = p.x - war.x, dz = p.z - war.z, d = Math.hypot(dx, dz);
        const zeh = ort('ball_l').add(ort('ball_r')).sub(ort('foot_l')).sub(ort('foot_r'));
        if (d > 0.012 && figur.koerper.oben().name === 'gang' && (zeh.x * dx + zeh.z * dz) / d / Math.hypot(zeh.x, zeh.z) < -0.3) rueckwaerts.push(wo);
        if (d > 0.12) sprung.push(`${wo}: ${d.toFixed(2)} m`);
        if (kreis(r - war.r) > 0.2) ruck.push(`${wo}: ${Math.round(kreis(r - war.r) * 57.3)} Grad`);
      }
      war = { x: p.x, z: p.z, r, liegt };
    };
    bild();
    for (let i = 0; i < 7; i++) { // sieben Strecken, jede mit eigenem Tempo und Ziel
      const ziel = 0.1 + zufall() * (laenge - 0.2), tempo = 0.25 + zufall() * 1.6;
      while (Math.abs(ziel - u) > 1e-3) { u += Math.sign(ziel - u) * Math.min(Math.abs(ziel - u), tempo * BILD); bild(); if (++zahl % 15 === 0) await luft(); }
      for (let j = zufall() * 40; j > 0; j--) bild();
    }
    // Am Ende kommt sie an und bleibt stehen.
    let still = 0, t0 = null;
    for (let i = 0; i < 45 / BILD && still < 10; i++) { bild(); const t = figur.filmzeit?.t; still = t === t0 && !figur.kehrt ? still + 1 : 0; t0 = t; if (i % 15 === 0) await luft(); }
    if (still < 10) haengt.push(`${n + 1}. Durchgang bei Sekunde ${figur.filmzeit?.sek.toFixed(1)}`);
  }
  const zeig = (l) => (l.length ? `, aber ${l.length} Mal: ${l.slice(0, 4).join('; ')}` : '');
  pruef(!rueckwaerts.length, `${s.id}: geht nie rückwärts${zeig(rueckwaerts)}`);
  pruef(!sprung.length, `${s.id}: springt nie${zeig(sprung)}`);
  pruef(!ruck.length, `${s.id}: dreht sich nie ruckartig${zeig(ruck)}`);
  pruef(!haengt.length, `${s.id}: kommt immer an${zeig(haengt)}`);
}
document.querySelector('#summe').textContent = falsch ? `${falsch} von ${gesamt} Prüfungen fehlgeschlagen` : `Alle ${gesamt} Prüfungen bestanden`;
