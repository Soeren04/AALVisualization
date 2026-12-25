// Die Szenen zum Hinunterscrollen. Jede stellt nur die Ausgangslage und sagt, was Margarete tut. Was die Wohnung daraus macht, entscheidet logik.js.
// Eine Stelle im Film ist ein Zeitpunkt in Sekunden. Rückwärts rechnet die Szene von vorn bis dorthin, so ist sie vor und zurück gleich.
import { neueLogik, STD, MIN } from './logik.js?v=0f9548775a';
import { neuerRauch } from './rauch.js?v=0f9548775a';

// schnitt: Ausschnitt der Wohnung [x0, y0, x1, y1], alles andere ist weggeschnitten, mit fünfter Zahl auch alles unter dieser Höhe. rahmen: was ins Bild passen muss, sonst der Schnitt.
// tun: [Sekunde, Handlung]. weg: wo Margarete ist, [Sekunde, x, y, liegt 0 bis 1]. zeit: [Anteil am Teil, Sekunde], je Teil eine Liste.
// folgt: Die Szene schließt an die davor an, Schranktür und Margarete bleiben, wie sie sind.
// ohne: Möbel, die an einer weggeschnittenen Wand hängen, und was vor einer Türöffnung im Weg wäre (WAND_19 sind die 20 cm links neben der Badtür). tuer: von wann bis wann die Wohnungstür aufgeht. vor: wie lange die Szene vor dem ersten Text schon läuft.
const NACHT_OHNE = ['MOEBEL_Waschbecken', 'MOEBEL_Bad_Hochschrank', 'MOEBEL_Bad_Spiegelschrank', 'MOEBEL_Bad_Seifenspender', 'MOEBEL_Bad_Zahnputzbecher', 'MOEBEL_Bad_Waeschekorb', 'TUER_Bad_Blatt', 'WAND_19'];
export const FILM = [
  {
    id: 'bad', start: 9 * STD, ort: 'bad',
    schnitt: [6.27, -0.31, 8.597, 3.8], azimut: 24, neigung: 44, vor: 1.2, ohne: ['MOEBEL_Flur_Einbauschrank'],
    tun: [[14, (l) => l.bewegt(false)]],
    weg: [[0, 7.0, 3.5], [1.5, 7.0, 3.5], [5, 7.0, 2.7], [8, 7.1, 1.75], [12, 7.1, 1.75], [13.9, 7.25, 1.9], [14, 7.25, 1.95, 1]],
    zeit: [[[0, 0], [0.2, 8], [0.26, 12], [0.3, 15], [0.42, 15], [0.52, 615]], [[0, 615], [0.5, 915]]],
  },
  {
    id: 'herd', start: 12 * STD, ort: 'kueche',
    schnitt: [-0.31, -0.31, 3.04, 3.03], azimut: 118, neigung: 34,
    tun: [[4, (l) => l.herdEin('Zone_4')], [60, (l) => l.geh('wohnzimmer')]],
    weg: [[0, 1.0, 1.9], [50, 1.0, 1.9], [56, 2.45, 2.5], [60, 2.5, 3.6], [64, 4.0, 4.0], [70, 4.0, 5.6]],
    zeit: [[[0, 0], [0.1, 48], [0.5, 70], [0.8, 1261]], [[0, 1261], [0.45, 1861]]],
  },
  {
    id: 'medikamente', start: 10 * STD - 20, ort: 'wohnzimmer',
    schnitt: [2.7, 5.75, 5.03, 9.05], azimut: -50, neigung: 28,
    tun: [[60, (l) => l.schrankAuf()], [80, (l) => l.nimmTabletten()]], // offen bleibt er für die nächste Szene
    weg: [[0, 3.05, 7.6], [40, 3.05, 7.6], [56, 4.05, 6.35], [84, 4.05, 6.35], [100, 3.05, 7.6]],
    zeit: [[[0, 0], [0.5, 21]], [[0, 21], [0.3, 60], [0.5, 80], [0.85, 101]]],
  },
  {
    id: 'erkennung', start: 10 * STD, ort: 'wohnzimmer', folgt: 'medikamente', // geht ohne Schnitt weiter: Die Kamera fährt an den offenen Schrank heran
    schnitt: [2.7, 5.75, 5.03, 9.05], rahmen: [4.0, 5.72, 5.03, 6.92], hoehen: [1.12, 2.4], azimut: -72, neigung: 24,
    tun: [[0, (l) => l.schrankAuf()], [0, (l) => l.nimmTabletten()]],
    weg: [[0, 3.05, 7.6], [2, 3.05, 7.6]],
    zeit: [[[0, 0], [1, 1]], [[0, 1], [1, 2]]],
  },
  {
    id: 'nachtlicht', start: 1.5 * STD, ort: 'bett',
    schnitt: [6.385, 0.78, 8.91, 8.5], azimut: -50, neigung: 36, ohne: NACHT_OHNE,
    tun: [[10, (l) => l.geh('bettkante')], [18, (l) => l.geh('bad')], [60, (l) => l.geh('bett')]],
    weg: [[0, 7.6, 7.3, 1], [10, 7.6, 7.3, 1], [10.01, 7.3, 6.3], [14, 7.3, 6.3], [17, 7.05, 5.6], [17.8, 7.05, 5.15], [19, 6.83, 4.5], [20.8, 6.68, 3.7], [21.5, 7.12, 3.35], [22, 7.12, 3.1], [23, 7.05, 2.7], [28, 7.5, 1.6], [50, 7.5, 1.6], [53, 7.05, 2.7], [53.6, 7.12, 3.1], [54, 7.12, 3.35], [54.6, 6.68, 3.7], [56, 6.83, 4.5], [57, 7.05, 5.15], [57.5, 7.05, 5.6], [59, 7.3, 6.3], [60, 7.3, 6.3], [60.01, 7.6, 7.3, 1]],
    zeit: [[[0.2, 0], [0.7, 12]], [[0, 12], [0.55, 28], [0.65, 50], [1, 63]]],
  },
  {
    id: 'tuer', start: 3.25 * STD, ort: 'flur',
    schnitt: [-1.3, 3.11, 1.93, 4.665], azimut: 116, neigung: 28, tuer: [12, 14],
    tun: [[12, (l) => l.tuerAuf()], [19, (l) => l.geh('draussen')]],
    weg: [[0, 1.6, 3.92], [8, 0.95, 3.92], [15, 0.95, 3.92], [21, -0.8, 3.92]],
    zeit: [[[0, 0], [0.3, 8], [0.4, 12], [0.6, 14.5]], [[0, 14.5], [0.8, 21]]],
  },
  {
    id: 'rauch', start: 8 * STD + 10 * MIN, ort: 'bad', feuer: 'Kueche',
    schnitt: null, rahmen: [-0.3, -0.3, 8.9, 9.04], azimut: 12, neigung: 44,
    tun: [[0, (l) => l.herdEin()]],
    weg: [[0, 7.55, 1.55]],
    zeit: [[[0, 15], [0.55, 72]], [[0, 72], [1, 120]]],
  },
];

// Bilder zu den Beispielen, die nur über ihre Adresse laufen
const bild = (id) => FILM.find((s) => s.id === id), BAD = bild('bad');
export const WEITERE = [
  { id: 'badlang', schnitt: BAD.schnitt, azimut: BAD.azimut, neigung: BAD.neigung, ohne: BAD.ohne },
  { id: 'badknopf', schnitt: BAD.schnitt, rahmen: [6.5, 1.1, 8.6, 3.2], azimut: BAD.azimut, neigung: 30, ohne: BAD.ohne }, // nah, während sie den Knopf drückt
  { id: 'balkon', schnitt: [1.13, 9.05, 5.0, 10.6], azimut: 150, neigung: 30 },
  { id: 'morgen', schnitt: bild('nachtlicht').schnitt, azimut: -50, neigung: 36, ohne: NACHT_OHNE },
  { id: 'besuch', schnitt: bild('tuer').schnitt, azimut: 116, neigung: 28 },
];

const linear = (liste, t) => {
  let i = liste.findIndex(([a]) => a > t);
  if (i <= 0) return liste.at(i).slice(1);
  const a = liste[i - 1], b = liste[i], f = (t - a[0]) / (b[0] - a[0]);
  return [1, 2, 3].map((k) => (a[k] ?? 0) + ((b[k] ?? 0) - (a[k] ?? 0)) * f);
};
// Sekunde der Szene: teil 0 oder 1, anteil 0 bis 1
export const sekunde = (szene, teil, anteil) => linear(szene.zeit[teil], anteil)[0];

export function neueVorstellung(szene, daten) {
  let l, rauch, sek, naechste, ereignisse;
  function beginne() {
    l = neueLogik({ start: szene.start, ort: szene.ort });
    rauch = neuerRauch(daten);
    if (szene.feuer) rauch.entzuende(szene.feuer);
    sek = 0; naechste = 0; ereignisse = [];
    l.hoere((e) => { if (e.art !== 'stand') ereignisse.push({ ...e, sek: e.zeit - szene.start }); });
  }
  // Immer an denselben Halten, damit es nicht darauf ankommt, in welchen Schritten man scrollt.
  function gehe(bis) {
    while (sek < bis - 1e-9) {
      const tat = szene.tun[naechste]?.[0] ?? Infinity;
      if (tat <= sek) { szene.tun[naechste++][1](l); continue; }
      const halt = Math.min(bis, tat, Math.floor(sek) + 1), dt = halt - sek;
      l.vor(dt); sek = halt;
      if (szene.feuer && Number.isInteger(halt)) rauch.schritt(1, (raum, an) => (an ? l.rauchAn(raum) : l.rauchAus(raum)));
    }
    while ((szene.tun[naechste]?.[0] ?? Infinity) <= sek) szene.tun[naechste++][1](l);
  }
  beginne();
  return {
    szene,
    get l() { return l; }, get rauch() { return rauch; }, get sek() { return sek; }, get ereignisse() { return ereignisse; },
    // Ergebnis: was auf dem Weg nach vorn neu dazugekommen ist. Rückwärts und beim ersten Mal nichts.
    stelle(bis) {
      if (bis < sek) { beginne(); gehe(bis); return []; }
      const war = ereignisse.length;
      gehe(bis);
      return ereignisse.slice(war);
    },
    platz: () => linear(szene.weg, sek),
    ansage: () => ereignisse.findLast((e) => e.art === 'ansage')?.text ?? null,
    meldung: (an = 'Claudia') => ereignisse.findLast((e) => e.art === 'meldung' && e.an === an)?.text ?? null,
  };
}

// Dieselben Szenen in der freien Ansicht: Was Margarete von selbst tut, wenn man den Ort antippt. warte: Sekunden der Uhr in der Wohnung.
export const SPIEL = {
  bad: async (l, warte) => { await warte(8); l.bewegt(false); },
  herd: async (l, warte) => { l.herdEin('Zone_4'); await warte(MIN); l.geh('wohnzimmer'); },
  medikamente: async (l, warte) => { await warte(12 * MIN); l.schrankAuf(); await warte(20); l.nimmTabletten(); await warte(15); l.schrankZu(); },
  nachtlicht: async (l, warte) => { await warte(20); l.geh('bettkante'); await warte(8); l.geh('bad'); await warte(100); l.geh('bett'); },
  tuer: async (l, warte) => { await warte(12); l.tuerAuf(); await warte(8); l.geh('draussen'); await warte(70); l.geh('flur'); await warte(8); l.tuerZu(); await warte(5); l.bewegt(true); await warte(20); l.geh('bett'); },
  morgen: async (l, warte) => { await warte(20); l.geh('bettkante'); await warte(8); l.geh('flur'); },
  besuch: async (l, warte) => { await warte(20); l.besuchsknopf(); },
};
