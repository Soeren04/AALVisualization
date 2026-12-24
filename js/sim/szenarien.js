// Ausgangslagen der Vorführung. Was danach passiert, entscheidet allein die Ablauflogik.
import { STD, MIN, SENSOREN } from './logik.js?v=44f3bcdf6c';

const S = (name, tun, wenn = () => true) => ({ name, tun, wenn });
const inBett = (l) => l.s.ort === 'bett';
const innen = (l) => l.s.ort !== 'draussen';

// warte: Sekunden Simulationszeit zwischen zwei Handlungen, damit der Weg sichtbar bleibt.
const schrankgang = (nehmen) => async (l, warte) => {
  if (l.s.ort !== 'wohnzimmer') { l.geh('wohnzimmer'); await warte(15); }
  l.schrankAuf(); await warte(20);
  if (nehmen) { l.nimmTabletten(); await warte(15); }
  l.schrankZu();
};

// Ohne Beispiel: Was sich nicht durch Anfassen in der Wohnung ergibt, steht als Knopf in der Leiste.
export const FREI = {
  id: 'frei',
  schritte: [
    S('Dreht den Hahn zu', (l, warte, wahl, api) => api.hahnZu(), (l, api) => api.hahnAuf()),
    S('Wischt den Boden auf', (l, warte, wahl, api) => api.wische(), (l, api) => api.nass() && !api.hahnAuf()),
    S('Bleibt im Bad reglos', (l) => l.bewegt(false), (l) => l.s.ort === 'bad' && l.s.aktiv),
    S('Bewegt sich wieder', (l) => l.bewegt(true), (l) => !l.s.aktiv && innen(l) && !inBett(l) && (!l.s.notfall || l.s.notfall.stufe === 1)),
    S('Hilfe ist da', (l) => l.notfallErledigt(), (l) => l.s.notfall && (l.s.notfall.wer || l.s.notfall.stufe === 4)),
    S('Geht ins Bett', (l) => l.geh('bett'), (l) => innen(l) && !inBett(l) && l.s.aktiv),
    S('Steht auf', (l) => l.geh('bettkante'), inBett),
    S('Geht aus der Wohnung', async (l, warte) => { l.geh('flur'); await warte(5); l.tuerAuf(); await warte(5); l.geh('draussen'); }, (l) => innen(l) && l.s.aktiv),
    S('Kommt zurück', async (l, warte) => { l.tuerAuf(); await warte(5); l.geh('flur'); await warte(5); l.tuerZu(); }, (l) => !innen(l)),
    S('Julia: Backofen läuft 60 min länger', (l) => l.ofenLaenger(60), (l) => l.s.herdAn && l.s.laengerBis === null),
  ],
};

export const SZENARIEN = [
  {
    id: 'bad', name: 'Bad', titel: 'Keine Bewegung im Bad', start: 9 * STD + 10 * MIN, ort: 'bad', tempo: 60, ansicht: 's-bad',
    text: 'Margarete ist im Bad. Ab jetzt sieht das Radar keine Bewegung mehr.',
    los: (l) => l.bewegt(false),
    schritte: [
      S('Bewegt sich', (l) => l.bewegt(true), (l) => l.s.ort === 'bad' && !l.s.aktiv),
      S('Drückt den Taster', (l) => l.taster(), (l) => l.s.notfall?.stufe === 1),
      S('Verlässt das Bad', (l) => l.geh('flur'), (l) => l.s.ort === 'bad' && (!l.s.notfall || l.s.notfall.stufe === 1)),
      S('Bleibt reglos', (l) => l.bewegt(false), (l) => l.s.ort === 'bad' && l.s.aktiv),
      S('Geht ins Bad', (l) => l.geh('bad'), (l) => l.s.ort !== 'bad'),
      S('Radar verliert sie', (l) => l.radarVerliert(), (l) => l.s.ort === 'bad' && !l.s.radarVerloren && !l.s.notfall),
      S('Hilfe ist da', (l) => l.notfallErledigt(), (l) => l.s.notfall && (l.s.notfall.wer || l.s.notfall.stufe === 4)),
    ],
  },
  {
    id: 'herd', name: 'Herd', titel: 'Der Herd bleibt an', start: 12 * STD, ort: 'kueche', tempo: 60, ansicht: 's-herd',
    text: 'Margarete schaltet den Herd ein und geht dann ins Wohnzimmer.',
    los: async (l, warte) => { l.herdEin(); await warte(2 * MIN); l.geh('wohnzimmer'); },
    schritte: [
      S('Schaut in die Küche', (l) => l.geh('kueche'), (l) => l.s.ort !== 'kueche'),
      S('Geht ins Wohnzimmer', (l) => l.geh('wohnzimmer'), (l) => l.s.ort === 'kueche'),
      S('Schaltet den Herd ein', (l) => l.herdEin(), (l) => l.s.ort === 'kueche' && !l.s.herdAn),
      S('Schaltet den Herd aus', (l) => l.herdAus(), (l) => l.s.ort === 'kueche' && l.s.herdAn),
      S('Julia: Backofen läuft 60 min länger', (l) => l.ofenLaenger(60), (l) => l.s.herdAn && l.s.laengerBis === null),
    ],
  },
  {
    id: 'medikamente', name: 'Medikamente', titel: 'Tabletten am Vormittag', start: 9 * STD + 50 * MIN, ort: 'wohnzimmer', tempo: 60, ansicht: 's-tabletten',
    text: 'Das heutige Fach im Schrank ist noch voll. Um 10:00 Uhr prüft das System, ob die Tabletten genommen sind.',
    schritte: [
      S('Nimmt die Tabletten', schrankgang(true), (l) => !l.s.schrankOffen && l.s.fach === 'voll'),
      S('Öffnet nur den Schrank', schrankgang(false), (l) => !l.s.schrankOffen),
      S('Drückt den Besuchsknopf', async (l, warte) => { l.geh('flur'); await warte(10); l.besuchsknopf(); }, (l) => l.kameraStrom()),
    ],
  },
  {
    id: 'nachtlicht', name: 'Nachtlicht', titel: 'Nachts ins Bad', start: 1 * STD + 30 * MIN, ort: 'bett', tempo: 10, ansicht: 's-nachtlicht',
    text: 'Margarete schläft. Steht sie auf, zeigen drei schwache Lichter den Weg.',
    schritte: [
      S('Steht auf, geht ins Bad', async (l, warte) => { l.geh('bettkante'); await warte(8); l.geh('bad'); }, inBett),
      S('Geht zurück ins Bett', (l) => l.geh('bett'), (l) => !inBett(l)),
      S('Schaltet das Flurlicht selbst', (l) => l.lichtschalter('flur'), innen),
      S('Es ist schon hell', (l) => l.setzeHell(true), (l) => !l.hellDraussen()),
      S('Es ist dunkel', (l) => l.setzeHell(null), (l) => l.s.hellVorgabe === true),
    ],
  },
  {
    id: 'tuer', name: 'Wohnungstür', titel: 'Nachts geht die Wohnungstür auf', start: 3 * STD + 15 * MIN, ort: 'flur', tempo: 10, ansicht: 's-tuer',
    text: 'Margarete ist wach und öffnet nachts die Wohnungstür. Die Tür wird nie gesperrt.',
    los: async (l, warte) => { await warte(12); l.tuerAuf(); },
    schritte: [
      S('Bleibt drin, geht ins Bett', async (l, warte) => { l.tuerZu(); await warte(5); l.bewegt(true); await warte(15); l.geh('bett'); }, (l) => innen(l) && l.s.tuerOffen),
      S('Geht hinaus, Tür bleibt offen', (l) => l.geh('draussen'), (l) => innen(l) && l.s.tuerOffen),
      S('Geht hinaus, zieht die Tür zu', async (l, warte) => { l.geh('draussen'); await warte(5); l.tuerZu(); }, (l) => innen(l) && l.s.tuerOffen),
      S('Kommt zurück', async (l, warte) => { l.tuerAuf(); await warte(5); l.geh('flur'); await warte(5); l.tuerZu(); await warte(5); l.bewegt(true); await warte(15); l.geh('bett'); }, (l) => !innen(l)),
      S('Öffnet die Wohnungstür', (l) => { l.geh('flur'); l.tuerAuf(); }, (l) => innen(l) && !l.s.tuerOffen),
    ],
  },
  {
    id: 'ausfall', name: 'Sensorausfall', titel: 'Ein Sensor antwortet nicht mehr', start: 14 * STD, ort: 'wohnzimmer', tempo: 60, ansicht: 'uebersicht',
    text: 'Ein Sensor fällt aus. Nach 15 Minuten (Annahme) bekommt Julia Bescheid.',
    wahl: { name: 'Sensor', werte: Object.entries(SENSOREN), start: 'bad' },
    los: (l, warte, wert) => l.sensorAus(wert),
    schritte: [
      S('Sensor antwortet wieder', (l, warte, wert) => l.sensorAn(wert), (l) => l.s.ausfall.size > 0),
      S('Sensor fällt aus', (l, warte, wert) => l.sensorAus(wert), (l) => l.s.ausfall.size === 0),
    ],
  },
  {
    id: 'rauch', name: 'Rauchalarm', titel: 'Es brennt', start: 8 * STD + 10 * MIN, ort: 'bad', tempo: 10, ansicht: 'uebersicht',
    text: 'Der Rauch ist eine Demonstration und keine Brandberechnung. Zeiten und Mengen sind frei gewählt.',
    wahl: { name: 'Brandort', werte: [['Kueche', 'Küche, Herd'], ['Wohnzimmer', 'Wohnzimmer, Sessel'], ['Schlafzimmer', 'Schlafzimmer, Nachttisch'], ['Gaestezimmer', 'Gästezimmer, Schreibtisch'], ['Flur', 'Flur, Kommode'], ['Bad', 'Bad, Wäschekorb']], start: 'Kueche' },
    zusatz: [['zu', 'Tür zum Brandraum geschlossen'], ['nachts', 'nachts, Margarete schläft']],
    schritte: [
      S('Verlässt die Wohnung', async (l, warte) => { l.geh('flur'); await warte(6); l.tuerAuf(); await warte(3); l.geh('draussen'); }, innen),
      S('Feuer ist gelöscht', (l, warte, wert, sim) => sim.loesche(), (l, sim) => sim.brennt()),
    ],
  },
  {
    id: 'morgen', name: 'Morgenansage', titel: 'Guten Morgen', start: 7 * STD + 5 * MIN, ort: 'bett', tempo: 10, ansicht: 'flur',
    text: 'Sobald Margarete morgens in den Flur kommt, hört sie Wochentag und Termine.',
    wahl: { name: 'Tag', werte: [['2', 'Mittwoch, Pflegedienst'], ['3', 'Donnerstag, kein Termin'], ['5', 'Samstag, Julia kommt']], start: '2' },
    schritte: [
      S('Geht in den Flur', async (l, warte) => { if (inBett(l)) { l.geh('bettkante'); await warte(8); } l.geh('flur'); }, (l) => l.s.ort !== 'flur'),
      S('Geht in die Küche', (l) => l.geh('kueche'), (l) => l.s.ort === 'flur'),
    ],
  },
  {
    id: 'besuch', name: 'Besuch', titel: 'Knopf „Ich habe Besuch“', start: 14 * STD + 30 * MIN, ort: 'flur', tempo: 10, ansicht: 's-tuer',
    text: 'Margarete drückt den Knopf. Die Schrankkamera ist sofort stromlos, über Stufe 1 entscheidet Julia.',
    schritte: [
      S('Drückt den Knopf', (l) => l.besuchsknopf()),
    ],
  },
];
export const TERMINE = { 2: 'Heute kommt der Pflegedienst.', 3: '', 5: 'Heute kommt Julia zu Besuch.' };
