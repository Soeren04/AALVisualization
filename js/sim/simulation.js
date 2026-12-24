// Verbindet Ablauflogik, 3D-Wirkung und Bedienfeld.
import * as THREE from 'three';
import { neueLogik, uhr, imFenster, ORTE, ZEITEN, STD, WOCHENTAGE, TAG } from './logik.js';
import { SZENARIEN, TERMINE } from './szenarien.js';
import { neuerRauch } from './rauch.js';
import { neueFlammen, neuerRauchkoerper, neueSignale, neueMarkierung } from './effekte.js';

const GERAET = {
  bad: 'GERAET_05_Radar_FP1E', kueche: 'GERAET_10_Bewegung_Kueche', flur: 'GERAET_16_Bewegung_Flur', bettkante: 'GERAET_15_Bewegung_Bett',
  bett: 'GERAET_X4_Bettsensor', tuer: 'GERAET_19_Kontakt_Wohnungstuer', schrank: 'GERAET_14_Kontakt_Medikamente', kamera: 'GERAET_13_Kamera_Medikamente',
  taster: 'GERAET_06_Taster_Abbruch', knopf: 'GERAET_X5_Besuchsknopf',
  rauchFlur: 'GERAET_11_Rauch_Flur', rauchSchlafzimmer: 'GERAET_11_Rauch_Schlafzimmer', rauchGaestezimmer: 'GERAET_X10_Rauch_Gaestezimmer',
};
const LAUTSPRECHER = { flur: 'GERAET_20_Lautsprecher_Flur', schlafzimmer: 'GERAET_21_Lautsprecher_Schlafzimmer' };
// Brandherd: Möbelstück und Höhe
const HERD = { Kueche: ['MOEBEL_Kueche_Topf', 1.0], Wohnzimmer: ['MOEBEL_Wohnzimmer_Ohrensessel', 0.5], Schlafzimmer: ['MOEBEL_Nachttisch', 0.56], Gaestezimmer: ['MOEBEL_Gaestezimmer_Schreibtisch', 0.76], Flur: ['MOEBEL_Kommode', 0.82], Bad: ['MOEBEL_Bad_Waeschekorb', 0.45] };
const PLATZ = { bett: [7.55, 7.3, 0.62], bettkante: [7.35, 6.3], schlafzimmer: [6.9, 5.7], flur: [2.5, 3.9], kueche: [1.1, 1.9], bad: [7.55, 1.55], wohnzimmer: [3.2, 6.9], gaestezimmer: [5.2, 2.2], draussen: [-0.75, 3.95] };
const RAUM = { bett: 'Schlafzimmer', bettkante: 'Schlafzimmer', schlafzimmer: 'Schlafzimmer', flur: 'Flur', kueche: 'Kueche', bad: 'Bad', wohnzimmer: 'Wohnzimmer', gaestezimmer: 'Gaestezimmer' };
const FRISTNAME = {
  bad: 'Ansage im Bad', herdAnsage: 'Ansage zum Herd', herdAus: 'Herd wird abgeschaltet', sperre: 'Herdsperre endet', laenger: '„Backofen läuft länger“ endet',
  tab10: 'Tabletten prüfen', tab1130: 'Tabletten prüfen', tuer: 'Prüfung der Wohnungstür', stufe: 'zurück auf Stufe 3', rauchEnde: 'Rauchalarm endet',
};
const LICHT = { schlafzimmer: 'Schlafzimmer', flur: 'Flur', bad: 'Bad' };
const TEMPO = [[1, 'Echtzeit'], [10, '10-fach'], [60, '1 min = 1 s'], [300, '5 min = 1 s']];

const el = (tag, mehr = {}, ...kinder) => { const e = Object.assign(document.createElement(tag), mehr); e.append(...kinder.filter((k) => k !== null && k !== undefined)); return e; };
const knopf = (text, tun, klasse = '') => { const b = el('button', { type: 'button', textContent: text, className: klasse }); b.addEventListener('click', tun); return b; };

export function neueSimulation(api) {
  const { szene, kamera, daten, geraete, welt, zustand } = api;
  const $ = (s) => document.querySelector(s);
  let l = null, szenario = null, wahl = null, zusatz = new Set(), rauch = null;
  let laeuft = false, tempo = 60, sprung = null, bremse = 0, lauf = 0, echt = 0, anzeigeAlt = '', antwortenAlt = '';
  let warteschlange = [], spricht = null, sprechRest = 0, wellenUhr = 0, piepUhr = 0;
  let nachrichten = [], pfad = [], warter = [], karteAuf = null;

  // ---------- 3D ----------
  const signale = neueSignale(szene), markierung = neueMarkierung(), flammen = neueFlammen();
  const rauchkoerper = neuerRauchkoerper(daten, 8);
  const feuerlicht = new THREE.PointLight(0xffa95e, 0, 7, 1.7);
  feuerlicht.shadow.mapSize.setScalar(512); feuerlicht.shadow.bias = -0.004; feuerlicht.shadow.normalBias = 0.03; feuerlicht.shadow.camera.near = 0.05;
  api.punktlichter.push(feuerlicht);
  const platte = new THREE.Mesh(new THREE.CircleGeometry(0.1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff4a1c, transparent: true, opacity: 0, toneMapped: false, depthWrite: false }));
  platte.position.copy(welt(0.17, 1.34, 0.9235));
  szene.add(markierung.gruppe, flammen.gruppe, rauchkoerper.gruppe, feuerlicht, platte);

  // Türblätter, Schranktür und Fächer des Dosierers bewegen sich mit.
  const { bewegung } = api;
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

  function setzeMarke(ort, sofort = false) {
    const [x, y, z = 0] = PLATZ[ort], m = markierung.gruppe;
    const ziel = welt(x, y, z + 0.03);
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
    const nacht = !l.hellDraussen();
    if (zustand.nacht !== nacht) api.setzeLicht(nacht);
    platte.material.opacity = s.herdAn ? 0.8 : 0;
    api.leuchte('GERAET_X8_Kochfeld_Sensortasten', s.herdAn ? 0xff3a10 : null);
    api.leuchte('GERAET_X9_Backofen_Sensortasten', s.herdAn ? 0xffb050 : null);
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
      schreibe(e.zeit, `Nachricht an ${e.an}: ${e.text}`, e.ton === 'laut' ? 'warn' : 'nachricht', e.annahme);
      zeigeHandys(); halt();
    }
    if (e.art === 'protokoll') schreibe(e.zeit, e.text, e.klasse, e.annahme);
  }
  // Nach einem wichtigen Ereignis läuft die Zeit kurz langsam, damit man es mitbekommt.
  function halt() { sprung = null; bremse = 2.4; }

  // ---------- Bedienfeld ----------
  const feld = $('#simulation'), handys = $('#handys'), sprechblase = $('#ansage');
  const uhrEl = el('strong', { id: 'sim-uhr' }), tagEl = el('span'), fristEl = el('p', { id: 'sim-frist' });
  const pauseK = knopf('Start', () => { laeuft = !laeuft; zeigeStand(); }, 'haupt');
  const weiterK = knopf('Nächstes Ereignis', () => springe());
  const neuK = knopf('Zurücksetzen', () => starte(szenario.id));
  const tempoEl = el('div', { className: 'wahl', role: 'group', ariaLabel: 'Zeitraffer' }, ...TEMPO.map(([t, n]) => { const b = knopf(n, () => { tempo = t; laeuft = true; zeigeStand(); }); b.dataset.tempo = t; return b; }));
  const titelEl = el('h2'), textEl = el('p', { className: 'leise' }), wahlEl = el('div', { className: 'simwahl' }), schritteEl = el('div', { className: 'knoepfe breit' });
  const standEl = el('dl', { id: 'sim-stand' }), stufenEl = el('div', { className: 'wahl', role: 'group', ariaLabel: 'Sicherheitsstufe' }, ...[3, 2, 1, 0].map((n) => { const b = knopf(`Stufe ${n}`, () => tu((x) => x.setzeStufe(n))); b.dataset.stufe = n; return b; }));
  const protokollEl = el('ol', { id: 'sim-protokoll' });
  const lichtEl = el('div', { className: 'wahl', role: 'group', ariaLabel: 'Orientierungslichter von Hand' }, ...['schlafzimmer', 'flur', 'bad'].map((r) => { const b = knopf(LICHT[r], () => tu((x) => x.lichtschalter(r))); b.dataset.lichtort = r; return b; }));
  const szenenEl = el('div', { className: 'knoepfe', id: 'sim-szenen' }, ...SZENARIEN.map((s) => { const b = knopf(s.name, () => starte(s.id)); b.dataset.sim = s.id; return b; }));
  feld.append(
    el('section', {}, szenenEl),
    el('section', { className: 'simkopf' }, titelEl, textEl, wahlEl),
    el('section', { className: 'simuhr' }, el('div', { className: 'uhrzeile' }, uhrEl, tagEl), fristEl, el('div', { className: 'steuer' }, pauseK, weiterK, neuK)),
    el('section', { className: 'simtempo' }, tempoEl),
    el('section', {}, el('h2', { textContent: 'Was tut Margarete?' }), schritteEl),
    el('section', {}, el('h2', { textContent: 'Orientierungslichter von Hand' }), lichtEl, el('p', { className: 'leise', textContent: 'Schaltet ein Ablauf das Licht, ist es danach wieder wie vorher.' })),
    el('section', {}, el('h2', { textContent: 'Sicherheitsstufe (stellt Julia ein)' }), stufenEl),
    el('section', {}, el('h2', { textContent: 'Stand' }), standEl),
    el('section', {}, el('h2', { textContent: 'Protokoll' }), protokollEl),
    el('p', { className: 'leise', textContent: 'Simulation ohne Verbindung zu echten Geräten. Der Punkt am Boden zeigt, wo Margarete ist. Das System selbst kennt nur den Ort des letzten Sensors.' }),
  );

  const wartend = (sek) => new Promise((ok) => warter.push({ wann: l.s.zeit + sek, ok }));
  async function tu(f) {
    const mein = lauf;
    if (!laeuft) { laeuft = true; }
    const warte = async (sek) => { nachTat(); await wartend(sek); if (mein !== lauf) throw new Error('abgebrochen'); };
    try { await f(l, warte, wahl, simApi); } catch (e) { if (e.message !== 'abgebrochen') throw e; return; }
    if (mein === lauf) nachTat();
  }
  let markenOrt = null;
  function nachTat() {
    if (markenOrt !== l.s.ort) { markenOrt = l.s.ort; setzeMarke(l.s.ort); }
    if (szenario.id === 'medikamente' && l.s.schrankOffen) pfad = [welt(4.1, 6.3, 0.03)];
    gleicheAb(); zeigeStand(); zeigeHandys();
  }
  const simApi = {
    brennt: () => !!rauch?.ort && !rauch.geloescht,
    loesche() { rauch.loesche(); schreibe(l.s.zeit, 'Das Feuer ist gelöscht, die Wohnung wird gelüftet.', 'gut'); },
  };

  function schreibe(zeit, text, klasse, annahme) {
    const li = el('li', { className: klasse }, el('time', { textContent: uhr(zeit) }), el('span', { textContent: text }, ), annahme ? el('em', { textContent: 'Annahme' }) : null);
    protokollEl.prepend(li);
    while (protokollEl.children.length > 80) protokollEl.lastChild.remove();
  }

  function zeigeStand() {
    if (!l) return;
    const s = l.s;
    pauseK.textContent = laeuft ? 'Pause' : 'Weiter';
    tempoEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.tempo) === tempo)));
    szenenEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sim === szenario.id)));
    stufenEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.stufe) === l.stufe())));
    const offen = szenario.schritte.filter((x) => x.wenn(l, simApi));
    const schluessel = offen.map((x) => x.name).join('|');
    if (schritteEl.dataset.stand !== schluessel) {
      schritteEl.dataset.stand = schluessel;
      schritteEl.replaceChildren(...offen.map((x) => knopf(x.name, () => tu(x.tun))));
    }
    const lichter = Object.keys(LICHT).filter(l.lichtAn).map((r) => LICHT[r]);
    lichtEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(l.lichtAn(b.dataset.lichtort))));
    const paare = [
      ['Margarete', s.ort === 'draussen' ? 'außerhalb der Wohnung' : `${ORTE[s.ort]}${s.aktiv || s.ort === 'bett' ? '' : ', reglos'}`],
      ['Radar im Bad', !l.lebt('bad') ? 'antwortet nicht' : !s.badBelegt ? 'niemand da' : s.radarVerloren ? 'verliert sie, gilt als belegt' : s.aktiv && s.ort === 'bad' ? 'Bewegung' : 'da, keine Bewegung'],
      ['Herd', !s.herdStrom ? `ohne Strom bis ${uhr(s.sperreBis)} Uhr` : s.herdAn ? (s.laengerBis ? `an, länger bis ${uhr(s.laengerBis)} Uhr` : 'an') : 'aus'],
      ['Tabletten', s.tabletten === 'genommen' ? `genommen, ${uhr(s.genommenUm)} Uhr` : s.tabletten],
      ['Schrankkamera', !l.kameraStrom() ? 'ohne Strom' : s.schrankOffen ? 'nimmt auf' : 'bereit, nimmt nichts auf'],
      ['Orientierungslicht', lichter.length ? lichter.join(', ') : 'aus'],
      ['Wohnungstür', s.tuerOffen ? 'offen' : 'zu'],
      ['Rauchmelder', s.rauch.size ? `Alarm: ${[...s.rauch].map((r) => (r === 'Gaestezimmer' ? 'Gästezimmer' : r)).join(', ')}` : 'ruhig'],
    ];
    const text = JSON.stringify(paare);
    const offeneAntworten = nachrichten.map((m) => antworten(m).length).join();
    if (offeneAntworten !== antwortenAlt) { antwortenAlt = offeneAntworten; zeigeHandys(); }
    api.karteNeu();
    if (text !== anzeigeAlt) { anzeigeAlt = text; standEl.replaceChildren(...paare.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])); }
  }
  function zeigeUhr() {
    const s = l.s;
    uhrEl.textContent = `${uhr(s.zeit)}:${String(Math.floor(s.zeit % 60)).padStart(2, '0')}`;
    tagEl.textContent = WOCHENTAGE[(s.wochentag + Math.floor(s.zeit / TAG)) % 7];
    const n = l.fristen().filter((f) => (FRISTNAME[f.name] && (!f.name.startsWith('tab') || szenario.id === 'medikamente')) || f.name.startsWith('ausfall') || f.name === 'notfall').sort((a, b) => a.wann - b.wann)[0];
    if (!n || n.wann - s.zeit > 6.1 * STD) { fristEl.textContent = 'Keine Frist läuft.'; return; }
    const r = Math.max(0, Math.ceil(n.wann - s.zeit)), h = Math.floor(r / 3600);
    const name = n.name === 'notfall' ? { 1: 'Nachricht an Julia', 2: 'Nachricht an Ingrid M.', 3: 'Hausnotrufzentrale' }[s.notfall.stufe] : n.name.startsWith('ausfall') ? 'Meldung zum Sensor' : FRISTNAME[n.name];
    fristEl.textContent = `${name} in ${h ? `${h} h ` : ''}${String(Math.floor((r % 3600) / 60)).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}`;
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
    const wer = ['Julia', 'Ingrid M.', 'Hausnotrufzentrale'];
    handys.replaceChildren(...wer.filter((w) => w !== 'Hausnotrufzentrale' || nachrichten.some((m) => m.an === w)).map((w) => {
      // Je Thema nur die neueste Nachricht, ältere Stände stehen im Protokoll.
      const alle = nachrichten.filter((m, i) => m.an === w && nachrichten.findIndex((x) => x.an === w && x.thema === m.thema) === i);
      return el('article', { className: `handy${alle.length ? '' : ' leer'}` },
        el('h3', { textContent: w === 'Hausnotrufzentrale' ? w : `Handy von ${w}` }),
        ...(alle.length ? alle.slice(0, 2).map((m, i) => {
          const a = antworten(m);
          return el('div', { className: `meldung ${m.ton === 'laut' ? 'laut' : ''}` },
            el('small', { textContent: `${uhr(m.zeit)} Uhr${m.ton === 'laut' ? ', mit Alarmton' : m.ton === 'ohne Ton' ? ', ohne Ton' : ''}` }),
            el('p', { textContent: m.text }),
            m.antwort ? el('small', { className: 'antwort', textContent: `Antwort: ${m.antwort}` }) : null,
            a.length || m.karte ? el('div', { className: 'antworten' }, ...a.map(([t, f]) => knopf(t, () => { m.antwort = t; tu(f); })), m.karte && i === 0 ? knopf(karteAuf === w ? 'Karte schließen' : 'Karte öffnen', () => { karteAuf = karteAuf === w ? null : w; zeigeHandys(); }) : null) : null,
            m.karte && i === 0 && karteAuf === w ? alarmkarte() : null);
        }) : [el('p', { className: 'leise', textContent: 'Keine Nachricht' })]));
    }));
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
  function starte(id) {
    lauf++;
    szenario = SZENARIEN.find((s) => s.id === id);
    if (titelEl.dataset.id !== id) { wahl = szenario.wahl?.start ?? null; zusatz = new Set(); titelEl.dataset.id = id; }
    const nachtsBrand = szenario.id === 'rauch' && zusatz.has('nachts');
    l = neueLogik({ start: nachtsBrand ? 2 * STD : szenario.start, ort: nachtsBrand ? 'bett' : szenario.ort, wochentag: szenario.id === 'morgen' ? Number(wahl) : 2, termin: szenario.id === 'morgen' ? TERMINE[wahl] : TERMINE[2] });
    l.hoere(empfange);
    nachrichten = []; warteschlange = []; spricht = null; warter = []; sprung = null; bremse = 0; karteAuf = null;
    sprechblase.hidden = true; protokollEl.replaceChildren(); signale.leere();
    tempo = szenario.tempo; laeuft = true; lauf++;
    titelEl.textContent = szenario.titel; textEl.textContent = szenario.text;
    baueWahl();
    schreibe(l.s.zeit, szenario.text, 'info');
    rauch = neuerRauch(daten);
    bewegung.zurueck();
    zeigeFaecher(true);
    feuerOrt = null;
    if (szenario.id === 'rauch') entzuende(wahl);
    setzeMarke(l.s.ort, true); markenOrt = l.s.ort;
    markierung.gruppe.visible = true;
    gleicheAb(); zeigeStand(); zeigeHandys(); zeigeUhr();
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
    const f = l.naechste();
    const brennt = simApi.brennt() && !l.s.rauchAlarm;
    sprung = { bis: brennt ? l.s.zeit + 900 : f ?? l.s.zeit + 600, rest: 1.1 };
    bremse = 0;
  }
  function laufeZeit(sek) {
    // In Teilschritten, damit Rauch, Handlungen und Fristen in der richtigen Reihenfolge kommen.
    const luft = rauch.glut > 0 || simApi.brennt() || Object.values(rauch.dicke).some((d) => d > 0.001);
    const ende = l.s.zeit + sek;
    while (l.s.zeit < ende - 1e-6) {
      const halte = [...warter.map((w) => w.wann), l.naechste() ?? Infinity].filter((t) => t > l.s.zeit);
      const bis = Math.min(ende, ...halte, luft ? l.s.zeit + 1 : ende);
      const dt = bis - l.s.zeit;
      l.vor(dt);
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
      laufeZeit(dt * (bremse > 0 ? Math.min(tempo, 2) : tempo));
    }
    zeigeUhr();
    if ((standUhr -= dt) <= 0) { standUhr = 0.25; zeigeStand(); }
    sprichWeiter(dt);
    if (l.s.rauch.size && (piepUhr -= dt) <= 0) { piepUhr = 0.8; for (const r of l.s.rauch) pulsiere(`rauch${r}`, 0xff3b30, { groesse: 0.8, dauer: 0.9 }); }

    bewegeMarke(dt);
    markierung.schritt(echt, l.s.aktiv || l.s.ort === 'draussen');
    const signal = signale.schritt(dt, kamera);
    flammen.schritt(echt, rauch.glut, zustand.innen);
    rauchkoerper.schritt(echt, rauch, feuerOrt, kamera, zustand.nacht ? 0.32 : 1, zustand.innen);
    feuerlicht.intensity = rauch.glut * (zustand.nacht ? 0.75 : 0.55) * (5.5 + 1.6 * Math.sin(echt * 13.1) * Math.sin(echt * 7.7) + 1.1 * Math.sin(echt * 23.7));
    nebel();
    return laeuft || signal || pfad.length > 0 || rauch.glut > 0 || !!spricht;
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
  function griff(t) {
    if (!l) return false;
    if (gesperrt(t)) return true;
    if (t.tuer === 'Wohnungstuer') { tu((x) => (x.s.tuerOffen ? x.tuerZu() : x.tuerAuf())); return true; }
    if (schranktuer.includes(t.name)) { tu((x) => (x.s.schrankOffen ? x.schrankZu() : x.schrankAuf())); return true; }
    if (t.name === heutigesFach()) { tu((x) => x.nimmTabletten()); return true; }
    if (t.tuer in rauch.dicke) {
      const zu = t.soll > 0.5;
      if (zu) rauch.zu.add(t.tuer); else rauch.zu.delete(t.tuer);
      if (rauch.ort) schreibe(l.s.zeit, `Tür ${api.RAUMNAMEN[t.tuer]} ${zu ? 'zu: Der Rauch zieht nur noch durch die Ritzen.' : 'offen: Der Rauch kann in den Flur ziehen.'}`, 'info');
    }
    return false;
  }
  // Was man am Gerät selbst tun kann, steht als Knopf auf seiner Karte.
  function aktionen(name) {
    if (!l) return [];
    const licht = /Orientierungslicht_(\w+)/.exec(name)?.[1].toLowerCase(), tat = (text, f) => [text, () => tu(f)];
    if (licht) return [tat(`Von Hand ${l.lichtAn(licht) ? 'ausschalten' : 'einschalten'}`, (x) => x.lichtschalter(licht))];
    if (name === GERAET.taster) return [tat('Knopf drücken', (x) => x.taster())];
    if (name === GERAET.knopf) return [tat('Knopf drücken', (x) => x.besuchsknopf())];
    if (/Kochfeld|Backofen/.test(name)) return [l.s.herdAn ? tat('Ausschalten', (x) => x.herdAus()) : tat('Einschalten', (x) => x.herdEin())];
    return [];
  }

  return {
    schritt, starte, griff, gesperrt, aktionen,
    an() {
      api.setzeNachtlichter({});
      feld.hidden = false; handys.hidden = false;
      if (!szenario) starte('bad'); else { gleicheAb(); markierung.gruppe.visible = true; }
    },
    aus() {
      lauf++; l = null; szenario = null; laeuft = false; titelEl.dataset.id = '';
      feld.hidden = true; handys.hidden = true; sprechblase.hidden = true;
      signale.leere();
      for (const g of [markierung.gruppe, flammen.gruppe, rauchkoerper.gruppe]) g.visible = false;
      feuerlicht.intensity = 0; platte.material.opacity = 0; szene.fog.density = 0;
      api.leuchte('GERAET_X8_Kochfeld_Sensortasten', null); api.leuchte('GERAET_X9_Backofen_Sensortasten', null);
      bewegung.zurueck(true);
      tabletten.forEach((t) => { if (t) t.visible = true; });
      api.setzeNachtlichter(null);
      api.schattenNeu();
    },
    qualitaet(q) { rauchkoerper.baue({ hoch: 28, mittel: 16, niedrig: 8 }[q]); api.zeichne(); },
    get logik() { return l; }, get rauch() { return rauch; }, springe,
    pause(an) { laeuft = !an; }, tempo(t) { tempo = t; },
  };
}
