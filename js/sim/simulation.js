// Verbindet Ablauflogik und 3D-Wirkung. Die Logik läuft vom Laden der Seite an, ein Beispiel stellt nur die Ausgangslage.
// Beim Hinunterscrollen gibt film.js die Zeit vor, sonst läuft sie von selbst.
import * as THREE from 'three';
import { neueLogik, STD, TAG } from './logik.js?v=0f9548775a';
import { SPIEL } from './film.js?v=0f9548775a';
import { FREI, SZENARIEN, TERMINE } from './szenarien.js?v=0f9548775a';
import { neuerLeerlauf, darfLeerlauf, darfWandern, GEHTEMPO } from './leerlauf.js?v=0f9548775a';
import { neuerKnopfgang } from './knopf.js?v=0f9548775a';
import { antworten } from './anzeige.js?v=0f9548775a';
import { neuerRauch } from './rauch.js?v=0f9548775a';
import { neueFlammen, neuerRauchkoerper, neueSignale, neueMarkierung, neueSpur } from './effekte.js?v=0f9548775a';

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
const LIEGT = { bett: 0, bad: 1.2 }; // wohin der Kopf zeigt, Winkel im Grundriss
const RAUM = { bett: 'Schlafzimmer', bettkante: 'Schlafzimmer', schlafzimmer: 'Schlafzimmer', flur: 'Flur', kueche: 'Kueche', bad: 'Bad', wohnzimmer: 'Wohnzimmer', gaestezimmer: 'Gaestezimmer', balkon: 'Balkon' };
const RAUMORT = { Schlafzimmer: 'schlafzimmer', Flur: 'flur', Kueche: 'kueche', Bad: 'bad', Wohnzimmer: 'wohnzimmer', Gaestezimmer: 'gaestezimmer', Balkon: 'balkon' };
const EILIG = /^(bad|herdAnsage|herdAus|notfall|tuer|wasser|ausfall-.+)$/; // Fristen, auf die man beim Zusehen wartet. Der Balkon läuft in Echtzeit
const el = (tag, mehr = {}, ...kinder) => { const e = Object.assign(document.createElement(tag), mehr); e.append(...kinder.filter((k) => k !== null && k !== undefined)); return e; };
const knopf = (text, tun, klasse = '') => { const b = el('button', { type: 'button', textContent: text, className: klasse }); b.addEventListener('click', tun); return b; };

export function neueSimulation(api) {
  const { szene, kamera, daten, geraete, welt, zustand, bewegung, wasser } = api;
  const $ = (s) => document.querySelector(s);
  let l = null, szenario = FREI, wahl = null, zusatz = new Set(), rauch = null;
  let gang = 1, laeuft = true, tempo = 'auto', eile = null, sprung = null, bremse = 0, lauf = 0, echt = 0, antwortenAlt = '', film = null, filmSpiegel = '';
  let warteschlange = [], spricht = null, sprechRest = 0, wellenUhr = 0, piepUhr = 0;
  let nachrichten = [], protokoll = [], pfad = [], warter = [], hier = null, puls = 0;
  const sichtbar = {}; // Handy -> Restzeit in Sekunden

  // ---------- 3D ----------
  const signale = neueSignale(szene), markierung = neueMarkierung(api.figur), spur = neueSpur(), flammen = neueFlammen();
  const rauchkoerper = neuerRauchkoerper(daten, 8);
  const feuerlicht = new THREE.PointLight(0xffa95e, 0, 7, 1.7);
  feuerlicht.shadow.mapSize.setScalar(512); feuerlicht.shadow.bias = -0.004; feuerlicht.shadow.normalBias = 0.03; feuerlicht.shadow.camera.near = 0.05;
  api.punktlichter.push(feuerlicht);
  szene.add(markierung.bild, spur.gruppe, flammen.gruppe, rauchkoerper.gruppe, feuerlicht);

  // Glut über den Kochplatten, sonst sieht man von weitem nicht, dass eine an ist.
  const gluten = [1, 2, 3, 4].map((n) => {
    const o = szene.getObjectByName(`GERAET_X8_Kochfeld_Sensortasten_Zone_${n}`);
    if (!o) return null;
    const box = new THREE.Box3().setFromObject(o), m = new THREE.Mesh(new THREE.CircleGeometry((box.max.x - box.min.x) * 0.56, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff4a1c, toneMapped: false }));
    box.getCenter(m.position); m.position.y += 0.004;
    m.visible = false;
    szene.add(m);
    return m;
  });

  // Türblätter, Schranktür und Fächer des Dosierers bewegen sich mit.
  const suche = (muster) => [...bewegung.teile.keys()].filter((n) => muster.test(n));
  const schranktuer = suche(/Medikamentenschrank.*_Tuer$/);
  const faecher = suche(/Dosierer.*Klappe_\d$/).sort();
  const tabletten = Array.from({ length: 7 }, (_, i) => szene.getObjectByName(`MOEBEL_Medikamentenschrank_Dosierer_Tabletten_${i + 1}`));
  const tuer = (raum, offen, sofort) => bewegung.stelle(`TUER_${raum}_Blatt`, offen ? 1 : 0, sofort);
  // Fächer vor heute sind schon geleert, ihre Klappen stehen offen.
  let schrankInHand = false; // Dann stellt jemand den Schrank selbst.
  function zeigeFaecher(sofort = false) {
    if (schrankInHand) return;
    const heute = (l.s.wochentag + Math.floor(l.s.zeit / TAG)) % 7;
    faecher.forEach((n, i) => {
      const leer = i < heute || (i === heute && l.s.fach === 'leer');
      bewegung.stelle(n, leer ? 1 : 0, sofort);
      if (tabletten[i]) tabletten[i].visible = !leer;
    });
  }
  const ortVon = (name) => geraete.get(name)?.mitte;
  const pulsiere = (sensor, farbe = 0x1fb5a8, wahlen) => { const o = ortVon(GERAET[sensor]); if (o) signale.ring(o, farbe, wahlen); };

  // Aus dem Bett steht sie neben dem Bett auf, nicht darin.
  function steheAuf() { if (kern.y > 0.3) { kern.copy(welt(...PLATZ.bettkante, 0.03)); markierung.gruppe.position.copy(kern); spur.leere(); } }
  // Zu sehen ist sie ganz oder gar nicht. Wo der Ausschnitt der Wohnung aufhört, hört auch der Boden auf.
  function inDerAnsicht() {
    const { x, z } = markierung.gruppe.position, [x0, y0, x1, y1] = api.schnitt(), r = 0.27;
    return x > x0 + r && x < x1 - r && -z > y0 + r && -z < y1 - r;
  }
  // stelle: genauer Platz [x, y] statt der Mitte des Raums
  function setzeMarke(ort, sofort = false, stelle = null) {
    const [x, y, z = 0] = stelle ?? PLATZ[ort], m = markierung.gruppe;
    const ziel = welt(x, y, z + 0.03);
    puls = 5;
    if (sofort) { markierung.zeige(false, true); m.position.copy(ziel); kern.copy(ziel); schwung = 0; spur.leere(); pfad = []; return; }
    // Über die Rundgangspunkte, damit die Markierung durch die Türen läuft.
    if (ort !== 'bett') steheAuf();
    const von = [kern.x, -kern.z];
    // In einer Türöffnung ist sie in keinem Raum, dann zählt der nächste Punkt.
    const raumVon = api.raumBei(...von, daten) ?? (kern.x > 0 ? api.raumBei(...api.PUNKTE[api.naechsterPunkt(...von)], daten) : null), raumNach = RAUM[ort];
    pfad = [];
    if (raumVon !== raumNach) {
      const a = raumVon ? api.naechsterPunkt(...von, raumVon) : 'eingang', b = raumNach ? api.naechsterPunkt(x, y, raumNach) : 'eingang';
      pfad = api.weg(a, b).map((p) => welt(...api.PUNKTE[p], 0.03));
    }
    pfad.push(ziel);
    // Ist sie am ersten Punkt schon vorbei, geht sie nicht zurück.
    if (pfad.length > 2 && kern.distanceTo(pfad[1]) < pfad[0].distanceTo(pfad[1])) pfad.shift();
  }
  // Geschlossene Zimmertüren gehen für die Markierung auf und danach wieder zu.
  const durchgang = daten.tueren.filter(([n]) => n !== 'Wohnungstuer').map(([n, x0, y0, x1, y1]) => ({ name: `TUER_${n.slice(2)}_Blatt`, mitte: welt((x0 + x1) / 2, (y0 + y1) / 2, 0.03), offen: false }));
  function oeffneFuerMarke(p, geht = pfad.length > 0) {
    for (const d of durchgang) {
      const t = bewegung.teile.get(d.name);
      if (!t) continue;
      const nah = geht && p.distanceTo(d.mitte) < 1.1;
      if (nah && t.soll < 1) { d.offen = true; bewegung.stelle(d.name, 1); } else if (!nah && d.offen) { d.offen = false; bewegung.stelle(d.name, 0); }
    }
  }
  // Sie geht los, wird schneller und bremst vor dem Ziel. kern läuft genau auf dem Weg, der Punkt folgt ihm weich und rundet so die Ecken.
  const kern = new THREE.Vector3();
  let schwung = 0;
  function bewegeMarke(dt) {
    const vonAllein = vonSelbst(), gemuetlich = vonAllein || pfad === zimmerweg || (knopfgang.phase && imBad), p = markierung.gruppe.position;
    if (!vonAllein) oeffneFuerMarke(p); // im Raum bleiben geschlossene Türen zu
    if (pfad.length && kern.y < 0) kern.y = 0.03; // erst aufstehen, dann gehen
    let rest = 0;
    pfad.forEach((q, i) => { rest += q.distanceTo(i ? pfad[i - 1] : kern); });
    const kraft = gemuetlich ? 1.6 : 4.5, hoechstens = gemuetlich ? GEHTEMPO : Math.min(4, Math.max(1.8, 1.4 + rest * 0.3));
    const soll = rest > 0 ? Math.min(hoechstens, Math.sqrt(2 * kraft * rest) + 0.04) : 0;
    schwung = soll < schwung ? Math.max(soll, schwung - kraft * 2 * dt) : Math.min(soll, schwung + kraft * dt);
    let weg = schwung * dt;
    while (pfad.length && weg > 0) {
      const d = kern.distanceTo(pfad[0]);
      if (d <= weg + 0.002) { kern.copy(pfad.shift()); weg -= d; } else { kern.lerp(pfad[0], weg / d); weg = 0; }
    }
    if (p.distanceToSquared(kern) < 1e-6) { p.copy(kern); return pfad.length > 0; }
    p.lerp(kern, 1 - Math.exp(-dt * 11));
    return true;
  }
  // Ein Sensor meldet sich im Bild erst, wenn sie bei ihm ankommt. Die Logik weiß es schon vorher.
  let ringe = [];
  const RAUMSENSOR = new Set(['bad', 'kueche', 'flur', 'bettkante', 'bett', 'wohnzimmer']);
  function zeigeRinge(dt) {
    const p = markierung.gruppe.position, raum = ringe.length ? api.raumBei(p.x, -p.z, daten) : null;
    ringe = ringe.filter((r) => {
      if (raum !== RAUM[r.sensor] && pfad.length && (r.rest -= dt) > 0) return true;
      pulsiere(r.sensor);
      return false;
    });
  }

  // ---------- Leerlauf ----------
  const teilOffen = (n) => { const t = bewegung.teile.get(n); return t ? t.soll > 0.5 : undefined; };
  let eigenerPfad = null; // so bleibt ein Weg, den ein Klick vorgibt, unberührt
  let zimmerweg = null; // von selbst in ein anderes Zimmer: gemächlich, die Türen gehen dabei auf
  const vonSelbst = () => pfad === eigenerPfad && pfad.length > 0;
  const leerlauf = neuerLeerlauf({
    geh(punkte) { pfad = eigenerPfad = punkte.map(([x, y]) => welt(x, y, 0.03)); },
    wechsle(ort) { l.geh(ort); nachTat(); zimmerweg = pfad; },
    da: () => !pfad.length, halt() { if (vonSelbst()) pfad = []; },
    zeige(ort) { if (GERAET[ort] && l.lebt(ort)) pulsiere(ort); }, // nur der Ring, die Logik erfährt davon nichts
    offen: teilOffen, stelle: (n, an) => bewegung.stelle(n, an ? 1 : 0),
    hahnFrei: (n) => !!wasser && !wasser.offen && teilOffen(n) === false && !wasser.stand.becken[/Kueche/.test(n) ? 'Spuele' : 'Waschbecken'].stoepsel,
    hahnAn: teilOffen, hahn(n, an) { if (teilOffen(n) !== an) wasser.klick(n); },
  });
  function lebe(dt) {
    leerlauf.schritt(dt, l.s.ort, darfLeerlauf(l.s, {
      pause: !laeuft || sprung !== null, gesteuert: alsMargarete(), handlung: warter.length > 0 || !!knopfgang.phase || (pfad.length > 0 && !vonSelbst()),
      brennt: simApi.brennt(), nass: simApi.nass() || !!wasser?.laeuftUeber,
    }), l.nachts(), darfWandern(l.s, { frei: szenario === FREI && !schrankInHand && !api.schnittTeil(), nachts: l.nachts(), hahnAuf: simApi.hahnAuf() }));
  }

  function gleicheAb() { // Aktoren in 3D nachziehen
    const s = l.s;
    api.setzeNachtlichter({ Schlafzimmer: l.lichtAn('schlafzimmer'), Flur: l.lichtAn('flur'), Bad: l.lichtAn('bad') });
    for (const n of [1, 2, 3, 4]) api.leuchte(`Kochfeld_Sensortasten_Zone_${n}`, s.herdTeile.has(`Zone_${n}`) ? 0xff3a10 : null);
    gluten.forEach((m, i) => { if (m) m.visible = s.herdTeile.has(`Zone_${i + 1}`); });
    api.leuchte('Backofen_Sensortasten_Innenlicht', s.herdTeile.has('ofen') ? 0xffb050 : null);
    tuer('Wohnungstuer', s.tuerOffen);
    if (!schrankInHand) schranktuer.forEach((n) => bewegung.stelle(n, s.schrankOffen ? 1 : 0));
    zeigeFaecher();
    api.zeichne();
  }

  // ---------- Ereignisse aus der Logik ----------
  function empfange(e) {
    if (e.art === 'stand') return;
    if (e.art === 'sensor' && RAUMSENSOR.has(e.sensor) && !alsMargarete()) { if (!ringe.some((r) => r.sensor === e.sensor)) ringe.push({ sensor: e.sensor, rest: 6 }); }
    else if (e.art === 'sensor') pulsiere(e.sensor, e.sensor.startsWith('rauch') ? 0xff3b30 : 0x1fb5a8, e.sensor.startsWith('rauch') ? { groesse: 0.9 } : undefined);
    if (e.art === 'aktor') {
      if (e.was === 'herd') { const o = ortVon('GERAET_07_Unterverteilung_Herd'); if (o && !l.s.herdStrom) signale.ring(o, 0xffa733, { groesse: 0.6 }); }
      if (['schrank', 'fach', 'tuer'].includes(e.was)) bremse = Math.max(bremse, 2.2); // Handgriffe sollen zu sehen sein
      if (e.was === 'kamera') { const o = ortVon('GERAET_X6_Steckdose_Schrankkamera'); if (o) signale.ring(o, 0xffa733); }
      gleicheAb();
    }
    if (e.art === 'ansage') {
      if (e.dringend) { if (!e.wiederholung || !spricht) { warteschlange = [e]; if (!spricht?.dringend) sprechRest = 0; } }
      else warteschlange.push(e);
      if (!e.wiederholung) { schreibe(e.zeit, `Claudias Stimme: „${e.text}“`, 'ansage', e.annahme); halt(); }
    }
    if (e.art === 'meldung' && !l.s.internet && e.an !== 'Hausnotrufzentrale') schreibe(e.zeit, `Kein Internet. Bei ${e.an} kommt nicht an: ${e.text}`, 'warn');
    else if (e.art === 'meldung') {
      nachrichten.unshift({ ...e, id: Math.random() });
      sichtbar[e.an] = 30;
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
    if (e.art === 'voll' && e.becken === 'Spuele') { schreibe(l.s.zeit, 'Die Spüle ist voll. Mehr läuft nicht rein, der Überlauf nimmt es auf.', 'info'); halt(); }
    if (e.art === 'ueber') { schreibe(l.s.zeit, `${e.becken === 'Wanne' ? 'Die Badewanne' : 'Das Waschbecken'} läuft über.`, 'warn'); halt(); }
  });

  // ---------- Handys und Ansage ----------
  const handys = $('#handys'), sprechblase = $('#ansage');

  const wartend = (sek) => new Promise((ok) => warter.push({ wann: l.s.zeit + sek, ok }));
  async function tu(f) {
    const mein = lauf;
    leerlauf.stoere();
    laeuft = true;
    const warte = async (sek) => { nachTat(); await wartend(sek); if (mein !== lauf) throw new Error('abgebrochen'); };
    try { await f(l, warte, wahl, simApi); } catch (e) { if (e.message !== 'abgebrochen') throw e; return; }
    if (mein === lauf) nachTat();
  }
  // ---------- Knopf im Bad ----------
  let kappe = null, kappeRuhe = 0, kappeUnten = false, imBad = false;
  geraete.get(GERAET.taster)?.objekt.traverse((o) => { if (o.isMesh && /Petrol/.test([o.material].flat()[0].name)) { kappe = o; kappeRuhe = o.position.z; } });
  const knopfgang = neuerKnopfgang({
    geh([x, y]) { imBad = l.s.ort === 'bad'; if (kern.y >= 0) geheZu('Bad', x, y, true); nachTat(); }, // im Sitzen reicht sie vom Platz aus hin,
    da: () => l.s.ort === 'bad' && !pfad.length && markierung.gruppe.position.distanceTo(kern) < 0.02,
    pose: (name, ziel) => markierung.pose(name, ziel?.hand ? { ...ziel, blick: Math.atan2(ziel.hand[0] - kern.x, ziel.hand[1] + kern.z) * 180 / Math.PI } : ziel),
    taste(an) { kappeUnten = an; api.leuchte('Taster_Abbruch', an ? 0x35e0c8 : null); if (an) pulsiere('taster', 0x1fb5a8, { groesse: 0.4 }); },
    druecke() {
      const gut = l.s.notfall?.stufe === 1;
      tat((x) => { x.taster(); if (x.s.ort === 'bad') x.bewegt(true); }); // der Griff zum Knopf ist auch eine Bewegung
      if (!gut || l.s.notfall) return;
      warteschlange = []; sprechRest = 0;
      if (szenario.id === 'badlang') api.sage('Alles gut.', true);
    },
    fertig() { if (zustand.ansicht === 'badknopf') api.fahreZu(szenario); }, // wer inzwischen selbst gedreht hat, behält seine Ansicht
  });
  // Eingenickt weckt sie erst die Durchsage. Am Boden liegend kann sie nicht antworten.
  const wach = () => l.s.aktiv || (szenario.id === 'badlang' && l.s.ort === 'bad' && l.s.notfall?.stufe === 1);
  // Fragt das System nach, und sie kann antworten?
  const fragt = () => l.s.notfall?.stufe === 1 && l.s.ort === 'bad' && wach() && !film;
  function druecke() {
    if (!l || !ortVon(GERAET.taster) || l.s.ort === 'draussen' || (!wach() && l.s.ort !== 'bett')) return false;
    leerlauf.stoere();
    if (knopfgang.starte(alsMargarete()) && szenario.id === 'badlang') api.naeher('badknopf');
    return true;
  }
  function bewegeKappe(dt) {
    if (!kappe) return false;
    const rest = kappeRuhe - (kappeUnten ? 0.006 : 0) - kappe.position.z;
    if (Math.abs(rest) < 1e-5) return false;
    kappe.position.z += rest * (1 - Math.exp(-dt * 25));
    return true;
  }
  let markenOrt = null, markenStelle = null;
  function nachTat() {
    if (markenOrt !== l.s.ort || markenStelle) { markenOrt = l.s.ort; setzeMarke(l.s.ort, false, markenStelle); markenStelle = null; }
    if (szenario.id === 'medikamente' && l.s.schrankOffen) pfad = [welt(4.1, 6.3, 0.03)];
    gleicheAb(); zeigeStand(); zeigeHandys();
  }

  // ---------- Margarete ----------
  // Wer durch die Wohnung läuft, ist Margarete: Die Sensoren reagieren auf die Kamera. In einem Beispiel bleibt sie eine eigene Person.
  const alsMargarete = () => szenario === FREI && zustand.innen && zustand.modus === 'laufen';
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
    if (alsMargarete() || !RAUMORT[raum] || l.s.ort === 'draussen' || (!wach() && l.s.ort !== 'bett')) return;
    const da = RAUM[l.s.ort] === raum;
    if (da && l.s.ort === 'bett') return;
    markenStelle = genau ? [x, y] : api.PUNKTE[api.naechsterPunkt(x, y, raum)];
    // Führt der Weg aus dem gezeigten Teil der Wohnung hinaus, zeigt die Ansicht alles, statt sie verschwinden zu lassen.
    const [zx, zy] = markenStelle, [x0, y0, x1, y1] = api.schnitt(), r = 0.3;
    if (zx < x0 + r || zx > x1 - r || zy < y0 + r || zy > y1 - r) api.weite();
    if (da) l.bewegt(true); else l.geh(RAUMORT[raum]);
  }

  const simApi = {
    brennt: () => !!rauch?.ort && !rauch.geloescht,
    loesche() { rauch.loesche(); schreibe(l.s.zeit, 'Das Feuer ist aus. Jetzt wird gelüftet.', 'gut'); },
    hahnAuf: () => !!wasser?.offen && !leerlauf.hahnOffen, nass: () => !!wasser?.nass && !wasser.schwappt,
    hahnZu() { wasser.alleZu(); schreibe(l.s.zeit, 'Der Wasserhahn ist zu.', 'info'); },
    wische() { wasser.wische(); l.wasserAus(); schreibe(l.s.zeit, 'Der Boden ist wieder trocken.', 'gut'); },
  };

  // Was passiert ist, zum Nachsehen in den Prüfungen.
  function schreibe(zeit, text, klasse) { protokoll.push({ zeit, text, klasse }); if (protokoll.length > 80) protokoll.shift(); }

  function zeigeStand() {
    if (!l) return;
    if (zustand.nacht === l.hellDraussen()) api.setzeLicht(!l.hellDraussen());
    const offen = nachrichten.map((m) => antworten(m, l.s).length).join();
    if (offen !== antwortenAlt) { antwortenAlt = offen; zeigeHandys(); }
    api.karteNeu();
  }

  // Je Person nur die neueste Nachricht. Wer antworten kann, bekommt dieselben Knöpfe wie in der App.
  const HANDY = { Claudia: 'Claudias Handy', 'Ingrid M.': 'Ingrids Handy', Hausnotrufzentrale: 'Hausnotrufzentrale' };
  function zeigeHandys() {
    const wer = Object.keys(HANDY).filter((w) => sichtbar[w] > 0);
    for (const h of [...handys.children]) if (!wer.includes(h.dataset.wer)) h.remove();
    for (const w of wer) {
      const m = nachrichten.find((x) => x.an === w), a = antworten(m, l.s), stand = `${m.id} ${a.map(([t]) => t)}`;
      let h = [...handys.children].find((x) => x.dataset.wer === w);
      if (h?.dataset.stand === stand) continue;
      if (!h) { h = el('article', { className: 'nachricht da' }); h.dataset.wer = w; handys.append(h); }
      h.dataset.stand = stand;
      h.replaceChildren(el('h3', { textContent: HANDY[w] }), el('p', { textContent: m.text }),
        ...(a.length ? [el('div', { className: 'antworten' }, ...a.map(([t, f]) => knopf(t, () => { sichtbar[w] = 4; tu(f); })))] : []));
    }
  }
  // Nachrichten verschwinden von selbst, solange niemand mehr antworten kann.
  function raeumeHandys(dt) {
    for (const w in sichtbar) {
      if (handys.matches(':hover, :focus-within') || antworten(nachrichten.find((m) => m.an === w), l.s).length) continue;
      if ((sichtbar[w] -= dt) <= 0) { delete sichtbar[w]; zeigeHandys(); }
    }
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
      sprechblase.textContent = `„${spricht.text}“`;
    }
  }

  // ---------- Ablauf ----------
  // Setzt die Wohnung in die Ausgangslage und lässt die Logik neu anlaufen.
  function beginne(neu, tempoNeu) {
    lauf++;
    l = neueLogik(neu);
    l.hoere(empfange);
    knopfgang.vergiss();
    leerlauf.vergiss(); ringe = []; gang = 1; nachrichten = []; protokoll = []; warteschlange = []; spricht = null; warter = []; sprung = null; bremse = 0; hier = null; film = null; eile = null; markenStelle = null; pfad = [];
    for (const w in sichtbar) delete sichtbar[w];
    sprechblase.hidden = true; signale.leere();
    tempo = tempoNeu; laeuft = true; lauf++;
    rauch = neuerRauch(daten);
    feuerOrt = null;
    bewegung.zurueck(); wasser?.zurueck();
    zeigeFaecher(true);
  }
  function zeigeAnfang() {
    setzeMarke(l.s.ort, true, szenario.ab ?? null); markenOrt = l.s.ort;
    if (szenario.ab?.[3] !== undefined) markierung.schaue((90 - szenario.ab[3]) * Math.PI / 180);
    gleicheAb(); zeigeStand(); zeigeHandys();
  }
  // Freier Betrieb: Uhrzeit und Wochentag stimmen beim Öffnen der Seite, im Dunkeln beginnt es am Vormittag.
  function frei(zeit = null) {
    const j = new Date(), jetzt = j.getHours() * STD + j.getMinutes() * 60 + j.getSeconds(), wochentag = (j.getDay() + 6) % 7;
    const start = zeit ?? (jetzt >= 8 * STD && jetzt < 16.5 * STD ? jetzt : 9.5 * STD), nachts = start >= 21 * STD || start < 6.5 * STD;
    szenario = FREI; wahl = null; zusatz = new Set();
    beginne({ start, ort: nachts ? 'bett' : 'wohnzimmer', wochentag, termin: TERMINE[wochentag] ?? '' }, 'auto');
    zeigeAnfang();
  }
  function beende() { api.blende(); frei(l.s.zeit % TAG); }
  // zusaetze: 'zu', 'nachts', 'offline' beim Rauchalarm. Sie haben keinen Knopf mehr.
  function starte(id, zusaetze = []) {
    const neu = SZENARIEN.find((s) => s.id === id);
    if (!neu) return;
    api.blende();
    szenario = neu; wahl = szenario.wahl?.start ?? null; zusatz = new Set(zusaetze);
    const nachtsBrand = szenario.id === 'rauch' && zusatz.has('nachts');
    beginne({ start: nachtsBrand ? 2 * STD : szenario.start, ort: nachtsBrand ? 'bett' : szenario.ort, wochentag: szenario.id === 'morgen' ? Number(wahl) : 2, termin: szenario.id === 'morgen' ? TERMINE[wahl] : TERMINE[2] }, szenario.tempo);
    schreibe(l.s.zeit, szenario.text, 'info');
    if (zusatz.has('offline')) l.setzeInternet(false);
    if (szenario.id === 'rauch') entzuende(wahl);
    zeigeAnfang();
    api.fahreZu(szenario);
    const tun = SPIEL[szenario.id] ?? szenario.los;
    if (tun) tu(tun);
  }
  let feuerOrt = null;
  function stelleFeuer(raum) {
    const [moebel, hoehe] = HERD[raum], o = szene.getObjectByName(moebel);
    const m = o ? new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()) : welt(...PLATZ[raum.toLowerCase()]);
    feuerOrt = new THREE.Vector3(m.x, hoehe, m.z);
    flammen.gruppe.position.copy(feuerOrt);
    feuerlicht.position.set(m.x, hoehe + 0.55, m.z);
    if (raum === 'Kueche') feuerlicht.position.x += 0.35;
    api.schattenNeu();
  }
  function entzuende(raum) {
    stelleFeuer(raum);
    if (raum === 'Kueche' && !zusatz.has('nachts')) l.herdEin();
    rauch.entzuende(raum);
    if (zusatz.has('zu') && raum !== 'Flur') { rauch.zu.add(raum); tuer(raum, false); }
  }
  // Springt zügig bis zur nächsten Wirkung, das ist zugleich der Knopf für "niemand reagiert".
  function springe() {
    if (sprung !== null) return;
    const w = leerlauf.hahnOffen ? null : wasser?.bisVoll(), f = Math.min(l.naechste() ?? Infinity, w ? l.s.zeit + w.rest + 30 : Infinity);
    const brennt = simApi.brennt() && !l.s.rauchAlarm;
    sprung = { bis: brennt ? l.s.zeit + 900 : f < Infinity ? f : l.s.zeit + 600, rest: 1.1 };
    bremse = 0; laeuft = true;
  }
  // Auto: Echtzeit, und sobald eine Frist läuft, so schnell, dass sie in etwa zehn Sekunden da ist.
  function schnelle() {
    if (knopfgang.phase) return 0.2; // der Weg zum Knopf soll nicht an der Frist scheitern
    if (tempo !== 'auto') return tempo;
    const w = leerlauf.hahnOffen ? null : wasser?.bisVoll(), liste = l.fristen().filter((x) => EILIG.test(x.name));
    if (w) liste.push({ name: `wasser-${w.becken}`, wann: l.s.zeit + w.rest });
    const f = liste.sort((a, b) => a.wann - b.wann)[0];
    if (!f) { eile = null; return wasser?.laeuftUeber && !l.s.wasser ? 4 : wasser?.schwappt && !wasser.offen ? 8 : 1; }
    if (eile?.name !== f.name || Math.abs(eile.wann - f.wann) > (f.name.startsWith('wasser') ? 40 : 0)) eile = { ...f, tempo: Math.min(90, Math.max(4, (f.wann - l.s.zeit) / (szenario.id === 'badlang' && l.s.notfall?.stufe === 1 ? 16 : 10))) };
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

  // ---------- Film ----------
  // Zeigt eine Stelle einer Szene. v: Vorstellung aus film.js, von: ob die Szene gerade erst anfängt
  function zeigeFilm(v, sek) {
    const neu = film !== v, weiter = neu && !!film && (v.szene.folgt === film.szene.id || film.szene.folgt === v.szene.id);
    if (neu) {
      lauf++; warter = []; warteschlange = []; spricht = null; sprechblase.hidden = true; nachrichten = []; ringe = []; pfad = []; sprung = null;
      for (const w in sichtbar) delete sichtbar[w];
      zeigeHandys(); signale.leere(); knopfgang.vergiss(); leerlauf.vergiss(); wasser?.zurueck();
      if (!weiter) bewegung.zurueck();
      film = v; filmSpiegel = '';
      feuerOrt = null;
      if (v.szene.feuer) stelleFeuer(v.szene.feuer);
    }
    const dazu = v.stelle(sek);
    l = v.l; rauch = v.rauch;
    if (!neu) for (const e of dazu) {
      if (e.art === 'sensor') pulsiere(e.sensor, e.sensor.startsWith('rauch') ? 0xff3b30 : 0x1fb5a8);
      if (e.art === 'ansage') for (const o of e.orte) for (const warte of [0, 0.45, 0.9]) { const p = ortVon(LAUTSPRECHER[o]); if (p) signale.ring(p, 0xffb648, { groesse: 0.75, dauer: 1.3, warte }); }
    }
    const [x, y, liegt = 0] = v.platz(), ziel = welt(x, y, liegt && l.s.ort === 'bett' ? 0.65 : 0.03);
    kern.copy(ziel);
    if (markierung.lege(liegt > 0.5, LIEGT[l.s.ort])) { markierung.gruppe.position.copy(ziel); spur.leere(); }
    if (neu && !weiter) { markierung.zeige(false, true); markierung.gruppe.position.copy(ziel); spur.leere(); for (const d of durchgang) d.offen = false; const [, a, b] = v.szene.weg.at(-1); markierung.schaue(Math.atan2(b - y, a - x)); }
    const stand = JSON.stringify([['schlafzimmer', 'flur', 'bad'].map(l.lichtAn), [...l.s.herdTeile], l.s.tuerOffen, l.s.schrankOffen, l.s.fach]);
    if (stand !== filmSpiegel) { filmSpiegel = stand; gleicheAb(); }
    // Die Wohnungstür folgt dem Scrollen, sonst ginge sie bei schnellem Scrollen durch die geschlossene Tür.
    if (v.szene.tuer) {
      const [zu, auf] = v.szene.tuer, t = bewegung.teile.get('TUER_Wohnungstuer_Blatt'), a = Math.max(0, Math.min(1, (v.sek - zu) / (auf - zu)));
      if (t && t.ist !== a) api.schattenNeu();
      bewegung.stelle('TUER_Wohnungstuer_Blatt', a, true);
    }
    if (zustand.nacht === l.hellDraussen()) api.setzeLicht(!l.hellDraussen());
    api.zeichne();
  }
  function schrittFilm(dt) {
    const p = markierung.gruppe.position, weit = p.distanceTo(kern);
    p.lerp(kern, 1 - Math.exp(-dt * 11));
    oeffneFuerMarke(p, weit > 0.01);
    return weit > 0.002;
  }

  // Wird je Bild aufgerufen. Gibt zurück, ob sich etwas bewegt.
  function schritt(dt) {
    if (!l) return false;
    echt += dt;
    if (film) { /* die Zeit kommt vom Scrollen */ } else if (sprung) {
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
      if (bremse > 0) gang = Math.min(mal, 2); else gang *= (mal / gang) ** (1 - Math.exp(-dt * 3.5)); // die Uhr zieht an, statt zu springen
      laufeZeit(dt * gang);
    }
    if (!film) {
      lebe(dt);
      folgeKamera();
      raeumeHandys(dt);
      if ((standUhr -= dt) <= 0) { standUhr = 0.25; zeigeStand(); }
      sprichWeiter(dt);
    }
    if (l.s.rauch.size && (piepUhr -= dt) <= 0) { piepUhr = 0.8; for (const r of l.s.rauch) pulsiere(`rauch${r}`, 0xff3b30, { groesse: 0.8, dauer: 0.9 }); }

    const ruck = Math.min(0.05, dt), geht = film ? schrittFilm(ruck) : bewegeMarke(ruck), drueckt = knopfgang.schritt(ruck, fragt()) | bewegeKappe(ruck);
    zeigeRinge(ruck);
    puls = Math.max(0, puls - dt);
    if (!film) {
      if (l.s.ort === 'bett' && pfad.length === 1 && !markierung.liegt && kern.distanceTo(pfad[0]) < 1.1) { markierung.lege(true, LIEGT.bett); markierung.gruppe.position.copy(kern.copy(pfad.shift())); }
      const liegt = !pfad.length && (l.s.ort === 'bett' || (szenario.id === 'bad' && !l.s.aktiv));
      if (markierung.lege(liegt, LIEGT[l.s.ort]) && !liegt) steheAuf();
    }
    const da = !alsMargarete() && inDerAnsicht();
    markierung.zeige(da, alsMargarete()); markierung.gruppe.visible = da;
    const spurt = spur.schritt(ruck, markierung.gruppe.position, geht && markierung.gruppe.visible && !api.ruhig.matches);
    const faerbt = markierung.schritt(echt, l.s.aktiv || l.s.ort === 'draussen', puls > 0 && !api.ruhig.matches, ruck);
    const signal = signale.schritt(dt, kamera);
    flammen.schritt(echt, rauch.glut, zustand.innen);
    rauchkoerper.schritt(echt, rauch, feuerOrt, kamera, zustand.nacht ? 0.32 : 1, zustand.innen);
    feuerlicht.intensity = rauch.glut * (zustand.nacht ? 0.75 : 0.55) * (5.5 + 1.6 * Math.sin(echt * 13.1) * Math.sin(echt * 7.7) + 1.1 * Math.sin(echt * 23.7));
    nebel();
    const fliesst = wasser?.schritt(dt);
    return fliesst || signal || geht || drueckt || fragt() || spurt || faerbt || ringe.length > 0 || (puls > 0 && markierung.gruppe.visible) || rauch.glut > 0 || qualmt();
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
      if (rauch.ort) schreibe(l.s.zeit, `Tür ${api.RAUMNAMEN[t.tuer]} ${zu ? 'zu. Der Rauch kommt nur noch durch die Ritzen.' : 'offen. Der Rauch zieht in den Flur.'}`, 'info');
    }
    return false;
  }
  // Was ein Klick am Gerät selbst tut. teil: Kochplatte. Ergebnis: { text, tun, raum } oder null
  function bedienung(name, teil = 'Zone_1') {
    if (!l) return null;
    const licht = /Orientierungslicht_(\w+)/.exec(name)?.[1], s = l.s;
    if (licht) return { raum: licht, text: `Nachtlicht ${l.lichtAn(licht.toLowerCase()) ? 'ausmachen' : 'anmachen'}`, tun: (x) => x.lichtschalter(licht.toLowerCase()) };
    if (name === GERAET.taster) return l.s.ort === 'bad' && !wach() ? null : { raum: 'Bad', text: 'Knopf drücken', tun: (x) => x.taster() };
    if (name === GERAET.knopf) return { raum: 'Flur', text: 'Knopf „Ich habe Besuch“ drücken', tun: (x) => x.besuchsknopf() };
    if (!/Kochfeld|Backofen/.test(name)) return null;
    const t = /Backofen/.test(name) ? 'ofen' : teil, an = s.herdTeile.has(t);
    return { raum: 'Kueche', text: `${t === 'ofen' ? 'Backofen' : 'Kochplatte'} ${an ? 'ausmachen' : 'anmachen'}`, tun: (x) => (an ? x.herdAus(t) : x.herdEin(t)) };
  }
  function bediene(name, teil) {
    const b = bedienung(name, teil), m = ortVon(name);
    if (!b) return false;
    if (name === GERAET.taster) return druecke();
    leerlauf.stoere();
    geheZu(b.raum, m.x, -m.z);
    return tat(b.tun);
  }

  return {
    schritt, starte, frei, beende, zeigeFilm, griff, gesperrt, bedienung, bediene, druecke, get darfDruecken() { return !!l && fragt() && !knopfgang.phase; }, get knopfgang() { return knopfgang; }, get ziel() { return pfad.at(-1) ?? kern; },
    // Wer etwas anfasst, ist Margarete.
    beruehre(raum, x, y) { if (l) { leerlauf.stoere(); geheZu(raum, x, y); nachTat(); } },
    schicke(raum, x, y) { if (l) { leerlauf.stoere(); geheZu(raum, x, y, true); nachTat(); } },
    istIn: (raum) => RAUM[l.s.ort] === raum,
    stelleTageszeit(nacht) {
      if (l.hellDraussen() !== nacht) return;
      l.s.hellVorgabe = null;
      leerlauf.stoere();
      const ort = nacht ? 'bett' : l.s.ort === 'bett' ? 'wohnzimmer' : l.s.ort;
      l.stelleUhr((nacht ? 22.5 : 9.5) * STD, ort);
      hier = null; markenOrt = l.s.ort; eile = null;
      setzeMarke(ort, true);
      gleicheAb(); zeigeStand();
    },
    qualitaet(q) { rauchkoerper.baue({ hoch: 28, mittel: 16, niedrig: 8 }[q]); api.zeichne(); },
    get logik() { return l; }, get rauch() { return rauch; }, get szenario() { return szenario; }, get leerlauf() { return leerlauf; }, get protokoll() { return protokoll; }, figur: markierung, get film() { return film; }, springe, pulsiere,
    pause(an) { laeuft = !an; },
    halteSchrank(an) { schrankInHand = an; laeuft = !an; if (!an) { gleicheAb(); nachTat(); } }, tempo(t) { tempo = t; },
  };
}
