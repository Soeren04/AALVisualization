// Die Seite auf iPhone und iPad: dieselben Texte, aber statt der 3D-Ansicht eine fertige Bildfolge. Die 3D-Ansicht bringt Safari dort zum Absturz.
// Aufgenommen mit werkzeug/filmaufnahme.py. Mit ?3d startet trotzdem die 3D-Ansicht.
import { neuesBlaettern } from './blaettern.js?v=1aed809e8e';
import { FILM } from './sim/film.js?v=1aed809e8e';

const $ = (s) => document.querySelector(s), ruhig = matchMedia('(prefers-reduced-motion: reduce)');
const [daten, film] = await Promise.all(['daten/wohnung.json?v=0053f79f03', 'film/film.json?v=7e6bb88d6d'].map(async (a) => (await fetch(a)).json()));
document.body.classList.add('handyfilm');
for (const knopf of ['#zumschrank', '#umsehen']) $(knopf).remove();
$('#oben').remove();
const [schrankText, schluss] = document.querySelectorAll('.tafel h2.nurRechner');
schrankText.nextElementSibling.textContent = 'Am Computer kannst du eine Dose herausnehmen und zusehen, wie es erkannt wird.';
schluss.insertAdjacentHTML('afterend', '<p>Am Computer kannst du durch die Wohnung gehen und alles ausprobieren.</p>');

const bild = $('#bild'), g = bild.getContext('2d');
bild.width = film.breite; bild.height = film.hoehe;

// ---------- Bilder holen ----------
// Alle stecken hintereinander in einer Datei. Gezeigt wird schon, was da ist.
const anfang = [0];
for (const l of film.laengen) anfang.push(anfang.at(-1) + l);
const zahl = film.laengen.length, gepackt = Array(zahl);
let da = 0, gescheitert = false;
async function hole() {
  const a = await fetch('film/bilder.bin?v=fd4c7114e6');
  if (!a.ok) throw new Error(`Bilder: ${a.status}`);
  const strom = a.body.getReader();
  let rest = [], hat = 0; // Stücke, die noch zu keinem ganzen Bild gehören
  for (;;) {
    const { done, value } = await strom.read();
    if (done) return;
    rest.push(value); hat += value.length;
    if (hat < film.laengen[da]) continue;
    const stueck = new Uint8Array(hat);
    let ort = 0;
    for (const r of rest) { stueck.set(r, ort); ort += r.length; }
    ort = 0;
    while (da < zahl && hat - ort >= film.laengen[da]) { gepackt[da] = new Blob([stueck.subarray(ort, ort + film.laengen[da])], { type: 'image/webp' }); ort += film.laengen[da++]; }
    rest = [stueck.slice(ort)]; hat -= ort;
  }
}

// ---------- Bilder zeigen ----------
// Höchstens zwei Bilder sind zugleich ausgepackt: das gezeigte liegt auf der Zeichenfläche, das nächste wird vorbereitet.
let soll = 0, gezeigt = -1, malt = false;
function packeAus(blob) {
  return new Promise((gut, schlecht) => {
    const b = new Image(), adresse = URL.createObjectURL(blob);
    b.onload = () => { gut(b); URL.revokeObjectURL(adresse); };
    b.onerror = () => { schlecht(new Error('Bild unlesbar')); URL.revokeObjectURL(adresse); };
    b.src = adresse;
  });
}
async function male() {
  if (malt) return;
  malt = true;
  try {
    for (;;) {
      const nr = Math.min(soll, da - 1);
      if (nr < 0 || nr === gezeigt) break;
      const b = await packeAus(gepackt[nr]);
      g.drawImage(b, 0, 0);
      gezeigt = nr;
      document.documentElement.dataset.licht = film.nacht[nr] ? 'nacht' : 'tag';
      $('meta[name=theme-color]').content = film.nacht[nr] ? '#102b53' : '#bed8e1';
    }
  } catch (fehler) { console.warn(fehler); } finally { malt = false; }
}

// ---------- Ablauf ----------
const blaettern = neuesBlaettern({ film: $('#film'), tafeln: [...document.querySelectorAll('.tafel')], daten, ruhig });
$('#weiter').addEventListener('click', () => blaettern.geheZu(0));
let vorher = 0;
function schritt(jetzt) {
  requestAnimationFrame(schritt);
  const dt = Math.min(0.1, (jetzt - vorher) / 1000); vorher = jetzt;
  const f = blaettern.schritt(dt);
  if (f?.szene) { const v = blaettern.zu(f.nr); v.stelle(f.sek); blaettern.melde(f.nr, v); }
  soll = Math.max(0, Math.min(zahl - 1, Math.round(blaettern.u / film.je)));
  if (soll !== gezeigt) male();
}
const holt = hole().catch((fehler) => { gescheitert = true; console.warn(fehler); });
while (!da && !gescheitert) await new Promise((r) => { setTimeout(r, 30); });
if (gescheitert) laden.fehler();
else {
  await male();
  document.body.classList.add('bereit');
  laden.fertig();
  requestAnimationFrame(schritt);
}
window.handyfilm = { FILM, blaettern, holt, get gezeigt() { return gezeigt; }, get da() { return da; } };
