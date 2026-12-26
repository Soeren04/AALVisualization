// Scrollt die echte Seite im Handyformat Stück für Stück durch und nimmt jedes Bild auf. Dienst und Ablage: werkzeug/filmaufnahme.py
import { LAENGE } from '../js/blaettern.js?v=b622c64f30';
const BREITE = 390, HOEHE = 720, ANTEIL = 0.62, SCHAERFE = 2; // aufgenommen wird nur der obere Teil, unten steht der Text
const JE = 0.05, DAUER = 0.36; // Bildschirmhöhen je Bild, Sekunden je Bild. So langsam gescrollt schafft Margarete alles.
const wahl = new URLSearchParams(location.search), stand = document.querySelector('#stand');
const rahmen = Object.assign(document.createElement('iframe'), { width: BREITE, height: HOEHE });
const seite = await (await fetch('../index.html', { cache: 'no-store' })).text();
rahmen.srcdoc = seite.replace('<head>', `<head><base href="${new URL('../', location.href).href}"><script>Object.defineProperty(window, 'devicePixelRatio', { value: ${SCHAERFE} });</scr` + 'ipt><style>html { scrollbar-width: none; }</style>');
document.body.append(rahmen);
const warte = (ms) => new Promise((r) => { setTimeout(r, ms); });
while (!rahmen.contentWindow?.wohnung) await warte(200);
const f = rahmen.contentWindow, w = f.wohnung;
w.zustand.qualitaetFest = true;
await w.figurDa; await warte(5000); // die Fassungen mit Lampen
w.renderer.setAnimationLoop(null);

const bild = f.document.querySelector('#bild'), blatt = new OffscreenCanvas(BREITE * SCHAERFE, Math.round(HOEHE * ANTEIL) * SCHAERFE), g = blatt.getContext('2d');
const film = { breite: blatt.width, hoehe: blatt.height, je: JE, laengen: [], nacht: [] }, teile = [];
let T = f.performance.now();
const zahl = Math.ceil(LAENGE / JE), ab = Number(wahl.get('ab') ?? 0), bis = Number(wahl.get('bis') ?? zahl), offen = [];
for (let i = ab; i <= bis; i++) {
  f.scrollTo(0, Math.min(LAENGE, i * JE) * HOEHE);
  const n = i === ab ? 60 : 6;
  for (let k = 0; k < n; k++) { if (k === n - 1) w.ganz(); T += (DAUER * 1000) / 6; w.bildschritt(T); }
  g.drawImage(bild, 0, 0, blatt.width, blatt.height, 0, 0, blatt.width, blatt.height);
  const nr = i - ab;
  film.nacht.push(f.document.documentElement.dataset.licht === 'nacht' ? 1 : 0);
  offen.push(blatt.convertToBlob({ type: 'image/webp', quality: 0.72 }).then((x) => { teile[nr] = x; film.laengen[nr] = x.size; }));
  if (i % 6 === 0) { await Promise.all(offen.splice(0)); stand.textContent = `Bild ${i} von ${bis}`; await warte(0); }
}
await Promise.all(offen);
window.fertig = { film, teile };
if (!wahl.has('probe')) {
  await fetch('../film/bilder.bin', { method: 'PUT', body: new Blob(teile) });
  await fetch('../film/film.json', { method: 'PUT', body: JSON.stringify(film) });
}
stand.textContent = `fertig, ${teile.length} Bilder, ${(film.laengen.reduce((a, b) => a + b, 0) / 1e6).toFixed(1)} MB`;
