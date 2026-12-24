// Verbindet Ablauflogik, 3D-Wirkung und Bedienfeld. Die Logik läuft vom Laden der Seite an, ein Beispiel stellt nur die Ausgangslage.
import * as THREE from 'three';
import { neueLogik, uhr, ORTE, STD, WOCHENTAGE, TAG } from './logik.js?v=4180c620a6';
import { FREI, SZENARIEN, TERMINE } from './szenarien.js?v=4180c620a6';
import { neuerRauch } from './rauch.js?v=4180c620a6';
import { neueFlammen, neuerRauchkoerper, neueSignale, neueMarkierung } from './effekte.js?v=4180c620a6';

const GERAET = {
  bad: 'GERAET_05_Radar_FP1E', kueche: 'GERAET_10_Bewegung_Kueche', flur: 'GERAET_16_Bewegung_Flur', bettkante: 'GERAET_15_Bewegung_Bett',
  bett: 'GERAET_X4_Bettsensor', tuer: 'GERAET_19_Kontakt_Wohnungstuer', schrank: 'GERAET_14_Kontakt_Medikamente', kamera: 'GERAET_13_Kamera_Medikamente',
  taster: 'GERAET_06_Taster_Abbruch', knopf: 'GERAET_X5_Besuchsknopf',
  rauchFlur: 'GERAET_11_Rauch_Flur', rauchSchlafzimmer: 'GERAET_11_Rauch_Schlafzimmer', rauchGaestezimmer: 'GERAET_X10_Rauch_Gaestezimmer',
  wasser: 'GERAET_12_Wasser_Bad',
};
const LAUTSPRECHER = { flur: 'GERAET_20_Lautsprecher_Flur', schlafzimmer: 'GERAET_21_Lautsprecher_Schlafzimmer' };
// Brandherd: Möbelstück und Höhe
const HERD = { Kueche: ['MOEBEL_Kueche_Topf', 1.0], Wohnzimmer: ['MOEBEL_Wohnzimmer_Ohrensessel', 0.5], Schlafzimmer: ['MOEBEL_Nachttisch', 0.56], Gaestezimmer: ['MOEBEL_Gaestezimmer_Schreibtisch', 0.76], Flur: ['MOEBEL_Kommode', 0.82], Bad: ['MOEBEL_Bad_Waeschekorb', 0.45] };
const PLATZ = { bett: [7.55, 7.3, 0.62], bettkante: [7.35, 6.3], schlafzimmer: [6.9, 5.7], flur: [2.5, 3.9], kueche: [1.1, 1.9], bad: [7.55, 1.55], wohnzimmer: [3.2, 6.9], gaestezimmer: [5.2, 2.2], balkon: [3.65, 9.45], draussen: [-0.75, 3.95] };
const RAUM = { bett: 'Schlafzimmer', bettkante: 'Schlafzimmer', schlafzimmer: 'Schlafzimmer', flur: 'Flur', kueche: 'Kueche', bad: 'Bad', wohnzimmer: 'Wohnzimmer', gaestezimmer: 'Gaestezimmer', balkon: 'Balkon' };
const RAUMORT = { Schlafzimmer: 'schlafzimmer', Flur: 'flur', Kueche: 'kueche', Bad: 'bad', Wohnzimmer: 'wohnzimmer', Gaestezimmer: 'gaestezimmer', Balkon: 'balkon' };
const FRISTNAME = {
  bad: 'Ansage im Bad', herdAnsage: 'Ansage zum Herd', herdAus: 'Herd wird abgeschaltet', sperre: 'Herdsperre endet', laenger: '„Backofen läuft länger“ endet',
  tab10: 'Tabletten prüfen', tab1130: 'Tabletten prüfen', tuer: 'Prüfung der Wohnungstür', stufe: 'Zurück auf Stufe 3', rauchEnde: 'Rauchalarm endet',
};
const LICHT = { schlafzimmer: 'Schlafzimmer', flur: 'Flur', bad: 'Bad' };
const TEMPO = [['auto', 'Auto', 'Zeitraffer läuft, sobald eine Frist läuft'], [1, '1×', 'Echtzeit'], [10, '10×', '10-fach'], [60, '60×', '1 Minute in 1 Sekunde'], [300, '300×', '5 Minuten in 1 Sekunde']];
const EILIG = /^(bad|herdAnsage|herdAus|notfall|tuer|ausfall-.+)$/; // Fristen, auf die man beim Zusehen wartet
const RANDVOLL = { Wanne: 'Wanne läuft über', Waschbecken: 'Waschbecken läuft über', Spuele: 'Spüle ist voll' };
const ZEICHEN = { an: 'M4 2.5h3v11H4zM9 2.5h3v11H9z', aus: 'M4.5 2l9 6-9 6z' };

const el = (tag, mehr = {}, ...kinder) => { const e = Object.assign(document.createElement(tag), mehr); e.append(...kinder.filter((k) => k !== null && k !== undefined)); return e; };
const knopf = (text, tun, klasse = '') => { const b = el('button', { type: 'button', textContent: text, className: klasse }); b.addEventListener('click', tun); return b; };

export function neueSimulation(api) {
  const { szene, kamera, daten, geraete, welt, zustand, bewegung, wasser } = api;
  const $ = (s) => document.querySelector(s);
  let l = null, szenario = FREI, wahl = null, zusatz = new Set(), rauch = null;
  let laeuft = true, tempo = 'auto', eile = null, sprung = null, bremse = 0, lauf = 0, echt = 0, anzeigeAlt = '', antwortenAlt = '';
  let warteschlange = [], spricht = null, sprechRest = 0, wellenUhr = 0, piepUhr = 0;
  let nachrichten = [], pfad = [], warter = [], karteAuf = null, hier = null, puls = 0;
  const zu = new Set(), sichtbar = {}; // weggeklickte Handys, Restzeit der übrigen

  // ---------- 3D ----------
  const signale = neueSignale(szene), markierung = neueMarkierung(), flammen = neueFlammen();
  const rauchkoerper = neuerRauchkoerper(daten, 8);
  const feuerlicht = new THREE.PointLight(0xffa95e, 0, 7, 1.7);
  feuerlicht.shadow.mapSize.setScalar(512); feuerlicht.shadow.bias = -0.004; feuerlicht.shadow.normalBias = 0.03; feuerlicht.shadow.camera.near = 0.05;
  api.punktlichter.push(feuerlicht);
  szene.add(markierung.gruppe, flammen.gruppe, rauchkoerper.gruppe, feuerlicht);

  // Türblätter, Schranktür und Fächer des Dosierers bewegen sich mit.
  const suche = (muster) => [...bewegung.teile.keys()].filter((n) => muster.test(n));
  const schranktuer = suche(/Medikamentenschrank.*_Tuer$/);
  const faecher = suche(/Dosierer.*Klappe_\d$/).sort();
  const tabletten = Array.from({ length: 7 }, (_, i) => szene.getObjectByName(`MOEBEL_Medikamentenschrank_Dosierer_Tabletten_${i + 1}`));
  const tuer = (raum, offen, sofort) => bewegung.stelle(`TUER_${raum}_Blatt`, offen ? 1 : 0, sofort);
  // Fächer vor heute sind schon geleert, ihre Klappen stehen offen.
  function zeigeFaecher(sofort = false) {
    const heute = (l.s.wochentag + Math.floor(l.s.zeit / TAG)) % 7;
    faecher.forEach((n, i) => {
      const leer = i < heute || (i === heute && l.s.fach === 'leer');
      bewegung.stelle(n, leer ? 1 : 0, sofort);
      if (tabletten[i]) tabletten[i].visible = !leer;
    });
  }
  const ortVon = (name) => geraete.get(name)?.mitte;
  const pulsiere = (sensor, farbe = 0x1fb5a8, wahlen) => { const o = ortVon(GERAET[sensor]); if (o) signale.ring(o, farbe, wahlen); };

  // stelle: genauer Platz [x, y] statt der Mitte des Raums
  function setzeMarke(ort, sofort = false, stelle = null) {
    const [x, y, z = 0] = stelle ?? PLATZ[ort], m = markierung.gruppe;
    const ziel = welt(x, y, z + 0.03);
    puls = 5;
    if (sofort) { m.position.copy(ziel); pfad = []; return; }
    // Über die Rundgangspunkte, damit die Markierung durch die Türen läuft.
    const von = [m.position.x, -m.position.z];
    const raumVon = api.raumBei(...von, daten), raumNach = RAUM[ort];
    pfad = [];
    if (raumVon !== raumNach) {
      const a = raumVon ? api.naechsterPunkt(...von, raumVon) : 'eingang', b = raumNach ? api.naechsterPunkt(x, y, raumNach) : 'eingang';
      pfad = api.weg(a, b).map((p) => welt(...api.PUNKTE[p], 0.03));
    }
    pfad.push(ziel);
  }
  // Geschlossene Zimmertüren gehen für die Markierung auf und danach wieder zu.
  const durchgang = daten.tueren.filter(([n]) => n !== 'Wohnungstuer').map(([n, x0, y0, x1, y1]) => ({ name: `TUER_${n.slice(2)}_Blatt`, mitte: welt((x0 + x1) / 2, (y0 + y1) / 2, 0.03), offen: false }));
  function oeffneFuerMarke(p) {
    for (const d of durchgang) {
      const t = bewegung.teile.get(d.name);
      if (!t) continue;
      const nah = pfad.length > 0 && p.distanceTo(d.mitte) < 1.1;
      if (nah && t.soll < 1) { d.offen = true; bewegung.stelle(d.name, 1); } else if (!nah && d.offen) { d.offen = false; bewegung.stelle(d.name, 0); }
    }
  }
  function bewegeMarke(dt) {
    let rest = dt * Math.max(3.2, pfad.length * 1.1);
    const p = markierung.gruppe.position;
    oeffneFuerMarke(p);
    while (pfad.length && rest > 0) {
      const d = p.distanceTo(pfad[0]);
      if (d <= rest) { p.copy(pfad.shift()); rest -= d; } else { p.lerp(pfad[0], rest / d); rest = 0; }
    }
  }

  function gleicheAb() { // Aktoren in 3D nachziehen
    const s = l.s;
    api.setzeNachtlichter({ Schlafzimmer: l.lichtAn('schlafzimmer'), Flur: l.lichtAn('flur'), Bad: l.lichtAn('bad') });
    for (const n of [1, 2, 3, 4]) api.leuchte(`Kochfeld_Sensortasten_Zone_${n}`, s.herdTeile.has(`Zone_${n}`) ? 0xff3a10 : null);
    api.leuchte('Backofen_Sensortasten_Innenlicht', s.herdTeile.has('ofen') ? 0xffb050 : null);
    tuer('Wohnungstuer', s.tuerOffen);
    schranktuer.forEach((n) => bewegung.stelle(n, s.schrankOffen ? 1 : 0));
    zeigeFaecher();
    api.zeichne();
  }

  // ---------- Ereignisse aus der Logik ----------
  function empfange(e) {
    if (e.art === 'stand') return;
    if (e.art === 'sensor') pulsiere(e.sensor, e.sensor.startsWith('rauch') ? 0xff3b30 : 0x1fb5a8, e.sensor.startsWith('rauch') ? { groesse: 0.9 } : undefined);
    if (e.art === 'aktor') {
      if (e.was === 'herd') { const o = ortVon('GERAET_07_Unterverteilung_Herd'); if (o && !l.s.herdStrom) signale.ring(o, 0xffa733, { groesse: 0.6 }); }
      if (['schrank', 'fach', 'tuer'].includes(e.was)) bremse = Math.max(bremse, 2.2); // Handgriffe sollen zu sehen sein
      if (e.was === 'kamera') { const o = ortVon('GERAET_X6_Steckdose_Schrankkamera'); if (o) signale.ring(o, 0xffa733); }
      gleicheAb();
    }
    if (e.art === 'ansage') {
      if (e.dringend) { if (!e.wiederholung || !spricht) { warteschlange = [e]; if (!spricht?.dringend) sprechRest = 0; } }
      else warteschlange.push(e);
      if (!e.wiederholung) { schreibe(e.zeit, `Julias Stimme: „${e.text}“`, 'ansage', e.annahme); halt(); }
    }
    if (e.art === 'meldung') {
      nachrichten.unshift({ ...e, id: Math.random() });
      zu.delete(e.an); sichtbar[e.an] = 25;
      schreibe(e.zeit, `Nachricht an ${e.an}: ${e.text}`, e.ton === 'laut' ? 'warn' : 'nachricht', e.annahme);
      zeigeHandys(); halt();
    }
    if (e.art === 'protokoll') schreibe(e.zeit, e.text, e.klasse, e.annahme);
  }
  // Nach einem wichtigen Ereignis läuft die Zeit kurz langsam, damit man es mitbekommt.
  function halt() { sprung = null; bremse = 2.4; }

  // Was das Wasser meldet. Der Wassermelder steht auf dem Boden neben der Wanne.
  wasser?.hoere((e) => {
    if (e.art === 'melder') l.wasserAn();
    if (e.art === 'trocken') l.wasserAus();
    if (e.art === 'voll' && e.becken === 'Spuele') { schreibe(l.s.zeit, 'Die Spüle ist voll, ihr Überlauf fängt das Wasser auf.', 'info'); halt(); }
    if (e.art === 'ueber') { schreibe(l.s.zeit, `${e.becken === 'Wanne' ? 'Die Badewanne' : 'Das Waschbecken'} läuft über.`, 'warn'); halt(); }
  });

  // ---------- Bedienfeld ----------
  const handys = $('#handys'), sprechblase = $('#ansage'), uhrEl = $('#sim-uhr'), tagEl = $('#sim-tag'), fristEl = $('#sim-frist'), pauseK = $('#sim-pause');
  const beispielEl = $('#beispiel'), wahlEl = $('#beispiel .simwahl'), schritteEl = $('#beispiel .schritte'), margareteEl = $('#margarete .schritte'), standEl = $('#sim-stand'), protokollEl = $('#sim-protokoll');
  const tempoEl = $('#tempo'), stufenEl = $('#sim-stufen'), szenenEl = $('#sim-szenen');
  pauseK.addEventListener('click', () => { laeuft = !laeuft; zeigeStand(); });
  fristEl.querySelector('button').addEventListener('click', () => springe());
  $('#beispiel-ende').addEventListener('click', () => beende());
  $('#handys-zeigen').addEventListener('click', () => { for (const m of nachrichten) { zu.delete(m.an); sichtbar[m.an] = 25; } zeigeHandys(); });
  sprechblase.addEventListener('click', () => { spricht = null; sprechblase.hidden = true; });
  for (const [t, n, titel] of TEMPO) { const b = knopf(n, () => { tempo = t; laeuft = true; zeigeStand(); }); b.dataset.tempo = t; b.title = titel; b.setAttribute('aria-label', titel); tempoEl.append(b); }
  for (const n of [3, 2, 1, 0]) { const b = knopf(`Stufe ${n}`, () => tu((x) => x.setzeStufe(n))); b.dataset.stufe = n; stufenEl.append(b); }
  for (const s of SZENARIEN) { const b = knopf(s.name, () => { starte(s.id); api.menue(false); }); b.dataset.sim = s.id; szenenEl.append(b); }

  const wartend = (sek) => new Promise((ok) => warter.push({ wann: l.s.zeit + sek, ok }));
  async function tu(f) {
    const mein = lauf;
    if (!laeuft) { laeuft = true; }
    const warte = async (sek) => { nachTat(); await wartend(sek); if (mein !== lauf) throw new Error('abgebrochen'); };
    try { await f(l, warte, wahl, simApi); } catch (e) { if (e.message !== 'abgebrochen') throw e; return; }
    if (mein === lauf) nachTat();
  }
  let markenOrt = null, markenStelle = null;
  function nachTat() {
    if (markenOrt !== l.s.ort || markenStelle) { markenOrt = l.s.ort; setzeMarke(l.s.ort, false, markenStelle); markenStelle = null; }
    if (szenario.id === 'medikamente' && l.s.schrankOffen) pfad = [welt(4.1, 6.3, 0.03)];
    gleicheAb(); zeigeStand(); zeigeHandys();
  }

  // ---------- Margarete ----------
  // Wer durch die Wohnung läuft, ist Margarete: Die Sensoren reagieren auf die Kamera. In einem Beispiel bleibt sie eine eigene Person.
  const alsMargarete = () => szenario === FREI && zustand.innen && zustand.modus !== 'ansicht';
  function folgeKamera() {
    if (!alsMargarete()) { hier = null; return; }
    const x = kamera.position.x, y = -kamera.position.z, raum = api.raumBei(x, y, daten);
    if (!RAUMORT[raum]) return;
    const ort = raum === 'Schlafzimmer' && Math.hypot(x - PLATZ.bettkante[0], y - PLATZ.bettkante[1]) < 1.1 ? 'bettkante' : RAUMORT[raum];
    if (ort === hier) return;
    hier = ort;
    if (l.s.ort !== ort) { l.geh(ort); nachTat(); }
  }
  // Von außen gesehen geht sie dorthin, wo man etwas anfasst. Liegt sie reglos da, bleibt sie, wo sie ist.
  function geheZu(raum, x, y, genau = false) {
    if (alsMargarete() || !RAUMORT[raum] || l.s.ort === 'draussen' || (!l.s.aktiv && l.s.ort !== 'bett')) return;
    const da = RAUM[l.s.ort] === raum;
    if (da && l.s.ort === 'bett') return;
    markenStelle = genau ? [x, y] : api.PUNKTE[api.naechsterPunkt(x, y, raum)];
    if (da) l.bewegt(true); else l.geh(RAUMORT[raum]);
  }
  const imRaum = (ort) => ({ flur: 'in den Flur', balkon: 'auf den Balkon' })[ort] ?? ORTE[ort].replace(/^im /, 'ins ').replace(/^in der /, 'in die ');

  const simApi = {
    brennt: () => !!rauch?.ort && !rauch.geloescht,
    loesche() { rauch.loesche(); schreibe(l.s.zeit, 'Das Feuer ist gelöscht, die Wohnung wird gelüftet.', 'gut'); },
    hahnAuf: () => !!wasser?.offen, nass: () => !!wasser?.nass && !wasser.schwappt,
    hahnZu() { wasser.alleZu(); schreibe(l.s.zeit, 'Der Wasserhahn ist zu.', 'info'); },
    wische() { wasser.wische(); l.wasserAus(); schreibe(l.s.zeit, 'Der Boden ist aufgewischt.', 'gut'); },
  };

  function schreibe(zeit, text, klasse, annahme) {
    const li = el('li', { className: klasse }, el('time', { textContent: uhr(zeit) }), el('span', { textContent: text }, ), annahme ? el('em', { textContent: 'Annahme' }) : null);
    protokollEl.prepend(li);
    while (protokollEl.children.length > 80) protokollEl.lastChild.remove();
  }

  function fuelleSchritte(feld, liste) {
    const schluessel = liste.map((x) => x.name).join('|');
    if (feld.dataset.stand === schluessel) return;
    feld.dataset.stand = schluessel;
    feld.replaceChildren(...liste.map((x) => knopf(x.name, () => tu(x.tun))));
  }
  let laeuftAlt = null;
  function zeigeStand() {
    if (!l) return;
    const s = l.s;
    if (laeuftAlt !== laeuft) {
      laeuftAlt = laeuft;
      pauseK.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ZEICHEN[laeuft ? 'an' : 'aus']}"/></svg>`;
      pauseK.setAttribute('aria-label', laeuft ? 'Zeit anhalten' : 'Zeit weiterlaufen lassen');
    }
    if (zustand.nacht === l.hellDraussen()) api.setzeLicht(!l.hellDraussen());
    tempoEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tempo === String(tempo))));
    szenenEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sim === szenario.id)));
    stufenEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.stufe) === l.stufe())));
    const offen = szenario.schritte.filter((x) => x.wenn(l, simApi));
    fuelleSchritte(szenario === FREI ? margareteEl : schritteEl, offen);
    $('#margarete').hidden = szenario !== FREI;
    $('#sim-ort').textContent = alsMargarete() ? 'Du läufst als Margarete durch die Wohnung, die Sensoren reagieren auf dich.' : `Sie ist ${s.ort === 'draussen' ? 'außerhalb der Wohnung' : ORTE[s.ort]}. Ein Klick auf den Boden schickt sie in den Raum.`;
    $('#handys-zeigen').hidden = !nachrichten.some((m) => zu.has(m.an));
    const lichter = Object.keys(LICHT).filter(l.lichtAn).map((r) => LICHT[r]);
    const paare = [
      ['Margarete', s.ort === 'draussen' ? 'außerhalb der Wohnung' : `${ORTE[s.ort]}${s.aktiv || s.ort === 'bett' ? '' : ', reglos'}`],
      ['Radar im Bad', !l.lebt('bad') ? 'antwortet nicht' : !s.badBelegt ? 'niemand da' : s.radarVerloren ? 'verliert sie, gilt als belegt' : s.aktiv && s.ort === 'bad' ? 'Bewegung' : 'da, keine Bewegung'],
      ['Herd', !s.herdStrom ? `ohne Strom bis ${uhr(s.sperreBis)} Uhr` : s.herdAn ? (s.laengerBis ? `an, länger bis ${uhr(s.laengerBis)} Uhr` : 'an') : 'aus'],
      ['Tabletten', s.tabletten === 'genommen' ? `genommen, ${uhr(s.genommenUm)} Uhr` : s.tabletten],
      ['Schrankkamera', !l.kameraStrom() ? 'ohne Strom' : s.schrankOffen ? 'nimmt auf' : 'bereit, nimmt nichts auf'],
      ['Orientierungslicht', lichter.length ? lichter.join(', ') : 'aus'],
      ['Wohnungstür', s.tuerOffen ? 'offen' : 'zu'],
      ['Wassermelder', !l.lebt('wasser') ? 'antwortet nicht' : s.wasser ? 'erkennt Wasser' : 'trocken'],
      ['Rauchmelder', s.rauch.size ? `Alarm: ${[...s.rauch].map((r) => (r === 'Gaestezimmer' ? 'Gästezimmer' : r)).join(', ')}` : 'ruhig'],
    ];
    const text = JSON.stringify(paare);
    const offeneAntworten = nachrichten.map((m) => antworten(m).length).join();
    if (offeneAntworten !== antwortenAlt) { antwortenAlt = offeneAntworten; zeigeHandys(); }
    api.karteNeu();
    if (text !== anzeigeAlt) { anzeigeAlt = text; standEl.replaceChildren(...paare.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])); }
  }
  const zwei = (n) => String(n).padStart(2, '0');
  let uhrAlt = '', fristAlt = '';
  function zeigeUhr() {
    const s = l.s, text = uhr(s.zeit), sek = `:${zwei(Math.floor(s.zeit % 60))}`;
    if (uhrAlt !== text + sek) { uhrAlt = text + sek; uhrEl.replaceChildren(text, el('small', { textContent: sek })); }
    const tag = WOCHENTAGE[(s.wochentag + Math.floor(s.zeit / TAG)) % 7];
    if (tagEl.textContent !== tag) tagEl.textContent = tag;
    const [satz, vor] = fristText() ?? ['', false];
    if (fristAlt === satz) return;
    fristAlt = satz;
    fristEl.hidden = !satz;
    fristEl.firstElementChild.textContent = satz;
    fristEl.lastElementChild.hidden = !vor;
  }
  // Was als Nächstes passiert. Ergebnis: [Satz, lässt sich vorspulen] oder null
  function fristText() {
    const s = l.s, n = l.fristen().filter((f) => FRISTNAME[f.name] || f.name.startsWith('ausfall') || f.name === 'notfall').sort((a, b) => a.wann - b.wann)[0];
    const eilig = n && EILIG.test(n.name), r = n ? Math.max(0, Math.ceil(n.wann - s.zeit)) : Infinity;
    if (!eilig && s.herdAn && s.ort === 'kueche') return [alsMargarete() ? 'Der Herd ist an. Gehst du aus der Küche, zählt die Zeit.' : 'Der Herd ist an. Geht Margarete aus der Küche, zählt die Zeit.', false];
    const w = wasser?.bisVoll();
    if (w && w.rest < (eilig ? r : Infinity)) { const t = Math.ceil(w.rest); return [`${RANDVOLL[w.becken]} in ${zwei(Math.floor(t / 60))}:${zwei(t % 60)}`, true]; }
    if (r > 6.1 * STD) return null;
    const name = n.name === 'notfall' ? { 1: 'Nachricht an Julia', 2: 'Nachricht an Ingrid M.', 3: 'Hausnotrufzentrale' }[s.notfall.stufe] : n.name.startsWith('ausfall') ? 'Meldung zum Sensor' : FRISTNAME[n.name];
    return [r < STD ? `${name} in ${zwei(Math.floor(r / 60))}:${zwei(r % 60)}` : `${name} um ${uhr(n.wann)} Uhr`, true];
  }

  // ---------- Handys ----------
  function antworten(m) {
    const s = l.s, a = [];
    if (m.thema === 'notfall' && s.notfall) {
      if (m.an === 'Julia' && s.notfall.stufe >= 2 && !s.notfall.wer) a.push(['Ich kümmere mich', (x) => x.juliaKuemmert()]);
      if (m.an === 'Ingrid M.' && s.notfall.stufe === 3) { if (!s.notfall.wer) a.push(['Ich sehe nach', (x) => x.ingridKommt()]); a.push(['Ich komme nicht hinein', (x) => x.ingridKommtNichtRein()]); }
    }
    if (m.thema === 'herd' && s.sperreBis !== null) a.push(['Herd freigeben', (x) => x.herdFreigeben()]);
    if (m.thema === 'besuch' && s.anfrage) a.push(['Bestätigen', (x) => x.besuchBestaetigen()], ['Ablehnen', (x) => x.besuchAblehnen()]);
    return a;
  }
  function zeigeHandys() {
    const wer = ['Julia', 'Ingrid M.', 'Hausnotrufzentrale'].filter((w) => !zu.has(w) && nachrichten.some((m) => m.an === w));
    handys.replaceChildren(...wer.map((w) => {
      // Je Thema nur die neueste Nachricht, ältere Stände stehen im Protokoll.
      const alle = nachrichten.filter((m, i) => m.an === w && nachrichten.findIndex((x) => x.an === w && x.thema === m.thema) === i);
      const weg = knopf('×', () => { zu.add(w); if (karteAuf === w) karteAuf = null; zeigeHandys(); zeigeStand(); }, 'weg');
      weg.setAttribute('aria-label', 'Nachricht schließen');
      return el('article', { className: 'handy' },
        el('h3', { textContent: w === 'Hausnotrufzentrale' ? w : `Handy von ${w}` }), weg,
        ...alle.slice(0, 2).map((m, i) => {
          const a = antworten(m);
          return el('div', { className: `meldung ${m.ton === 'laut' ? 'laut' : ''}` },
            el('small', { textContent: `${uhr(m.zeit)} Uhr${m.ton === 'laut' ? ', mit Alarmton' : m.ton === 'ohne Ton' ? ', ohne Ton' : ''}` }),
            el('p', { textContent: m.text }),
            m.antwort ? el('small', { className: 'antwort', textContent: `Antwort: ${m.antwort}` }) : null,
            a.length || m.karte ? el('div', { className: 'antworten' }, ...a.map(([t, f]) => knopf(t, () => { m.antwort = t; tu(f); })), m.karte && i === 0 ? knopf(karteAuf === w ? 'Karte schließen' : 'Karte öffnen', () => { karteAuf = karteAuf === w ? null : w; zeigeHandys(); }) : null) : null,
            m.karte && i === 0 && karteAuf === w ? alarmkarte() : null);
        }));
    }));
  }
  // Nachrichten, auf die niemand antworten muss, verschwinden von selbst. Im Protokoll stehen sie weiter.
  function raeumeHandys(dt) {
    let weg = false;
    for (const w in sichtbar) {
      if (zu.has(w) || karteAuf === w || handys.matches(':hover, :focus-within') || nachrichten.some((m) => m.an === w && antworten(m).length)) continue;
      if ((sichtbar[w] -= dt) <= 0) { zu.add(w); delete sichtbar[w]; weg = true; }
    }
    if (weg) { zeigeHandys(); zeigeStand(); }
  }
  function alarmkarte() {
    const NS = 'http://www.w3.org/2000/svg', H = daten.innenmass[1];
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `-0.4 -0.4 ${daten.innenmass[0] + 0.8} ${H + 0.8}`);
    svg.setAttribute('class', 'alarmkarte'); svg.setAttribute('role', 'img');
    const neu = (art, mehr, text) => { const e = document.createElementNS(NS, art); for (const k in mehr) e.setAttribute(k, mehr[k]); if (text) e.textContent = text; svg.append(e); };
    const beschriftung = [];
    for (const [r, [x0, y0, x1, y1]] of Object.entries(daten.raeume)) {
      const melder = l.s.rauchOrte.includes(api.RAUMNAMEN[r]);
      neu('rect', { x: x0, y: H - y1, width: x1 - x0, height: y1 - y0, class: melder ? 'brand' : 'raum' });
      beschriftung.push([(x0 + x1) / 2, H - y1 + 0.42, api.RAUMNAMEN[r]]);
    }
    for (const [x0, y0, x1, y1] of daten.waende) neu('rect', { x: x0, y: H - y1, width: x1 - x0, height: y1 - y0, class: 'mauer' });
    for (const [x, y, t] of beschriftung) neu('text', { x, y, 'text-anchor': 'middle' }, t);
    for (const r of l.s.rauchOrte) {
      const o = ortVon({ Flur: GERAET.rauchFlur, Schlafzimmer: GERAET.rauchSchlafzimmer, Gästezimmer: GERAET.rauchGaestezimmer }[r]);
      if (o) neu('path', { d: `M${o.x} ${H + o.z - 0.34} l0.36 0.62 h-0.72 z`, class: 'melder' });
    }
    const z = l.s.zuletzt;
    let satz = 'Standort unbekannt';
    if (z) { const [x, y] = PLATZ[z.sensor]; neu('circle', { cx: x, cy: H - y, r: 0.26, class: 'person' }); satz = l.standort(); }
    svg.setAttribute('aria-label', `Rauchmelder ${l.s.rauchOrte.join(', ')}. Margarete ${satz}`);
    return el('figure', {}, svg, el('figcaption', {}, el('span', { className: 'z-melder', textContent: `Rauchmelder: ${l.s.rauchOrte.join(', ') || 'keiner'}` }), el('span', { className: 'z-person', textContent: `Margarete ${satz}` })));
  }

  // ---------- Ansagen ----------
  function sprichWeiter(dt) {
    if (spricht) {
      sprechRest -= dt; wellenUhr -= dt;
      if (wellenUhr <= 0) {
        wellenUhr = 0.42;
        for (const o of spricht.orte) { const p = ortVon(LAUTSPRECHER[o]); if (p) signale.ring(p, 0xffb648, { groesse: 0.75, dauer: 1.3 }); }
      }
      if (sprechRest > 0) return;
      spricht = null; sprechblase.hidden = true;
    }
    if (warteschlange.length) {
      spricht = warteschlange.shift();
      sprechRest = Math.min(6, 2 + spricht.text.length * 0.045); wellenUhr = 0;
      sprechblase.hidden = false;
      sprechblase.classList.toggle('kurz', spricht.wiederholung);
      sprechblase.querySelector('p').textContent = spricht.wiederholung ? 'Die Durchsage läuft weiter.' : `„${spricht.text}“`;
      sprechblase.querySelector('small').textContent = `Julias Stimme, ${spricht.orte.map((o) => (o === 'flur' ? 'Flur' : 'Schlafzimmer')).join(' und ')}${spricht.annahme ? ' (Annahme)' : ''}`;
    }
  }

  // ---------- Ablauf ----------
  // Setzt die Wohnung in die Ausgangslage und lässt die Logik neu anlaufen.
  function beginne(neu, tempoNeu) {
    lauf++;
    l = neueLogik(neu);
    l.hoere(empfange);
    nachrichten = []; warteschlange = []; spricht = null; warter = []; sprung = null; bremse = 0; karteAuf = null; hier = null; eile = null; markenStelle = null; pfad = [];
    zu.clear();
    sprechblase.hidden = true; protokollEl.replaceChildren(); signale.leere();
    tempo = tempoNeu; laeuft = true; lauf++;
    rauch = neuerRauch(daten);
    feuerOrt = null;
    bewegung.zurueck(); wasser?.zurueck();
    zeigeFaecher(true);
  }
  function zeigeAnfang() {
    beispielEl.hidden = szenario === FREI;
    document.body.classList.toggle('beispiel', szenario !== FREI);
    szenenEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sim === szenario.id)));
    setzeMarke(l.s.ort, true); markenOrt = l.s.ort;
    gleicheAb(); zeigeStand(); zeigeHandys(); zeigeUhr();
  }
  // Freier Betrieb: Uhrzeit und Wochentag stimmen beim Öffnen der Seite, im Dunkeln beginnt es am Vormittag.
  function frei(zeit = null) {
    const j = new Date(), jetzt = j.getHours() * STD + j.getMinutes() * 60 + j.getSeconds(), wochentag = (j.getDay() + 6) % 7;
    const start = zeit ?? (jetzt >= 8 * STD && jetzt < 16.5 * STD ? jetzt : 9.5 * STD), nachts = start >= 21 * STD || start < 6.5 * STD;
    szenario = FREI; wahl = null; zusatz = new Set();
    beginne({ start, ort: nachts ? 'bett' : 'wohnzimmer', wochentag, termin: TERMINE[wochentag] ?? '' }, 'auto');
    zeigeAnfang();
  }
  function beende() { frei(l.s.zeit % TAG); }
  function starte(id) {
    const neu = szenario.id !== id;
    szenario = SZENARIEN.find((s) => s.id === id);
    if (neu) { wahl = szenario.wahl?.start ?? null; zusatz = new Set(); }
    const nachtsBrand = szenario.id === 'rauch' && zusatz.has('nachts');
    beginne({ start: nachtsBrand ? 2 * STD : szenario.start, ort: nachtsBrand ? 'bett' : szenario.ort, wochentag: szenario.id === 'morgen' ? Number(wahl) : 2, termin: szenario.id === 'morgen' ? TERMINE[wahl] : TERMINE[2] }, szenario.tempo);
    beispielEl.querySelector('h2').textContent = szenario.titel; beispielEl.querySelector('p').textContent = szenario.text;
    baueWahl();
    schreibe(l.s.zeit, szenario.text, 'info');
    if (szenario.id === 'rauch') entzuende(wahl);
    zeigeAnfang();
    api.fahreZu(szenario.ansicht);
    if (szenario.los) tu(szenario.los);
  }
  let feuerOrt = null;
  function entzuende(raum) {
    const [moebel, hoehe] = HERD[raum], o = szene.getObjectByName(moebel);
    const m = o ? new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()) : welt(...PLATZ[raum.toLowerCase()]);
    feuerOrt = new THREE.Vector3(m.x, hoehe, m.z);
    flammen.gruppe.position.copy(feuerOrt);
    feuerlicht.position.set(m.x, hoehe + 0.55, m.z);
    if (raum === 'Kueche') { feuerlicht.position.x += 0.35; if (!zusatz.has('nachts')) l.herdEin(); }
    rauch.entzuende(raum);
    if (zusatz.has('zu') && raum !== 'Flur') { rauch.zu.add(raum); tuer(raum, false); }
    api.schattenNeu();
  }
  function baueWahl() {
    const teile = [];
    if (szenario.wahl) {
      const s = el('select', { ariaLabel: szenario.wahl.name }, ...szenario.wahl.werte.map(([w, n]) => el('option', { value: w, textContent: n, selected: w === wahl })));
      s.addEventListener('change', () => { wahl = s.value; starte(szenario.id); });
      teile.push(el('label', { textContent: `${szenario.wahl.name} ` }, s));
    }
    for (const [id, name] of szenario.zusatz ?? []) {
      const c = el('input', { type: 'checkbox', checked: zusatz.has(id) });
      c.addEventListener('change', () => { if (c.checked) zusatz.add(id); else zusatz.delete(id); starte(szenario.id); });
      teile.push(el('label', { className: 'haken' }, c, name));
    }
    wahlEl.replaceChildren(...teile);
  }

  // Springt zügig bis zur nächsten Wirkung, das ist zugleich der Knopf für "niemand reagiert".
  function springe() {
    if (sprung !== null) return;
    const w = wasser?.bisVoll(), f = Math.min(l.naechste() ?? Infinity, w ? l.s.zeit + w.rest + 30 : Infinity);
    const brennt = simApi.brennt() && !l.s.rauchAlarm;
    sprung = { bis: brennt ? l.s.zeit + 900 : f < Infinity ? f : l.s.zeit + 600, rest: 1.1 };
    bremse = 0; laeuft = true;
  }
  // Auto: Echtzeit, und sobald eine Frist läuft, so schnell, dass sie in etwa zehn Sekunden da ist.
  function schnelle() {
    if (tempo !== 'auto') return tempo;
    const w = wasser?.bisVoll(), liste = l.fristen().filter((x) => EILIG.test(x.name));
    if (w) liste.push({ name: `wasser-${w.becken}`, wann: l.s.zeit + w.rest });
    const f = liste.sort((a, b) => a.wann - b.wann)[0];
    if (!f) { eile = null; return wasser?.laeuftUeber && !l.s.wasser ? 4 : wasser?.schwappt && !wasser.offen ? 8 : 1; }
    if (eile?.name !== f.name || Math.abs(eile.wann - f.wann) > (f.name.startsWith('wasser') ? 40 : 0)) eile = { ...f, tempo: Math.min(90, Math.max(4, (f.wann - l.s.zeit) / 10)) };
    return eile.tempo;
  }
  const qualmt = () => Object.values(rauch.dicke).some((d) => d > 0.001);
  function laufeZeit(sek) {
    // In Teilschritten, damit Rauch, Handlungen und Fristen in der richtigen Reihenfolge kommen.
    const luft = rauch.glut > 0 || simApi.brennt() || qualmt();
    const ende = l.s.zeit + sek, nass = wasser?.laeuft();
    while (l.s.zeit < ende - 1e-6) {
      const halte = [...warter.map((w) => w.wann), l.naechste() ?? Infinity].filter((t) => t > l.s.zeit);
      const bis = Math.min(ende, ...halte, luft || nass ? l.s.zeit + 1 : ende);
      const dt = bis - l.s.zeit;
      l.vor(dt);
      wasser?.rechne(dt);
      if (luft) rauch.schritt(dt, (raum, an) => (an ? l.rauchAn(raum) : l.rauchAus(raum)));
      const faellig = warter.filter((w) => w.wann <= l.s.zeit + 1e-6);
      if (faellig.length) { warter = warter.filter((w) => !faellig.includes(w)); faellig.forEach((w) => w.ok()); return; }
      if (bremse > 0) return; // Ereignis eingetreten: hier anhalten
    }
  }

  // Wird je Bild aufgerufen. Gibt zurück, ob sich etwas bewegt.
  function schritt(dt) {
    if (!l) return false;
    echt += dt;
    if (sprung) {
      // Durch eine Handlung kann eine frühere Frist dazugekommen sein.
      const frueher = l.naechste();
      if (frueher !== null && frueher < sprung.bis) sprung = { bis: frueher, rest: 1.1 };
      const f = Math.min(1, dt / Math.max(0.05, sprung.rest)), weit = (sprung.bis - l.s.zeit) * f;
      sprung.rest -= dt;
      laufeZeit(Math.max(0.5, weit));
      if (sprung && l.s.zeit >= sprung.bis - 0.01) sprung = null;
      zeigeStand();
    } else if (laeuft) {
      bremse = Math.max(0, bremse - dt);
      const mal = schnelle();
      laufeZeit(dt * (bremse > 0 ? Math.min(mal, 2) : mal));
    }
    folgeKamera();
    zeigeUhr();
    raeumeHandys(dt);
    if ((standUhr -= dt) <= 0) { standUhr = 0.25; zeigeStand(); }
    sprichWeiter(dt);
    if (l.s.rauch.size && (piepUhr -= dt) <= 0) { piepUhr = 0.8; for (const r of l.s.rauch) pulsiere(`rauch${r}`, 0xff3b30, { groesse: 0.8, dauer: 0.9 }); }

    bewegeMarke(dt);
    puls = Math.max(0, puls - dt);
    markierung.gruppe.visible = !alsMargarete();
    markierung.schritt(echt, l.s.aktiv || l.s.ort === 'draussen', puls > 0);
    const signal = signale.schritt(dt, kamera);
    flammen.schritt(echt, rauch.glut, zustand.innen);
    rauchkoerper.schritt(echt, rauch, feuerOrt, kamera, zustand.nacht ? 0.32 : 1, zustand.innen);
    feuerlicht.intensity = rauch.glut * (zustand.nacht ? 0.75 : 0.55) * (5.5 + 1.6 * Math.sin(echt * 13.1) * Math.sin(echt * 7.7) + 1.1 * Math.sin(echt * 23.7));
    nebel();
    const fliesst = wasser?.schritt(dt);
    return fliesst || signal || pfad.length > 0 || (puls > 0 && markierung.gruppe.visible) || rauch.glut > 0 || qualmt();
  }
  let standUhr = 0;
  function nebel() {
    let dichte = 0;
    if (zustand.innen) {
      const raum = api.raumBei(kamera.position.x, -kamera.position.z, daten);
      const d = raum ? rauch.dicke[raum] ?? 0 : 0;
      dichte = Math.min(0.75, Math.max(0, d - 0.35) * 0.55);
    }
    szene.fog.density = dichte;
    szene.fog.color.set(zustand.nacht ? 0x1a191b : 0x77736f);
  }

  // Nur das Fach von heute lässt sich leeren, und nur bei offenem Schrank.
  const heutigesFach = () => faecher[(l.s.wochentag + Math.floor(l.s.zeit / TAG)) % 7];
  const gesperrt = (t) => !!l && faecher.includes(t.name) && !(t.name === heutigesFach() && l.s.fach === 'voll' && l.s.schrankOffen);
  // Türen und Schränke, die in den Abläufen etwas bedeuten, laufen über die Logik. Ergebnis: schon erledigt?
  const tat = (f) => { f(l); nachTat(); return true; };
  function griff(t) {
    if (!l) return false;
    if (gesperrt(t)) return true;
    if (t.tuer === 'Wohnungstuer') return tat((x) => (x.s.tuerOffen ? x.tuerZu() : x.tuerAuf()));
    if (schranktuer.includes(t.name)) return tat((x) => (x.s.schrankOffen ? x.schrankZu() : x.schrankAuf()));
    if (t.name === heutigesFach()) return tat((x) => x.nimmTabletten());
    if (wasser?.gehoert(t.name)) {
      const satz = wasser.klick(t.name);
      if (satz) schreibe(l.s.zeit, satz, 'info');
      bremse = Math.max(bremse, 2.5); sprung = null; // erst ist der Strahl zu sehen, dann läuft die Zeit schneller
      nachTat();
      return true;
    }
    if (t.tuer in rauch.dicke) {
      const zu = t.soll > 0.5;
      if (zu) rauch.zu.add(t.tuer); else rauch.zu.delete(t.tuer);
      if (rauch.ort) schreibe(l.s.zeit, `Tür ${api.RAUMNAMEN[t.tuer]} ${zu ? 'zu: Der Rauch zieht nur noch durch die Ritzen.' : 'offen: Der Rauch kann in den Flur ziehen.'}`, 'info');
    }
    return false;
  }
  // Was ein Klick am Gerät selbst tut. teil: Kochplatte. Ergebnis: { text, tun, raum } oder null
  function bedienung(name, teil = 'Zone_1') {
    if (!l) return null;
    const licht = /Orientierungslicht_(\w+)/.exec(name)?.[1], s = l.s;
    if (licht) return { raum: licht, text: `Orientierungslicht ${l.lichtAn(licht.toLowerCase()) ? 'ausschalten' : 'einschalten'}`, tun: (x) => x.lichtschalter(licht.toLowerCase()) };
    if (name === GERAET.taster) return { raum: 'Bad', text: 'Taster drücken', tun: (x) => x.taster() };
    if (name === GERAET.knopf) return { raum: 'Flur', text: 'Knopf „Ich habe Besuch“ drücken', tun: (x) => x.besuchsknopf() };
    if (!/Kochfeld|Backofen/.test(name)) return null;
    const t = /Backofen/.test(name) ? 'ofen' : teil, an = s.herdTeile.has(t);
    return { raum: 'Kueche', text: `${t === 'ofen' ? 'Backofen' : 'Kochplatte'} ${an ? 'ausschalten' : 'einschalten'}`, tun: (x) => (an ? x.herdAus(t) : x.herdEin(t)) };
  }
  function bediene(name, teil) {
    const b = bedienung(name, teil), m = ortVon(name);
    if (!b) return false;
    geheZu(b.raum, m.x, -m.z);
    return tat(b.tun);
  }

  return {
    schritt, starte, frei, beende, griff, gesperrt, bedienung, bediene,
    // Wer etwas anfasst, ist Margarete.
    beruehre(raum, x, y) { if (l) { geheZu(raum, x, y); nachTat(); } },
    schicke(raum, x, y) { if (l) { geheZu(raum, x, y, true); nachTat(); } },
    istIn: (raum) => RAUM[l.s.ort] === raum,
    zielText: (raum) => (alsMargarete() || !RAUMORT[raum] ? '' : `Margarete ${RAUM[l.s.ort] === raum ? 'hierher' : imRaum(RAUMORT[raum])} schicken`),
    stelleTageszeit(nacht) {
      if (l.hellDraussen() !== nacht) return;
      l.s.hellVorgabe = null;
      const ort = nacht ? 'bett' : l.s.ort === 'bett' ? 'wohnzimmer' : l.s.ort;
      l.stelleUhr((nacht ? 22.5 : 9.5) * STD, ort);
      hier = null; markenOrt = l.s.ort; eile = null;
      setzeMarke(ort, true);
      gleicheAb(); zeigeStand(); zeigeUhr();
    },
    qualitaet(q) { rauchkoerper.baue({ hoch: 28, mittel: 16, niedrig: 8 }[q]); api.zeichne(); },
    get logik() { return l; }, get rauch() { return rauch; }, get szenario() { return szenario; }, springe, pulsiere,
    pause(an) { laeuft = !an; }, tempo(t) { tempo = t; },
  };
}
