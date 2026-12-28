// Was Leiste und Handys zeigen, ohne Bildschirm und 3D. So lässt es sich in test/ablaeufe.js prüfen.
import { uhr } from './logik.js?v=a04224343d';

const LICHT = { schlafzimmer: 'Schlafzimmer', flur: 'Flur', bad: 'Bad' };

// „Claudias App“: Was nur informiert, steht hier und kommt nicht als Nachricht. Margaretes Ort steht nur während eines Rauchalarms da, und dann nur der zuletzt erkannte.
export function systemstand(l) {
  const s = l.s, lichter = Object.keys(LICHT).filter(l.lichtAn).map((r) => LICHT[r]);
  return [
    ...(s.rauchAlarm ? [['Margarete', l.standort()]] : []),
    ['Radar im Bad', !l.lebt('bad') ? 'antwortet nicht' : !s.badBelegt ? 'niemand da' : s.radarVerloren ? 'sieht sie nicht mehr, sie ist wohl noch da' : s.aktiv && s.ort === 'bad' ? 'Bewegung' : 'da, keine Bewegung'],
    ['Herd', !s.herdStrom ? `ohne Strom bis ${uhr(s.sperreBis)} Uhr` : s.herdAn ? (s.laengerBis ? `an, darf bis ${uhr(s.laengerBis)} Uhr laufen` : 'an') : 'aus'],
    ['Tabletten', s.tabletten === 'genommen' ? `genommen, das Fach ist seit ${uhr(s.genommenUm)} Uhr leer` : s.tabletten === 'unbekannt' ? 'unbekannt, die Kamera war oder ist aus' : 'noch nicht genommen'],
    ['Kamera im Schrank', !l.kameraStrom() ? 'ohne Strom' : s.schrankOffen ? 'nimmt auf' : 'nimmt nichts auf'],
    ['Nachtlicht', lichter.length ? lichter.join(', ') : 'aus'],
    ...(s.nachtAnzeige ? [['Nachts auf', `seit ${s.nachtAnzeige} Minuten nicht bemerkt`]] : []),
    ['Wohnungstür', s.tuerOffen ? 'offen' : 'zu'],
    ['Wassermelder', !l.lebt('wasser') ? 'antwortet nicht' : s.wasser ? 'Wasser auf dem Boden' : 'trocken'],
    ['Rauchmelder', s.rauch.size ? `piept: ${[...s.rauch].map((r) => (r === 'Gaestezimmer' ? 'Gästezimmer' : r)).join(', ')}` : s.rauchAlarm ? 'Alarm läuft noch' : 'ruhig'],
  ];
}

// Knöpfe unter einer Nachricht: [Text, Eingriff]
export function antworten(m, s) {
  const a = [];
  if (m.thema === 'rauch' && m.an === 'Claudia' && s.rauchAlarm) { a.push(['Entwarnung', (x) => x.rauchEntwarnung()]); if (s.rauchGemeldet && !s.rauchReagiert) a.push(['Ich kümmere mich', (x) => x.claudiaKuemmert()]); }
  if (m.thema === 'rauch' && m.an === 'Ingrid M.' && s.rauchAlarm && s.rauchGemeldet && !s.rauchReagiert) a.push(['Ich kümmere mich', (x) => x.ingridKommt()]);
  if (m.thema === 'notfall' && s.notfall) {
    if (m.an === 'Claudia' && s.notfall.stufe >= 2 && !s.notfall.wer) a.push(['Ich kümmere mich', (x) => x.claudiaKuemmert()]);
    if (m.an === 'Ingrid M.' && s.notfall.stufe === 3) { if (!s.notfall.wer) a.push(['Ich gehe hin', (x) => x.ingridKommt()]); a.push(['Ich komme nicht hinein', (x) => x.ingridKommtNichtRein()]); }
  }
  if (m.thema === 'wasser' && m.an === 'Claudia' && s.wasserGefragt !== null) a.push(['Ich kümmere mich', (x) => x.claudiaKuemmert()]);
  if (m.thema === 'balkon' && m.an === 'Claudia' && s.balkonGefragt !== null) a.push(['Ich kümmere mich', (x) => x.claudiaKuemmert()]);
  if (m.thema === 'herd' && s.sperreBis !== null) a.push(['Herd freigeben', (x) => x.herdFreigeben()]);
  if (m.thema === 'besuch' && s.anfrage) a.push(['Bestätigen', (x) => x.besuchBestaetigen()], ['Ablehnen', (x) => x.besuchAblehnen()]);
  return a;
}
