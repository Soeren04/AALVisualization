// Lässt jedes Szenario auf der echten Seite live in der Wohnung laufen, ohne Zeichnen und im Zeitraffer. ?teil=1 bis 3, sonst alles.
const teil = Number(new URLSearchParams(location.search).get('teil')) || 0, warte = (ms) => new Promise((r) => setTimeout(r, ms));
const faelle = [], pruef = (ok, text) => { faelle.push([!!ok, text]); document.querySelector('#liste').append(Object.assign(document.createElement('li'), { textContent: (ok ? 'ok: ' : 'FEHLER: ') + text, className: ok ? '' : 'nein' })); };
const rahmen = Object.assign(document.createElement('iframe'), { src: '../index.html#umsehen', width: 1024, height: 768 });
document.body.append(rahmen);
for (let i = 0; i < 400 && !rahmen.contentWindow.wohnung; i++) await warte(250);
const f = rahmen.contentWindow, w = f.wohnung, sim = w.simulation, d = f.document, fehler = [];
f.addEventListener('error', (e) => fehler.push(e.message)); f.addEventListener('unhandledrejection', (e) => fehler.push(String(e.reason)));
await w.figurDa; await warte(800);
w.renderer.setAnimationLoop(null); w.renderer.render = () => {};
const kanal = new MessageChannel(); let weiter; kanal.port1.onmessage = () => weiter();
const atme = () => new Promise((r) => { weiter = r; kanal.port2.postMessage(0); }); // damit die Abläufe drankommen
let T = f.performance.now(), sprung = 0;
const p = sim.figur.gruppe.position, zuvor = p.clone(), koerper = p.clone(), s = () => sim.logik.s;
const bis = async (wahr, sek) => { for (let i = 0; i < sek * 25; i++) { if (wahr()) return i / 25; T += 40; zuvor.copy(koerper); w.bildschritt(T); sim.figur.koerper.knochen.pelvis.getWorldPosition(koerper); if (!blendet()) sprung = Math.max(sprung, koerper.distanceTo(zuvor)); if (i % 3 === 0) await atme(); } return wahr() ? sek : null; };
let uhr = 0, ruht = 0; const blendet = () => { const u = s().zeit; if (Math.abs(u - uhr) > 1800) ruht = 5; uhr = u; return ruht-- > 0; }; // Überblendung in eine andere Tageszeit
const texte = (ab = 0) => sim.protokoll.slice(ab).map((x) => x.text).join('\n'), knopf = (t) => [...d.querySelectorAll('#menue button')].find((b) => b.textContent === t);
const waehle = (name) => { d.querySelector('#szenarien').click(); knopf(name).click(); };
async function erlebt(name, sek, was, muster) {
  sprung = 0; blendet(); sim.zufall.rest = 1e9;
  const ansicht = w.zustand.ansicht; waehle(name);
  const lief = !!sim.lebtMit, dauer = await bis(() => !sim.lebtMit, sek);
  pruef(lief && dauer !== null && muster.every((m) => m.test(texte())) && w.zustand.ansicht === ansicht, `${name}: ${was} (${dauer?.toFixed(0)} s)`);
  pruef(sprung < 0.12, `${name}: Margarete springt nicht (höchstens ${(sprung * 100).toFixed(0)} cm je Bild)`);
}
const TEILE = [async () => {
  await erlebt('Sturz im Bad', 240, 'Rückfrage, Claudia, Ingrid, Hausnotruf, danach steht sie wieder', [/Ist alles okay/, /an Claudia: Bad/, /an Ingrid/, /an Hausnotruf/, /ist versorgt/]);
  await erlebt('Lange still im Bad', 90, 'sie drückt den Knopf im Stehen', [/hat den Knopf gedrückt/]);
  await erlebt('Herd vergessen', 180, 'der Herd geht von selbst aus', [/an Claudia: .*Herd/]);
  await erlebt('Sensor fällt aus', 60, 'Claudia erfährt davon', [/Ausgefallen: /]);
}, async () => {
  await erlebt('Waschbecken läuft über', 180, 'der Wassermelder schlägt an', [/Bad läuft das Wasser über/, /an Claudia: Im Bad läuft/, /Der Boden ist wieder trocken/]);
  await erlebt('Lange auf dem Balkon', 120, 'Claudia bekommt eine Nachricht', [/an Claudia: .*Balkon/]);
  await erlebt('Besuch ist da', 90, 'die Kamera geht aus', [/Kamera im Schrank hat sofort keinen Strom/]);
  sim.zufall.rest = 0.1; const n = sim.protokoll.length;
  await bis(() => sim.lebtMit, 3); pruef(sim.lebtMit, `von selbst passiert etwas: ${sim.lebtMit?.satz}`);
  await bis(() => false, 4); knopf('Beenden').click(); await bis(() => false, 3);
  pruef(!sim.lebtMit && !s().notfall && !s().herdAn && !s().schrankOffen, 'Beenden räumt auf');
}, async () => {
  waehle('Feuer legen'); pruef(d.body.classList.contains('zuendelt'), 'das Menü fragt nach der Stelle');
  d.querySelector('#zurueck').click(); pruef(!d.body.classList.contains('zuendelt') && w.zustand.ort === 'frei', 'das X bricht das ab');
  for (let i = 0; i < 2000 && !w.brand.brand; i++) { await bis(() => false, 0.04); await warte(5); } // der Brand baut sich im Leerlauf auf
  sprung = 0; blendet(); pruef(sim.legeFeuer(1.9, 7, 0.4, 'Wohnzimmer') === 'Wohnzimmer', 'im Wohnzimmer brennt es');
  pruef(await bis(() => s().rauchAlarm, 60) !== null, 'der Rauchmelder schlägt an');
  pruef(await bis(() => s().ort === 'draussen' && p.x < 0, 60) !== null, 'Margarete geht aus der Wohnung');
  sim.legeFeuer(5.4, 0.7, 0.7, 'Gaestezimmer'); pruef(sim.rauch.orte.size === 2, 'es brennt an zwei Stellen');
  const n = await bis(() => /an Claudia: .*Es brennt.*ging die Wohnungstür auf, vielleicht ist sie draußen/.test(texte()), 120);
  pruef(n !== null && n < 20, `Claudia liest nach ${n?.toFixed(0)} s, dass die Wohnungstür aufging: ${sim.protokoll.findLast((x) => /an Claudia/.test(x.text))?.text}`);
  knopf('Feuer löschen').click();
  pruef(await bis(() => !sim.lebtMit, 90) !== null && !s().rauchAlarm && sim.verbrannt && s().ort === 'draussen', `nach dem Löschen ist der Alarm vorbei, Asche und Trümmer bleiben liegen, sie bleibt draußen (${[sim.lebtMit?.id, s().rauchAlarm, sim.verbrannt, s().ort]})`);
  await bis(() => false, 1); d.querySelector('#schluss').click(); await bis(() => false, 2);
  pruef(!sim.verbrannt && (w.brand.brand?.frisch ?? true) && s().ort !== 'draussen' && !s().tuerOffen && s().herdStrom, '„Wohnung zurücksetzen“ macht alles wieder heil');
  pruef(s().rauch.size === 0, 'danach blinkt kein Rauchmelder mehr');
  pruef(sprung < 0.12, `dabei springt sie nicht (höchstens ${(sprung * 100).toFixed(0)} cm je Bild)`);
  await erlebt('Nachts ins Bad', 150, 'die Lichter gehen an und wieder aus', [/drei Lichter gehen an/, /liegt wieder im Bett/]);
  await erlebt('Nachts vor die Tür', 200, 'Claudia bekommt sofort Bescheid', [/an Claudia: Die Wohnungstür ist gerade aufgegangen/, /Entwarnung: Die Wohnungstür/]);
  await erlebt('Guten Morgen', 90, 'die Ansage kommt im Flur', [/Ansage: „Guten Morgen/]);
  sim.legeFeuer(1.9, 7, 0.4, 'Wohnzimmer'); await bis(() => s().rauch.size > 0, 60); await bis(() => false, 5);
  const ansicht = w.zustand.ansicht; waehle('Wohnung zurücksetzen'); await bis(() => false, 3);
  pruef(!sim.lebtMit && !sim.brennt && !s().rauchAlarm && !s().rauch.size && !s().tuerOffen && s().herdStrom && s().ort !== 'draussen' && !d.querySelector('#handys').children.length && w.zustand.ansicht === ansicht, 'Wohnung zurücksetzen stellt mitten im Brand alles auf Anfang');
}];
for (const [i, t] of TEILE.entries()) if (!teil || teil === i + 1) await t();
pruef(!fehler.length, `keine Fehler ${fehler.join()}`);
const falsch = faelle.filter(([ok]) => !ok);
document.querySelector('#summe').textContent = falsch.length ? `${falsch.length} von ${faelle.length} Prüfungen fehlgeschlagen` : `Alle ${faelle.length} Prüfungen bestanden`;
window.ergebnis = { gesamt: faelle.length, falsch: falsch.map(([, t]) => t), alle: faelle.map(([ok, t]) => (ok ? '' : '!! ') + t) };
