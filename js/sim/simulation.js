// Verbindet Ablauflogik und 3D-Wirkung. Die Logik läuft vom Laden der Seite an, ein Beispiel stellt nur die Ausgangslage.
// Beim Hinunterscrollen gibt film.js die Zeit vor, sonst läuft sie von selbst.
import * as THREE from 'three';
import { neueLogik, STD, TAG } from './logik.js?v=a04224343d';
import { FILM, SPIEL, TABLETTEN, ablauf } from './film.js?v=a04224343d';
import { FREI, SZENARIEN, TERMINE } from './szenarien.js?v=a04224343d';
import { neuerLeerlauf, darfLeerlauf, darfWandern, GEHTEMPO } from './leerlauf.js?v=a04224343d';
import { FEUER, HEIM, LIVE, neuerZufall } from './live.js?v=a04224343d';
import { neuerKnopfgang } from './knopf.js?v=a04224343d';
import { antworten } from './anzeige.js?v=a04224343d';
import { neuerRauch } from './rauch.js?v=a04224343d';
import { neueFlucht, GEFAHR } from './flucht.js?v=a04224343d';
import { neueMargarete, SITZE } from './margarete.js?v=a04224343d';
import { neueTueren } from './tueren.js?v=a04224343d';
import { neueGriffe } from './griffe.js?v=a04224343d';
import { neuerHandgriff, sollFuer, STAND } from './handgriff.js?v=a04224343d';
import { neueFlammen, neuerRauchkoerper, neueSignale, neueMarkierung, neueSpur } from './effekte.js?v=a04224343d';

const GERAET = {
  bad: 'GERAET_05_Radar_FP1E', kueche: 'GERAET_10_Bewegung_Kueche', flur: 'GERAET_16_Bewegung_Flur', bettkante: 'GERAET_15_Bewegung_Bett',
  bett: 'GERAET_X4_Bettsensor', tuer: 'GERAET_19_Kontakt_Wohnungstuer', schrank: 'GERAET_14_Kontakt_Medikamente', kamera: 'GERAET_13_Kamera_Medikamente',
  taster: 'GERAET_06_Taster_Abbruch', knopf: 'GERAET_X5_Besuchsknopf',
  rauchFlur: 'GERAET_11_Rauch_Flur', rauchSchlafzimmer: 'GERAET_11_Rauch_Schlafzimmer', rauchGaestezimmer: 'GERAET_X10_Rauch_Gaestezimmer',
  rauchWohnzimmer: 'GERAET_X3_Rauch_Wohnzimmer', wohnzimmer: 'GERAET_X1_Radar_Wohnzimmer', balkon: 'GERAET_X11_Kontakt_Balkontuer',
  wasser: 'GERAET_12_Wasser_Bad',
};
const LAUTSPRECHER = { flur: 'GERAET_20_Lautsprecher_Flur', schlafzimmer: 'GERAET_21_Lautsprecher_Schlafzimmer' };
// Brandherd: Möbelstück und Höhe
const HERD = { Kueche: ['MOEBEL_Kueche_Topf', 1.0], Wohnzimmer: ['MOEBEL_Wohnzimmer_Ohrensessel', 0.5], Schlafzimmer: ['MOEBEL_Nachttisch', 0.56], Gaestezimmer: ['MOEBEL_Gaestezimmer_Schreibtisch', 0.76], Flur: ['MOEBEL_Kommode', 0.82], Bad: ['MOEBEL_Bad_Waeschekorb', 0.45] };
const PLATZ = { bett: [7.55, 7.3, 0.62], bettkante: [7.76, 6.5], schlafzimmer: [6.9, 5.7], flur: [2.5, 3.9], kueche: [1.1, 1.9], bad: [7.55, 1.55], wohnzimmer: [3.2, 6.9], gaestezimmer: [5.2, 2.2], balkon: [3.41, 9.68], draussen: [-0.75, 3.95] };
const TUERSCHNITT = FILM.find((s) => s.id === 'tuer').schnitt;
const LIEGT = { bett: 0, bad: Math.PI / 2 }; // wohin der Kopf zeigt, Winkel im Grundriss
const STURZ = [7.5, 1.95, 90]; // wo im Bad Platz zum Hinfallen ist, und wohin sie dabei schaut
const RAUM = { bett: 'Schlafzimmer', bettkante: 'Schlafzimmer', schlafzimmer: 'Schlafzimmer', flur: 'Flur', kueche: 'Kueche', bad: 'Bad', wohnzimmer: 'Wohnzimmer', gaestezimmer: 'Gaestezimmer', balkon: 'Balkon' };
const RAUMORT = { Schlafzimmer: 'schlafzimmer', Flur: 'flur', Kueche: 'kueche', Bad: 'bad', Wohnzimmer: 'wohnzimmer', Gaestezimmer: 'gaestezimmer', Balkon: 'balkon' };
const EILIG = /^(rauchNachricht|bad|herdAnsage|herdAus|notfall|tuer|wasser|ausfall-.+)$/; // Fristen, auf die man beim Zusehen wartet. Der Balkon läuft in Echtzeit
const el = (tag, mehr = {}, ...kinder) => { const e = Object.assign(document.createElement(tag), mehr); e.append(...kinder.filter((k) => k !== null && k !== undefined)); return e; };
const knopf = (text, tun, klasse = '') => { const b = el('button', { type: 'button', textContent: text, className: klasse }); b.addEventListener('click', tun); return b; };

const SCHRANK = 'MOEBEL_Medikamentenschrank_Tuer';
// Was im Ablauf von Hand geschieht: wo sie dafür steht, wohin sie schaut und wo die Hand hinfasst. Die Wirkung kommt erst mit dem Griff.
const GRIFFE = {
  schrankAuf: { ort: 'wohnzimmer', an: SCHRANK, blick: STAND[SCHRANK].blick, auf: true },
  nimmTabletten: { ort: 'wohnzimmer', platz: TABLETTEN.platz, blick: TABLETTEN.blick, pose: TABLETTEN.pose, hand: TABLETTEN.hand },
  schrankZu: { ort: 'wohnzimmer', an: SCHRANK, blick: STAND[SCHRANK].blick },
  herdEin: { ort: 'kueche', platz: [0.95, 1.55], blick: 270, pose: 'greifen', hand: [0.525, 1.48, 0.93], danach: { ort: 'kueche', platz: [0.86, 1.36], blick: 270, pose: 'ruehren' } },
  herdAus: { ort: 'kueche', platz: [0.95, 1.55], blick: 270, pose: 'greifen', hand: [0.525, 1.48, 0.93] },
  besuchsknopf: { ort: 'flur', platz: [0.5, 3.68], blick: 180, pose: 'knopf_druecken', hand: [0.5, 3.25, 1.05] },
  tuerAuf: { tuer: 'TUER_Wohnungstuer_Blatt', platz: [0.64, 4.45] },
  tuerZu: { tuer: 'TUER_Wohnungstuer_Blatt', zu: true }, // erst, wenn sie nicht mehr in der Tür steht
};

export function neueSimulation(api) {
  const { szene, kamera, daten, geraete, welt, zustand, bewegung, wasser, brand } = api;
  const $ = (s) => document.querySelector(s);
  const flucht = neueFlucht({ daten, frei: api.frei, raumBei: (x, y) => api.raumBei(x, y, daten), brand: () => brand?.brand?.feld ?? null, ausgang: GRIFFE.tuerAuf.platz });
  let l = null, szenario = FREI, wahl = null, zusatz = new Set(), rauch = null;
  let gang = 1, laeuft = true, tempo = 'auto', eile = null, sprung = null, bremse = 0, lauf = 0, echt = 0, antwortenAlt = '', film = null, filmSpiegel = '';
  let warteschlange = [], spricht = null, sprechRest = 0, wellenUhr = 0, piepUhr = 0;
  let nachrichten = [], protokoll = [], pfad = [], warter = [], puls = 0;
  const sichtbar = {}; // Handy -> Restzeit in Sekunden

  // ---------- 3D ----------
  const tueren = neueTueren(daten, bewegung), griffAn = neueGriffe(bewegung), signale = neueSignale(szene), markierung = neueMargarete(neueMarkierung(api.figur), { tueren: { ...tueren, oeffne(n) { const d = durchgang.find((x) => x.name === n); if (d) d.offen = true; tueren.oeffne(n); }, schliesse(n) { const d = durchgang.find((x) => x.name === n); if (d) d.offen = false; tueren.schliesse(n); } }, frei: api.frei, blaetter: () => bewegung.sperren({ x: 99, y: 99 }), griff: griffAn, bringe: fuehreTeil, meide: (x, z) => (!film && l && simApi.brennt() ? Math.max(0, 0.55 - flucht.abstand(x, -z)) : 0) }), spur = neueSpur(), flammen = neueFlammen();
  // Ein Teil, das ihre Hand führt. Der Schatten der Wohnung wird erst neu gerechnet, wenn es steht.
  let gefuehrt = 0;
  function fuehreTeil(n, a) { bewegung.stelle(n, STAND[n] ? sollFuer(a) : a, true); gefuehrt = 2; api.zeichne(); }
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
  let hand = null, schrankweit = 1; // hand: der Griff aus einem Ablauf, den sie gerade tut. schrankweit: So weit steht der Medikamentenschrank offen, wenn er offen ist
  function zeigeFaecher(sofort = false, s = l.s) {
    if (schrankInHand) return;
    const heute = (s.wochentag + Math.floor(s.zeit / TAG)) % 7;
    faecher.forEach((n, i) => {
      const leer = i < heute || (i === heute && s.fach === 'leer');
      bewegung.stelle(n, leer ? 1 : 0, sofort);
      if (tabletten[i]) tabletten[i].visible = !leer;
    });
  }
  const ortVon = (name) => geraete.get(name)?.mitte;
  const pulsiere = (sensor, farbe = 0x1fb5a8, wahlen) => { const o = ortVon(GERAET[sensor]); if (o) signale.ring(o, farbe, wahlen); };

  // Aus dem Bett steht sie neben dem Bett auf, nicht darin.
  function steheAuf() { if (markierung.echt) { if (kern.y > 0.3) kern.copy(welt(...PLATZ.bettkante, 0.03)); return; } if (kern.y > 0.3) { kern.copy(welt(...PLATZ.bettkante, 0.03)); markierung.gruppe.position.copy(kern); spur.leere(); } }
  // Zu sehen ist sie ganz oder gar nicht. Wo der Ausschnitt der Wohnung aufhört, hört auch der Boden auf.
  function inDerAnsicht() {
    const { x, z } = markierung.gruppe.position, [x0, y0, x1, y1] = api.schnitt(), r = markierung.echt ? 0.24 : 0.27;
    return x > x0 + r && x < x1 - r && -z > y0 + r && -z < y1 - r;
  }
  // stelle: genauer Platz [x, y] statt der Mitte des Raums
  function setzeMarke(ort, sofort = false, stelle = null) {
    const zumBett = ort === 'bett' && !sofort && markierung.echt, [x, y, z = 0] = stelle ?? PLATZ[zumBett ? 'bettkante' : ort], m = markierung.gruppe;
    if (zumBett) markierung.schautDannNach(SITZE.bett.blick); else if (ort === 'balkon' && !stelle) markierung.schautDannNach(0);
    const ziel = welt(x, y, z + 0.03);
    puls = 5;
    if (sofort) {
      markierung.zeige(false, true); m.position.copy(ziel); kern.copy(ziel); schwung = 0; spur.leere(); pfad = [];
      markierung.setze([x, y], stelle?.[3] ?? null, ort === 'bett' ? 'bett' : null);
      return;
    }
    if (ort === 'bettkante' && markierung.sitzt) { pfad = []; return; } // aus dem Bett bleibt sie erst auf der Kante sitzen
    // Über die Rundgangspunkte, damit die Markierung durch die Türen läuft.
    if (ort !== 'bett') steheAuf();
    const von = [kern.x, -kern.z];
    // In einer Türöffnung ist sie in keinem Raum, dann zählt der nächste Punkt.
    const raumVon = api.raumBei(...von, daten) ?? (kern.x > 0 ? api.raumBei(...api.PUNKTE[api.naechsterPunkt(...von)], daten) : null), raumNach = RAUM[ort];
    pfad = [];
    if (!film && simApi.brennt() && kern.x > 0) { // um das Feuer herum oder gar nicht
      const raus = ort === 'draussen', p = raus ? flucht.hinaus : flucht.weg([x, y]);
      pfad = (p ?? []).map((q) => welt(...q, 0.03));
      if (p && raus) pfad.push(ziel);
      return;
    }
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
      const weit = p.distanceTo(d.mitte), nah = geht && (film ? weit < 1.1 : d.weg ? weit < 1.9 : d.offen && weit < 1.3); // offen bleibt sie, bis sie durch ist
      if (nah && t.soll < 1) { d.offen = true; bewegung.stelle(d.name, 1); } else if (!nah && d.offen) { d.offen = false; bewegung.stelle(d.name, 0); }
    }
  }
  // Welche Türen liegen auf ihrem Weg? Vor einer, die noch aufgeht, bleibt sie stehen, wo das Blatt sie nicht trifft.
  // Ergebnis: Strecke bis dorthin, d.weg sagt, ob sie durch diese Tür geht.
  const BLATT = 1.05; // so weit reicht es um die Bänder herum, mit ihrem halben Körper
  function platzVorTuer() {
    let frei = Infinity;
    for (const d of durchgang) {
      const t = bewegung.teile.get(d.name);
      d.weg = false;
      if (!t || kern.distanceToSquared(d.mitte) > 6.3) continue;
      if (!d.angel) d.angel = t.o.getWorldPosition(new THREE.Vector3());
      let lang = 0, bis = Infinity;
      for (let i = 0; i < pfad.length; i++) {
        const a = i ? pfad[i - 1] : kern, b = pfad[i], x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z) || 1e-6;
        const f = Math.max(0, Math.min(1, ((d.mitte.x - a.x) * x + (d.mitte.z - a.z) * z) / (l * l)));
        const u = a.x - d.angel.x, v = a.z - d.angel.z, h = (u * x + v * z) / l, w = h * h - (u * u + v * v - BLATT * BLATT);
        if (bis === Infinity && w > 0 && -h + Math.sqrt(w) > 0 && -h - Math.sqrt(w) < l) bis = lang + Math.max(0, -h - Math.sqrt(w));
        if ((i || f > 0) && Math.hypot(a.x + x * f - d.mitte.x, a.z + z * f - d.mitte.z) < 0.3) { d.weg = true; break; }
        lang += l;
      }
      if (d.weg && t.lauf.x < 0.8 && kern.distanceTo(d.mitte) > 0.5) frei = Math.min(frei, bis);
    }
    return frei;
  }
  // Sie geht los, wird schneller und bremst vor dem Ziel. kern läuft genau auf dem Weg, der Punkt folgt ihm weich und rundet so die Ecken.
  const kern = new THREE.Vector3();
  let schwung = 0;
  function bewegeMarke(dt) {
    if (markierung.echt) return fuehreFigur(dt);
    const vonAllein = vonSelbst(), gemuetlich = vonAllein || pfad === zimmerweg || (knopfgang.phase && imBad), p = markierung.gruppe.position;
    const platz = vonAllein ? Infinity : platzVorTuer();
    if (!vonAllein) oeffneFuerMarke(p); // im Raum bleiben geschlossene Türen zu
    if (pfad.length && kern.y < 0) kern.y = 0.03; // erst aufstehen, dann gehen
    let rest = 0;
    pfad.forEach((q, i) => { rest += q.distanceTo(i ? pfad[i - 1] : kern); });
    const kraft = gemuetlich ? 1.6 : 4.5, hoechstens = gemuetlich ? GEHTEMPO : Math.min(4, Math.max(1.8, 1.4 + rest * 0.3));
    const soll = rest > 0 && platz > 0 ? Math.min(hoechstens, Math.sqrt(2 * kraft * Math.min(rest, platz)) + 0.04) : 0;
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
  // Die richtige Figur geht selbst: Weg, Türen und Hinsetzen stehen in margarete.js.
  function fuehreFigur(dt) {
    const gemuetlich = vonSelbst() || pfad === zimmerweg || knopfgang.phase || (taetig && !pfad.length), reglos = szenario.id === 'bad' && !l.s.aktiv && !pfad.length;
    const hoert = !!spricht && !knopfgang.phase && l.s.aktiv && l.s.ort !== 'bett';
    const geht = markierung.fuehre(dt, { pfad, eilig: !gemuetlich, hoert, haelt: hoert && gehoert < 3.5, schliesst: !l.s.notfall && !l.s.rauchAlarm && !simApi.brennt(), ort: l.s.ort === 'bett' && !pfad.length ? 'bett' : reglos ? 'boden' : null, platz: STURZ });
    gehoert = hoert ? gehoert + dt : 0;
    if (l.s.ort === 'bett' && !pfad.length && markierung.frei) markierung.setzeSich('bett');
    if (!pfad.length && markierung.frei && markierung.koerper.oben().name === 'gang' && l.s.aktiv) {
      const p = markierung.gruppe.position;
      if (!gerochen && feuerOrt && rauch.dicke[api.raumBei(p.x, -p.z, daten)] > 0.1) { gerochen = true; markierung.dann(Math.atan2(feuerOrt.x - p.x, p.z - feuerOrt.z) * 180 / Math.PI, () => markierung.tue('rauch_entdecken')); } // sieht hin und hält sich die Hand vor den Mund
      else if (l.s.ort === 'balkon' && Math.hypot(p.x - PLATZ.balkon[0], p.z + PLATZ.balkon[1]) < 0.1) markierung.tue('gelaender');
    }
    if (!markierung.sitzt) kern.copy(markierung.gruppe.position);
    if (!film && !vonSelbst()) schliesseHinterIhr();
    return geht;
  }
  // Zimmertüren, die sie selbst geöffnet hat, macht sie hinter sich wieder zu. Kommt etwas dazwischen, fallen sie allein zu.
  function schliesseHinterIhr() {
    const eilt = l.s.notfall || l.s.rauchAlarm || simApi.brennt(); // dann lässt sie die Türen offen stehen
    for (const d of durchgang) {
      if (eilt) { d.offen = false; continue; }
      const t = bewegung.teile.get(d.name), weit = markierung.gruppe.position.distanceTo(d.mitte);
      if (d.offen && weit > 1.3 && t.ist === t.soll && t.soll > 0) { d.offen = false; bewegung.stelle(d.name, 0); }
    }
  }
  let gehoert = 0, gerochen = false;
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
  const teilOffen = (n) => { const t = bewegung.teile.get(n); return t ? t.soll > 0.02 : undefined; };
  // Eine Tätigkeit aus leerlauf.js. Schritt für Schritt: [anfangen, ist es zu Ende?]
  let taetig = null;
  const steht = () => markierung.frei && markierung.koerper.oben().name === 'gang';
  function neueReihe(schritte) {
    let t = 0, los = false, griff = null;
    const weiter = (dt) => {
      if (!schritte.length) return;
      if (!los) { los = true; t = 0; griff = schritte[0][0]() ?? null; if (!griff?.schritt) griff = null; return; }
      t += dt;
      if (griff ? !griff.schritt(dt) && steht() : t > 0.1 && schritte[0][1](t)) { schritte.shift(); los = false; griff = null; }
    };
    weiter.laeuft = () => schritte.length > 0;
    weiter.spring = () => { schritte.length = 0; };
    return weiter;
  }
  const fasse = (name, nach, mehr) => neuerHandgriff({ figur: markierung, griff: griffAn, bewegung, stelle: fuehreTeil }, name, nach, mehr);
  // Öffnen, hineinsehen, wieder schließen. Kommt sie nicht an den Griff, bleibt es zu.
  function neueOeffnung({ teil, dauer, nurZu }) {
    const zu = [() => (teilOffen(teil) ? fasse(teil, 0) : null), steht];
    return neueReihe(nurZu ? [zu] : [[() => fasse(teil, STAND[teil].weit), steht], [() => {}, (t) => t > dauer || !teilOffen(teil)], zu]);
  }
  // Hahn auf, Hände waschen, Hahn zu. Das Wasser läuft erst, wenn ihre Hand den Hebel umlegt.
  function neueWaesche({ hahn, pose, hand }, dreh) {
    const klick = (an) => () => fasse(hahn, an ? 1 : 0, { klick: () => dreh(an) });
    return neueReihe([[klick(true), steht], [() => { markierung.tue(pose, { hand }); }, (t) => t > 5.5], [() => markierung.lass(), steht], [klick(false), steht]]);
  }
  const neuerGriff = ({ pose, hand, dauer }) => neueReihe(pose === 'stehen' ? [] : [[() => { markierung.tue(pose, { hand }); }, (t) => t > dauer]]);
  // Etwas holen, sich damit hinsetzen und es zurückbringen. Jeder Schritt beginnt, wenn der davor zu Ende ist.
  function neueFolge({ pose, platz, blick, folge: { weg, sitz, dort, zurueck } }) {
    const sitzt = () => markierung.sitzt === 'sitzt';
    const schritte = [[() => markierung.tue(pose), steht], [() => markierung.geheHin(weg), steht], [() => markierung.setzeSich(sitz), sitzt], [() => {}, (t) => t > dort], [() => markierung.steheAuf(), steht],
      [() => markierung.geheHin([...weg].reverse().concat([ort]), blick), steht], [() => markierung.tue(zurueck), steht]];
    const p = markierung.gruppe.position, ort = [p.x, -p.z];
    markierung.ablage = { weg, platz: ort, blick, clip: zurueck, nah: () => api.raumBei(p.x, -p.z, daten) === 'Wohnzimmer' };
    return neueReihe(schritte);
  }
  let eigenerPfad = null; // so bleibt ein Weg, den ein Klick vorgibt, unberührt
  let zimmerweg = null; // von selbst in ein anderes Zimmer: gemächlich, die Türen gehen dabei auf
  const vonSelbst = () => pfad === eigenerPfad && pfad.length > 0;
  const leerlauf = neuerLeerlauf({
    geh(punkte, tat) {
      const platz = tat.hand && !tat.hahn ? markierung.platzFuer(tat) : tat.platz;
      pfad = eigenerPfad = [...(markierung.echt ? [] : punkte.slice(0, -1)), platz].map(([x, y]) => welt(x, y, 0.03));
      if (markierung.echt) markierung.schautDannNach(tat.blick ?? null);
    },
    tue(tat, dreh) { taetig = !markierung.echt || tat.sitz ? null : tat.folge ? neueFolge(tat) : tat.teil ? neueOeffnung(tat) : tat.hahn ? neueWaesche(tat, dreh) : neuerGriff(tat); if (tat.sitz && markierung.echt) markierung.setzeSich(tat.sitz); },
    lass() { taetig = null; if (markierung.echt) { markierung.lass(); markierung.steheAuf(); } },
    wechsle(ort) { l.geh(ort); nachTat(); zimmerweg = pfad; },
    nochDabei: () => !!taetig?.laeuft?.(),
    da: () => !pfad.length, halt() { if (vonSelbst()) pfad = []; },
    zeige(ort) { if (GERAET[ort] && l.lebt(ort)) pulsiere(ort); }, // nur der Ring, die Logik erfährt davon nichts
    offen: teilOffen,
    hahnFrei: (n) => !!wasser && !wasser.offen && teilOffen(n) === false && !wasser.stand.becken[/Kueche/.test(n) ? 'Spuele' : 'Waschbecken'].stoepsel,
    hahnAn: teilOffen, hahn(n, an) { if (teilOffen(n) !== an) wasser.klick(n); },
  });
  function lebe(dt) {
    taetig?.(dt);
    leerlauf.schritt(dt, l.s.ort, darfLeerlauf(l.s, {
      pause: !laeuft || sprung !== null, gesteuert: false, handlung: (lebtMit && !ruht) || warter.length > 0 || griffe.length > 0 || !!knopfgang.phase || (pfad.length > 0 && !vonSelbst()),
      brennt: simApi.brennt(), nass: simApi.nass() || !!wasser?.laeuftUeber,
    }), l.nachts(), darfWandern(l.s, { frei: szenario === FREI && !schrankInHand && !api.schnittTeil(), nachts: l.nachts(), hahnAuf: simApi.hahnAuf() }));
  }

  // Aktoren in 3D nachziehen. Beim Scrollen gilt, wie weit Margarete ist, und was sie anfasst, bewegt ihre Hand.
  function gleicheAb(im = null) {
    const s = im ?? l.s, licht = im ? (r) => im.licht[r] : l.lichtAn;
    api.setzeNachtlichter({ Schlafzimmer: licht('schlafzimmer'), Flur: licht('flur'), Bad: licht('bad') });
    for (const n of [1, 2, 3, 4]) api.leuchte(`Kochfeld_Sensortasten_Zone_${n}`, s.herdTeile.has(`Zone_${n}`) ? 0xff3a10 : null);
    gluten.forEach((m, i) => { if (m) m.visible = s.herdTeile.has(`Zone_${i + 1}`); });
    api.leuchte('Backofen_Sensortasten_Innenlicht', s.herdTeile.has('ofen') ? 0xffb050 : null);
    if (!im || !markierung.echt) {
      tuer('Wohnungstuer', s.tuerOffen);
      if (!schrankInHand && !(hand && hand.name === SCHRANK)) schranktuer.forEach((n) => bewegung.stelle(n, s.schrankOffen ? sollFuer(schrankweit) : 0));
    }
    zeigeFaecher(false, s);
    api.zeichne();
  }

  // ---------- Ereignisse aus der Logik ----------
  function empfange(e) {
    if (e.art === 'stand') return;
    if (e.art === 'sensor' && RAUMSENSOR.has(e.sensor)) { if (!ringe.some((r) => r.sensor === e.sensor)) ringe.push({ sensor: e.sensor, rest: 6 }); }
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
      if (!e.wiederholung) { schreibe(e.zeit, `Ansage: „${e.text}“`, 'ansage', e.annahme); halt(); }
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
  const handys = $('#handys'), sprechblase = $('#ansage'), meldungen = $('#meldungen');
  // Passen Durchsage und Nachrichten nicht übereinander, rücken sie zusammen.
  const passe = () => { meldungen.classList.remove('eng'); meldungen.classList.toggle('eng', meldungen.scrollHeight > meldungen.clientHeight + 1); };
  const mass = new ResizeObserver(() => requestAnimationFrame(passe)); for (const e of [meldungen, handys, sprechblase]) mass.observe(e);

  const wartend = (sek) => new Promise((ok) => warter.push({ wann: l.s.zeit + sek, ok }));
  async function tu(f) {
    const mein = lauf;
    leerlauf.stoere();
    laeuft = true;
    const weiter = () => { if (mein !== lauf) throw new Error('abgebrochen'); };
    const warte = async (sek) => { nachTat(); if (griffe.length) { await new Promise((ok) => { nachGriff.push(ok); }); weiter(); } await wartend(sek); weiter(); };
    try { await f(vonHand(l), warte, wahl, simApi); } catch (e) { if (e.message !== 'abgebrochen') throw e; return; }
    if (mein === lauf) nachTat();
  }
  // ---------- Handgriffe im Ablauf ----------
  let griffe = [], nachGriff = [];
  // Dieselbe Logik, nur dass Margarete vorher hingeht und zufasst.
  function vonHand(x) {
    if (!markierung.echt) return x;
    return new Proxy(x, { get(o, n) {
      const g = GRIFFE[n], f = o[n];
      if (typeof f !== 'function') return f;
      if (!g || (g.ort && g.ort !== o.s.ort) || !o.s.aktiv) return f.bind(o);
      return (...a) => { nachTat(); griffe.push({ ...g, t: 0, tun: () => f.apply(o, a) }); };
    } });
  }
  function fertigGegriffen() { griffe = []; hand = null; for (const ok of nachGriff.splice(0)) ok(); }
  function greifWeiter(dt) {
    const g = griffe[0];
    if (!g) return;
    const wirkt = () => { griffe.shift(); g.tun?.(); if (g.danach && szenario !== FREI && l.s.herdTeile.has('Zone_1')) griffe.push({ ...g.danach, t: 0 }); nachTat(); if (!griffe.length) fertigGegriffen(); };
    g.t += dt;
    if (g.t > 45 || (g.ort && g.ort !== l.s.ort)) { hand = null; wirkt(); return; }
    if (hand) return;
    if (g.lauf) { const [ab, bis] = markierung.koerper.info[g.pose].haelt ?? markierung.koerper.info[g.pose].gedrueckt; if (g.lauf.griff?.fasst || g.lauf.t >= (ab + bis) / 2) wirkt(); return; }
    if (g.los && g.tuer) return; // sie ist auf dem Weg zur Klinke
    if (pfad.length || markierung.beschaeftigt) return;
    if (g.tuer) { g.los = true; if (!(g.zu ? kern.x > 0 && markierung.macheZu(g.tuer, wirkt) : markierung.macheAuf(g.tuer, wirkt, kern.x > 0 ? g.platz : null))) wirkt(); return; }
    if (!g.los) {
      const s = STAND[g.an];
      g.los = true; pfad = [welt(...(s ? (g.auf ? s.platz : s.schritt) : markierung.platzFuer(g)), 0.03)]; markierung.schautDannNach(g.blick);
      return;
    }
    if (g.an) { // Der Kontakt am Schrank meldet das Öffnen mit dem ersten Spalt, das Schließen erst, wenn er zu ist.
      if (g.auf) schrankweit = STAND[g.an].weit;
      hand = fasse(g.an, g.auf ? schrankweit : 0, { beiGriff() { if (g.auf) { const f = g.tun; g.tun = null; f(); nachTat(); } }, fertig() { hand = null; wirkt(); if (!g.auf) schrankweit = 1; } });
      return;
    }
    g.lauf = markierung.tue(g.pose, { hand: g.hand });
    if (!g.tun || !g.lauf) wirkt(); // Rühren geht weiter, bis sie weggeht
  }

  // ---------- Knopf im Bad ----------
  let kappe = null, kappeRuhe = 0, kappeUnten = false, imBad = false;
  geraete.get(GERAET.taster)?.objekt.traverse((o) => { if (o.isMesh && /Petrol/.test([o.material].flat()[0].name)) { kappe = o; kappeRuhe = o.position.z; } });
  const knopfgang = neuerKnopfgang({
    geh([x, y]) { imBad = l.s.ort === 'bad'; if (!imBad || Math.hypot(kern.x - x, kern.z + y) > 0.1) geheZu('Bad', x, y, true); nachTat(); }, // steht sie schon dort, genügt der Griff
    da: () => l.s.ort === 'bad' && !pfad.length && (markierung.echt || markierung.gruppe.position.distanceTo(kern) < 0.02),
    pose: (name, ziel) => markierung.pose(name, ziel?.hand ? { ...ziel, blick: Math.atan2(ziel.hand[0] - kern.x, ziel.hand[1] + kern.z) * 180 / Math.PI } : ziel),
    taste(an) { kappeUnten = an; api.leuchte('Taster_Abbruch', an ? 0x35e0c8 : null); if (an) pulsiere('taster', 0x1fb5a8, { groesse: 0.4 }); },
    druecke() {
      const gut = l.s.notfall?.stufe === 1;
      tat((x) => { x.taster(); if (x.s.ort === 'bad') x.bewegt(true); }); // der Griff zum Knopf ist auch eine Bewegung
      if (!gut || l.s.notfall) return;
      warteschlange = []; sprechRest = 0;
      if (szenario.id === 'badlang') api.sage('Alles gut.', true);
    },
    fertig() {},
  });
  // In Gedanken versunken holt sie erst die Durchsage zurück. Am Boden liegend kann sie nicht antworten.
  const wach = () => l.s.aktiv || (szenario.id === 'badlang' && l.s.ort === 'bad' && l.s.notfall?.stufe === 1);
  // Fragt das System nach, und sie kann antworten?
  const fragt = () => l.s.notfall?.stufe === 1 && l.s.ort === 'bad' && wach() && !film;
  function druecke() {
    if (!l || !ortVon(GERAET.taster) || l.s.ort === 'draussen' || (!wach() && l.s.ort !== 'bett')) return false;
    leerlauf.stoere();
    knopfgang.starte(drinnen());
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
    if (szenario.id === 'medikamente' && l.s.schrankOffen && !markierung.echt) pfad = [welt(4.1, 6.3, 0.03)];
    gleicheAb(); zeigeStand(); zeigeHandys();
  }

  // ---------- Margarete ----------
  // Wer selbst durch die Wohnung läuft, ist zu Besuch: Er fasst alles selbst an, und Margarete lebt daneben weiter.
  const drinnen = () => zustand.innen && zustand.modus === 'laufen';
  // Von außen gesehen geht sie dorthin, wo man etwas anfasst. Liegt sie reglos da, bleibt sie, wo sie ist.
  function geheZu(raum, x, y, genau = false) {
    if (drinnen() || !RAUMORT[raum] || l.s.ort === 'draussen' || (!wach() && l.s.ort !== 'bett')) return;
    const da = RAUM[l.s.ort] === raum;
    if (da && l.s.ort === 'bett') return;
    if (simApi.brennt()) return; // jetzt bringt sie sich nur in Sicherheit
    markenStelle = genau ? [x, y] : api.PUNKTE[api.naechsterPunkt(x, y, raum)];
    // Führt der Weg aus dem gezeigten Teil der Wohnung hinaus, zeigt die Ansicht alles, statt sie verschwinden zu lassen.
    const [zx, zy] = markenStelle, [x0, y0, x1, y1] = api.schnitt(), r = 0.3;
    if (zx < x0 + r || zx > x1 - r || zy < y0 + r || zy > y1 - r) api.weite();
    if (da) l.bewegt(true); else l.geh(RAUMORT[raum]);
  }

  let verbrannt = false; // Das Feuer ist aus, Asche und Trümmer liegen noch da
  const simApi = {
    brennt: () => !!rauch?.ort && !rauch.geloescht,
    loesche() { rauch.loesche(); brand?.loesche(); schreibe(l.s.zeit, 'Das Feuer ist aus. Jetzt wird gelüftet.', 'gut'); },
    hahnAuf: () => !!wasser?.offen && !leerlauf.hahnOffen, nass: () => !!wasser?.nass && !wasser.schwappt,
    hahnZu() { wasser.alleZu(); schreibe(l.s.zeit, 'Der Wasserhahn ist zu.', 'info'); },
    hahnAn(b) { const satz = wasser?.dreheAuf(b); if (satz) schreibe(l.s.zeit, satz, 'info'); }, schwappt: () => !!wasser?.schwappt || !!wasser?.laeuftUeber,
    ohneRauch() { for (const r of [...l.s.rauch]) l.rauchAus(r); rauch = neuerRauch(daten); feuerOrt = null; gerochen = false; flucht.vergiss(); },
    raeumeAuf() { api.blende(); verbrannt = false; brand?.zurueck(true); simApi.ohneRauch(); api.schattenNeu(); },
    // Der Rauch zieht ab, das Verbrannte bleibt. Ergebnis: Ist etwas verbrannt?
    lueften() { if (brand?.brand?.frisch ?? true) return false; verbrannt = true; simApi.ohneRauch(); return true; },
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
    knopfgang.vergiss(); fertigGegriffen();
    leerlauf.vergiss(); ringe = []; gang = 1; nachrichten = []; protokoll = []; warteschlange = []; spricht = null; warter = []; sprung = null; bremse = 0; film = null; eile = null; horcher = []; lebtMit = null; ruht = false; zufall.rest = 50; markenStelle = null; pfad = [];
    for (const w in sichtbar) delete sichtbar[w];
    sprechblase.hidden = true; signale.leere();
    tempo = tempoNeu; laeuft = true; lauf++;
    rauch = neuerRauch(daten);
    feuerOrt = null; gerochen = false; flucht.vergiss(); harrt = false;
    brand?.zurueck(); bewegung.zurueck(); wasser?.zurueck();
    zeigeFaecher(true); schrankweit = 1;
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
  // Alles wie beim Öffnen der Seite: Feuer, Wasser, Türen, Schränke, Geräte, Nachrichten und Margarete.
  function stelleZurueck() {
    if (!l || film) return;
    api.blende(); frei();
    verbrannt = false; brand?.zurueck(true); wasser?.zurueck(true); bewegung.zurueck(true);
    gleicheAb(); api.schattenNeu();
  }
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

  // ---------- Szenarien mitten in der Wohnung ----------
  let lebtMit = null, ruht = false, horcher = []; // ruht: In diesem Ablauf wartet sie gerade und darf sich beschäftigen
  const zufall = neuerZufall();
  const nachts = () => { const z = l.s.zeit % TAG; return z >= 21 * STD || z < 6.5 * STD; };
  // Wartet echte Sekunden, bis wahr() stimmt. Ergebnis: Ist es dazu gekommen?
  const bis = (wahr, sek) => new Promise((ok) => horcher.push({ wahr, rest: sek, ok }));
  function horche(dt) {
    if (!horcher.length) return;
    const fertig = [];
    horcher = horcher.filter((h) => { if (h.wahr()) fertig.push([h, true]); else if ((h.rest -= dt) <= 0) fertig.push([h, false]); else return true; return false; });
    for (const [h, ja] of fertig) h.ok(ja);
  }
  // Bringt in Ordnung, was ein abgebrochener Ablauf hinterlassen hat, ohne dass sie dafür springt.
  function ordne() {
    knopfgang.vergiss(); fertigGegriffen();
    if (simApi.brennt()) simApi.loesche();
    if (l.s.rauchAlarm) l.rauchEntwarnung();
    if (rauch.ort || verbrannt) simApi.raeumeAuf();
    if (l.s.notfall) l.notfallErledigt();
    for (const n of [...l.s.ausfall]) l.sensorAn(n);
    if (l.s.sperreBis !== null) l.herdFreigeben();
    if (l.s.herdAn) l.herdAus();
    if (simApi.hahnAuf()) simApi.hahnZu();
    if (l.s.schrankOffen) l.schrankZu('unklar');
    if (!l.s.aktiv && l.s.ort !== 'bett') l.bewegt(true);
    tempo = 'auto'; nachTat();
  }
  function hoerAuf() { lauf++; warter = []; horcher = []; lebtMit = null; ruht = false; szenario = FREI; tempo = 'auto'; eile = null; sprung = null; }
  function erlebe(id, satz = true) {
    const was = id === 'rauch' ? FEUER : id === 'heim' ? HEIM : LIVE.find((x) => x.id === id);
    if (!was?.tu || !l || film) return false;
    const vorher = !!lebtMit;
    hoerAuf();
    if ((vorher || verbrannt) && id !== 'rauch' && id !== 'heim') ordne();
    leerlauf.stoere(); laeuft = true;
    szenario = { ...(SZENARIEN.find((s) => s.id === id) ?? FREI), id, tempo: 'auto' };
    lebtMit = was;
    if (id !== 'heim') { nachrichten = []; for (const w in sichtbar) delete sichtbar[w]; zeigeHandys(); } // die Nachrichten des vorigen Szenarios gelten nicht mehr
    const mein = lauf, noch = () => { if (mein !== lauf) throw new Error('abgebrochen'); }, nach = async (p) => { const r = await p; noch(); return r; };
    const steht = () => !pfad.length && !griffe.length && (!markierung.echt || (!markierung.beschaeftigt && (markierung.sitzt !== 'liegt' || l.s.ort === 'bett')));
    const h = {
      l: vonHand(l), figur: markierung, sim: simApi, knopfgang, druecke, nachts, get s() { return l.s; },
      sturz: STURZ.slice(0, 2), becken: STAND.DETAIL_Bad_Waschtischarmatur_Hebel.platz,
      stunde: () => (l.s.zeit % TAG) / STD, tempo(t) { tempo = t; eile = null; },
      gemeldet: (text) => nachrichten.some((m) => m.text.includes(text)),
      feuerNah: () => { const p = markierung.gruppe.position; return !!feuerOrt && (rauch.orte.has(api.raumBei(p.x, -p.z, daten)) || flucht.brennend.has(flucht.raum)) && rauch.glut > 0.15; },
      fluchtweg: () => { rechneFlucht(); return !!flucht.hinaus; }, weiche, draussen: () => l.s.ort === 'draussen' && markierung.gruppe.position.x < 0,
      geh(ort, platz = null) { ruht = false; if (platz) markenStelle = platz; if (l.s.ort === ort) l.bewegt(true); else l.geh(ort); nachTat(); },
      bis: (wahr, sek) => { nachTat(); ruht = true; return nach(bis(wahr, sek)).then((r) => { ruht = false; return r; }); },
      pause: (sek) => { nachTat(); return nach(bis(() => false, sek)); },
      griff: () => { nachTat(); return nach(bis(() => !griffe.length, 60)); },
      async da() { nachTat(); await nach(bis(() => false, 0.25)); return nach(bis(steht, 60)); },
      async inBett() {
        if (l.s.ort === 'draussen') { h.l.tuerAuf(); await h.da(); h.geh('flur'); await h.da(); h.l.tuerZu(); await h.da(); }
        if (l.s.ort !== 'bett') { h.geh('bett'); await nach(bis(() => false, 0.25)); }
        return nach(bis(() => !pfad.length && (!markierung.echt || markierung.sitzt === 'liegt'), 90));
      },
      // Stellt die Uhr mit einer Überblendung vor. ort: wo sie dann ist
      uhr(stunde, ort = l.s.ort) {
        const war = l.s.ort;
        api.blende(); leerlauf.stoere(); l.stelleUhr(stunde * STD, ort);
        markenOrt = ort; eile = null;
        if (ort !== war) setzeMarke(ort, true);
        gleicheAb(); zeigeStand();
      },
      // Sie steht am Waschtisch und legt den Hebel um. Beim Aufdrehen ist der Stopfen drin.
      async hahn(an) {
        if (an === simApi.hahnAuf()) return;
        const n = 'DETAIL_Bad_Waschtischarmatur_Hebel', dreh = () => { if (an) simApi.hahnAn('Waschbecken'); else simApi.hahnZu(); };
        if (!markierung.echt) { dreh(); return; }
        let los = false;
        markierung.dann(STAND[n].blick, () => { los = true; hand = fasse(n, an ? 1 : 0, { klick: dreh, fertig() { hand = null; } }); });
        await nach(bis(() => los && !hand, 12));
        if (an !== simApi.hahnAuf()) dreh();
        await h.da();
      },
    };
    if (satz && was.satz) api.sage(was.satz);
    if (was.satz) schreibe(l.s.zeit, was.satz, 'info');
    (async () => {
      if (vorher && id !== 'rauch') await h.da();
      if (l.s.ort === 'draussen' && id !== 'rauch' && id !== 'heim') { h.l.tuerAuf(); await h.da(); h.geh('flur'); await h.da(); h.l.tuerZu(); await h.da(); }
      await was.tu(h);
      hoerAuf(); nachTat(); leerlauf.stoere();
    })().catch((e) => { if (e.message !== 'abgebrochen') { console.error(e); if (mein === lauf) hoerAuf(); } });
    return true;
  }
  // Feuer an einer beliebigen Stelle. Brennt dort nichts von selbst, lodert es genau da. Ergebnis: Raum oder null
  function legeFeuer(x, y, hoehe, raum) {
    if (!l || film || !(raum in rauch.dicke)) return null;
    const schon = simApi.brennt();
    if (!schon) { if (rauch.ort || verbrannt) simApi.raeumeAuf(); stelleFeuerAn(x, hoehe, -y); gerochen = false; }
    if (raum === 'Kueche' && Math.hypot(x - 0.4, y - 1.45) < 0.45 && l.s.herdStrom) l.herdEin();
    flucht.lege(x, y); rauch.entzuende(raum); brand?.entzuende(x, y, hoehe);
    schreibe(l.s.zeit, `Es brennt: ${api.RAUMNAMEN[raum]}.`, 'warn');
    if (lebtMit !== FEUER) { fertigGegriffen(); erlebe('rauch', false); }
    wacheFeuer(1);
    return raum;
  }
  let feuerOrt = null;
  // ---------- Margarete und das Feuer ----------
  // Sie geht hinaus, solange der Weg frei ist. Sonst bleibt sie weit weg vom Feuer. Kommt es in ihren Raum, fängt alles von vorn an, bevor etwas passiert.
  let harrt = false, fluchtUhr = 0; // harrt: Der Weg hinaus ist versperrt, sie wartet in einem Raum, in dem es nicht brennt
  const rechneFlucht = () => { const p = markierung.gruppe.position; flucht.rechne(p.x, -p.z); };
  // Bleibt, wo sie ist. Die Logik erfährt, in welchem Raum das ist.
  function bleib() {
    fertigGegriffen(); knopfgang.vergiss(); pfad = [];
    const p = markierung.gruppe.position, ort = RAUMORT[flucht.raum];
    if (!ort || RAUM[l.s.ort] === flucht.raum) return;
    l.geh(ort); markenOrt = ort; markenStelle = null; kern.copy(p);
  }
  // So weit weg vom Feuer wie möglich. Ergebnis: Gibt es so einen Platz?
  function weiche() {
    rechneFlucht();
    const z = flucht.zuflucht();
    if (!z) { api.zuNah(); return false; }
    harrt = true; fertigGegriffen();
    const ort = RAUMORT[z.raum];
    if (l.s.ort !== ort) l.geh(ort); else l.bewegt(true);
    markenOrt = ort; markenStelle = null;
    setzeMarke(ort, false, z.platz); nachTat();
    return true;
  }
  function wacheFeuer(dt) {
    if (film || !l || !simApi.brennt() || kern.x < 0) { harrt = false; return; }
    if ((fluchtUhr -= dt) > 0) return;
    fluchtUhr = 0.3;
    rechneFlucht();
    const p = markierung.gruppe.position, hier = flucht.brennend.has(flucht.raum), da = flucht.raum === RAUM[l.s.ort] || !pfad.length;
    if (flucht.nah < GEFAHR || (hier && !flucht.hinaus && ((harrt && da) || !flucht.zuflucht()))) { api.zuNah(); return; }
    if (pfad.length && flucht.versperrt([[p.x, -p.z], ...pfad.map((q) => [q.x, -q.z])])) bleib();
  }
  function stelleFeuer(raum) {
    const [moebel, hoehe] = HERD[raum], o = szene.getObjectByName(moebel);
    const m = o ? new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()) : welt(...PLATZ[raum.toLowerCase()]);
    stelleFeuerAn(m.x, hoehe, m.z);
    if (raum === 'Kueche') feuerlicht.position.x += 0.35;
  }
  function stelleFeuerAn(x, hoehe, z) {
    feuerOrt = new THREE.Vector3(x, hoehe, z);
    flammen.gruppe.position.copy(feuerOrt);
    feuerlicht.position.set(x, Math.min(2.2, hoehe + 0.55), z);
    api.schattenNeu();
  }
  function entzuende(raum) {
    stelleFeuer(raum);
    if (raum === 'Kueche' && !zusatz.has('nachts')) l.herdEin();
    flucht.lege(feuerOrt.x, -feuerOrt.z); rauch.entzuende(raum); brand?.entzuende(feuerOrt.x, -feuerOrt.z, feuerOrt.y);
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
    if (griffe.length || (markierung.echt && !vonSelbst() && (pfad.length || markierung.beschaeftigt && markierung.sitzt))) return 1; // Sie geht so schnell wie ein Mensch, die Uhr wartet auf sie.
    if (tempo !== 'auto') return markierung.echt && /^ruehren/.test(markierung.koerper.oben().name) ? Math.min(12, tempo) : tempo; // so sieht man sie auch kochen
    // Auf Ingrid wartet nur, wer das Wasser laufen lässt. In der Szene dreht Margarete es selbst ab.
    const w = leerlauf.hahnOffen ? null : wasser?.bisVoll(), liste = l.fristen().filter((x) => (EILIG.test(x.name) && (x.name !== 'wasser' || l.s.wasser)) || (x.name === 'wasserIngrid' && wasser?.offen && !lebtMit));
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
      lauf++; warter = []; fertigGegriffen(); warteschlange = []; spricht = null; sprechblase.hidden = true; nachrichten = []; ringe = []; pfad = []; sprung = null;
      for (const w in sichtbar) delete sichtbar[w];
      zeigeHandys(); signale.leere(); knopfgang.vergiss(); leerlauf.vergiss(); wasser?.zurueck(true); verbrannt = false; brand?.zurueck(true);
      if (!weiter) bewegung.zurueck();
      film = v; filmSpiegel = '';
      feuerOrt = null;
      if (v.szene.feuer) stelleFeuer(v.szene.feuer);
    }
    const dazu = v.stelle(sek);
    l = v.l; rauch = v.rauch;
    if (!neu) for (const e of dazu) {
      if (e.art === 'sensor' && (!markierung.echt || e.sensor.startsWith('rauch'))) pulsiere(e.sensor, e.sensor.startsWith('rauch') ? 0xff3b30 : 0x1fb5a8);
      if (e.art === 'ansage') for (const o of e.orte) for (const warte of [0, 0.45, 0.9]) { const p = ortVon(LAUTSPRECHER[o]); if (p) signale.ring(p, 0xffb648, { groesse: 0.75, dauer: 1.3, warte }); }
    }
    filmNeu ||= neu && !weiter;
    const [x, y, liegt = 0] = v.platz(), ziel = welt(x, y, liegt && l.s.ort === 'bett' ? 0.65 : 0.03);
    kern.copy(ziel);
    if (markierung.lege(liegt > 0.5, LIEGT[l.s.ort])) { markierung.gruppe.position.copy(ziel); spur.leere(); }
    if (neu && !weiter) { markierung.zeige(false, true); if (!markierung.echt) markierung.gruppe.position.copy(ziel); spur.leere(); for (const d of durchgang) d.offen = false; }
    if (!markierung.echt) spiegle(v.sek);
    if (zustand.nacht === l.hellDraussen()) api.setzeLicht(!l.hellDraussen());
    api.zeichne();
  }
  // Was in der Szene zur Sekunde sek zu sehen ist. war: bis dahin haben sich die Melder schon gezeigt
  function spiegle(sek, war = sek) {
    const a = ablauf(film.szene, daten), { wort, stand } = a.bei(sek);
    if (wort !== filmSpiegel) { filmSpiegel = wort; gleicheAb(stand); }
    if (sek > war) for (const m of a.melder) if (m.sek > war && m.sek <= sek && !m.sensor.startsWith('rauch')) pulsiere(m.sensor);
  }
  let filmNeu = false, filmWar = 0;
  function schrittFilm(dt) {
    if (markierung.echt) {
      const neu = filmNeu, geht = markierung.filme(dt, { szene: film.szene, sek: film.sek, neu }), sek = film.szene.davor ? film.sek : Math.max(markierung.filmzeit.sek, film.szene.feuer ? film.sek : 0);
      spiegle(sek, neu ? sek : filmWar); filmWar = sek;
      kern.copy(markierung.gruppe.position);
      filmNeu = false;
      return geht;
    }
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
      wacheFeuer(dt);
      lebe(dt);
      if (hand && !hand.schritt(Math.min(0.05, dt)) && hand) hand = null;
      greifWeiter(dt);
      horche(dt);
      const kommt = zufall.schritt(dt, { frei: api.zufaellig() && szenario === FREI && laeuft && !griffe.length && !knopfgang.phase && l.s.ort !== 'draussen' && !l.s.notfall && !l.s.rauchAlarm && !simApi.brennt() && !verbrannt && !simApi.hahnAuf(), stunde: (l.s.zeit % TAG) / STD, imBett: l.s.ort === 'bett', s: l.s });
      if (kommt) erlebe(kommt.id);
      raeumeHandys(dt);
      if ((standUhr -= dt) <= 0) { standUhr = 0.25; zeigeStand(); }
      sprichWeiter(dt);
    }
    if (l.s.rauch.size && (piepUhr -= dt) <= 0) { piepUhr = 0.8; for (const r of l.s.rauch) pulsiere(`rauch${r}`, 0xff3b30, { groesse: 0.8, dauer: 0.9 }); }

    const ruck = Math.min(0.05, dt), geht = film ? schrittFilm(Math.min(0.1, dt)) : bewegeMarke(ruck), drueckt = knopfgang.schritt(ruck, fragt()) | bewegeKappe(ruck);
    zeigeRinge(ruck);
    puls = Math.max(0, puls - dt);
    if (!film && !markierung.echt) {
      if (l.s.ort === 'bett' && pfad.length === 1 && !markierung.liegt && kern.distanceTo(pfad[0]) < 1.1) { markierung.lege(true, LIEGT.bett); markierung.gruppe.position.copy(kern.copy(pfad.shift())); }
      const liegt = !pfad.length && (l.s.ort === 'bett' || (szenario.id === 'bad' && !l.s.aktiv));
      if (markierung.lege(liegt, LIEGT[l.s.ort]) && !liegt) steheAuf();
    }
    const kasten = geraete.get('GERAET_07_Unterverteilung_Herd')?.objekt, davor = !zustand.innen && api.schnitt()[3] === TUERSCHNITT[3]; // hängt an der weggeschnittenen Flurwand und stünde vor ihr in der Luft
    if (kasten && kasten.visible === davor) { kasten.visible = !davor; api.zeichne(); }
    const da = inDerAnsicht();
    markierung.zeige(da); markierung.gruppe.visible = da;
    const spurt = spur.schritt(ruck, markierung.gruppe.position, geht && !markierung.echt && markierung.gruppe.visible && !api.ruhig.matches);
    const faerbt = markierung.schritt(echt, l.s.aktiv || l.s.ort === 'draussen', puls > 0 && !api.ruhig.matches, ruck);
    if (markierung.bewegt && api.koerperschatten()) api.figurschatten();
    if (gefuehrt && !--gefuehrt) api.schattenNeu();
    const signal = signale.schritt(dt, kamera);
    // In der freien Ansicht zeigt brand/ das Feuer. Bis es so weit ist und im Film, der auch rückwärts läuft, brennen die einfachen Flammen.
    const lodert = !film && brand?.schritt(laeuft ? dt : 0, { echt: dt, innen: zustand.innen, nacht: zustand.nacht, sie: freiFuerSie }), glut = rauch.glut * (film ? 1 : brand?.einfach ?? 1);
    if (lodert) gluten.forEach((m, i) => { if (m?.visible) m.visible = brand.steht(`GERAET_X8_Kochfeld_Sensortasten_Zone_${i + 1}`); });
    flammen.schritt(echt, glut, zustand.innen);
    rauchkoerper.schritt(echt, { ...rauch, glut }, feuerOrt, kamera, zustand.nacht ? 0.32 : 1, zustand.innen);
    feuerlicht.intensity = glut * (zustand.nacht ? 0.75 : 0.55) * (5.5 + 1.6 * Math.sin(echt * 13.1) * Math.sin(echt * 7.7) + 1.1 * Math.sin(echt * 23.7));
    nebel();
    const fliesst = wasser?.schritt(dt);
    return gefuehrt > 0 || lodert || fliesst || signal || geht || drueckt || fragt() || spurt || faerbt || ringe.length > 0 || (puls > 0 && markierung.gruppe.visible) || rauch.glut > 0 || qualmt();
  }
  let standUhr = 0;
  // Wo es nicht brennen darf: ihr Platz, der Weg, den sie gerade geht, und der bis hinaus. Ist sie fort, null
  function freiFuerSie() {
    const p = markierung.gruppe.position, imBett = p.y > 0.3, wege = pfad.map((q) => [q.x, -q.z]), [x, y] = wege.at(-1) ?? [p.x, -p.z];
    if (p.x < 0 && x < 0) return null;
    const hinaus = x < 0 || !flucht.hinaus ? [] : [...flucht.hinaus, GRIFFE.tuerAuf.platz, PLATZ.draussen]; // versperrt das Feuer den Weg schon, bleibt nur ihr Platz frei
    return { x: p.x, y: -p.z, traegt: !!markierung.liegt || !!markierung.sitzt || p.y < 0, stehtAuf: imBett && l.s.ort !== 'bett', weg: [...(imBett ? [PLATZ.bettkante] : []), ...wege, ...hinaus] };
  }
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
    if (schranktuer.includes(t.name)) { schrankweit = 1; hand = null; return tat((x) => (x.s.schrankOffen ? x.schrankZu() : x.schrankAuf())); }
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
    schritt, starte, frei, beende, stelleZurueck, zeigeFilm, griff, gesperrt, bedienung, bediene, druecke, erlebe, legeFeuer, LIVE,
    get lebtMit() { return lebtMit; }, get brennt() { return !!l && simApi.brennt(); }, get verbrannt() { return verbrannt; }, get zufall() { return zufall; },
    loesche() { if (simApi.brennt()) simApi.loesche(); },
    // Schluss mit dem Szenario: Sie steht auf, der Herd geht aus, das Feuer ist weg.
    brichAb() { if (!lebtMit) return; hoerAuf(); ordne(); leerlauf.stoere(); if (l.s.ort === 'draussen') erlebe('heim'); },
    get darfDruecken() { return !!l && fragt() && !knopfgang.phase; }, get knopfgang() { return knopfgang; }, get ziel() { return pfad.at(-1) ?? kern; },
    // Wer etwas anfasst, ist Margarete.
    beruehre(raum, x, y) { if (l) { zufall.stoere(); leerlauf.stoere(); geheZu(raum, x, y); nachTat(); } },
    schicke(raum, x, y) { if (l) { zufall.stoere(); leerlauf.stoere(); geheZu(raum, x, y, true); nachTat(); } },
    setze(ort) { l.geh(ort); markenOrt = ort; markenStelle = null; setzeMarke(ort, true); }, // ohne Weg dorthin, für die Prüfungen
    istIn: (raum) => RAUM[l.s.ort] === raum,
    stelleTageszeit(nacht) {
      if (l.hellDraussen() !== nacht) return;
      l.s.hellVorgabe = null;
      leerlauf.stoere();
      const ort = nacht ? 'bett' : l.s.ort === 'bett' ? 'wohnzimmer' : l.s.ort;
      l.stelleUhr((nacht ? 22.5 : 9.5) * STD, ort);
      markenOrt = l.s.ort; eile = null;
      setzeMarke(ort, true);
      gleicheAb(); zeigeStand();
    },
    qualitaet(q) { brand?.qualitaet(q); rauchkoerper.baue({ hoch: 28, mittel: 16, niedrig: 8 }[q]); api.zeichne(); },
    get logik() { return l; }, get rauch() { return rauch; }, get szenario() { return szenario; }, get leerlauf() { return leerlauf; }, get protokoll() { return protokoll; }, figur: markierung, get film() { return film; }, springe, pulsiere,
    // Die Figur löst den Platzhalter ab und steht, sitzt oder liegt gleich richtig.
    nimmFigur() {
      markierung.nimm();
      if (film) { filmNeu = true; return; }
      const { x, z } = kern;
      if (l.s.ort === 'bett') setzeMarke('bett', true); else markierung.setze([x, -z], szenario.ab?.[3] ?? null);
      if (l.s.ort === 'bettkante') kern.copy(markierung.gruppe.position);
    },
    pause(an) { laeuft = !an; },
    halteSchrank(an) { schrankInHand = an; laeuft = !an; if (!an) { gleicheAb(); nachTat(); } }, tempo(t) { tempo = t; },
  };
}
