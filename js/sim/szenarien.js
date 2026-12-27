// Ausgangslagen der Vorführung. Was danach passiert, entscheidet allein die Ablauflogik.
import { STD, MIN, SENSOREN } from './logik.js?v=793011e3ab';
import { KNOPF } from './knopf.js?v=793011e3ab';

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

// So endet der Rauchalarm, sonst 10 Minuten nach dem letzten Rauch. Solange es brennt, gibt es keine Entwarnung.
const rauchEnde = [
  S('Claudia gibt Entwarnung', (l) => l.rauchEntwarnung(), (l, api) => l.s.rauchAlarm && !api.brennt()),
  S('Jemand macht den Melder aus', (l) => l.melderAusmachen(), (l, api) => l.s.rauchAlarm && !api.brennt() && !l.fristen().some((f) => f.name === 'rauchEnde')),
];

// Ohne Beispiel: Was sich nicht durch Anfassen in der Wohnung ergibt, steht als Knopf in der Leiste.
export const FREI = {
  id: 'frei',
  schritte: [
    S('Dreht den Hahn zu', (l, warte, wahl, api) => api.hahnZu(), (l, api) => api.hahnAuf()),
    S('Wischt den Boden auf', (l, warte, wahl, api) => api.wische(), (l, api) => api.nass() && !api.hahnAuf()),
    S('Rührt sich im Bad nicht mehr', (l) => l.bewegt(false), (l) => l.s.ort === 'bad' && l.s.aktiv),
    S('Bewegt sich wieder', (l) => l.bewegt(true), (l) => !l.s.aktiv && innen(l) && !inBett(l) && (!l.s.notfall || l.s.notfall.stufe === 1)),
    S('Hilfe ist da', (l) => l.notfallErledigt(), (l) => l.s.notfall && (l.s.notfall.wer || l.s.notfall.stufe === 4)),
    S('Geht ins Bett', (l) => l.geh('bett'), (l) => innen(l) && !inBett(l) && l.s.aktiv),
    S('Steht auf', (l) => l.geh('bettkante'), inBett),
    S('Geht aus der Wohnung', async (l, warte) => { l.geh('flur'); await warte(5); l.tuerAuf(); await warte(5); l.geh('draussen'); }, (l) => innen(l) && l.s.aktiv),
    S('Kommt zurück', async (l, warte) => { l.tuerAuf(); await warte(5); l.geh('flur'); await warte(5); l.tuerZu(); }, (l) => !innen(l)),
    S('Claudia: Der Backofen darf 60 Minuten länger', (l) => l.ofenLaenger(60), (l) => l.s.herdAn && l.s.laengerBis === null),
  ],
};

export const SZENARIEN = [
  {
    id: 'bad', name: 'Bad', titel: 'Im Bad rührt sich nichts', start: 9 * STD + 10 * MIN, ort: 'bad', ab: [7.25, 1.95], tempo: 'auto',
    text: 'Drück auf „Rührt sich nicht mehr“. Nach 10 Minuten fragt Claudias Stimme nach.',
    schritte: [
      S('Rührt sich nicht mehr', (l) => l.bewegt(false), (l) => l.s.ort === 'bad' && l.s.aktiv),
      S('Bewegt sich wieder', (l) => l.bewegt(true), (l) => l.s.ort === 'bad' && !l.s.aktiv),
      S('Drückt den Knopf im Bad', (l) => l.taster(), (l) => l.s.notfall?.stufe === 1),
      S('Verlässt das Bad', (l) => l.geh('flur'), (l) => l.s.ort === 'bad' && (!l.s.notfall || l.s.notfall.stufe === 1)),
      S('Geht ins Bad', (l) => l.geh('bad'), (l) => l.s.ort !== 'bad'),
      S('Das Radar sieht sie nicht mehr', (l) => l.radarVerliert(), (l) => l.s.ort === 'bad' && !l.s.radarVerloren && !l.s.notfall),
      S('Das Internet fällt aus', (l) => l.setzeInternet(false), (l) => l.s.internet),
      S('Das Internet geht wieder', (l) => l.setzeInternet(true), (l) => !l.s.internet),
      S('Hilfe ist da', (l) => l.notfallErledigt(), (l) => l.s.notfall && (l.s.notfall.wer || l.s.notfall.stufe === 4)),
    ],
  },
  {
    id: 'badlang', name: 'Lange still im Bad', titel: 'Sie steht lange still im Bad', start: 9 * STD + 10 * MIN, ort: 'bad', ab: [...KNOPF.platz, 0, 270], tempo: 'auto', // steht beim Knopf, er ist in Reichweite
    text: 'Margarete geht es gut, sie steht nur in Gedanken da. Nach 10 Minuten ohne Bewegung fragt Claudias Stimme nach, und sie kann den Knopf drücken.',
    los: (l) => l.bewegt(false),
    schritte: [
      S('Drückt den Knopf im Bad', (l) => l.taster(), (l) => l.s.notfall?.stufe === 1),
      S('Verlässt das Bad', (l) => l.geh('flur'), (l) => l.s.ort === 'bad'),
    ],
  },
  {
    id: 'herd', name: 'Herd', titel: 'Der Herd ist noch an', start: 12 * STD, ort: 'kueche', tempo: 60,
    text: 'Margarete macht den Herd an, geht ins Wohnzimmer und denkt nicht mehr dran.',
    los: async (l, warte) => { l.herdEin(); await warte(2 * MIN); l.geh('wohnzimmer'); },
    schritte: [
      S('Schaut in die Küche', (l) => l.geh('kueche'), (l) => l.s.ort !== 'kueche'),
      S('Geht ins Wohnzimmer', (l) => l.geh('wohnzimmer'), (l) => l.s.ort === 'kueche'),
      S('Macht den Herd an', (l) => l.herdEin(), (l) => l.s.ort === 'kueche' && !l.s.herdAn),
      S('Macht den Herd aus', (l) => l.herdAus(), (l) => l.s.ort === 'kueche' && l.s.herdAn),
      S('Claudia: Der Backofen darf 60 Minuten länger', (l) => l.ofenLaenger(60), (l) => l.s.herdAn && l.s.laengerBis === null),
    ],
  },
  {
    id: 'medikamente', name: 'Medikamente', titel: 'Sind die Tabletten genommen?', start: 9 * STD + 50 * MIN, ort: 'wohnzimmer', tempo: 60,
    text: 'Die Tabletten von heute liegen noch im Schrank. Um 10:00 Uhr schaut das System nach, ob sie weg sind.',
    schritte: [
      S('Nimmt die Tabletten', schrankgang(true), (l) => !l.s.schrankOffen && l.s.fach === 'voll'),
      S('Schaut nur in den Schrank', schrankgang(false), (l) => !l.s.schrankOffen),
      S('Drückt den Besuchsknopf', async (l, warte) => { l.geh('flur'); await warte(10); l.besuchsknopf(); }, (l) => l.kameraStrom()),
    ],
  },
  {
    id: 'nachtlicht', name: 'Nachtlicht', titel: 'Nachts ins Bad', start: 1 * STD + 30 * MIN, ort: 'bett', tempo: 10,
    text: 'Margarete schläft. Muss sie raus, gehen drei schwache Lichter an und zeigen ihr den Weg.',
    schritte: [
      S('Steht auf, geht ins Bad', async (l, warte) => { l.geh('bettkante'); await warte(8); l.geh('bad'); }, inBett),
      S('Geht zurück ins Bett', (l) => l.geh('bett'), (l) => !inBett(l)),
      S('Drückt selbst den Lichtschalter', (l) => l.lichtschalter('flur'), innen),
      S('Draußen ist es schon hell', (l) => l.setzeHell(true), (l) => !l.hellDraussen()),
      S('Draußen ist es dunkel', (l) => l.setzeHell(null), (l) => l.s.hellVorgabe === true),
    ],
  },
  {
    id: 'tuer', name: 'Wohnungstür', titel: 'Nachts geht die Tür auf', start: 3 * STD + 15 * MIN, ort: 'flur', ab: [1.4, 3.92], tempo: 10,
    text: 'Margarete ist wach und macht mitten in der Nacht die Wohnungstür auf. Abgeschlossen wird die Tür nie.',
    los: async (l, warte) => { await warte(12); l.tuerAuf(); },
    schritte: [
      S('Bleibt drin, geht ins Bett', async (l, warte) => { l.tuerZu(); await warte(5); l.bewegt(true); await warte(15); l.geh('bett'); }, (l) => innen(l) && l.s.tuerOffen),
      S('Geht raus, lässt die Tür offen', (l) => l.geh('draussen'), (l) => innen(l) && l.s.tuerOffen),
      S('Geht raus, macht die Tür zu', async (l, warte) => { l.geh('draussen'); await warte(5); l.tuerZu(); }, (l) => innen(l) && l.s.tuerOffen),
      S('Kommt zurück', async (l, warte) => { l.tuerAuf(); await warte(5); l.geh('flur'); await warte(5); l.tuerZu(); await warte(5); l.bewegt(true); await warte(15); l.geh('bett'); }, (l) => !innen(l)),
      S('Macht die Wohnungstür auf', (l) => { l.geh('flur'); l.tuerAuf(); }, (l) => innen(l) && !l.s.tuerOffen),
    ],
  },
  {
    id: 'ausfall', name: 'Sensorausfall', titel: 'Ein Sensor fällt aus', start: 14 * STD, ort: 'wohnzimmer', tempo: 60,
    text: 'Ein Sensor meldet sich nicht mehr. Nach 15 Minuten bekommt Claudia eine Nachricht.',
    wahl: { name: 'Sensor', werte: Object.entries(SENSOREN), start: 'bad' },
    los: (l, warte, wert) => l.sensorAus(wert),
    schritte: [
      S('Der Sensor geht wieder', (l, warte, wert) => l.sensorAn(wert), (l) => l.s.ausfall.size > 0),
      S('Der Sensor fällt aus', (l, warte, wert) => l.sensorAus(wert), (l) => l.s.ausfall.size === 0),
    ],
  },
  {
    id: 'rauch', name: 'Rauchalarm', titel: 'Es brennt', start: 8 * STD + 10 * MIN, ort: 'bad', tempo: 10,
    text: 'Such dir aus, wo es brennt. Der Rauch ist geschätzt, nicht berechnet.',
    wahl: { name: 'Wo?', werte: [['Kueche', 'Küche, Herd'], ['Wohnzimmer', 'Wohnzimmer, Sessel'], ['Schlafzimmer', 'Schlafzimmer, Nachttisch'], ['Gaestezimmer', 'Gästezimmer, Schreibtisch'], ['Flur', 'Flur, Kommode'], ['Bad', 'Bad, Wäschekorb']], start: 'Kueche' },
    zusatz: [['zu', 'Die Tür zum Zimmer ist zu'], ['nachts', 'Es ist Nacht, Margarete schläft'], ['offline', 'Das Internet ist weg']],
    schritte: [
      S('Geht aus der Wohnung', async (l, warte) => { l.geh('flur'); await warte(6); l.tuerAuf(); await warte(3); l.geh('draussen'); }, innen),
      S('Das Feuer ist aus', (l, warte, wert, sim) => sim.loesche(), (l, sim) => sim.brennt()),
      ...rauchEnde,
    ],
  },
  {
    id: 'balkon', name: 'Balkon', titel: 'Lange auf dem Balkon', start: 15 * STD, ort: 'wohnzimmer', tempo: 300,
    text: 'Ist Margarete nach 45 Minuten nicht wieder drin, bekommt Claudia eine Nachricht.',
    los: (l) => l.geh('balkon'),
    schritte: [
      S('Geht wieder rein', (l) => l.geh('wohnzimmer'), (l) => l.s.ort === 'balkon'),
      S('Geht auf den Balkon', (l) => l.geh('balkon'), (l) => l.s.ort !== 'balkon'),
    ],
  },
  {
    id: 'morgen', name: 'Morgenansage', titel: 'Guten Morgen', start: 7 * STD + 5 * MIN, ort: 'bett', tempo: 10,
    text: 'Kommt Margarete morgens in den Flur, sagt ihr Claudias Stimme, welcher Tag ist und was ansteht.',
    wahl: { name: 'Tag', werte: [['2', 'Mittwoch, Pflegedienst'], ['3', 'Donnerstag, kein Termin'], ['6', 'Sonntag, Claudia kommt']], start: '2' },
    schritte: [
      S('Geht in den Flur', async (l, warte) => { if (inBett(l)) { l.geh('bettkante'); await warte(8); } l.geh('flur'); }, (l) => l.s.ort !== 'flur'),
      S('Geht in die Küche', (l) => l.geh('kueche'), (l) => l.s.ort === 'flur'),
    ],
  },
  {
    id: 'besuch', name: 'Besuch', titel: 'Margarete hat Besuch', start: 14 * STD + 30 * MIN, ort: 'flur', ab: [1.4, 3.92], tempo: 10,
    text: 'Margarete drückt den Besuchsknopf. Die Kamera im Schrank ist sofort aus. Claudia entscheidet, was noch ausgeht. Nachts von 21 bis 8 Uhr macht der Knopf nichts.',
    schritte: [
      S('Drückt den Knopf', (l) => l.besuchsknopf()),
    ],
  },
];
export const TERMINE = { 2: 'Pflegedienst', 3: '', 6: 'Besuch' };
