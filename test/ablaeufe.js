import { neueLogik, uhr, MIN, STD } from '../js/sim/logik.js?v=a04224343d';
import { antworten, systemstand } from '../js/sim/anzeige.js?v=a04224343d';
import { SZENARIEN } from '../js/sim/szenarien.js?v=a04224343d';
import { neuerLeerlauf, darfLeerlauf, darfWandern, RUNDE, TAETIGKEITEN } from '../js/sim/leerlauf.js?v=a04224343d';
import { neuerKnopfgang, KNOPF, HOERT } from '../js/sim/knopf.js?v=a04224343d';
import { neuerRauch } from '../js/sim/rauch.js?v=a04224343d';
import { FILM, SPIEL, neueVorstellung, sekunde } from '../js/sim/film.js?v=a04224343d';
import { stelleBei, deckkraft, LAENGE } from '../js/blaettern.js?v=a04224343d';

const gruppen = [];
let jetzt, nr = 0;
// ?teil=2/3 prüft nur jede dritte Gruppe, ab der zweiten. So lassen sich die Prüfungen auf mehrere Läufe verteilen.
const [teil, von] = (new URLSearchParams(location.search).get('teil') ?? '1/1').split('/').map(Number);
const gruppe = (name, tun) => { if (nr++ % von !== teil - 1) return; jetzt = { name, faelle: [] }; gruppen.push(jetzt); try { tun(); } catch (e) { jetzt.faelle.push([false, `Fehler: ${e.message}`]); console.error(e); } };
const pruef = (text, ist, soll = true) => jetzt.faelle.push([JSON.stringify(ist) === JSON.stringify(soll), JSON.stringify(ist) === JSON.stringify(soll) ? text : `${text}: erwartet ${JSON.stringify(soll)}, erhalten ${JSON.stringify(ist)}`]);

function lauf(opt) {
  const l = neueLogik(opt), e = [];
  l.hoere((x) => { if (x.art !== 'stand') e.push(x); });
  return {
    l, e,
    ansagen: (mitWdh = false) => e.filter((x) => x.art === 'ansage' && (mitWdh || !x.wiederholung)).map((x) => `${uhr(x.zeit)} ${x.text}`),
    an: (wer) => e.filter((x) => x.art === 'meldung' && x.an === wer).map((x) => uhr(x.zeit)),
    texte: (wer) => e.filter((x) => x.art === 'meldung' && x.an === wer).map((x) => x.text),
    ton: (wer) => e.filter((x) => x.art === 'meldung' && x.an === wer).map((x) => x.ton),
    lichter: () => ['schlafzimmer', 'flur', 'bad'].map((r) => l.lichtAn(r)),
  };
}
const alle = (n) => [n, n, n];

gruppe('Bad: keine Reaktion', () => {
  const t = lauf({ start: 9 * STD, ort: 'bad' });
  t.l.bewegt(false); t.l.vor(10 * MIN - 1);
  pruef('9:59 min nach der letzten Bewegung: noch still', t.ansagen(), []);
  t.l.vor(1); pruef('nach 10 min Ansage', t.ansagen().map((a) => a.slice(0, 5)), ['09:10']);
  t.l.vor(40 * MIN);
  pruef('nach 15 min Claudia', t.an('Claudia'), ['09:15']);
  pruef('nach 20 min Ingrid M.', t.an('Ingrid M.'), ['09:20']);
  pruef('nach 25 min Hausnotrufzentrale', t.an('Hausnotrufzentrale'), ['09:25']);
});
gruppe('Lange im Bad: Es zählt nur, ob sie sich bewegt', () => {
  const FRAGE = 'Ist alles okay? Drück bitte kurz den Knopf neben dir.', start = { start: 13 * STD, ort: 'bad' };
  const a = lauf(start); a.l.bewegt(true); a.l.vor(5 * STD);
  pruef('5 Stunden mit Bewegung: keine Frage, keine Nachricht', [a.ansagen(), a.an('Claudia'), a.l.s.notfall], [[], [], null]);
  a.l.bewegt(false); a.l.vor(10 * MIN - 1); pruef('danach 9:59 min reglos: still', a.ansagen(), []);
  a.l.vor(1); pruef('nach 10 min reglos die Frage', a.ansagen(), [`18:10 ${FRAGE}`]);
  a.l.taster(); pruef('der Knopf beendet sie', a.l.s.notfall, null);
  a.l.bewegt(true); a.l.vor(2 * STD); pruef('Claudia bekommt keine Nachricht', [a.ansagen().length, a.an('Claudia')], [1, []]);
});
gruppe('Margarete drückt den Knopf: Reihenfolge', () => {
  const was = []; let da = false, dort = false, t = 0;
  const k = neuerKnopfgang({ geh: (p) => was.push(['geht', t.toFixed(1), p]), da: () => da, pose: (n) => { if (was.at(-1)?.[0] !== n) was.push([n]); return dort; }, taste: (an) => was.push([an ? 'unten' : 'oben']), druecke: () => was.push(['gedrueckt']), fertig: () => was.push(['fertig']) });
  const lauf = (sek, fragt) => { for (let i = 0; i < Math.round(sek * 20); i++) { t += 0.05; k.schritt(0.05, fragt); } };
  lauf(1, true); pruef('bei der Durchsage hört sie zu', was, [['zuhoeren']]);
  pruef('sie lässt sich nur einmal losschicken', [k.starte(), k.starte()], [true, false]);
  lauf(1, true); pruef('sie hört erst zu Ende zu', k.phase, 'hoert');
  lauf(1, true); pruef('dann geht sie zum Knopf', [k.phase, was.at(-1)[2], Number(was.at(-1)[1]) >= HOERT - 0.1], ['geht', KNOPF.platz, true]);
  lauf(2, true); pruef('unterwegs ist noch nichts gedrückt', was.some(([x]) => x === 'gedrueckt'), false);
  da = true; lauf(0.5, true); pruef('sie streckt den Arm aus', [k.phase, was.at(-1)[0]], ['greift', 'druecken']);
  dort = true; lauf(0.1, true); pruef('erst mit der Hand am Knopf wird gedrückt', was.slice(-2), [['unten'], ['gedrueckt']]);
  lauf(3, false); pruef('danach ist der Knopf oben und sie steht wieder normal', [k.phase, was.slice(-3)], [null, [['oben'], ['stehen'], ['fertig']]]);
  da = false; k.starte(); lauf(20, false); pruef('kommt sie nicht an, bricht sie ab, ohne zu drücken', [k.phase, was.filter(([x]) => x === 'gedrueckt').length], [null, 1]);
});
gruppe('Bad: nachts gleiche Zeiten', () => {
  const t = lauf({ start: 2 * STD, ort: 'bad' });
  t.l.bewegt(false); t.l.vor(30 * MIN);
  pruef('Claudia, Ingrid M., Zentrale', [t.an('Claudia'), t.an('Ingrid M.'), t.an('Hausnotrufzentrale')], [['02:15'], ['02:20'], ['02:25']]);
});
gruppe('Bad: Reaktionen', () => {
  for (const [name, tun] of [['Taster', (l) => l.taster()], ['Bewegung', (l) => l.bewegt(true)], ['Bad verlassen', (l) => l.geh('flur')]]) {
    const t = lauf({ start: 9 * STD, ort: 'bad' });
    t.l.bewegt(false); t.l.vor(12 * MIN); tun(t.l); t.l.vor(4 * MIN);
    pruef(`${name} nach der Ansage: niemand wird benachrichtigt`, [t.an('Claudia'), t.l.s.notfall], [[], null]);
  }
  let t = lauf({ start: 9 * STD, ort: 'bad' });
  t.l.bewegt(false); t.l.vor(16 * MIN); t.l.claudiaKuemmert(); t.l.vor(60 * MIN);
  pruef('Claudia kümmert sich: keine weitere Stufe', [t.an('Ingrid M.'), t.an('Hausnotrufzentrale')], [[], []]);
  t = lauf({ start: 9 * STD, ort: 'bad' });
  t.l.bewegt(false); t.l.vor(21 * MIN); t.l.ingridKommt(); t.l.vor(60 * MIN);
  pruef('Ingrid M. sieht nach: keine Zentrale', t.an('Hausnotrufzentrale'), []);
  t.l.ingridKommtNichtRein();
  pruef('kommt danach doch nicht hinein: Zentrale sofort', t.an('Hausnotrufzentrale').length, 1);
  t = lauf({ start: 9 * STD, ort: 'bad' });
  t.l.vor(2 * MIN); t.l.radarVerliert(); t.l.vor(10 * MIN);
  pruef('Radar verliert sie: Bad gilt weiter als belegt, Ansage kommt', t.ansagen().length, 1);
  t = lauf({ start: 13 * STD, ort: 'bad' });
  t.l.vor(3 * STD); pruef('Bewegung im Bad: 3 Stunden lang nichts', t.ansagen(), []);
});
gruppe('Bad: Frage, Meldung und neuer Beginn', () => {
  const FRAGE = 'Ist alles okay? Drück bitte kurz den Knopf neben dir.', TEXT = 'Bad: keine Bewegung und keine Antwort auf die Ansage.';
  let t = lauf({ start: 13 * STD, ort: 'bad' });
  t.l.vor(20 * MIN); t.l.bewegt(false); t.l.vor(15 * MIN);
  pruef('20 min aktiv, dann reglos: eine Frage und eine Meldung', [t.ansagen(), t.an('Claudia'), t.texte('Claudia')], [[`13:30 ${FRAGE}`], ['13:35'], [TEXT]]);
  t.l.vor(10 * MIN); pruef('danach Ingrid M. und Zentrale', [t.texte('Ingrid M.'), t.texte('Hausnotrufzentrale')], [[`${TEXT} Claudia hat nicht reagiert. Bitte sehen Sie nach.`], [`Simulation, kein echter Notruf. Margarete Brenner: ${TEXT} Tochter und Nachbarin sind nicht erreichbar oder kommen nicht hinein.`]]);
  t.l.notfallErledigt(); t.l.vor(2 * STD); pruef('versorgt und wieder in Bewegung: keine neue Meldung', t.an('Claudia').length, 1);
  t.l.bewegt(false); t.l.vor(15 * MIN); pruef('wieder reglos: derselbe Ablauf noch einmal', t.an('Claudia').length, 2);
  t = lauf({ start: 13 * STD, ort: 'bad' });
  t.l.bewegt(false); t.l.vor(12 * MIN); t.l.taster(); t.l.vor(10 * MIN - 1); pruef('Knopf: 10 min beginnen neu', [t.ansagen().length, t.an('Claudia')], [1, []]);
  t.l.vor(1); pruef('bleibt sie reglos, fragt es dann wieder', t.ansagen().length, 2);
  t = lauf({ start: 13 * STD, ort: 'bad' });
  t.l.bewegt(false); t.l.vor(12 * MIN); t.l.geh('wohnzimmer'); t.l.vor(STD); pruef('Bad verlassen gilt als Antwort', [t.ansagen().length, t.an('Claudia')], [1, []]);
  t = lauf({ start: 13 * STD, ort: 'bad' }); t.l.setzeStufe(0); t.l.bewegt(false); t.l.vor(STD); pruef('Stufe 0: keine Nachfrage', t.ansagen(), []);
  for (const [name, wann, erwartet] of [['schon vorher', 0, [[], [], ['09:15']]], ['nach der Meldung an Claudia', 16, [['09:15'], [], ['09:20']]]]) {
    t = lauf({ start: 9 * STD, ort: 'bad' }); t.l.bewegt(false); t.l.vor(wann * MIN); t.l.setzeInternet(false); t.l.vor((40 - wann) * MIN);
    pruef(`Internet weg, ${name}: direkt an die Zentrale`, [t.an('Claudia'), t.an('Ingrid M.'), t.an('Hausnotrufzentrale')], erwartet);
    pruef('die Durchsage kommt trotzdem', t.ansagen().length, 1);
  }
});
gruppe('Bad: übernommen, klemmender Knopf', () => {
  const reglos = (min) => { const x = lauf({ start: 13 * STD, ort: 'bad' }); x.l.bewegt(false); x.l.vor(min * MIN); return x; }, NOCH = 'Im Bad bewegt sich weiter niemand. Ist jemand bei deiner Mutter?';
  let t = reglos(16); t.l.claudiaKuemmert(); t.l.vor(30 * MIN - 1); const vor = t.an('Claudia').length; t.l.vor(1);
  pruef('30 min nach der Übernahme weiter reglos: Claudia wird noch einmal gefragt', [vor, t.texte('Claudia').at(-1), t.ton('Claudia').at(-1)], [1, NOCH, 'laut']);
  t.l.vor(3 * STD); pruef('nur einmal', t.an('Claudia').length, 2);
  t = reglos(21); t.l.ingridKommt(); t.l.vor(30 * MIN); pruef('auch wenn Ingrid M. übernommen hat', t.texte('Claudia').at(-1), NOCH);
  t = reglos(16); t.l.claudiaKuemmert(); t.l.vor(10 * MIN); t.l.bewegt(true); t.l.vor(STD); pruef('sie bewegt sich wieder: keine Nachfrage', t.an('Claudia').length, 1);
  t = reglos(11); for (let i = 0; i < 3; i++) t.l.taster(); pruef('der Knopf zählt', t.l.s.notfall, null);
  t.l.vor(5 * MIN); t.l.taster(); t.l.vor(5 * MIN); pruef('ab dem vierten Mal ohne Bewegung zählt er nicht mehr: Die Frist läuft weiter', t.l.s.notfall?.stufe, 1);
  t.l.taster(); t.l.vor(5 * MIN); pruef('und er beantwortet die Frage nicht', [t.l.s.notfall?.stufe, t.an('Claudia').length], [2, 1]);
  t = reglos(1); for (let i = 0; i < 4; i++) t.l.taster(); t.l.bewegt(true); t.l.bewegt(false); t.l.vor(11 * MIN); t.l.taster(); pruef('nach einer Bewegung zählt er wieder', t.l.s.notfall, null);
  t = lauf({ start: 9 * STD, ort: 'bad' }); t.l.setzeStufe(0); t.l.bewegt(false); t.l.vor(STD); t.l.setzeStufe(3); t.l.vor(10 * MIN - 1); const still = t.ansagen().length; t.l.vor(1); pruef('„Alles aus“ endet: Die 10 min beginnen neu', [still, t.ansagen().length], [0, 1]);
});
gruppe('Herd: eine Stunde an', () => {
  const SATZ = 'Der Herd ist schon eine Stunde an.', koch = () => { const x = lauf({ start: 13 * STD, ort: 'kueche' }); x.l.herdEin(); return x; }, wann = (x) => x.ansagen().filter((a) => a.includes(SATZ)).map((a) => a.slice(0, 5));
  let t = koch(); t.l.vor(STD - 1); const vor = t.ansagen(); t.l.vor(1); pruef('nach 60 min die Ansage, auch wenn sie in der Küche ist', [vor, wann(t)], [[], ['14:00']]);
  t.l.vor(3 * STD); pruef('nur einmal, und der Herd bleibt an', [wann(t).length, t.l.s.herdAn], [1, true]);
  t.l.herdAus(); t.l.vor(MIN); t.l.herdEin(); t.l.vor(2 * STD); pruef('kurz aus: derselbe Kochvorgang', wann(t).length, 1);
  t.l.herdAus(); t.l.vor(5 * MIN); t.l.herdEin(); t.l.vor(STD); pruef('nach 5 min Pause beginnt ein neuer', wann(t).length, 2);
  t = koch(); t.l.vor(35 * MIN); t.l.geh('wohnzimmer'); t.l.vor(20 * MIN); t.l.geh('kueche'); t.l.vor(10 * MIN - 1); const eins = wann(t); t.l.vor(1); pruef('nach der Ansage zur Küche frühestens 10 min später', [eins, wann(t)], [[], ['14:05']]);
  t = koch(); t.l.vor(30 * MIN); t.l.ofenLaenger(60); t.l.vor(50 * MIN - 1); t.l.vor(90 * MIN); pruef('der Backofen darf länger: erst 20 min nach dem Ende', wann(t), ['14:50']);
  t = koch(); t.l.setzeStufe(0); t.l.vor(65 * MIN); t.l.setzeStufe(3); t.l.vor(10 * MIN); pruef('„Alles aus“: 10 min später wird neu geprüft', wann(t), ['14:10']);
  t = koch(); t.l.geh('wohnzimmer'); t.l.vor(21 * MIN); t.l.setzeStufe(0); t.l.vor(9 * MIN); pruef('ab der Ansage nach 20 min hält „Alles aus“ die Abschaltung nicht mehr auf', [t.l.s.herdAn, t.an('Claudia')], [false, ['13:30']]);
  t = koch(); t.l.setzeStufe(0); t.l.geh('wohnzimmer'); t.l.vor(STD); t.l.setzeStufe(3); const kueche = () => t.ansagen().filter((x) => x.includes('noch an')).length; t.l.vor(20 * MIN - 1); const noch = [t.l.s.herdAn, kueche()]; t.l.vor(1); pruef('nach „Alles aus“ beginnen die 20 min neu', [noch, kueche()], [[true, 0], 1]);
});
gruppe('Balkon', () => {
  let t = lauf({ start: 15 * STD, ort: 'wohnzimmer' });
  t.l.geh('balkon'); t.l.vor(45 * MIN - 1); pruef('44:59 min: nichts', [t.ansagen(), t.an('Claudia')], [[], []]);
  t.l.vor(1); pruef('45 min: Meldung an Claudia, keine Durchsage', [t.ansagen(), t.an('Claudia'), t.texte('Claudia')], [[], ['15:45'], ['Deine Mutter ist vielleicht noch nicht vom Balkon zurück. Drinnen bewegt sich seit 45 Minuten niemand. Ruf am besten kurz an.']]);
  const knopf = (x) => antworten(x.e.findLast((m) => m.art === 'meldung' && m.an === 'Claudia'), x.l.s);
  t.l.vor(15 * MIN - 1); pruef('eine Sekunde vor 60 min: Ingrid M. weiß noch nichts', t.an('Ingrid M.'), []);
  t.l.vor(1); pruef('60 min, Claudia reagiert nicht: Ingrid M.', [t.an('Ingrid M.'), t.texte('Ingrid M.')], [['16:00'], ['Frau Brenner ist vielleicht noch auf dem Balkon. Drinnen bewegt sich seit einer Stunde niemand. Claudia hat nicht reagiert. Bitte sehen Sie nach.']]);
  t.l.vor(3 * STD); pruef('danach nichts mehr, der Knopf ist weg', [t.an('Claudia').length, t.an('Ingrid M.').length, knopf(t).length], [1, 1, 0]);
  const lange = () => { const x = lauf({ start: 15 * STD, ort: 'wohnzimmer' }); x.l.geh('balkon'); x.l.vor(50 * MIN); return x; };
  t = lange(); pruef('Knopf unter Claudias Nachricht', knopf(t).map(([x]) => x), ['Ich kümmere mich']);
  knopf(t)[0][1](t.l); t.l.vor(STD); pruef('Claudia kümmert sich: Ingrid M. bekommt nichts', [t.an('Ingrid M.'), knopf(t).length], [[], 0]);
  t = lange(); t.l.geh('wohnzimmer'); t.l.vor(STD); pruef('wieder drinnen: Ingrid M. bekommt nichts', [t.an('Ingrid M.'), knopf(t).length], [[], 0]);
  t = lange(); t.l.setzeStufe(1); t.l.vor(MIN); t.l.setzeStufe(3); t.l.vor(45 * MIN - 1); pruef('Besuch beendet das Warten, danach beginnen die 45 min neu', [t.an('Claudia').length, t.an('Ingrid M.')], [1, []]);
  t.l.vor(1); pruef('und dann erfährt es Claudia wieder', t.an('Claudia').length, 2);
  t = lauf({ start: 15 * STD, ort: 'wohnzimmer' }); t.l.sensorAus('wohnzimmer'); t.l.geh('balkon'); t.l.vor(STD);
  pruef('ohne Radar im Wohnzimmer: anderer Wortlaut', [t.texte('Claudia').at(-1), t.texte('Ingrid M.')], ['Der Balkon war offen. Ob deine Mutter wieder drinnen ist, lässt sich gerade nicht erkennen. Ruf am besten kurz an.', ['Bei Frau Brenner war der Balkon offen. Ob sie wieder drinnen ist, lässt sich gerade nicht erkennen. Claudia hat nicht reagiert. Bitte sehen Sie nach.']]);
  t = lauf({ start: 15 * STD, ort: 'wohnzimmer' });
  t.l.geh('balkon'); t.l.vor(40 * MIN); t.l.geh('wohnzimmer'); t.l.vor(MIN); t.l.geh('balkon'); t.l.vor(44 * MIN);
  pruef('kurz drinnen: die Zeit beginnt neu', t.an('Claudia'), []);
  t.l.geh('kueche'); t.l.vor(2 * STD); pruef('wieder drinnen: keine Meldung', t.an('Claudia'), []);
  t = lauf({ start: 15 * STD, ort: 'wohnzimmer' }); t.l.geh('balkon'); t.l.vor(10 * MIN); t.l.tuerAuf(); t.l.tuerZu(); t.l.vor(35 * MIN);
  pruef('jemand geht zur Wohnungstür hinaus: Die Überwachung läuft weiter', t.an('Claudia'), ['15:45']);
  t = lauf({ start: 15 * STD, ort: 'wohnzimmer' }); t.l.setzeStufe(1); t.l.geh('balkon'); t.l.vor(STD); pruef('Stufe 1: keine Meldung', t.an('Claudia'), []);
  t = lauf({ start: 15 * STD, ort: 'wohnzimmer' }); t.l.sensorAus('balkon'); t.l.geh('balkon'); t.l.vor(STD); pruef('Kontakt tot: nur die Meldung zum Sensor', t.texte('Claudia'), ['Ausgefallen: Kontakt Balkontür. Der Schutz dort ist eingeschränkt.']);
});
gruppe('Herd', () => {
  let t = lauf({ start: 17 * STD, ort: 'kueche' });
  t.l.herdEin(); t.l.vor(3 * MIN); t.l.geh('wohnzimmer'); t.l.vor(20 * MIN - 1);
  pruef('vor 20 min still', t.ansagen(), []);
  t.l.vor(1); pruef('20 min Ansage', t.ansagen().map((a) => a.slice(0, 5)), ['17:23']);
  t.l.vor(10 * MIN - 1); pruef('vor 30 min noch an', t.l.s.herdAn);
  t.l.vor(1); pruef('30 min: aus, ohne Strom, Claudia weiß es', [t.l.s.herdAn, t.l.s.herdStrom, t.an('Claudia')], [false, false, ['17:33']]);
  t.l.geh('kueche'); pruef('gesperrt: Einschalten geht nicht', t.l.herdEin(), false);
  t.l.vor(5 * STD - 1); pruef('kurz vor 5 h noch gesperrt', t.l.s.herdStrom, false);
  t.l.vor(1); pruef('nach 5 h Strom da, Herd bleibt aus', [t.l.s.herdStrom, t.l.s.herdAn], [true, false]);
  pruef('danach lässt er sich normal einschalten', t.l.herdEin());

  t = lauf({ start: 17 * STD, ort: 'kueche' });
  t.l.herdEin(); t.l.geh('wohnzimmer'); t.l.vor(22 * MIN); t.l.geh('kueche'); t.l.vor(MIN); t.l.geh('wohnzimmer');
  t.l.vor(29 * MIN); pruef('kurz in der Küche: Zeit beginnt neu', t.l.s.herdAn);
  t.l.vor(MIN); pruef('30 min nach dem Besuch aus', t.l.s.herdAn, false);
  t.l.herdFreigeben(); pruef('Claudia gibt frei: Strom sofort da, Herd bleibt aus', [t.l.s.herdStrom, t.l.s.herdAn], [true, false]);

  t = lauf({ start: 17 * STD, ort: 'kueche' });
  t.l.herdEin(); t.l.geh('wohnzimmer'); t.l.ofenLaenger(60); t.l.vor(89 * MIN);
  pruef('„Backofen läuft länger“ 60 min: nach 89 min noch an', t.l.s.herdAn);
  t.l.vor(MIN); pruef('nach 60 + 30 min aus', t.l.s.herdAn, false);

  t = lauf({ start: 17 * STD, ort: 'kueche' });
  t.l.herdEin(); t.l.geh('wohnzimmer'); t.l.vor(5 * MIN); t.l.herdAus(); t.l.vor(STD);
  pruef('Herd selbst ausgeschaltet: nichts passiert', [t.ansagen(), t.an('Claudia')], [[], []]);
  t = lauf({ start: 17 * STD, ort: 'kueche' });
  t.l.herdEin(); t.l.sensorAus('kueche'); t.l.geh('wohnzimmer'); t.l.vor(STD);
  pruef('Bewegungsmelder Küche tot: Das Radar springt ein, der Herd geht nach 30 Minuten aus', [t.ansagen().length, t.l.s.herdAn], [1, false]);
  t = lauf({ start: 17 * STD, ort: 'kueche' }); t.l.sensorAus('kueche'); t.l.herdEin(); t.l.vor(2 * STD);
  pruef('Radar statt Melder: Solange sie in der Küche ist, bleibt der Herd an', t.l.s.herdAn);
});
gruppe('Medikamente', () => {
  const nimm = (l) => { l.schrankAuf(); l.vor(20); l.nimmTabletten(); l.vor(10); l.schrankZu(); };
  let t = lauf({ start: 9 * STD });
  t.l.vor(3 * STD);
  pruef('offen: 10:00 Ansage', t.ansagen(), ['10:00 Die Tabletten von heute liegen noch im Schrank.']);
  pruef('offen: 11:30 Meldung', [t.an('Claudia'), t.texte('Claudia')], [['11:30'], ['Tabletten: Bis 11:30 Uhr keine Entnahme erkannt.']]);
  t = lauf({ start: 8 * STD });
  nimm(t.l); pruef('genommen erkannt', t.l.s.tabletten, 'genommen');
  t.l.vor(4 * STD); pruef('genommen: keine Ansage, keine Meldung', [t.ansagen(), t.an('Claudia')], [[], []]);
  t = lauf({ start: 9 * STD });
  t.l.schrankAuf(); t.l.schrankZu(); t.l.vor(3 * STD);
  pruef('nur geöffnet: bleibt offen, 11:30 Meldung', [t.l.s.tabletten, t.an('Claudia')], ['offen', ['11:30']]);
  t = lauf({ start: 9 * STD });
  t.l.besuchsknopf(); t.l.besuchBestaetigen(); t.l.vor(70 * MIN);
  t.l.vor(2 * STD);
  pruef('Kamera aus: keine Erinnerung, keine Nachricht', [t.texte('Claudia').some((x) => x.includes('Tabletten')), t.ansagen().some((x) => x.includes('Tabletten'))], [false, false]);
  pruef('es steht nur in der App', systemstand(t.l).find(([was]) => was === 'Tabletten')[1], 'unbekannt, die Kamera war oder ist aus');
  t = lauf({ start: 8 * STD }); nimm(t.l); t.l.vor(STD); t.l.schrankAuf(); t.l.vor(30); t.l.schrankZu();
  pruef('Schrank noch einmal geöffnet: keine Ansage', t.ansagen(), []);
  t = lauf({ start: 10 * STD - 60 }); t.l.schrankAuf(); t.l.vor(3 * MIN); pruef('Schrank um 10:00 offen: Die Ansage wartet', t.ansagen(), []);
  t.l.schrankZu(); pruef('zu und Fach noch voll: jetzt die Ansage', t.ansagen().length, 1);
  t = lauf({ start: 10 * STD - 60 }); t.l.schrankAuf(); t.l.vor(3 * MIN); t.l.nimmTabletten(); t.l.schrankZu(); t.l.vor(2 * STD);
  pruef('zu und Fach leer: keine Ansage, keine Meldung', [t.ansagen(), t.an('Claudia')], [[], []]);
  const zehn = () => { const x = lauf({ start: 9 * STD }); x.l.vor(STD); return x; };
  t = zehn(); t.l.vor(10 * MIN - 1); t.l.geh('kueche'); const frueh = t.ansagen().length; t.l.vor(1); t.l.geh('wohnzimmer'); t.l.geh('kueche'); pruef('ab 10 min später im Flur: Die Ansage kommt noch einmal, aber nur einmal', [frueh, t.ansagen().length], [1, 2]);
  t = zehn(); t.l.vor(86 * MIN); t.l.geh('kueche'); pruef('nach 11:25 Uhr nicht mehr', t.ansagen().length, 1);
  t = zehn(); nimm(t.l); t.l.vor(20 * MIN); t.l.geh('kueche'); pruef('genommen: keine Wiederholung', t.ansagen().length, 1);
  t = lauf({ start: 9 * STD }); for (const bild of ['falsches Fach leer', 'unklar', 'falsches Fach leer']) { t.l.schrankAuf(); t.l.vor(MIN); t.l.schrankZu(bild); } pruef('falsches Fach: nur einmal am Tag gemeldet', t.texte('Claudia'), ['Tabletten: Auf dem Bild ist ein falsches Fach leer. Ruf bitte kurz an.']);
  t = lauf({ start: 9 * STD });
  t.l.vor(26 * STD); pruef('am nächsten Tag beginnt es neu', t.ansagen().filter((a) => a.startsWith('10:00')).length, 2);
});
gruppe('Zustand vorher: alle Ausgangslagen', () => {
  const raeume = ['schlafzimmer', 'flur', 'bad'];
  const ablaeufe = {
    Nachtlicht: { start: { start: 23 * STD, ort: 'bett', hell: false }, los: (l) => l.geh('bad'), ende: (l) => l.geh('bett'), betrifft: alle(true) },
    Wohnungstür: { start: { start: 23 * STD, ort: 'flur' }, los: (l) => l.tuerAuf(), ende: (l) => { l.vor(MIN); l.tuerZu(); l.geh('bad'); }, betrifft: [false, true, false] },
    Rauchalarm: { start: { start: 15 * STD, ort: 'wohnzimmer' }, los: (l) => l.rauchAn('Flur'), ende: (l) => { l.vor(5 * MIN); l.rauchAus('Flur'); l.rauchEntwarnung(); }, betrifft: alle(true) },
  };
  for (const [name, a] of Object.entries(ablaeufe)) {
    const waehrend = [], danach = [], eigene = [];
    for (let n = 0; n < 8; n++) {
      const vorher = raeume.map((_, i) => !!((n >> i) & 1)), lage = vorher.map((v) => (v ? 'an' : 'aus')).join('/');
      const bereit = () => { const t = lauf(a.start); vorher.forEach((an, i) => an && t.l.lichtschalter(raeume[i])); return t; };
      const t = bereit();
      a.los(t.l);
      if (JSON.stringify(t.lichter()) !== JSON.stringify(vorher.map((v, i) => v || a.betrifft[i]))) waehrend.push(lage);
      a.ende(t.l);
      if (JSON.stringify(t.lichter()) !== JSON.stringify(vorher)) danach.push(lage);
      // Schaltet Margarete unterwegs selbst, gilt am Ende ihre Einstellung.
      raeume.forEach((raum, i) => {
        const u = bereit();
        a.los(u.l); u.l.lichtschalter(raum);
        const gewaehlt = u.l.lichtAn(raum);
        a.ende(u.l);
        const soll = vorher.map((v, k) => (k === i ? gewaehlt : v));
        if (JSON.stringify(u.lichter()) !== JSON.stringify(soll)) eigene.push(`${lage}, ${raum}`);
      });
    }
    pruef(`${name}: währenddessen an, in allen 8 Ausgangslagen`, waehrend, []);
    pruef(`${name}: danach wie vorher, in allen 8 Ausgangslagen`, danach, []);
    pruef(`${name}: eigene Wahl unterwegs gilt am Ende, 24 Fälle`, eigene, []);
  }
  const t = lauf({ start: 23 * STD, ort: 'bett', hell: false });
  t.l.lichtschalter('bad'); t.l.geh('flur'); t.l.rauchAn('Flur'); t.l.vor(MIN); t.l.rauchAus('Flur'); t.l.rauchEntwarnung();
  pruef('Rauch während des Nachtgangs: danach leuchtet das Nachtlicht weiter', t.lichter(), alle(true));
  t.l.geh('bett'); pruef('und im Bett gilt wieder die Lage von vorher', t.lichter(), [false, false, true]);
});

gruppe('Nachtlicht', () => {
  let t = lauf({ start: 1.5 * STD, ort: 'bett' });
  pruef('im Bett: Licht aus', t.lichter(), alle(false));
  t.l.geh('flur'); pruef('aufgestanden: alle drei an', t.lichter(), alle(true));
  t.l.vor(2 * STD); pruef('keine feste Zeit: nach 2 h noch an', t.lichter(), alle(true));
  t.l.geh('bett'); pruef('wieder im Bett: aus', t.lichter(), alle(false));
  pruef('Claudia bekommt nichts', t.an('Claudia'), []);
  t = lauf({ start: 5.5 * STD, ort: 'bett', hell: true });
  t.l.geh('bad'); pruef('hell genug: Licht geht nicht an', t.lichter(), alle(false));
  t = lauf({ start: 14 * STD, ort: 'bett', hell: false });
  t.l.geh('bad'); pruef('am Nachmittag: kein Nachtlicht', t.lichter(), alle(false));
  t = lauf({ start: 1.5 * STD, ort: 'bett' });
  t.l.lichtschalter('flur'); t.l.geh('bad'); t.l.geh('bett');
  pruef('Flurlicht war vorher an: bleibt danach an', t.lichter(), [false, true, false]);
  t = lauf({ start: 1.5 * STD, ort: 'bett' });
  t.l.geh('bad'); t.l.lichtschalter('bad'); pruef('Margarete schaltet selbst aus: gilt', t.lichter(), [true, true, false]);
  t = lauf({ start: 6 * STD, ort: 'bett' }); t.l.geh('flur'); t.l.vor(2 * STD - 1); const frueh = t.lichter(); t.l.vor(1); pruef('morgens bleibt es an, bis es draußen hell ist', [frueh, t.lichter()], [alle(true), alle(false)]);
  t = lauf({ start: 6 * STD, ort: 'bett' }); t.l.geh('flur'); t.l.tuerAuf(); t.l.geh('draussen'); const offen = t.lichter(); t.l.tuerZu(); pruef('sie geht um 6 Uhr aus dem Haus: Licht bis die Tür zu ist', [offen, t.lichter()], [alle(true), alle(false)]);
});
gruppe('Nachts nicht zurück im Bett', () => {
  const TEXT = 'Nachts aufgestanden und nicht zurück im Bett. Seit 2 Stunden hat sie kein Sensor bemerkt.';
  const steht = (ort, start = 1.5 * STD) => { const x = lauf({ start, ort: 'bett' }); x.l.geh(ort); return x; }, still = (x) => [x.ansagen(), x.an('Claudia'), x.l.s.nachtAnzeige];
  const app = (x) => systemstand(x.l).find(([was]) => was === 'Nachts auf')?.[1] ?? null;
  let t = steht('gaestezimmer'); const stand = []; for (const m of [15, 15, 30, 59]) { t.l.vor(m * MIN - 1); const vor = t.l.s.nachtAnzeige; t.l.vor(1); stand.push([vor, t.l.s.nachtAnzeige]); }
  pruef('nach 15, 30 und 60 min nur im Dashboard, jeweils nicht früher', stand, [[null, 15], [15, 30], [30, 60], [60, 60]]);
  pruef('so steht es dort', app(t), 'seit 60 Minuten nicht bemerkt');
  pruef('bis dahin keine Durchsage und keine Nachricht', [t.ansagen(), t.an('Claudia')], [[], []]);
  t.l.vor(MIN); pruef('nach 2 Stunden eine laute Nachricht an Claudia, weiter keine Durchsage', [t.an('Claudia'), t.texte('Claudia'), t.ton('Claudia'), t.ansagen()], [['03:30'], [TEXT], ['laut'], []]);
  t.l.vor(10 * MIN); pruef('ohne Antwort Ingrid M. und die Zentrale', [t.texte('Ingrid M.'), t.an('Ingrid M.'), t.an('Hausnotrufzentrale')], [[`${TEXT} Claudia hat nicht reagiert. Bitte sehen Sie nach.`], ['03:35'], ['03:40']]);
  t.l.vor(30 * MIN); t.l.notfallErledigt(); pruef('danach ist sie noch dort und nicht im Bad', [t.l.s.notfall, t.l.s.ort], [null, 'gaestezimmer']);
  t.l.vor(15 * MIN - 1); const vor = t.l.s.nachtAnzeige; t.l.vor(1); pruef('danach beginnt die Zeit neu', [vor, t.l.s.nachtAnzeige, t.an('Claudia').length], [null, 15, 1]);
  t = steht('gaestezimmer'); t.l.vor(2 * STD); t.l.claudiaKuemmert(); t.l.vor(STD); pruef('Claudia kümmert sich: Ingrid M. bekommt nichts', [t.an('Claudia').length, t.an('Ingrid M.'), t.l.s.nachtAnzeige], [1, [], null]);
  t = steht('gaestezimmer'); t.l.vor(1.9 * STD); t.l.geh('flur'); const weg = t.l.s.nachtAnzeige; t.l.geh('gaestezimmer'); t.l.vor(2 * STD - 1); const nochNicht = t.an('Claudia'); t.l.vor(1); pruef('ein Sensor bemerkt sie: Die Anzeige ist weg, die 2 Stunden beginnen neu', [weg, nochNicht, t.an('Claudia')], [null, [], ['05:24']]);
  t = steht('gaestezimmer'); t.l.vor(1.9 * STD); const da = app(t); t.l.geh('bett'); t.l.vor(3 * STD); pruef('zurück im Bett: Die Anzeige ist weg, keine Nachricht', [da, app(t), ...still(t)], ['seit 60 Minuten nicht bemerkt', null, [], [], null]);
  for (const ort of ['bad', 'flur', 'kueche', 'wohnzimmer']) { t = steht(ort); t.l.vor(4 * STD); pruef(`wach, ${ort}: 4 Stunden lang nichts`, still(t), [[], [], null]); }
  t = steht('bad'); t.l.bewegt(false); t.l.vor(15 * MIN); pruef('reglos im Bad: Dort fragt weiter die Ansage mit dem Knopf', [t.ansagen(), t.an('Claudia'), t.l.s.nachtAnzeige], [['01:40 Ist alles okay? Drück bitte kurz den Knopf neben dir.'], ['01:45'], null]);
  t.l.claudiaKuemmert(); t.l.vor(3 * STD); pruef('und die Nachtprüfung meldet dasselbe nicht noch einmal', [t.texte('Claudia').filter((x) => x === TEXT), t.l.s.nachtAnzeige], [[], null]);
  t = steht('flur'); t.l.tuerAuf(); t.l.geh('draussen'); t.l.vor(2.5 * STD); pruef('der Ablauf an der Wohnungstür läuft schon: hier nichts', [t.texte('Claudia').includes(TEXT), t.l.s.nachtAnzeige], [false, null]);
  t = steht('gaestezimmer', 5 * STD); t.l.vor(3 * STD); pruef('nach 6:30 Uhr zählt eine begonnene Zeit zu Ende', [t.ansagen(), t.an('Claudia')], [[], ['07:00']]);
  t = steht('gaestezimmer', 5 * STD); t.l.vor(1.75 * STD); t.l.geh('flur'); t.l.geh('gaestezimmer'); t.l.vor(2.5 * STD); pruef('bemerkt ein Sensor sie nach 6:30 Uhr, ist die Nachtprüfung vorbei', [t.an('Claudia'), t.l.s.nachtAnzeige, t.l.s.nachtAb], [[], null, null]);
  t = steht('wohnzimmer', 6.25 * STD); t.l.vor(3 * STD); pruef('ist sie um 6:30 Uhr wach, passiert nichts mehr', [...still(t), t.l.s.nachtAb], [[], [], null, null]);
  t = steht('gaestezimmer', 21.9 * STD); t.l.vor(21 * MIN + 1); pruef('kurz vor 22 Uhr aufgestanden: Die Zeit zählt ab 22 Uhr', t.l.s.nachtAnzeige, 15);
  t = steht('gaestezimmer', 14 * STD); t.l.vor(3 * STD); pruef('am Tag nichts', still(t), [[], [], null]);
  t = steht('gaestezimmer'); t.l.setzeInternet(false); t.l.vor(2 * STD); pruef('ohne Internet nach 2 Stunden direkt die Zentrale', [t.an('Claudia'), t.an('Hausnotrufzentrale')], [[], ['03:30']]);
  t = steht('gaestezimmer'); t.l.sensorAus('bett'); t.l.geh('bett'); t.l.vor(2 * STD); t.l.notfallErledigt(); t.l.vor(2.5 * STD); pruef('Bettsensor tot: höchstens eine Nachricht je Nacht', t.texte('Claudia').filter((x) => x === TEXT).length, 1);
});
gruppe('Wohnungstür nachts', () => {
  let t = lauf({ start: 3.25 * STD, ort: 'flur' });
  t.l.tuerAuf(); pruef('sofort: Ansage und Claudia laut', [t.ansagen().length, t.ton('Claudia')], [1, ['laut']]);
  t.l.geh('draussen'); t.l.vor(3 * MIN - 1); pruef('vor 3 min noch keine zweite Meldung', t.an('Claudia').length, 1);
  t.l.vor(1); pruef('3 min, Tür offen, niemand drinnen', t.texte('Claudia')[1], 'Die Wohnungstür ist seit 3 Minuten offen, und in der Wohnung bewegt sich niemand. Vielleicht ist sie rausgegangen. Nicht erreichbar? Dann den Notruf wählen.');
  pruef('Ingrid M. ohne Alarmton', t.ton('Ingrid M.'), ['ohne Ton']);
  t.l.vor(5 * MIN); t.l.geh('flur'); t.l.tuerZu(); pruef('Tür zu, aber noch keine neue Reaktion', t.an('Claudia').length, 2);
  t.l.geh('bett'); pruef('Reaktion nach dem Schließen: Entwarnung an beide', [t.texte('Claudia').at(-1).startsWith('Entwarnung'), t.texte('Ingrid M.').at(-1).startsWith('Entwarnung')], [true, true]);
  pruef('Flurlicht wieder wie vorher', t.lichter(), alle(false));
  pruef('Wortlaut der ersten Ansage und Meldung', [t.ansagen()[0].slice(6), t.texte('Claudia')[0], t.ton('Claudia').at(-1)], ['Die Wohnungstür ist offen. Mach sie bitte wieder zu.', 'Die Wohnungstür ist gerade aufgegangen.', 'ohne Ton']);
  t = lauf({ start: 3.25 * STD, ort: 'flur' });
  t.l.tuerAuf(); t.l.vor(20 * MIN);
  pruef('Tür bleibt offen, sie ist drinnen: nur einmal die zweite Durchsage', [t.ansagen().map((x) => x.slice(6)), t.an('Claudia').length, t.an('Ingrid M.')], [['Die Wohnungstür ist offen. Mach sie bitte wieder zu.', 'Die Wohnungstür ist noch offen. Mach sie bitte wieder zu.'], 1, []]);
  t.l.geh('draussen'); t.l.vor(6 * MIN); pruef('geht sie dann doch hinaus: Meldung', t.texte('Claudia')[1]?.startsWith('Die Wohnungstür ist schon länger als 3 Minuten offen'));
  t = lauf({ start: 21 * STD, ort: 'flur' }); t.l.tuerAuf(); t.l.vor(STD - 1); pruef('Tür schon vor 22 Uhr offen: bis dahin nichts', [t.ansagen(), t.an('Claudia')], [[], []]);
  t.l.vor(1); pruef('um 22 Uhr zählt sie, als ginge sie gerade auf', [t.ansagen(), t.texte('Claudia')], [['22:00 Die Wohnungstür ist offen. Mach sie bitte wieder zu.'], ['Die Wohnungstür steht noch offen.']]);
  t = lauf({ start: 3.25 * STD, ort: 'flur' });
  t.l.tuerAuf(); t.l.vor(20); t.l.geh('draussen'); t.l.tuerZu(); t.l.vor(3 * MIN);
  pruef('Tür zu ohne Reaktion: vielleicht draußen', t.texte('Claudia')[1], 'Die Wohnungstür ist wieder zu, aber seitdem bewegt sich in der Wohnung niemand. Vielleicht ist sie draußen. Nicht erreichbar? Dann den Notruf wählen.');
  t = lauf({ start: 3.25 * STD, ort: 'flur' });
  t.l.tuerAuf(); t.l.vor(40); t.l.tuerZu(); t.l.vor(20); t.l.geh('bett'); t.l.vor(10 * MIN);
  pruef('kommt zurück: Entwarnung, Ingrid M. hört nichts', [t.texte('Claudia').length, t.texte('Claudia')[1].startsWith('Entwarnung'), t.an('Ingrid M.')], [2, true, []]);
  const ENDE = 'Entwarnung: Die Wohnungstür ist wieder zu, und in der Wohnung bewegt sich jemand.';
  t = lauf({ start: 3.25 * STD, ort: 'flur' }); t.l.setzeInternet(false); t.l.tuerAuf(); t.l.geh('draussen'); t.l.vor(3 * MIN); t.l.tuerZu(); t.l.geh('flur');
  pruef('Wortlaut der Entwarnung', [t.texte('Claudia').at(-1), t.texte('Ingrid M.').at(-1)], [`${ENDE} Ist Besuch da, ruf bitte kurz an.`, `${ENDE} Ist Besuch da, rufen Sie bitte kurz an.`]);
  pruef('ohne Internet zusätzlich die Zentrale, auch zur Entwarnung', t.texte('Hausnotrufzentrale'), ['Simulation, kein echter Notruf. Margarete Brenner: Die Wohnungstür ist seit 3 Minuten offen, und in der Wohnung bewegt sich niemand. Vielleicht ist sie rausgegangen. Tochter und Nachbarin sind ohne Internet nicht erreichbar.', `Simulation, kein echter Notruf. Margarete Brenner: ${ENDE} Es kann auch Besuch sein.`]);
  t = lauf({ start: 3.25 * STD, ort: 'flur' }); t.l.tuerAuf(); t.l.vor(MIN); t.l.tuerZu(); t.l.geh('wohnzimmer'); pruef('auch das Radar im Wohnzimmer gibt Entwarnung', [t.l.s.tuerAlarm, t.an('Hausnotrufzentrale')], [null, []]);
  t = lauf({ start: 3.25 * STD, ort: 'flur' }); t.l.tuerAuf(); t.l.vor(2 * MIN); t.l.geh('draussen'); t.l.tuerZu(); t.l.vor(3 * MIN - 1); const eine = t.an('Claudia').length; t.l.vor(1); pruef('nach dem Schließen zählen die 3 min ab da', [eine, t.an('Claudia').length], [1, 2]);
  t = lauf({ start: 3.25 * STD, ort: 'flur' }); t.l.tuerAuf(); t.l.vor(MIN); t.l.tuerZu(); t.l.vor(3 * MIN); pruef('Tür zu, und sie steht noch im Flur: Entwarnung statt Meldung', [t.texte('Claudia')[1]?.startsWith('Entwarnung'), t.an('Ingrid M.')], [true, []]);
  t = lauf({ start: 3.25 * STD, ort: 'flur' }); const aufZu = () => { t.l.tuerAuf(); t.l.vor(20); t.l.tuerZu(); t.l.geh('kueche'); t.l.geh('flur'); t.l.vor(20); }; for (let i = 0; i < 6; i++) aufZu();
  pruef('ab dem vierten Mal in 10 min: ein Hinweis, dann Ruhe', [t.texte('Claudia').filter((x) => !x.startsWith('Entwarnung')), t.ansagen().length], [[...Array(3).fill('Die Wohnungstür ist gerade aufgegangen.'), 'Die Wohnungstür geht ständig auf und zu, oder ihr Sensor ist gestört. Ruf bitte kurz an.'], 4]);
  t.l.vor(10 * MIN); aufZu(); pruef('nach 10 min Ruhe wieder normal', t.texte('Claudia').at(-2), 'Die Wohnungstür ist gerade aufgegangen.');
  t = lauf({ start: 14 * STD, ort: 'flur' });
  t.l.tuerAuf(); t.l.vor(10 * MIN); pruef('tagsüber: nichts', [t.ansagen(), t.an('Claudia')], [[], []]);
  t = lauf({ start: 22 * STD - 1, ort: 'flur' }); t.l.tuerAuf(); pruef('21:59:59: nichts', t.ansagen(), []);
  t = lauf({ start: 22 * STD, ort: 'flur' }); t.l.tuerAuf(); pruef('22:00: Ansage', t.ansagen().length, 1);
  t = lauf({ start: 6 * STD, ort: 'flur' }); t.l.tuerAuf(); pruef('06:00: nichts', t.ansagen(), []);
});
gruppe('Sensorausfall', () => {
  for (const st of [3, 2, 1, 0]) {
    const t = lauf({ start: 14 * STD });
    if (st !== 3) t.l.setzeStufe(st);
    t.l.sensorAus('flur'); t.l.vor(16 * MIN);
    pruef(`Stufe ${st}: ${st ? 'Meldung' : 'keine Meldung'}`, t.texte('Claudia').filter((x) => x.includes('Bewegungsmelder Flur')).length, st ? 1 : 0);
  }
  const t = lauf({ start: 14 * STD });
  t.l.sensorAus('flur'); t.l.vor(5 * MIN); t.l.sensorAn('flur'); t.l.vor(STD); pruef('kommt rechtzeitig wieder: keine Meldung', t.an('Claudia'), []);
  const aus = (...welche) => { const x = lauf({ start: 14 * STD }); welche.forEach((w) => x.l.sensorAus(w)); return x; };
  let u = aus('flur'); u.l.vor(16 * MIN - 1); pruef('eine Minute sammeln: vorher keine Meldung', u.an('Claudia'), []);
  u = aus('flur'); u.l.vor(30); u.l.sensorAus('bad'); u.l.vor(17 * MIN); pruef('zwei kurz nacheinander: eine Meldung', u.texte('Claudia'), ['Ausgefallen: Radar im Bad, Bewegungsmelder Flur. Der Schutz dort ist eingeschränkt.']);
  u = aus('flur', 'bad', 'bett', 'tuer', 'schrank'); u.l.vor(17 * MIN); pruef('ab fünf: Sammeltext', u.texte('Claudia'), ['In der Wohnung antworten viele Sensoren nicht. Nicht überwacht: Bad, Bett, Wohnungstür. Ruf deine Mutter bitte an.']);
  u = lauf({ start: 14 * STD }); u.l.setzeStufe(0); u.l.sensorAus('flur'); u.l.vor(STD); u.l.setzeStufe(3); u.l.vor(16 * MIN); pruef('Ausfall bei „Alles aus“: Meldung 16 min danach', u.an('Claudia'), ['15:16']);
});
gruppe('Rauchalarm', () => {
  let t = lauf({ start: 8 * STD, ort: 'kueche' });
  t.l.herdEin(); t.l.vor(MIN); t.l.geh('bad'); t.l.vor(MIN); t.l.geh('gaestezimmer'); t.l.vor(MIN); t.l.rauchAn('Flur');
  pruef('Licht an, Herd vom Strom', [t.lichter(), t.l.s.herdAn, t.l.s.herdStrom], [alle(true), false, false]);
  pruef('Durchsage', t.ansagen().at(-1).slice(6), 'Es brennt, der Rauchmelder im Flur ist an. Versuch, die Wohnung zu verlassen, oder bleib ruhig.');
  t.l.vor(59); pruef('59 Sekunden lang erfährt es niemand', [t.texte('Claudia'), t.texte('Ingrid M.')], [[], []]);
  t.l.vor(1);
  const j = t.texte('Claudia').find((x) => x.includes('Es brennt')), i = t.texte('Ingrid M.')[0];
  pruef('Meldung nennt Melder, zuletzt erkannt und Uhrzeit', [j.includes('Rauchmelder im Flur'), j.includes('zuletzt im Flur erkannt, vor 2 Minuten (08:02 Uhr)')], [true, true]);
  pruef('Wortlaut an Claudia und Ingrid M.', [j, i], ['Es brennt, Rauchmelder im Flur. Deine Mutter: zuletzt im Flur erkannt, vor 2 Minuten (08:02 Uhr). Nicht selbst reingehen, sofort den Notruf wählen. Ingrid weiß auch Bescheid.', 'Es brennt nebenan, Rauchmelder im Flur. Frau Brenner: zuletzt im Flur erkannt, vor 2 Minuten (08:02 Uhr). Bitte nicht in die Wohnung gehen. Wählen Sie den Notruf.']);
  pruef('nie „ist im“ oder „Wohnung ist leer“', t.e.filter((x) => x.art === 'meldung').some((x) => /ist im |Wohnung ist leer/.test(x.text)), false);
  pruef('mit Karte', t.e.filter((x) => x.thema === 'rauch').every((x) => x.karte));
  t.l.rauchAn('Schlafzimmer'); pruef('zweiter Melder: neuer Stand', t.texte('Claudia').at(-1).startsWith('Neuer Stand: Es brennt, Rauchmelder im Schlafzimmer und im Flur.'));
  t.l.herdFreigeben(); pruef('Claudia gibt während des Alarms frei: Herd bleibt aus, keine Nachricht dazu', [t.l.s.herdStrom, t.texte('Claudia').some((x) => x.startsWith('Während'))], [false, false]);
  t.l.claudiaKuemmert(); t.l.rauchAus('Flur'); t.l.rauchAus('Schlafzimmer'); const vorher = t.e.filter((x) => x.art === 'meldung').length; t.l.vor(10 * MIN - 1);
  pruef('Rauch ist weg: Der Alarm bleibt noch 10 min an', [t.l.s.rauchAlarm, t.lichter()], [true, alle(true)]);
  t.l.rauchAn('Flur'); t.l.rauchAus('Flur'); pruef('derselbe Melder meldet sich zwischendurch nicht noch einmal', t.e.filter((x) => x.art === 'meldung').length, vorher);
  const m = t.e.find((x) => x.thema === 'rauch' && x.an === 'Claudia'), knoepfe = (an) => antworten({ ...m, an }, t.l.s).map(([x]) => x);
  pruef('Entwarnung gibt nur Claudia', [knoepfe('Claudia'), knoepfe('Ingrid M.')], [['Entwarnung'], []]);
  antworten(m, t.l.s)[0][1](t.l); pruef('danach ist der Knopf weg', knoepfe('Claudia'), []);
  pruef('nach dem Alarm: Licht wie vorher, Herd bleibt aus', [t.lichter(), t.l.s.herdAn], [alle(false), false]);
  t.l.herdFreigeben(); pruef('nach dem Alarm kann sie ihn freigeben', t.l.s.herdStrom);
  t = lauf({ start: 14 * STD }); t.l.rauchAn('Flur'); t.l.vor(2 * MIN); t.l.rauchAus('Flur'); t.l.vor(5 * MIN); t.l.rauchAn('Flur'); t.l.rauchAus('Flur'); t.l.vor(10 * MIN - 1); const da = t.l.s.rauchAlarm; t.l.vor(1);
  pruef('10 min ohne Rauch: Der Alarm endet von selbst, neuer Rauch beginnt die Zeit neu', [da, t.l.s.rauchAlarm, t.lichter()], [true, false, alle(false)]);
  {
    const brennt = () => { const x = lauf({ start: 14 * STD, ort: 'kueche' }); x.l.geh('gaestezimmer'); x.l.vor(MIN); x.l.rauchAn('Flur'); x.l.vor(MIN); return x; }, tasten = (x, an) => antworten(x.e.find((m) => m.thema === 'rauch' && m.an === an), x.l.s);
    let x = brennt(); x.l.vor(5 * MIN - 1); const vor = x.an('Hausnotrufzentrale'); x.l.vor(1);
    pruef('5 min reagiert niemand: Zentrale', [vor, x.texte('Hausnotrufzentrale')], [[], ['Simulation, kein echter Notruf. Margarete Brenner: Es brennt, Rauchmelder im Flur. Zuletzt im Flur erkannt, vor 7 Minuten (14:00 Uhr). Tochter und Nachbarin haben nicht reagiert.']]);
    x.l.rauchEntwarnung(); pruef('die Zentrale erfährt auch das Ende', x.an('Hausnotrufzentrale').length, 2);
    for (const [an, name] of [['Claudia', 'Ich kümmere mich'], ['Ingrid M.', 'Ich kümmere mich']]) {
      x = brennt(); tasten(x, an).find(([n]) => n === name)[1](x.l); x.l.vor(STD);
      pruef(`${an} reagiert mit „${name}“: keine Zentrale`, [x.an('Hausnotrufzentrale'), ['Claudia', 'Ingrid M.'].map((w) => tasten(x, w).map(([n]) => n)), x.l.s.rauchAlarm], [[], [['Entwarnung'], []], true]);
    }
    x = brennt(); x.l.rauchEntwarnung(); x.l.vor(STD); pruef('Entwarnung rechtzeitig: keine Zentrale', x.an('Hausnotrufzentrale'), []);
    x = lauf({ start: 14 * STD }); x.l.setzeInternet(false); x.l.rauchAn('Flur'); x.l.vor(STD); pruef('ohne Internet weiß es die Zentrale schon: nur einmal', x.an('Hausnotrufzentrale'), ['14:01']);
  }
  t = lauf({ start: 14 * STD }); t.l.setzeStufe(0); t.l.rauchAn('Flur'); t.l.vor(MIN); t.l.setzeStufe(3); pruef('piept schon, wenn „Alles aus“ endet: Alarm und Nachrichten sofort', [t.l.s.rauchAlarm, t.ansagen().length, t.an('Claudia').length > 0, t.an('Ingrid M.')], [true, 1, true, ['14:01']]);
  t = lauf({ start: 14 * STD, ort: 'bad' }); t.l.bewegt(false); t.l.vor(15 * MIN); t.l.rauchAn('Flur'); t.l.vor(5 * MIN);
  pruef('Rauch während der Notfallkette: Sie läuft weiter, Ingrid M. soll nicht hineingehen', t.texte('Ingrid M.').at(-1), 'Bad: keine Bewegung und keine Antwort auf die Ansage. Claudia hat nicht reagiert. Achtung, Rauchalarm: Bitte nicht in die Wohnung gehen. Wählen Sie den Notruf.');
  t = lauf({ start: 14 * STD, ort: 'bad' }); t.l.bewegt(false); t.l.rauchAn('Flur'); t.l.vor(15 * MIN); pruef('reglos im Bad bei Rauch: Die Frage schweigt, Claudia erfährt es', [t.ansagen().some((x) => x.includes('Ist alles okay')), t.texte('Claudia').at(-1)], [false, 'Bad: keine Bewegung und keine Antwort auf die Ansage.']);
  t = lauf({ start: 3 * STD, ort: 'flur' }); t.l.rauchAn('Flur'); t.l.tuerAuf(); t.l.vor(2 * MIN); t.l.rauchEntwarnung(); pruef('nachts nach dem Alarm steht die Tür noch offen: Ansage und Nachricht', [t.ansagen().at(-1).slice(6), t.texte('Claudia').at(-1)], ['Die Wohnungstür ist offen. Mach sie bitte wieder zu.', 'Die Wohnungstür steht noch offen.']);
  t = lauf({ start: 8 * STD });
  t.l.rauchAn('Flur'); t.l.vor(6 * STD); pruef('Sperre läuft während des Alarms ab: Herd bleibt aus', t.l.s.herdStrom, false);
  t.l.rauchAus('Flur'); t.l.rauchEntwarnung(); pruef('mit dem Alarm endet auch die abgelaufene Sperre', [t.l.s.herdStrom, t.l.s.herdAn], [true, false]);
  t = lauf({ start: 14 * STD });
  t.l.rauchAn('Flur'); t.l.vor(MIN); t.l.melderAusmachen(); t.l.vor(10 * MIN - 1); const noch = t.l.s.rauchAlarm; t.l.vor(1);
  pruef('Melder am Gerät ausgemacht: nach 10 min ohne Rauch vorbei', [noch, t.l.s.rauchAlarm], [true, false]);
  t = lauf({ start: 14 * STD, ort: 'kueche' }); t.l.herdEin(); t.l.rauchAn('Flur'); t.l.vor(30); t.l.melderAusmachen(); t.l.vor(STD);
  pruef('Fehlalarm bei laufendem Herd: nur die kurze Nachricht, Herd bleibt gesperrt', [t.l.s.rauchAlarm, t.texte('Claudia'), t.texte('Ingrid M.'), t.l.s.herdStrom], [false, ['Fehlalarm. Der Herd ist noch gesperrt.'], [], false]);
  t = lauf({ start: 14 * STD }); t.l.rauchAn('Flur'); t.l.vor(30); t.l.rauchAus('Flur');
  pruef('Fehlalarm bei ausgeschaltetem Herd: niemand erfährt etwas, der Herd hat wieder Strom', [t.l.s.rauchAlarm, t.texte('Claudia'), t.l.s.herdStrom, t.lichter()], [false, [], true, alle(false)]);
  t.l.vor(5 * MIN); t.l.rauchAn('Flur'); pruef('kurz danach wieder Rauch: Nachrichten sofort', [t.texte('Claudia').some((x) => x.startsWith('Es brennt')), t.texte('Ingrid M.').length], [true, 1]);
  t = lauf({ start: 14 * STD }); t.l.rauchAn('Flur'); t.l.vor(10); t.l.rauchAn('Schlafzimmer'); pruef('zweiter Melder in der ersten Minute: Nachrichten sofort', t.texte('Ingrid M.').map((x) => x.slice(0, 17)), ['Es brennt nebenan']);
  t = lauf({ start: 14 * STD, ort: 'kueche' }); t.l.herdEin(); t.l.rauchAn('Flur'); t.l.vor(10); t.l.rauchEntwarnung(); pruef('Entwarnung in der ersten Minute, der Herd lief: Er bleibt gesperrt', [t.l.s.herdStrom, t.l.s.herdAn, t.texte('Claudia')], [false, false, ['Entwarnung. Der Herd ist noch gesperrt.']]);
  t = lauf({ start: 14 * STD, ort: 'wohnzimmer' }); t.l.rauchAn('Wohnzimmer'); pruef('Melder im Wohnzimmer: Durchsage nennt ihn', t.ansagen().at(-1).slice(6), 'Es brennt, der Rauchmelder im Wohnzimmer ist an. Versuch, die Wohnung zu verlassen, oder bleib ruhig.');
  t = lauf({ start: 14 * STD, ort: 'kueche' }); t.l.geh('gaestezimmer'); t.l.vor(MIN); t.l.rauchAn('Flur'); t.l.rauchEntwarnung(); pruef('nach der Entwarnung ist der letzte Ort vergessen', t.l.s.zuletzt, null);
  t = lauf({ start: 3 * STD, ort: 'bett' });
  t.l.rauchAn('Flur'); t.l.geh('flur'); t.l.tuerAuf(); t.l.geh('draussen'); t.l.vor(10 * MIN);
  pruef('nachts bei Rauch: keine Türansage, nur die Meldung an Claudia', [t.ansagen().some((a) => a.includes('Wohnungstür')), t.texte('Claudia').includes('Die Wohnungstür ist während des Rauchalarms aufgegangen.')], [false, true]);
  // Sie geht hinaus: Die Meldung nennt die Wohnungstür, egal ob sie vor oder nach der ersten Nachricht aufging.
  const hinaus = /zuletzt im Flur erkannt, [^.]*Uhr\)\. Um \d\d:\d\d Uhr ging die Wohnungstür auf, vielleicht ist sie draußen\./;
  t = lauf({ start: 14 * STD, ort: 'wohnzimmer' }); t.l.rauchAn('Wohnzimmer'); t.l.geh('flur'); t.l.tuerAuf(); t.l.vor(5); t.l.geh('draussen'); t.l.tuerZu(); t.l.vor(MIN);
  pruef('Tür ging vor der Nachricht auf: beide lesen es', ['Claudia', 'Ingrid M.'].map((w) => [t.texte(w).filter((x) => x.includes('Es brennt')).length, hinaus.test(t.texte(w).find((x) => x.includes('Es brennt')))]), [[1, true], [1, true]]);
  t = lauf({ start: 14 * STD, ort: 'wohnzimmer' }); t.l.rauchAn('Wohnzimmer'); t.l.vor(2 * MIN); t.l.geh('flur'); t.l.tuerAuf(); t.l.geh('draussen'); t.l.tuerZu(); t.l.vor(MIN);
  pruef('Tür geht danach auf: neuer Stand an beide', ['Claudia', 'Ingrid M.'].map((w) => { const x = t.texte(w).at(-1); return x.startsWith('Neuer Stand: Es brennt') && hinaus.test(x); }), [true, true]);
  t.l.tuerAuf(); t.l.geh('flur'); t.l.vor(2 * MIN); t.l.geh('kueche'); pruef('ist sie wieder drin, gilt der neue Ort', /^zuletzt in der Küche erkannt, gerade eben \([^)]*\)$/.test(t.l.standort()), true);
  t = lauf({ start: 14 * STD, ort: 'kueche' }); t.l.sensorAus('tuer'); t.l.geh('flur'); t.l.tuerAuf(); pruef('ohne Türsensor weiß es das nicht', t.l.standort().includes('Wohnungstür'), false);
  t = lauf({ start: 8 * STD, ort: 'kueche' }); t.l.geh('gaestezimmer'); t.l.vor(MIN); t.l.setzeInternet(false); t.l.rauchAn('Flur'); t.l.vor(MIN);
  pruef('ohne Internet zusätzlich die Zentrale', t.texte('Hausnotrufzentrale'), [`Simulation, kein echter Notruf. Margarete Brenner: Es brennt, Rauchmelder im Flur. ${t.texte('Claudia').at(-1).match(/zuletzt.*?Uhr\)/)[0].replace('z', 'Z')}. Tochter und Nachbarin sind ohne Internet nicht erreichbar.`]);
  t.l.rauchEntwarnung(); pruef('und sie erfährt das Ende', t.texte('Hausnotrufzentrale')[1], 'Simulation, kein echter Notruf. Margarete Brenner: Entwarnung, der Rauchalarm ist beendet.');
  t = lauf({ start: 8 * STD }); t.l.rauchAn('Flur'); t.l.vor(MIN); pruef('mit Internet nicht', t.an('Hausnotrufzentrale'), []);
  t = lauf({ start: 14 * STD }); t.l.setzeStufe(1); t.l.rauchAn('Flur'); t.l.vor(MIN); pruef('Stufe 1: Alarm läuft', t.an('Ingrid M.').length, 1);
  t = lauf({ start: 14 * STD }); t.l.setzeStufe(0); t.l.rauchAn('Flur'); t.l.vor(MIN); pruef('Stufe 0: nur der Melder piept', [t.an('Ingrid M.').length, t.ansagen().length, t.l.s.rauch.size], [0, 0, 1]);
});
gruppe('Morgenansage', () => {
  const t = lauf({ start: 7 * STD, ort: 'bett' });
  t.l.geh('flur'); pruef('Wochentag und Termin', t.ansagen(), ['07:00 Guten Morgen. Heute ist Mittwoch. Heute steht an: Pflegedienst.']);
  pruef('aus Flur und Schlafzimmer', t.e.find((x) => x.art === 'ansage').orte, ['flur', 'schlafzimmer']);
  t.l.geh('kueche'); t.l.geh('flur'); pruef('nur einmal am Tag', t.ansagen().length, 1);
  const n = lauf({ start: 3 * STD, ort: 'bett' }); n.l.geh('flur'); pruef('nachts nicht', n.ansagen(), []);
});
gruppe('Stufen und Besuchsknopf', () => {
  let t = lauf({ start: 14 * STD, ort: 'flur' });
  t.l.besuchsknopf();
  pruef('Knopf: Kamera sofort stromlos, Stufe bleibt 3', [t.l.kameraStrom(), t.l.stufe()], [false, 3]);
  pruef('Knopf gilt still', t.ansagen(), []);
  t.l.besuchBestaetigen(); pruef('Claudia sagt ja: Stufe 1, ohne Ansage', [t.l.stufe(), t.ansagen()], [1, []]);
  t.l.vor(6 * STD - 1); pruef('kurz vor 6 h noch Stufe 1', t.l.stufe(), 1);
  t.l.vor(1); pruef('nach 6 h Stufe 3 mit Kamera', [t.l.stufe(), t.l.kameraStrom()], [3, true]);
  t = lauf({ start: 14 * STD }); t.l.besuchsknopf(); t.l.vor(2 * STD); pruef('Claudia antwortet nicht: Stufe 3', t.l.stufe(), 3);
  t = lauf({ start: 18 * STD }); t.l.setzeStufe(1); t.l.vor(3 * STD); pruef('spätestens 21 Uhr Stufe 3', [uhr(t.l.s.zeit), t.l.stufe(), t.l.s.stufe], ['21:00', 3, 3]);
  t.l.setzeStufe(0); pruef('nachts nicht umstellbar', t.l.stufe(), 3);
  t = lauf({ start: 8 * STD - 1 }); t.l.setzeStufe(1); pruef('07:59:59 nicht', t.l.stufe(), 3);
  t.l.vor(1); t.l.setzeStufe(1); pruef('08:00 geht', t.l.stufe(), 1);
  t = lauf({ start: 14 * STD, ort: 'bad' }); t.l.setzeStufe(1); t.l.bewegt(false); t.l.vor(15 * MIN); pruef('Stufe 1: Bad aktiv', t.an('Claudia').length, 1);
  t = lauf({ start: 14 * STD, ort: 'kueche' }); t.l.setzeStufe(1); t.l.herdEin(); t.l.geh('wohnzimmer'); t.l.vor(30 * MIN); pruef('Stufe 1: Herd aktiv', t.l.s.herdAn, false);
  t = lauf({ start: 14 * STD, ort: 'bad' }); t.l.setzeStufe(0); t.l.bewegt(false); t.l.vor(60 * MIN); pruef('Stufe 0: nichts aktiv', [t.ansagen(), t.an('Claudia')], [[], []]);
  t = lauf({ start: 14 * STD, ort: 'bad' }); t.l.bewegt(false); t.l.vor(11 * MIN); t.l.setzeStufe(0); t.l.vor(5 * MIN); pruef('laufende Notfallkette endet nicht durch Stufe 0', t.an('Claudia').length, 1);
  t = lauf({ start: 9 * STD }); t.l.setzeStufe(1); t.l.vor(3 * STD); pruef('Tablettenzeit in Stufe 1: keine Nachricht, keine Ansage', [t.an('Claudia'), t.ansagen()], [[], []]);
});
gruppe('Besuchsknopf nachts', () => {
  for (const [name, start, wirkt] of [['20:59:59 wirkt er', 21 * STD - 1, true], ['21:00 bewirkt er nichts', 21 * STD, false], ['02:00 bewirkt er nichts', 2 * STD, false], ['07:59:59 bewirkt er nichts', 8 * STD - 1, false], ['08:00 wirkt er wieder', 8 * STD, true]]) {
    const t = lauf({ start, ort: 'flur' }); t.l.besuchsknopf();
    pruef(name, [t.l.kameraStrom(), t.ansagen().length, t.an('Claudia').length, t.l.s.anfrage], wirkt ? [false, 0, 1, true] : [true, 0, 0, false]);
  }
  const t = lauf({ start: 14 * STD, ort: 'flur' }); t.l.besuchsknopf();
  pruef('Wortlaut an Claudia', t.texte('Claudia'), ['Deine Mutter hat Besuch. Die Kamera im Schrank ist schon aus. Sollen die Erinnerungen auch aus sein?']);
  t.l.besuchsknopf(); pruef('zweiter Druck: keine zweite Nachricht', t.an('Claudia').length, 1);
  t.l.vor(STD); t.l.besuchBestaetigen(); t.l.vor(5 * STD - 1); const eins = t.l.stufe(); t.l.vor(1); pruef('späte Zustimmung: Die 6 Stunden zählen ab dem Knopf', [eins, t.l.stufe(), t.l.kameraStrom()], [1, 3, true]);
  const n = lauf({ start: 9 * STD, ort: 'flur' }); n.l.besuchsknopf(); n.l.besuchAblehnen(); n.l.vor(10 * MIN - 1); n.l.besuchsknopf(); const eine = n.an('Claudia').length; n.l.vor(1); n.l.besuchsknopf();
  pruef('nach einem Nein fragt das System 10 min lang nicht noch einmal', [eine, n.an('Claudia').length], [1, 2]);
  const m = lauf({ start: 9 * STD, ort: 'flur' }); m.l.besuchsknopf(); m.l.besuchAblehnen(); m.l.setzeStufe(3); m.l.besuchsknopf(); const strom = m.l.kameraStrom(); m.l.vor(6 * STD); pruef('die Kamera geht trotzdem aus und nach 6 Stunden wieder an', [strom, m.an('Claudia').length, m.l.kameraStrom()], [false, 1, true]);
});
gruppe('Anzeige: Ort und Knöpfe', () => {
  const ort = (l) => systemstand(l).find(([was]) => was === 'Margarete')?.[1] ?? null;
  let t = lauf({ start: 14 * STD, ort: 'kueche' });
  pruef('ohne Alarm steht kein Ort da', ort(t.l), null);
  for (const o of ['wohnzimmer', 'bad', 'flur', 'bett', 'balkon', 'draussen']) { t.l.geh(o); pruef(`auch nicht nach dem Weg: ${o}`, ort(t.l), null); }
  t = lauf({ start: 14 * STD, ort: 'kueche' });
  t.l.geh('gaestezimmer'); t.l.vor(2 * MIN); t.l.rauchAn('Flur');
  pruef('bei Rauchalarm nur der zuletzt erkannte Ort, nicht der wahre', ort(t.l), 'zuletzt im Flur erkannt, vor 2 Minuten (14:00 Uhr)');
  t.l.rauchAus('Flur'); t.l.rauchEntwarnung(); pruef('nach dem Alarm wieder kein Ort', ort(t.l), null);
  t = lauf({ start: 9 * STD, ort: 'bad' });
  t.l.bewegt(false); t.l.vor(20 * MIN);
  const m = t.e.find((x) => x.an === 'Ingrid M.'), namen = () => antworten(m, t.l.s).map(([text]) => text);
  pruef('Notfall im Bad: Ort steht nicht in der Liste', ort(t.l), null);
  pruef('Knöpfe von Ingrid M.', namen(), ['Ich gehe hin', 'Ich komme nicht hinein']);
  antworten(m, t.l.s)[0][1](t.l); pruef('„Ich gehe hin“ stoppt die Kette', [t.l.s.notfall.wer, namen()], ['Ingrid M.', ['Ich komme nicht hinein']]);
});
gruppe('Direkt bedienen: Platten, Backofen, Taster', () => {
  let t = lauf({ start: 12 * STD, ort: 'kueche' });
  t.l.herdEin('Zone_2'); t.l.herdEin('ofen'); t.l.herdAus('Zone_2');
  pruef('eine Platte aus: Der Backofen läuft weiter', [t.l.s.herdAn, [...t.l.s.herdTeile]], [true, ['ofen']]);
  t.l.geh('wohnzimmer'); t.l.vor(30 * MIN);
  pruef('nur der Backofen an: Ansage und Abschaltung wie beim Kochfeld', [t.ansagen().length, t.l.s.herdAn, t.l.s.herdTeile.size, t.an('Claudia')], [1, false, 0, ['12:30']]);
  t.l.herdFreigeben(); pruef('nach der Freigabe bleibt alles aus', [t.l.s.herdStrom, t.l.s.herdAn, t.l.s.herdTeile.size], [true, false, 0]);
  t = lauf({ start: 12 * STD, ort: 'kueche' });
  t.l.herdEin('Zone_1'); t.l.herdEin('Zone_3'); t.l.herdAus('Zone_1'); t.l.herdAus('Zone_3'); t.l.geh('flur'); t.l.vor(STD);
  pruef('alle Platten aus: nichts passiert', [t.l.s.herdAn, t.ansagen()], [false, []]);
  t = lauf({ start: 12 * STD, ort: 'bad' });
  t.l.taster(); pruef('Taster ohne Nachfrage: niemand wird benachrichtigt', [t.an('Claudia'), t.ansagen()], [[], []]);
  t = lauf({ start: 12 * STD, ort: 'wohnzimmer' });
  t.l.geh('balkon'); pruef('vom Wohnzimmer auf den Balkon: Der Flur reagiert nicht', t.e.filter((x) => x.art === 'sensor').map((x) => x.sensor), ['balkon']);
  t.l.geh('kueche'); pruef('vom Balkon in die Küche: Wohnzimmer, Flur, Küche', t.e.filter((x) => x.art === 'sensor').map((x) => x.sensor), ['balkon', 'wohnzimmer', 'flur', 'kueche']);
});
gruppe('Wassermelder', () => {
  const texte = (t, art) => t.e.filter((x) => x.art === art).map((x) => (art === 'meldung' ? `${x.an}: ${x.text}` : x.text));
  let t = lauf({ start: 9 * STD, ort: 'wohnzimmer' });
  t.l.wasserAn(); t.l.wasserAn();
  pruef('eine Durchsage für Margarete', texte(t, 'ansage'), ['Achtung, im Bad läuft das Wasser über.']);
  t.l.vor(2 * MIN - 1); pruef('vor 2 min nichts an Claudia', texte(t, 'meldung'), []);
  t.l.vor(1); pruef('nach 2 min die zweite Durchsage', texte(t, 'ansage').at(-1), 'Bitte geh nicht ins Bad, da ist es rutschig.');
  pruef('zugleich eine Meldung an Claudia, keine an Ingrid', texte(t, 'meldung'), ['Claudia: Im Bad läuft seit 2 Minuten das Wasser über. Kannst du vorbeifahren und es abdrehen?']);
  t.l.wasserAus(); t.l.vor(2 * MIN - 1); t.l.wasserAn(); t.l.vor(20 * MIN);
  pruef('nur 1:59 min trocken: keine neue Durchsage, keine Nachricht', [texte(t, 'ansage').length, texte(t, 'meldung').length], [2, 1]);
  t.l.wasserAus(); t.l.vor(2 * MIN); t.l.wasserAn(); pruef('nach 2 min trocken beginnt der Ablauf neu', texte(t, 'ansage').length, 3);
  t.l.vor(MIN); t.l.wasserAus(); t.l.vor(STD); pruef('rechtzeitig trocken: Claudia bekommt nichts Neues', texte(t, 'meldung').length, 1);
  const INGRID = 'Bei Frau Brenner läuft im Bad das Wasser über. Claudia hat nicht reagiert. Können Sie es bitte abdrehen?';
  const nass = (min) => { const x = lauf({ start: 9 * STD, ort: 'wohnzimmer' }); x.l.wasserAn(); x.l.vor(min * MIN); return x; };
  const knoepfe = (x, wer) => antworten(x.e.findLast((m) => m.art === 'meldung' && m.an === wer), x.l.s);
  t = nass(17); pruef('Claudia reagiert nicht: 15 min nach ihr bekommt Ingrid eine Nachricht', [t.an('Claudia'), t.an('Ingrid M.'), t.texte('Ingrid M.')], [['09:02'], ['09:17'], [INGRID]]);
  t.l.vor(40 * MIN); pruef('danach kommt nichts mehr', [t.an('Claudia').length, t.an('Ingrid M.').length, t.ansagen().length, knoepfe(t, 'Claudia').length], [1, 1, 2, 0]);
  t = nass(2); t.l.vor(15 * MIN - 1); pruef('eine Sekunde vorher noch nicht', t.an('Ingrid M.'), []);
  t = nass(10); pruef('Knopf unter Claudias Nachricht', knoepfe(t, 'Claudia').map(([x]) => x), ['Ich kümmere mich']);
  knoepfe(t, 'Claudia')[0][1](t.l); t.l.vor(40 * MIN); pruef('Claudia kümmert sich: Ingrid bekommt nichts, der Knopf ist weg', [t.an('Ingrid M.'), knoepfe(t, 'Claudia').length], [[], 0]);
  t = nass(10); t.l.wasserAus(); t.l.vor(40 * MIN); pruef('vorher trocken: Ingrid bekommt nichts', [t.an('Ingrid M.'), knoepfe(t, 'Claudia').length], [[], 0]);
  t = nass(10); t.l.setzeStufe(0); t.l.vor(MIN); t.l.setzeStufe(3); t.l.vor(40 * MIN); pruef('Alles aus beendet das Warten', t.an('Ingrid M.'), []);
  t = nass(10); t.l.setzeStufe(1); t.l.vor(10 * MIN); pruef('Besuch ist da: Ingrid bekommt sie trotzdem', t.an('Ingrid M.'), ['09:17']);
  t = nass(10); t.l.sensorAus('wasser'); t.l.vor(10 * MIN); pruef('ein ausgefallener Melder gilt nicht als trocken', t.an('Ingrid M.'), ['09:17']);
  t = nass(10); t.l.stelleUhr(12 * STD); t.l.vor(7 * MIN); pruef('Uhr verstellt: Die Restzeit bleibt', t.an('Ingrid M.'), ['12:07']);
  t = lauf({ start: 9 * STD, ort: 'bad' }); t.l.bewegt(false); t.l.wasserAn(); t.l.vor(16 * MIN); t.l.claudiaKuemmert(); t.l.vor(STD);
  pruef('ein Knopf für Notfall und Wasser', [t.l.s.notfall.wer, t.an('Ingrid M.')], ['Claudia', []]);
  t = lauf({ start: 9 * STD, ort: 'wohnzimmer' });
  t.l.setzeStufe(0); t.l.wasserAn();
  pruef('Stufe 0: keine Durchsage, keine Meldung', [texte(t, 'ansage').length, texte(t, 'meldung').length], [0, 0]);
  t.l.vor(MIN); t.l.setzeStufe(3); t.l.vor(17 * MIN); pruef('schon nass, wenn „Alles aus“ endet: Der Ablauf beginnt von vorn', [t.ansagen().map((a) => a.slice(0, 5)), t.an('Claudia'), t.an('Ingrid M.')], [['09:01', '09:03'], ['09:03'], ['09:18']]);
  t = lauf({ start: 9 * STD, ort: 'wohnzimmer' }); t.l.wasserAn(); t.l.vor(MIN); t.l.setzeStufe(0); t.l.vor(5 * MIN); t.l.setzeStufe(3); pruef('„Alles aus“ in den ersten 2 min: danach ebenso von vorn', t.ansagen().map((a) => a.slice(0, 5)), ['09:00', '09:06']);
  t = lauf({ start: 9 * STD, ort: 'wohnzimmer' }); t.l.wasserAn(); t.l.vor(MIN); t.l.wasserAus(); t.l.vor(30); t.l.wasserAn(); t.l.vor(30); pruef('der Melder flattert: Die 2 min laufen weiter, keine doppelte Durchsage', [t.ansagen().length, t.an('Claudia')], [2, ['09:02']]);
  t = lauf({ start: 9 * STD, ort: 'wohnzimmer' });
  t.l.sensorAus('wasser'); t.l.wasserAn();
  pruef('ausgefallener Melder löst nicht aus', texte(t, 'ansage').length, 0);
});

gruppe('Wortwahl', () => {
  // Alles, was in den Abläufen gesprochen oder geschrieben wird, einmal auslösen
  const gesagt = [], geschrieben = [], sammle = (t) => t.e.forEach((x) => { if (x.art === 'ansage') gesagt.push(x.text); if (x.art === 'meldung') geschrieben.push(x.text); });
  for (const [opt, tun] of [
    [{ start: 9 * STD, ort: 'bad' }, (l) => { l.bewegt(false); l.vor(3 * STD); }], [{ start: 13 * STD, ort: 'bad' }, (l) => l.vor(STD)],
    [{ start: 12 * STD, ort: 'kueche' }, (l) => { l.herdEin(); l.geh('wohnzimmer'); l.vor(STD); }], [{ start: 9 * STD }, (l) => l.vor(3 * STD)],
    [{ start: 3 * STD, ort: 'flur' }, (l) => { l.tuerAuf(); l.vor(5 * MIN); l.geh('draussen'); l.vor(10 * MIN); l.tuerZu(); l.geh('bett'); }], [{ start: 14 * STD }, (l) => { l.rauchAn('Flur'); l.rauchAn('Schlafzimmer'); }],
    [{ start: 14 * STD }, (l) => { l.wasserAn(); l.vor(STD); }], [{ start: 14 * STD }, (l) => { l.besuchsknopf(); l.besuchBestaetigen(); }], [{ start: 7 * STD, ort: 'bett' }, (l) => l.geh('flur')], [{ start: 14 * STD }, (l) => { l.geh('balkon'); l.vor(STD); }],
    [{ start: 1.5 * STD, ort: 'bett' }, (l) => { l.geh('gaestezimmer'); l.vor(3 * STD); }],
  ]) { const t = lauf(opt); tun(t.l); sammle(t); }
  pruef('kein „Mama“, weder gesprochen noch geschrieben', [...gesagt, ...geschrieben].filter((x) => /Mama/.test(x)), []);
  pruef('keine Namen in den Durchsagen', gesagt.filter((x) => /Claudia|Margarete|Ingrid|Brenner/.test(x)), []);
  pruef('jedes Beispiel hat Titel, Text und Schritte', SZENARIEN.every((x) => x.titel && x.text && x.schritte.length));
});

gruppe('Uhr stellen', () => {
  let t = lauf({ start: 9.5 * STD, ort: 'wohnzimmer' });
  t.l.stelleUhr(22.5 * STD, 'bett');
  pruef('Tag auf Nacht: gleicher Tag, sie liegt im Bett, nichts wird nachgeholt', [uhr(t.l.s.zeit), Math.floor(t.l.s.zeit / (24 * STD)), t.l.s.ort, t.ansagen(), t.an('Claudia')], ['22:30', 0, 'bett', [], []]);
  t.l.geh('bettkante'); pruef('danach geht das Nachtlicht an', t.lichter(), alle(true));
  t.l.stelleUhr(9.5 * STD, 'wohnzimmer');
  pruef('Nacht auf Tag: nächster Tag, Licht wie vorher, Tabletten wieder offen', [Math.floor(t.l.s.zeit / (24 * STD)), t.lichter(), t.l.s.tabletten], [1, alle(false), 'offen']);
  t.l.vor(31 * MIN); pruef('um 10:00 Uhr kommt die Ansage zu den Tabletten', t.ansagen().length, 1);
  t = lauf({ start: 12 * STD, ort: 'kueche' });
  t.l.herdEin(); t.l.geh('wohnzimmer'); t.l.vor(5 * MIN); t.l.stelleUhr(22.5 * STD, 'bett'); t.l.vor(15 * MIN - 1);
  pruef('laufende Frist behält ihre Restzeit', t.ansagen(), []);
  t.l.vor(1); pruef('und löst danach aus', t.ansagen().length, 1);
});
gruppe('Einzelne Sekunden ergeben dasselbe wie große Sprünge', () => {
  const ablauf = (schritt) => {
    const t = lauf({ start: 9 * STD, ort: 'bad' });
    t.l.herdEin(); t.l.bewegt(false);
    for (let z = 0; z < 7 * STD; z += schritt) t.l.vor(schritt);
    return t.e.filter((x) => x.art !== 'aktor').map((x) => `${x.zeit} ${x.art} ${x.text ?? x.sensor}`);
  };
  pruef('gleiche Ereignisse', ablauf(1), ablauf(7 * STD));
});

gruppe('Leerlauf', () => {
  const bau = (ort, start = 13 * STD, frei = false) => {
    const t = lauf({ start, ort }), auf = new Set(), tat = new Set(), namen = new Set(Object.values(TAETIGKEITEN).flatMap((r) => r.liste.flatMap((x) => x.teil ?? x.hahn ?? [])));
    let weg = 0, hand = [];
    const orte = [ort];
    const stelle = (n, an) => (an ? auf.add(n) : auf.delete(n)), k = neuerLeerlauf({ geh() { weg = 1.5; }, da: () => weg <= 0, halt() { weg = 0; }, wechsle(o) { orte.push(o); t.l.geh(o); }, offen: (n) => (namen.has(n) ? auf.has(n) : undefined), stelle, hahnFrei: (n) => !auf.has(n), hahnAn: (n) => auf.has(n), hahn: stelle,
      tue(x, dreh) { const n = x.teil, a = (an) => (n ? stelle(n, an) : dreh(an)); hand = n || x.hahn ? [[x.nurZu ? 9e9 : 0.8, () => a(true)], [x.nurZu ? 0.8 : x.dauer - 0.8, () => a(false)]] : []; }, lass() { hand = []; } }); // hand: was ihre Hand wann anfasst
    // sek: echte Sekunden, mal: Zeitraffer
    const weiter = (sek, mal = 1) => { for (let i = 0; i < sek * 30; i++) { t.l.vor(mal / 30); weg -= 1 / 30; k.schritt(1 / 30, t.l.s.ort, darfLeerlauf(t.l.s), t.l.nachts(), darfWandern(t.l.s, { frei, nachts: t.l.nachts() })); for (const h of hand) if ((h[0] -= 1 / 30) <= 0) { h[1](); h[0] = Infinity; } if (k.phase === 'tun') tat.add(k.taetigkeit.id); } };
    return { ...t, k, auf, tat, orte, weiter };
  };
  for (const mal of [1, 60, 300]) { const t = bau('bad'); t.weiter(60 * 60 / mal, mal); pruef(`im Bad aktiv, 60 Minuten bei ${mal}×: keine Ansage`, t.ansagen(), []); }
  let t = bau('bad'); while (![...t.auf].some((n) => /armatur/.test(n))) t.weiter(1 / 30);
  t.l.bewegt(false); const seit = t.l.s.zeit; t.weiter(1 / 30);
  pruef('reglos: im nächsten Bild ist der Wasserhahn zu', [...t.auf].filter((n) => /armatur/.test(n)), []);
  t.l.vor(seit + 10 * MIN - 1 - t.l.s.zeit); pruef('9:59 min nach „Bleibt reglos“ noch still', t.ansagen(), []);
  t.l.vor(1); pruef('nach genau 10 min die Ansage', t.ansagen().length, 1);
  for (const [ort, { liste }] of Object.entries(TAETIGKEITEN)) { t = bau(ort); t.weiter(1200); pruef(`${ort}: jede Tätigkeit kommt vor, die Ablauflogik merkt nichts`, [liste.filter((x) => !t.tat.has(x.id)).map((x) => x.id), t.e.length], [[], 0]); }
  t = bau('kueche'); while (![...t.auf].some((n) => /Schublade|schublade/.test(n))) t.weiter(1 / 30);
  t.k.stoere(); t.weiter(1 / 30); const blieb = [...t.auf]; t.weiter(40); pruef('Unterbrochen: Die Schublade bleibt offen, danach schließt sie sie als Erstes', [blieb.length, blieb.filter((n) => t.auf.has(n)).length], [1, 0]);
  for (const [name, ort, tun] of [['im Bett', 'bettkante', (l) => l.geh('bett')], ['auf dem Balkon', 'wohnzimmer', (l) => l.geh('balkon')], ['Rauchalarm', 'flur', (l) => l.rauchAn('Flur')], ['Wohnungstür offen', 'flur', (l) => l.tuerAuf()], ['Medikamentenschrank offen', 'wohnzimmer', (l) => l.schrankAuf()]]) { t = bau(ort); tun(t.l); t.weiter(120); pruef(`Stille: ${name}`, t.tat.size, 0); }
  t = bau('wohnzimmer', 9 * STD, true); t.weiter(1800);
  pruef('Runde: In 30 Minuten ist sie in jedem Zimmer mindestens zweimal', RUNDE.filter((o) => t.orte.filter((x) => x === o).length < 2), []);
  pruef('Runde: nie zweimal hintereinander dasselbe Zimmer', t.orte.every((o, i) => !i || o !== t.orte[i - 1]));
  pruef('Runde: Sie tut in jedem Zimmer etwas', RUNDE.filter((o) => !TAETIGKEITEN[o].liste.some((x) => t.tat.has(x.id))), []);
  pruef('Runde: weder Ansage noch Nachricht', [t.ansagen(), t.e.filter((x) => x.art === 'meldung').length], [[], 0]);
  t = bau('kueche', 13 * STD, true); t.l.herdEin('Zone_1'); t.weiter(600); pruef('Runde: Solange der Herd an ist, bleibt sie in der Küche', t.orte, ['kueche']);
  t = bau('schlafzimmer', 23 * STD, true); t.weiter(600); pruef('Runde: nachts wandert sie nicht umher', t.orte, ['schlafzimmer']);
  t = bau('bad'); t.weiter(600); pruef('In einem Beispiel bleibt sie im Zimmer', t.orte, ['bad']);
  t = bau('bad', 2 * STD); t.weiter(1200); pruef('nachts nur Hände, Handtuch und Schritte', [...t.tat].sort(), ['haende', 'handtuch', 'schritte']);
  pruef('Toilette, Wanne, Herd, Medikamente und Wohnungstür kommen nicht vor', /WC|Wanne|Brause|Medikament|Kochfeld|Backofen|Wohnungstuer/.test(JSON.stringify(TAETIGKEITEN)), false);
});

const daten = await (await fetch('../daten/wohnung.json')).json();
gruppe('Rauchausbreitung (Demonstration)', () => {
  const brenne = (raum, zu = [], s = 600) => {
    const r = neuerRauch(daten), an = {}; let z = 0;
    zu.forEach((x) => r.zu.add(x)); r.entzuende(raum);
    for (; z < s; z++) r.schritt(1, (m, ja) => { if (ja) an[m] ??= z; });
    return { r, an };
  };
  for (const raum of ['Kueche', 'Wohnzimmer', 'Schlafzimmer', 'Gaestezimmer', 'Flur', 'Bad']) {
    const { r, an } = brenne(raum);
    pruef(`${raum}: ein Melder löst aus (${JSON.stringify(an)})`, Object.keys(an).length > 0);
    pruef(`${raum}: Werte bleiben gültig`, Object.values(r.dicke).every((x) => x >= 0 && x <= 2.2));
  }
  pruef('Küche: Melder im Flur zuerst', Object.keys(brenne('Kueche').an)[0], 'Flur');
  pruef('Wohnzimmer: der Melder dort zuerst', Object.keys(brenne('Wohnzimmer').an)[0], 'Wohnzimmer');
  const offen = brenne('Kueche').an.Flur, zu = brenne('Kueche', ['Kueche']).an.Flur ?? Infinity;
  pruef('geschlossene Tür hält den Rauch länger zurück', zu > offen * 1.5);
  const { r } = brenne('Kueche'); let aus = 0;
  r.loesche(); for (let i = 0; i < 1800; i++) r.schritt(1, (m, ja) => { if (!ja) aus++; });
  pruef('nach dem Löschen verschwindet der Rauch', [r.dicke.Kueche < 0.01, aus > 0], [true, true]);
});

gruppe('Szenen beim Hinunterscrollen', () => {
  const bild = (v) => JSON.stringify([v.sek, v.l.s.ort, v.l.s.tuerOffen, v.l.s.schrankOffen, [...v.l.s.herdTeile], ['schlafzimmer', 'flur', 'bad'].map(v.l.lichtAn), v.platz(), v.ereignisse.map((e) => e.text), v.rauch.dicke.Kueche.toFixed(6)]);
  for (const s of FILM) {
    const ende = s.zeit[1].at(-1)[1], v = neueVorstellung(s, daten), halte = [0.1, 0.35, 0.5, 0.8, 1].map((a) => a * ende);
    const vor = halte.map((t) => { v.stelle(t); return bild(v); });
    const zurueck = [...halte].reverse().map((t) => { v.stelle(t); return bild(v); }).reverse();
    pruef(`${s.id}: rückwärts dasselbe Bild wie vorwärts`, zurueck, vor);
    const w = neueVorstellung(s, daten); w.stelle(ende);
    pruef(`${s.id}: in einem Sprung dasselbe Ende`, bild(w), vor.at(-1));
    pruef(`${s.id}: die Zeit läuft beim Scrollen nie zurück`, [0, 1].every((t) => Array.from({ length: 50 }, (_, i) => sekunde(s, t, i / 50)).every((x, i, l) => !i || x >= l[i - 1])) && sekunde(s, 0, 1) === sekunde(s, 1, 0));
  }
  const am = (id, teil) => { const s = FILM.find((x) => x.id === id), v = neueVorstellung(s, daten); v.stelle(sekunde(s, teil, 1)); return v; };
  pruef('Bad: erst die Ansage, noch keine Nachricht', [am('bad', 0).ansage(), am('bad', 0).meldung()], ['Ist alles okay? Drück bitte kurz den Knopf neben dir.', null]);
  pruef('Bad: danach die Nachricht', am('bad', 1).meldung(), 'Bad: keine Bewegung und keine Antwort auf die Ansage.');
  pruef('Herd: erst an mit Ansage, dann aus mit Nachricht', [am('herd', 0).l.s.herdAn, am('herd', 0).ansage(), am('herd', 1).l.s.herdAn, am('herd', 1).meldung()], [true, 'Der Herd ist noch an. Schau bitte kurz in die Küche.', false, 'Der Herd war 30 Minuten unbeaufsichtigt an. Er ist jetzt aus.']);
  pruef('Tabletten: Ansage um zehn, genommen, keine Nachricht', [am('medikamente', 0).ansage(), am('medikamente', 1).l.s.fach, am('medikamente', 1).meldung()], ['Die Tabletten von heute liegen noch im Schrank.', 'leer', null]);
  {
    const n = FILM.findIndex((x) => x.id === 'erkennung'), a = am('medikamente', 1), b = neueVorstellung(FILM[n], daten), zustand = (v) => [v.l.s.schrankOffen, v.l.s.fach, v.platz().slice(0, 2)];
    b.stelle(0);
    pruef('Tablettenerkennung: Der Schrank bleibt nach den Tabletten offen, und Margarete steht am selben Platz', [FILM[n - 1].id, FILM[n].folgt, zustand(b)], ['medikamente', 'medikamente', zustand(a)]);
    pruef('Tabletten: Der Schrank geht in beiden Szenen zusammen nur einmal auf', [FILM[n - 1], FILM[n]].map((s) => { const v = neueVorstellung(s, daten); let auf = 0, war = s === FILM[n]; for (let t = 0; t <= s.zeit[1].at(-1)[1]; t++) { v.stelle(t); const o = v.l.s.schrankOffen; if (o && !war) auf++; war = o; } return auf; }), [1, 0]);
  }
  pruef('Nachts: keine Ansage, keine Nachricht', [am('nachtlicht', 1).ansage(), am('nachtlicht', 1).meldung()], [null, null]);
  { const s = FILM.find((x) => x.id === 'nachtlicht'), v = neueVorstellung(s, daten), an = (sek) => { v.stelle(sek); return ['schlafzimmer', 'flur', 'bad'].map((r) => v.l.lichtAn(r)); }; pruef('Nachts: Licht erst an, wenn sie auf der Bettkante sitzt, dann bis zum Bett', [an(s.ab), an(sekunde(s, 0, 0)), an(59), an(sekunde(s, 1, 1))], [[false, false, false], [true, true, true], [true, true, true], [false, false, false]]); }
  pruef('Tür: Ansage und Nachricht', [am('tuer', 0).ansage(), am('tuer', 0).meldung()], ['Die Wohnungstür ist offen. Mach sie bitte wieder zu.', 'Die Wohnungstür ist gerade aufgegangen.']);
  pruef('Rauch: Ansage, und der Herd ist aus', [am('rauch', 0).ansage(), am('rauch', 0).l.s.herdAn], ['Es brennt, der Rauchmelder im Flur ist an. Versuch, die Wohnung zu verlassen, oder bleib ruhig.', false]);
  pruef('Rauch: Claudia und Ingrid haben eine Nachricht', ['Claudia', 'Ingrid M.'].map((x) => am('rauch', 1).meldung(x)?.startsWith('Es brennt')), [true, true]);
  pruef('jede Szene hat ihr Beispiel für die freie Ansicht', FILM.every((s) => s.folgt || SZENARIEN.some((x) => x.id === s.id)) && Object.keys(SPIEL).every((id) => SZENARIEN.some((x) => x.id === id)));
  const u = Array.from({ length: 1200 }, (_, i) => (i / 1200) * LAENGE), tafeln = 2 + FILM.length * 2;
  pruef('nie zwei Texte zugleich', u.every((x) => Array.from({ length: tafeln }, (_, k) => deckkraft(k, x)).filter((d) => d > 0.02).length <= 1));
  pruef('jeder Text ist einmal ganz da', Array.from({ length: tafeln }, (_, k) => u.some((x) => deckkraft(k, x) === 1)).every(Boolean));
  pruef('während der Kamerafahrt läuft die Szene noch nicht', u.every((x) => { const s = stelleBei(x); return s.fahrt > 0.7 || s.anteil === 0; }));
});

// Der Weg jeder Szene, alle Zehntelsekunden: Margarete steht auf dem gezeigten Boden oder ist ganz weg, und sie geht nur durch Türen.
gruppe('Margaretes Weg in den Szenen', () => {
  const HALB = 0.2;
  for (const s of FILM) {
    const v = neueVorstellung(s, daten), ende = s.zeit[1].at(-1)[1], [x0, y0, x1, y1] = s.schnitt ?? [-1.3, -0.45, 9.05, 10.7];
    let wand = 0, weit = 0, vorher = null, drin = 0, n = 0;
    for (let t = 0; t <= Math.min(ende, 130); t += 0.1) {
      v.stelle(t);
      const [x, y, liegt = 0] = v.platz();
      if (daten.waende.some(([a, b, c, d]) => x > a - HALB && x < c + HALB && y > b - HALB && y < d + HALB && !daten.tueren.some(([, e, f, g, h]) => (g - e > h - f ? x > e + HALB && x < g - HALB : y > f + HALB && y < h - HALB) && x > e - 0.4 && x < g + 0.4 && y > f - 0.4 && y < h + 0.4))) wand++;
      if (vorher && vorher[2] === liegt && Math.hypot(x - vorher[0], y - vorher[1]) > 0.2) weit++;
      if (x > x0 + 0.27 && x < x1 - 0.27 && y > y0 + 0.27 && y < y1 - 0.27) drin++;
      n++; vorher = [x, y, liegt];
    }
    pruef(`${s.id}: geht nie durch eine Wand`, wand, 0);
    pruef(`${s.id}: springt nie, außer beim Hinlegen und Aufstehen`, weit, 0);
    if (s.id !== 'herd') pruef(`${s.id}: ist die ganze Zeit im gezeigten Ausschnitt`, drin, n);
  }
  const s = FILM.find((x) => x.id === 'tuer'), [, a, b, c, d] = daten.tueren.find(([n]) => n === 'Wohnungstuer'), [x0, y0, x1, y1] = s.schnitt;
  pruef('Wohnungstür: Rahmen und auf jeder Seite ein Stück Wand im Ausschnitt', x0 < a && x1 > c && b - y0 >= 0.25 && y1 - d >= 0.25);
  const v = neueVorstellung(s, daten), quer = Array.from({ length: 211 }, (_, i) => i / 10).filter((t) => { v.stelle(t); const [x] = v.platz(); return x < c + 0.3 && x > a - 0.3; });
  pruef('Wohnungstür: ganz offen, bevor sie hindurchgeht', [quer.length > 5, quer[0] >= s.tut.find(([, , , w]) => w?.teil)[1]], [true, true]);
  v.stelle(s.zeit[1].at(-1)[1]);
  pruef('Wohnungstür: am Ende ist sie draußen', [v.platz()[0] < a, v.l.s.ort], [true, 'draussen']);
  const bad = FILM.find((x) => x.id === 'bad'), w = neueVorstellung(bad, daten), erste = Array.from({ length: 4000 }, (_, i) => i / 1000).find((u) => deckkraft(1, u) > 0), st = stelleBei(erste);
  w.stelle(sekunde(bad, st.teil, st.anteil));
  pruef('Bad: Der erste Satz kommt erst nach zehn Minuten am Boden', [w.platz()[2], w.sek >= 614, w.l.s.aktiv], [1, true, false]);
});

const summe = gruppen.flatMap((g) => g.faelle), falsch = summe.filter(([ok]) => !ok);
document.querySelector('#summe').textContent = falsch.length ? `${falsch.length} von ${summe.length} Prüfungen fehlgeschlagen` : `Alle ${summe.length} Prüfungen bestanden`;
document.querySelector('#summe').className = falsch.length ? 'nein' : '';
for (const g of gruppen) {
  const ul = document.createElement('ul');
  for (const [ok, text] of g.faelle) ul.append(Object.assign(document.createElement('li'), { textContent: (ok ? 'ok: ' : 'FEHLER: ') + text, className: ok ? '' : 'nein' }));
  document.querySelector('#liste').append(Object.assign(document.createElement('h2'), { textContent: g.name }), ul);
}
window.ergebnis = { gesamt: summe.length, falsch: falsch.map((f) => f[1]) };
