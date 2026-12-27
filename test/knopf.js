// Prüft an der echten Seite, wie Margarete im Bad den Knopf drückt.
const handy = new URLSearchParams(location.search).has('handy');
const faelle = [], pruef = (ok, text) => { faelle.push([!!ok, text]); document.querySelector('#liste').append(Object.assign(document.createElement('li'), { textContent: (ok ? 'ok: ' : 'FEHLER: ') + text, className: ok ? '' : 'nein' })); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const rahmen = Object.assign(document.createElement('iframe'), { src: '../index.html#umsehen', width: handy ? 390 : 1440, height: handy ? 844 : 860 });
document.body.append(rahmen);
for (let i = 0; i < 400 && !rahmen.contentWindow.wohnung; i++) await warte(250);
const f = rahmen.contentWindow, w = f.wohnung, sim = w.simulation, d = f.document, B = d.querySelector('#bild'); // ohne Rollbalken
w.renderer.setAnimationLoop(null);
await w.figurDa; // Geprüft wird die richtige Figur, nicht der Platzhalter.
await warte(1500);
let T = f.performance.now();
const laufe = async (n, ms = 40) => { for (let i = 0; i < n; i++) { T += ms; w.bildschritt(T); if (i % 25 === 0) await 0; } };
const bis = async (wahr, sek) => { for (let i = 0; i < sek * 25; i++) { if (wahr()) return true; await laufe(1); } return wahr(); };
const marke = () => d.querySelector('.stelle.ruft'), an = (wer) => sim.protokoll.filter((p) => p.text.startsWith(`Nachricht an ${wer}`)).map((p) => p.text);
const Vektor = w.kamera.position.constructor, p = sim.figur.gruppe.position;
let taste; w.szene.getObjectByName('GERAET_06_Taster_Abbruch').traverse((o) => { if (o.isMesh && /Petrol/.test(o.material.name)) taste = o; });
const ruhe = taste?.position.z;
await laufe(60);

sim.starte('badlang');
await laufe(50);
pruef(marke().hidden, 'vor der Frage ist der Knopf nicht hervorgehoben');
pruef(!sim.figur.liegt && !sim.figur.sitzt && !sim.logik.s.aktiv && Math.hypot(p.x - 7.5, p.z + 1.16) < 0.05, 'sie steht und bewegt sich nicht');
pruef(await bis(() => sim.logik.s.notfall?.stufe === 1, 25), 'die Frage kommt in unter 25 Sekunden');
pruef(sim.protokoll.some((x) => x.text.includes('„Ist alles okay? Drück bitte kurz den Knopf neben dir.“')), 'die Ansage hat den richtigen Wortlaut');
await laufe(5);
const vorher = p.clone(), r = marke().getBoundingClientRect(), k = taste.getWorldPosition(new Vektor()).project(w.kamera);
pruef(!marke().hidden && sim.figur.posenname === 'zuhoeren', 'der Knopf ist hervorgehoben, sie hört zu');
pruef(Math.hypot(r.left + r.width / 2 - ((k.x + 1) / 2) * B.clientWidth, r.top + r.height / 2 - ((1 - k.y) / 2) * B.clientHeight) < 8, `die Hervorhebung sitzt auf dem Knopf (${[r.left + r.width / 2, r.top + r.height / 2, ((k.x + 1) / 2) * B.clientWidth, ((1 - k.y) / 2) * B.clientHeight].map(Math.round)})`);
pruef(d.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.ruft'), 'nichts verdeckt sie');
{ const s = marke().querySelector('span').getBoundingClientRect(); pruef(s.left >= 0 && s.right <= B.clientWidth, 'die Schrift bleibt im Bild'); }
marke().click();
await laufe(10); pruef(p.distanceTo(vorher) < 0.05 && marke().hidden, 'nach dem Antippen bleibt sie noch kurz stehen');
pruef(await bis(() => sim.knopfgang.phase === 'greift', 12) && !sim.figur.sitzt && !sim.figur.liegt && p.distanceTo(vorher) < 0.12, 'sie greift im Stehen zum Knopf');
let tief = 0, weit = 9; const beiDruck = () => { const hand = new Vektor(); sim.figur.hand.getWorldPosition(hand); return hand; };
pruef(sim.logik.s.notfall?.stufe === 1, 'vor dem Druck ist die Frage noch offen');
await bis(() => { tief = Math.max(tief, ruhe - taste.position.z); if (sim.knopfgang.phase === 'haelt') weit = Math.min(weit, beiDruck().distanceTo(taste.getWorldPosition(new Vektor()))); return sim.knopfgang.phase === 'laesst'; }, 6);
pruef(tief > 0.004, `der Knopf bewegt sich (${(tief * 1000).toFixed(1)} mm)`);
pruef(weit < 0.07, `die Hand ist am Knopf (Mitte der Hand ${(weit * 100).toFixed(1)} cm davor)`);
pruef(!sim.logik.s.notfall, 'die Frage ist beendet');
pruef(await bis(() => !sim.knopfgang.phase, 4), 'danach macht sie normal weiter');
await laufe(20);
pruef(Math.abs(taste.position.z - ruhe) < 1e-4 && sim.figur.posenname === 'stehen', 'Knopf und Arm sind wieder in Ruhe');
await laufe(150); pruef(an('Claudia').length === 0, 'Claudia bekommt keine Nachricht');

// Klicks neben die gezeigte Wohnung lösen nichts aus, das Schild gehört zum Knopf.
sim.starte('badlang'); await bis(() => sim.logik.s.notfall?.stufe === 1, 25); await laufe(5);
{
  const s = marke().querySelector('span').getBoundingClientRect(), getroffen = d.elementFromPoint(s.left + s.width / 2, s.top + s.height / 2);
  pruef(getroffen?.closest('.ruft'), 'auch das Schild lässt sich antippen');
  const [x0, y0, x1, y1] = w.lage().schnitt, tippe = (x, y) => { for (const art of ['pointerdown', 'pointerup']) B.dispatchEvent(new f.PointerEvent(art, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0, bubbles: true })); };
  let weg = 0, unsichtbar = 0;
  for (let x = 20; x < B.clientWidth; x += handy ? 45 : 90) for (let y = 100; y < B.clientHeight; y += 80) {
    if (d.elementFromPoint(x, y) !== B) continue;
    tippe(x, y); await laufe(1);
    if (sim.logik.s.ort !== 'bad') { weg++; if (w.zustand.ansicht !== 'uebersicht') { const z = sim.ziel; if (z.x < x0 || z.x > x1 || -z.z < y0 || -z.z > y1) unsichtbar++; } sim.starte('badlang'); await laufe(40); }
  }
  pruef(unsichtbar === 0, `kein Klick lässt sie aus dem Bild verschwinden (${weg} führten in den Flur)`);
}

sim.starte('badlang');
await bis(() => sim.logik.s.notfall?.stufe === 1, 25);
const ab = T; await bis(() => an('Claudia').length, 40);
pruef(an('Claudia')[0]?.includes('Bad: keine Bewegung und keine Antwort auf die Ansage.'), `ohne Antippen erfährt es Claudia (nach ${((T - ab) / 1000).toFixed(0)} Sekunden)`);
await laufe(3); pruef(marke().hidden, 'danach ist der Knopf nicht mehr hervorgehoben');

sim.starte('bad');
await bis(() => sim.logik.s.notfall?.stufe === 1, 40); await laufe(5);
pruef(sim.logik.s.notfall?.stufe === 1 && sim.figur.liegt && marke().hidden && !sim.druecke(), 'liegt sie am Boden, lässt sich der Knopf nicht drücken');
// Bringt das Modell eine eigene Figur zum Drücken mit, löst sie die stehende ohne Lücke ab.
const THREE = await f.eval("import('three')"), { neueMarkierung } = await f.eval(`import('${new URL('../js/sim/effekte.js', location.href)}')`);
const puppe = () => new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.5, 0.2), new THREE.MeshStandardMaterial()));
const m = neueMarkierung({ steht: puppe(), liegt: puppe(), drueckt: puppe() }), H = m.haltungen; let luecke = 0;
const tu = (sek, jeBild = () => {}) => { for (let i = 0; i < sek * 25; i++) { jeBild(); m.schritt(i / 25, true, false, 0.04); if (Math.max(H.steht.da, H.drueckt.da) < 0.5) luecke++; } };
m.zeige(true, true); tu(0.2);
let fertig = false; tu(3, () => { fertig = m.pose('druecken', { blick: 47, hand: [0.36, 0.34, 0.85] }); });
pruef(fertig && H.drueckt.da === 1 && H.steht.da === 0, 'eigene Figur: Die Haltung zum Drücken löst die stehende ab');
pruef(Math.abs(H.drueckt.koerper.rotation.y - H.steht.koerper.rotation.y) < 1e-6 && Math.abs(Math.sin((H.drueckt.koerper.rotation.y - (Math.PI - 47 * Math.PI / 180)) / 2)) < 0.03, 'eigene Figur: Sie schaut zum Knopf');
m.pose('stehen'); tu(2);
pruef(H.steht.da === 1 && H.drueckt.da === 0 && luecke === 0, 'eigene Figur: Danach steht sie wieder, ohne Lücke dazwischen');
m.lege(true, 0); for (let i = 0; i < 60; i++) m.schritt(i / 25, false, false, 0.04);
pruef(H.liegt.da === 1 && H.steht.da === 0 && H.drueckt.da === 0, 'eigene Figur: Liegen geht weiter');
const falsch = faelle.filter(([ok]) => !ok);
document.querySelector('#summe').textContent = falsch.length ? `${falsch.length} von ${faelle.length} Prüfungen fehlgeschlagen` : `Alle ${faelle.length} Prüfungen bestanden`;
window.ergebnis = { gesamt: faelle.length, falsch: falsch.map((x) => x[1]), alle: faelle.map((x) => x[1]) };
