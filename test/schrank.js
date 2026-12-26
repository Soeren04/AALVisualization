// Prüft den Medikamentenschrank zum Anfassen, mit echten Klicks auf der echten Seite und dem echten Netz.
const warte = (ms) => new Promise((r) => setTimeout(r, ms)), handy = new URLSearchParams(location.search).has('handy');
const rahmen = Object.assign(document.createElement('iframe'), { src: '../index.html#umsehen', width: handy ? 390 : 1024, height: handy ? 844 : 768 });
document.body.append(rahmen);
const faelle = [], pruef = (ok, text) => { faelle.push([!!ok, text]); document.querySelector('#liste').append(Object.assign(document.createElement('li'), { textContent: (ok ? 'ok: ' : 'FEHLER: ') + text, className: ok ? '' : 'nein' })); };
for (let i = 0; i < 400 && !rahmen.contentWindow.wohnung; i++) await warte(250);
const f = rahmen.contentWindow, d = f.document, w = f.wohnung, k = w.schrank, logik = () => w.simulation.logik.s, fehler = [];
f.addEventListener('error', (e) => fehler.push(e.message)); f.addEventListener('unhandledrejection', (e) => fehler.push(String(e.reason)));
await warte(1500);
w.renderer.setAnimationLoop(null);
let T = f.performance.now(); const laufe = (sek) => { for (let i = 0; i < sek * 20; i++) { T += 50; w.bildschritt(T); } };
const bis = async (ja) => { for (let i = 0; i < 200 && !ja(); i++) await warte(100); };
const netzDa = () => f.performance.getEntriesByType('resource').some((r) => /netz\.bin/.test(r.name));
// Punkt am Bildschirm, an dem ein Ding im Schrank liegt
function klick(x, y) { for (const type of ['pointerdown', 'pointerup']) d.querySelector('#bild').dispatchEvent(new f.PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: handy ? 'touch' : 'mouse', button: 0, bubbles: true })); }
const ruhe = async () => { laufe(2); await bis(() => k.ergebnis && k.frisch); await warte(100); };
async function nimm(nr) { tippe(nr); await ruhe(); }
function tippe(nr) {
  let n = 0, sx = 0, sy = 0;
  for (let y = 60; y < f.innerHeight; y += 4) for (let x = 6; x < f.innerWidth; x += 4) {
    w.auge.setFromCamera({ x: (x / d.querySelector('#bild').clientWidth) * 2 - 1, y: 1 - (y / d.querySelector('#bild').clientHeight) * 2 }, w.kamera);
    if (k.trifft(w.auge.ray) === k.dinge[nr] && d.elementFromPoint(x, y)?.id === 'bild') { n++; sx += x; sy += y; }
  }
  if (n) { klick(sx / n, sy / n); laufe(1.5); }
  return n > 0;
}
const zu = () => { d.querySelector('#zurueck').click(); laufe(4); }, auf = async () => { w.spiele('medikamente'); laufe(4); await ruhe(); };
const hinweis = () => (d.querySelector('#hinweis').hidden ? '' : d.querySelector('#hinweis').textContent);
const titel = () => d.querySelector('#ki h3').textContent, folge = () => d.querySelector('#ki .folge').textContent;

laufe(4);
pruef(!netzDa(), 'das Netz ist noch nicht geladen');
d.querySelector('#szenarien').click();
[...d.querySelectorAll('#liste button')].find((x) => x.textContent === 'Tabletten im Schrank').click(); laufe(5); await ruhe();
pruef(!d.querySelector('#ki button'), 'das X ist der einzige Knopf');
pruef(k.phase === 'offen' && w.bewegung.teile.get('MOEBEL_Medikamentenschrank_Tuer').ist === 1, 'das Menü öffnet den Schrank');
const heute = (logik().wochentag + Math.floor(logik().zeit / 86400)) % 7, zeit = logik().zeit, fach = 3 + heute, aus = () => { const { worte, vorn } = k.schau.daten.antwort; return worte[vorn]; };
const feld = d.querySelector('#ki'), r = feld.getBoundingClientRect();
pruef(!feld.hidden && k.wahl === k.dinge[fach] && aus() === 'voll', `das Netz steht sofort daneben: ${titel()}`);
pruef(r.left >= 0 && r.right <= f.innerWidth && r.bottom <= f.innerHeight + 1 && feld.scrollHeight <= feld.clientHeight + 1 && d.querySelector('#ki canvas').clientHeight > 150, 'alles passt ohne Rollen ins Bild');
const vorher = JSON.stringify(k.schau.daten.schichten);
await nimm(fach);
pruef(!k.dinge[fach].da && aus() === 'leer' && JSON.stringify(k.schau.daten.schichten) !== vorher, `herausgenommen: ${titel()} Andere Neuronen sprechen an.`);
await nimm(fach); pruef(k.dinge[fach].da && aus() === 'voll', `zurückgelegt: ${titel()}`);
pruef(logik().zeit === zeit && logik().tabletten === 'offen', 'Uhr und Automatisierung warten bis zum Schließen');
await nimm(1); pruef(!k.dinge[1].da && k.wahl === k.dinge[1] && aus() === 'fehlt' && k.schau.daten.stellen.dose2.wort === 'fehlt', 'ein Klick nimmt Dose B heraus');
await nimm(1); pruef(k.dinge[1].da && aus() === 'da', 'ein Klick stellt sie zurück');
zu();
pruef(!k.phase && logik().fach === 'voll' && logik().tabletten === 'offen' && /ist noch voll/.test(hinweis()), `nichts genommen: ${hinweis()}`);
pruef(w.bewegung.teile.get('MOEBEL_Medikamentenschrank_Tuer').ist === 0, 'das X macht die Schranktür zu');
await auf(); await nimm(fach + 1); await nimm(1); zu();
pruef(/Dose B fehlt/.test(hinweis()), `falscher Tag: ${hinweis()}`);
pruef(/falsches/.test(d.querySelector('#handys').textContent), 'Claudia bekommt die Nachricht');
await auf(); await nimm(fach); zu();
pruef(logik().fach === 'leer' && logik().tabletten === 'genommen', `genommen: ${hinweis()}`);
laufe(2);
pruef(feld.hidden && w.zustand.ort === 'frei' && w.simulation.figur.gruppe.visible, 'das X führt zurück in die Wohnung');
const z2 = logik().zeit; laufe(2); pruef(logik().zeit > z2, 'die Uhr läuft weiter');
pruef(!fehler.length, `keine Fehler ${fehler.join()}`);
const falsch = faelle.filter(([ok]) => !ok);
document.querySelector('#summe').textContent = falsch.length ? `${falsch.length} von ${faelle.length} Prüfungen fehlgeschlagen` : `Alle ${faelle.length} Prüfungen bestanden`;
window.ergebnis = { gesamt: faelle.length, falsch: falsch.map(([, t]) => t) };
