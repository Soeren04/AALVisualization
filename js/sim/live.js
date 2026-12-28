// Szenarien mitten in der Wohnung: Margarete erlebt sie dort, wo sie gerade ist, und macht danach mit ihrem Tag weiter.
// Was die Automatisierungen daraus machen, entscheidet allein logik.js.
// Ein Ablauf bekommt h: l (sie geht hin und fasst zu), s (Zustand), geh(ort, platz), da(), bis(wahr, sek), warte(Sekunden der Uhr), pause(echte Sekunden),
// figur, tempo(t), uhr(stunde), nachts(), inBett(), sim (Feuer und Wasser), druecke().

import { KNOPF } from './knopf.js?v=a04224343d';

const tag = async (h, von = 8, bis = 20) => { // manches gibt es nur am Tag
  if (h.stunde() >= von && h.stunde() < bis) return;
  h.uhr(9, h.s.ort === 'bett' ? 'bett' : 'wohnzimmer');
};
const auf = async (h) => { if (h.s.ort === 'bett') { h.geh('bettkante'); await h.da(); } };
// Am Tag springt die Uhr mit einer Überblendung in die Nacht, da schläft sie schon.
const nacht = async (h, stunde) => { if (h.nachts()) await h.inBett(); else { h.uhr(stunde, 'bett'); await h.pause(4); } };
const morgens = async (h, war) => { await h.inBett(); if (war) return; await h.pause(4); h.uhr(8); await auf(h); }; // war: Es war vorher schon Nacht
const heim = async (h) => { h.l.tuerAuf(); await h.da(); h.geh('flur'); await h.da(); h.l.tuerZu(); await h.da(); };

// Die Namen stehen so im Menü. leise: Sie kommt auch von selbst darauf, 'tag' oder 'nacht'.
export const LIVE = [
  { id: 'bad', name: 'Sturz im Bad', satz: 'Margarete stürzt im Bad.', leise: 'tag', async tu(h) {
    await auf(h);
    h.geh('bad', h.sturz); await h.da();
    h.l.bewegt(false); await h.pause(6);
    await h.bis(() => !h.s.notfall && h.s.aktiv || h.s.notfall?.wer || h.s.notfall?.stufe === 4, 150);
    await h.pause(14); // so lange lassen sich die Nachrichten lesen und beantworten
    h.l.notfallErledigt(); h.l.bewegt(true); await h.da(); await h.pause(3);
  } },
  { id: 'badlang', name: 'Lange still im Bad', satz: 'Margarete steht lange still im Bad.', leise: 'tag', async tu(h) {
    await auf(h);
    h.geh('bad', KNOPF.platz); h.figur.schautDannNach(270); await h.da(); await h.pause(1.5); // der Knopf ist in Reichweite
    h.l.bewegt(false);
    if (await h.bis(() => h.s.notfall?.stufe === 1, 40)) {
      await h.bis(() => !h.s.notfall || h.knopfgang.phase, 9);
      if (h.s.notfall?.stufe === 1 && !h.knopfgang.phase) h.druecke(); // drückt niemand für sie, tut sie es selbst
      await h.bis(() => !h.s.notfall && !h.knopfgang.phase, 25);
    }
    await h.pause(2);
    h.l.bewegt(true); h.geh('flur'); await h.da();
  } },
  { id: 'herd', name: 'Herd vergessen', satz: 'Margarete lässt den Herd an.', leise: 'tag', async tu(h) {
    await auf(h);
    if (!h.s.herdStrom) h.l.herdFreigeben();
    h.geh('kueche'); await h.da();
    h.l.herdEin(); await h.griff(); await h.pause(9);
    h.geh('wohnzimmer'); await h.da();
    await h.bis(() => !h.s.herdAn || !h.s.herdStrom, 60);
    await h.pause(14);
    h.l.herdFreigeben(); // gibt es niemand frei, tut es Claudia
    h.l.herdAus();
  } },
  { id: 'medikamente', name: 'Tabletten im Schrank' }, // öffnet die Ansicht des Schranks
  { id: 'tabletten', satz: 'Margarete nimmt ihre Tabletten.', leise: 'tag', geht: (s) => s.fach === 'voll', async tu(h) {
    await tag(h); await auf(h);
    h.geh('wohnzimmer'); await h.da();
    h.l.schrankAuf(); await h.griff(); await h.pause(2);
    h.l.nimmTabletten(); await h.griff(); await h.pause(2);
    h.l.schrankZu(); await h.griff(); await h.da();
  } },
  { id: 'nachtlicht', name: 'Nachts ins Bad', satz: 'Margarete muss nachts raus.', leise: 'nacht', async tu(h) {
    const war = h.nachts();
    await nacht(h, 1.5);
    h.geh('bettkante'); await h.da(); await h.pause(1.5);
    h.geh('bad'); await h.da(); await h.pause(14);
    await morgens(h, war);
  } },
  { id: 'tuer', name: 'Nachts vor die Tür', satz: 'Margarete geht nachts aus der Wohnung.', leise: 'nacht', async tu(h) {
    const war = h.nachts();
    await nacht(h, 3.25);
    h.geh('bettkante'); await h.da();
    h.geh('flur'); await h.da();
    h.l.tuerAuf(); await h.griff(); await h.pause(2);
    h.geh('draussen'); await h.da(); await h.pause(16);
    await heim(h);
    await morgens(h, war);
  } },
  { id: 'rauch', name: 'Feuer legen' }, // main.js fragt erst, wo
  { id: 'wasser', name: 'Waschbecken läuft über', satz: 'Margarete vergisst den Wasserhahn.', leise: 'tag', async tu(h) {
    await auf(h);
    h.geh('bad', h.becken); await h.da();
    await h.hahn(true); await h.pause(3);
    h.geh('wohnzimmer'); await h.da();
    await h.bis(() => h.s.wasser, 90); await h.pause(5);
    await h.bis(() => h.gemeldet('Bad läuft seit'), 45); await h.pause(5);
    h.geh('bad', h.becken); await h.da();
    await h.hahn(false);
    await h.bis(() => !h.sim.schwappt(), 40); await h.pause(3);
    h.sim.wische(); await h.pause(2);
  } },
  { id: 'balkon', name: 'Lange auf dem Balkon', satz: 'Margarete bleibt lange auf dem Balkon.', leise: 'tag', async tu(h) {
    await tag(h, 8, 19); await auf(h);
    h.geh('balkon'); await h.da(); await h.pause(4);
    h.tempo(300); await h.bis(() => h.s.balkonGemeldet, 40); h.tempo('auto');
    await h.pause(10);
    h.geh('wohnzimmer'); await h.da();
  } },
  { id: 'morgen', name: 'Guten Morgen', satz: 'Margarete steht auf.', async tu(h) {
    h.uhr(7.1, 'bett'); await h.pause(4);
    h.geh('bettkante'); await h.da(); await h.pause(1);
    h.geh('flur'); await h.da(); await h.pause(9);
    h.geh('kueche'); await h.da();
  } },
  { id: 'besuch', name: 'Besuch ist da', satz: 'Margarete hat Besuch.', leise: 'tag', async tu(h) {
    await tag(h); await auf(h);
    h.geh('flur'); await h.da();
    h.l.besuchsknopf(); await h.griff(); await h.pause(22);
    h.l.setzeStufe(3); // danach ist alles wieder an
  } },
  { id: 'ausfall', name: 'Sensor fällt aus', satz: 'Das Radar im Bad antwortet nicht mehr.', async tu(h) {
    h.l.sensorAus('bad'); await h.bis(() => h.gemeldet('Ausgefallen: '), 40);
    await h.pause(10); h.l.sensorAn('bad'); await h.pause(3);
  } },
  { id: 'schlafen', satz: 'Margarete geht schlafen.', leise: 'abend', async tu(h) { await h.inBett(); await h.pause(5); } },
];

// Es brennt: Sobald sie es merkt, geht sie hinaus, wenn das Feuer den Weg nicht versperrt. Zurück kommt sie nach der Entwarnung.
export const FEUER = { id: 'rauch', satz: 'Es brennt.', async tu(h) {
  h.tempo(8); // der Rauch braucht sonst Minuten bis zum Melder
  await h.bis(() => h.s.rauchAlarm || !h.sim.brennt() || (h.s.aktiv && h.feuerNah()), 70);
  h.tempo('auto');
  if (h.s.ort !== 'draussen' && (h.s.rauchAlarm || h.sim.brennt())) {
    await h.pause(h.s.rauchAlarm ? 1 : 3);
    h.l.bewegt(true); await auf(h);
    // Sie geht nur, solange sie nicht am Feuer vorbeimuss. Sonst wartet sie so weit weg davon wie möglich.
    for (let n = 0; n < 4 && h.sim.brennt() && !h.draussen(); n++) {
      if (!h.fluchtweg()) { if (!h.weiche()) return; await h.da(); if (!h.fluchtweg()) break; }
      if (h.s.ort !== 'flur') { h.geh('flur'); await h.da(); }
      if (!h.fluchtweg()) continue;
      if (!h.s.tuerOffen) { h.l.tuerAuf(); await h.griff(); }
      if (!h.s.tuerOffen || !h.fluchtweg()) continue;
      h.geh('draussen'); await h.da();
    }
  }
  if (h.sim.brennt() && !h.s.rauchAlarm) { h.tempo(8); await h.bis(() => h.s.rauchAlarm || !h.sim.brennt(), 40); h.tempo('auto'); }
  await h.bis(() => !h.sim.brennt(), 600); // es darf ausbrennen
  if (h.sim.brennt()) h.sim.loesche();
  await h.pause(6);
  await h.bis(() => !h.s.rauchAlarm, 12); // die Entwarnung kann auch auf Claudias Handy angetippt werden
  h.l.rauchEntwarnung(); await h.pause(3);
  if (h.s.notfall) h.l.notfallErledigt(); // ein Alarm von vorher läuft bei Rauch weiter
  if (h.sim.lueften()) return; // Asche und Trümmer bleiben liegen und sie bleibt, wo sie ist, bis jemand die Wohnung zurücksetzt
  h.sim.raeumeAuf();
  if (h.s.herdStrom === false) h.l.herdFreigeben();
  h.l.herdAus();
  if (h.s.ort === 'draussen') await heim(h);
  if (h.nachts()) await h.inBett();
} };

// Wurde etwas abgebrochen, während sie draußen war, kommt sie wieder herein.
export const HEIM = { id: 'heim', async tu(h) { await heim(h); if (h.nachts()) await h.inBett(); } };

// Wann kommt sie von selbst auf etwas? Gezählt wird in echten Sekunden, jedes kommt in einer Runde einmal dran.
export function neuerZufall(wurf = Math.random) {
  let rest = 50, reihe = [], letztes = null;
  const zeit = () => { rest = 90 + wurf() * 110; };
  return {
    get rest() { return rest; }, set rest(r) { rest = r; },
    stoere() { rest = Math.max(rest, 40); }, // wer gerade selbst etwas tut, wird nicht überrascht
    // lage: { frei, stunde, imBett, s }. Ergebnis: Szenario oder null
    schritt(dt, { frei, stunde, imBett, s }) {
      if (!frei || (rest -= dt) > 0) return null;
      zeit();
      const wann = stunde >= 21 || stunde < 6 ? (imBett ? 'nacht' : 'abend') : 'tag';
      const passt = (x) => x.leise === wann && (!x.geht || x.geht(s));
      if (!reihe.some(passt)) { reihe = LIVE.filter((x) => x.leise && x.id !== letztes); for (let i = reihe.length - 1; i > 0; i--) { const j = Math.floor(wurf() * (i + 1)); [reihe[i], reihe[j]] = [reihe[j], reihe[i]]; } }
      const x = reihe.find(passt) ?? LIVE.find(passt);
      if (!x) return null;
      reihe = reihe.filter((y) => y !== x); letztes = x.id;
      return x;
    },
  };
}
