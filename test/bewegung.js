// Prüft die Bewegungen: erst nur die Rechnung aus bewegungsart.js, dann jedes bewegliche Teil an der echten Seite.
import { ARTEN, dauerVon, neuerLauf, plane, halte, geh, lage, folge } from '../js/bewegungsart.js?v=1aed809e8e';
const faelle = [], liste = document.querySelector('#liste');
const pruef = (ok, text) => { faelle.push([!!ok, text]); liste.append(Object.assign(document.createElement('li'), { textContent: (ok ? 'ok: ' : 'FEHLER: ') + text, className: ok ? '' : 'nein' })); };
const DT = 1 / 240, zahl = (x, n = 2) => x.toFixed(n).replace('.', ',');
let saat = 7; const zufall = () => (saat = (saat * 16807) % 2147483647) / 2147483647; // immer dieselbe Folge

// ---------- Rechnung ----------
const probe = { zimmertuer: { winkel: 108 }, fenster: { winkel: 100 }, schranktuer: { winkel: 100, groesse: [0.05, 0.6, 0.45] }, kuehlschrank: { winkel: 72, groesse: [0.19, 1, 0.66] }, schublade: { weg: 0.4, groesse: [0.54, 0.2, 0.475] }, klappe: { winkel: 90, groesse: [0.05, 0.4, 0.6] }, deckel: { winkel: 96, groesse: [0.42, 0.04, 0.36] }, regler: { winkel: 90 }, heben: { weg: 0.05 }, schwenk: { winkel: 60 } };
const spanne = { zimmertuer: [1.2, 2], fenster: [1.3, 2.2], schranktuer: [0.8, 1.6], kuehlschrank: [1.2, 1.8], schublade: [0.7, 1.4], wippe: [0.06, 0.2], taste: [0.08, 0.25], fach: [0.3, 0.7], hahn: [0.45, 0.7], kette: [0.25, 0.5] };
for (const name of Object.keys(ARTEN)) {
  const d = dauerVon(name, probe[name]), l = neuerLauf();
  let gut = true, sprung = 0, orte = [], ende = 0;
  for (const [ziel, soll] of [[1, d.auf], [0, d.zu]]) {
    plane(l, name, d, ziel);
    let t = 0, v = 0, x = l.x;
    while (l.laeuft && t < 9) { geh(l, DT); t += DT; sprung = Math.max(sprung, Math.abs(l.v - v), Math.abs((l.x - x) / DT - (l.v + v) / 2) * 0.5); v = l.v; x = l.x; orte.push(x); }
    if (l.x !== ziel || l.v !== 0 || Math.abs(t - soll) > 2 * DT) gut = false;
    if (ziel) ende = t;
  }
  const [von, bis] = spanne[name] ?? [0.2, 3];
  pruef(gut && orte.every((x) => x >= 0 && x <= 1), `${name}: endet genau bei 1 und 0, nie darüber hinaus`);
  pruef(ende >= von && ende <= bis, `${name}: öffnet in ${zahl(d.auf)} s, schließt in ${zahl(d.zu)} s`);
  // Erlaubt ist, was in einem Zeitschritt bei dieser Kürze an Tempo dazukommen kann.
  const grenze = (40 * DT) / Math.min(d.auf, d.zu) ** 2 + 0.02;
  pruef(sprung < grenze, `${name}: das Tempo springt nicht (höchstens ${zahl(sprung, 3)} je Schritt, erlaubt ${zahl(grenze, 3)})`);
}
{
  let schlimm = 0, wo = '', ausserhalb = 0, daneben = 0, n = 0;
  for (const name of Object.keys(ARTEN)) {
    const d = dauerVon(name, probe[name]), l = neuerLauf();
    for (let i = 0; i < 200; i++) {
      const vorher = [l.x, l.v];
      if (zufall() < 0.1) halte(l); else plane(l, name, d, zufall() < 0.15 ? lage(zufall()) : l.ziel > 0.5 ? 0 : 1);
      if (Math.abs(l.x - vorher[0]) + Math.abs(l.v - vorher[1]) > 1e-12) daneben++;
      geh(l, 1e-5); n++;
      const ds = Math.abs(l.v - vorher[1]); // gleich nach dem Eingriff noch dasselbe Tempo
      if (ds > schlimm) { schlimm = ds; wo = name; }
      if (Math.abs(l.x - vorher[0]) > 1e-3) daneben++;
      const lang = zufall() * d.auf * 1.1;
      for (let t = 0; t < lang; t += DT) { geh(l, DT); if (!(l.x >= 0 && l.x <= 1)) ausserhalb++; }
    }
    plane(l, name, d, l.x > 0.5 ? 0 : 1); while (l.laeuft) geh(l, DT);
    if (l.x !== 0 && l.x !== 1) daneben++;
  }
  pruef(schlimm < 0.03, `${n} Eingriffe mittendrin: das Tempo läuft stetig weiter (größter Sprung ${zahl(schlimm, 4)} bei ${wo})`);
  pruef(!daneben && !ausserhalb, `${n} Eingriffe mittendrin: der Ort springt nie und bleibt zwischen zu und offen`);
}
{
  const l = neuerLauf(), d = dauerVon('zimmertuer', probe.zimmertuer); plane(l, 'zimmertuer', d, 1); geh(l, 5);
  pruef(l.x === 1 && !l.laeuft, 'ein sehr langes Bild führt genau ans Ziel');
  const k = { x: 0, v: 0 }; let hoch = 0; for (let i = 0; i < 400; i++) { folge(k, 1, 26, DT); hoch = Math.max(hoch, k.x); }
  pruef(k.x === 1 && hoch <= 1, 'die Klinke erreicht ihre Lage ohne Überschwingen');
}

// ---------- Wohnung ----------
if (new URLSearchParams(location.search).get('nur') !== 'rechnung') {
  const warte = (ms) => new Promise((r) => setTimeout(r, ms));
  const rahmen = Object.assign(document.createElement('iframe'), { src: '../index.html#umsehen', width: 1024, height: 768 });
  document.body.append(rahmen);
  for (let i = 0; i < 400 && !rahmen.contentWindow.wohnung; i++) await warte(250);
  const f = rahmen.contentWindow, w = f.wohnung, b = w.bewegung, teile = [...b.teile.values()], fehler = [];
  f.addEventListener('error', (e) => fehler.push(e.message));
  w.renderer.setAnimationLoop(null);
  await warte(1000);
  const THREE = await f.eval("import('three')"), ruhe = () => teile.every((t) => t.ist === t.soll && !t.wach);
  const laufe = (sek, dt = 1 / 60, je) => { for (let i = 0; i < sek / dt; i++) { b.schritt(dt); je?.(dt); } };
  b.zurueck(true); laufe(3);
  const lautsprecher = b.melde.laut, toene = []; let uhr = 0;
  b.melde.laut = (t, was) => toene.push([t.name, was, uhr]);

  const arten = {}; for (const t of teile) (arten[t.art] ??= []).push(t.name);
  pruef(teile.length > 100 && teile.every((t) => ARTEN[t.art]), `${teile.length} bewegliche Teile, jedes hat eine Art: ${Object.entries(arten).map(([a, n]) => `${a} ${n.length}`).join(', ')}`);
  const tueren = teile.filter((t) => t.tuer);
  pruef(tueren.every((t) => t.klinken.length === (t.tuer === 'Balkon' ? 1 : 2)), `alle ${tueren.length} Zimmertüren haben bewegliche Klinken (${tueren.map((t) => `${t.tuer} ${t.klinken.length}`).join(', ')})`);

  // Jedes Teil einmal auf und zu, dann mitten hinein eingreifen
  const schlecht = { ende: [], lage: [], sprung: [], ton: [], anders: [] };
  for (const t of teile) {
    const p0 = t.o.position.clone(), q0 = t.o.quaternion.clone(), erst = t.start ? 0 : 1, lang = t.dauer * 2 + 3;
    let v = 0, x = t.lauf.x, groesst = 0; const je = (dt) => { uhr += dt; const n = (t.lauf.x - x) / dt; groesst = Math.max(groesst, Math.abs(n - v) * dt); v = n; x = t.lauf.x; };
    toene.length = 0;
    b.stelle(t.name, erst); laufe(lang, 1 / 60, je);
    if (t.ist !== erst || t.wach) schlecht.ende.push(t.name);
    b.stelle(t.name, t.start); laufe(lang, 1 / 60, je);
    if (t.ist !== t.start || t.wach) schlecht.ende.push(t.name);
    if (t.o.position.distanceTo(p0) > 1e-5 || Math.abs(Math.abs(t.o.quaternion.dot(q0)) - 1) > 1e-6) schlecht.lage.push(t.name);
    if (toene.filter(([n, was]) => n === t.name && was === 'zu').length !== 1) schlecht.ton.push(t.name);
    // ein Sprung wäre ein Weg, der in einem Bild fast ganz geschafft ist
    if (groesst > Math.min(0.75, 0.13 / t.dauer + 0.02)) schlecht.sprung.push(`${t.name} ${zahl(groesst)}`);
    for (let i = 0; i < 6; i++) { b.stelle(t.name, i % 2 ? t.start : erst); laufe(zufall() * t.dauer * 0.8); }
    b.stelle(t.name, t.start); laufe(lang);
    if (t.ist !== t.start || t.o.position.distanceTo(p0) > 1e-5) schlecht.ende.push(`${t.name} nach Eingriffen`);
    b.zurueck(); laufe(3);
    if (!ruhe()) schlecht.anders.push(t.name);
  }
  pruef(!schlecht.ende.length, `jedes Teil kommt genau bei 0 und 1 an, auch nach Eingriffen ${schlecht.ende.join(', ')}`);
  pruef(!schlecht.lage.length, `danach steht jedes Teil wieder genau an seinem Platz ${schlecht.lage.join(', ')}`);
  pruef(!schlecht.sprung.length, `kein Teil springt ${schlecht.sprung.join(', ')}`);
  pruef(!schlecht.ton.length, `jedes Teil meldet das Schließen genau einmal ${schlecht.ton.join(', ')}`);
  pruef(!schlecht.anders.length, `danach ist wieder alles in Ruhe ${schlecht.anders.join(', ')}`);

  // Klinke zuerst, dann das Blatt
  {
    const t = b.teile.get('TUER_Wohnungstuer_Blatt'), [g, unten] = t.klinken[0]; let erst = null, tief = 0, ab = null; uhr = 0;
    b.stelle(t.name, 1); laufe(3, 1 / 60, (dt) => { uhr += dt; tief = Math.max(tief, g.rotation.z / unten); if (erst === null && g.rotation.z / unten > 0.5) erst = uhr; if (ab === null && t.lauf.x > 0.002) ab = uhr; });
    pruef(erst !== null && erst < ab && tief > 0.95 && g.rotation.z === 0, `Wohnungstür: erst geht die Klinke herunter (${zahl(erst)} s), dann kommt das Blatt (${zahl(ab)} s), danach steht sie wieder oben`);
    toene.length = 0; uhr = 0; let zu = null; b.stelle(t.name, 0); laufe(3, 1 / 60, (dt) => { uhr += dt; if (zu === null && t.lauf.x === 0) zu = uhr; });
    pruef(Math.abs(toene.find(([, was]) => was === 'zu')[2] - zu) < 0.04, 'Wohnungstür: der Ton kommt, wenn sie im Schloss ist');
  }
  // Zwei Flügel
  {
    const paare = teile.filter((t) => t.zwilling && t.name < t.zwilling.name), [p] = paare; let ungleich = 0;
    b.stelle(p.name, 1); b.stelle(p.zwilling.name, 1); laufe(0.5, 1 / 60, () => { ungleich = Math.max(ungleich, Math.abs(p.lauf.x - p.zwilling.lauf.x)); });
    b.zurueck(); laufe(3);
    pruef(paare.length > 5 && ungleich > 0.04, `${paare.length} Flügelpaare, der zweite folgt etwas später (${zahl(ungleich)} Abstand)`);
  }
  // Was hinter einer Tür steckt
  {
    let stoss = [];
    for (const q of teile) for (const p of q.vorn) {
      b.stelle(q.name, 1); laufe(5);
      if (q.ist !== 1 || p.ist !== 1) stoss.push(`${q.name} geht nicht auf`);
      let eng = false; b.stelle(p.name, 0); laufe(6, 1 / 60, () => { if (p.lauf.x < 0.5 && q.lauf.x > 0.05) eng = true; });
      if (eng || p.ist || q.ist) stoss.push(`${p.name} und ${q.name}`);
      b.zurueck(); laufe(3);
    }
    pruef(!stoss.length, `nichts Innenliegendes stößt an seine Tür (${teile.flatMap((q) => q.vorn.map((p) => `${q.name.replace(/^[A-Z]+_/, '')} hinter ${p.name.replace(/^[A-Z]+_/, '')}`)).join(', ')}) ${stoss.join(', ')}`);
  }
  // Einem Bruchteil folgen, wie beim Scrollen
  {
    const t = b.teile.get('TUER_Wohnungstuer_Blatt'); let gut = true;
    for (const a of [0, 0.1, 0.4, 0.8, 1, 0.3, 0]) { b.stelle(t.name, a, true); laufe(0.1); if (t.ist !== a || t.lauf.x !== lage(a)) gut = false; }
    pruef(gut, 'eine Tür folgt dem Scrollen genau');
  }
  // Nur Bewegtes kostet Rechenzeit
  { const t0 = performance.now(); for (let i = 0; i < 20000; i++) b.schritt(0.016); const still = (performance.now() - t0) / 20000; for (const t of teile) b.stelle(t.name, t.start ? 0 : 1); const t1 = performance.now(); for (let i = 0; i < 60; i++) b.schritt(0.008); const alle = (performance.now() - t1) / 60; b.zurueck(true); laufe(2);
    pruef(still < 0.05, `in Ruhe ${zahl(still * 1000, 1)} µs je Bild, wenn sich alles zugleich bewegt ${zahl(alle)} ms (grobe Werte)`); }
  b.melde.laut = lautsprecher;
  pruef(!fehler.length, `keine Fehler ${fehler.join()}`);
}
const falsch = faelle.filter(([ok]) => !ok);
document.querySelector('#summe').textContent = falsch.length ? `${falsch.length} von ${faelle.length} Prüfungen fehlgeschlagen` : `Alle ${faelle.length} Prüfungen bestanden`;
window.ergebnis = { gesamt: faelle.length, falsch: falsch.map(([, t]) => t), alle: faelle.map(([, t]) => t) };
