// Was Margarete von selbst tut, solange sie aktiv ist und niemand sie steuert.
// Reine Zeitlogik ohne 3D. Sie liest den Zustand der Ablauflogik und ändert ihn nie: Ob das Radar Bewegung sieht, entscheidet allein logik.js.
// Gezählt wird in echten Sekunden, nicht in Simulationszeit. Koordinaten wie im Grundriss.
// platz: wo sie steht. blick: 0 zum Balkon, 90 nach rechts. hand: Ziel der Hände [x, y, z]. pose: Bewegung der Figur (#206).
// teil: Schranktür oder Schublade, die sie öffnet und wieder schließt, hahn: Wasserhahn. Wo sie dafür steht, sagt handgriff.js. Beides bewegt sich erst, wenn ihre Hand am Griff ist.
import { STAND } from './handgriff.js?v=c91235aba9';
const oeffne = (id, teil, dauer) => ({ id, teil, dauer, platz: STAND[teil].platz, blick: STAND[teil].blick, pose: STAND[teil].pose });
export const TAETIGKEITEN = {
  bad: {
    mitte: [7.5, 1.9], gaenge: [[7.45, 1.35], [7.4, 2.4], [7.7, 2.1]],
    liste: [
      { id: 'haende', platz: [7.12, 1.66], blick: 270, dauer: 10, pose: 'waschen', hand: [6.62, 1.7, 0.95], hahn: 'DETAIL_Bad_Waschtischarmatur_Hebel', nachts: true },
      oeffne('spiegelschrank', 'MOEBEL_Bad_Spiegelschrank_Tuer_1', 2.5),
      oeffne('hochschrank', 'MOEBEL_Bad_Hochschrank_Tuer_Oben', 3),
      { id: 'handtuch', platz: [8.0, 2.75], blick: 100, dauer: 7, pose: 'greifen', hand: [8.53, 2.65, 1.1], nachts: true },
      oeffne('waschmittel', 'MOEBEL_Waschmaschine_Fach', 2),
    ],
  },
  kueche: {
    mitte: [1.9, 2.2], gaenge: [[2.35, 2.5], [1.3, 1.8]],
    liste: [
      { id: 'haende', platz: [0.88, 2.12], blick: 270, dauer: 10, pose: 'waschen', hand: [0.4, 2.1, 1.0], hahn: 'DETAIL_Kueche_Spuelarmatur_Griff_Kalt', nachts: true },
      oeffne('besteck', 'MOEBEL_Kuechenzeile_Besteckschublade', 2),
      oeffne('anrichte', 'MOEBEL_Kueche_Anrichte_Schublade_1', 2),
      { id: 'hinaussehen', platz: [1.75, 1.55], blick: 180, dauer: 9, pose: 'stehen' },
    ],
  },
  wohnzimmer: {
    mitte: [2.5, 7.5], gaenge: [[3.2, 6.9], [1.9, 7.75]],
    liste: [
      oeffne('schublade', 'MOEBEL_Wohnzimmer_Schrankwand_Schublade_1', 2.5),
      oeffne('schreibfach', 'MOEBEL_Wohnzimmer_Schrankwand_Klappe_schreibfach', 4),
      oeffne('vitrine', 'MOEBEL_Wohnzimmer_Schrankwand_Tuer_vitrine_r', 3),
      { id: 'veilchen', platz: [0.95, 8.15], blick: 5, dauer: 9, pose: 'greifen', hand: [0.98, 8.7, 1.05] },
      { id: 'sessel', platz: [3.92, 7.22], blick: 270, dauer: 28, pose: 'stehen', sitz: 'sessel' },
      { id: 'zeitung', platz: [0.94, 6.54], blick: 90, dauer: 3, pose: 'zeitung_nehmen', hand: [1.65, 6.44, 0.2], folge: { weg: [[0.94, 7.2], [2.4, 7.3], [3.5, 7.22]], sitz: 'zeitung', dort: 40, zurueck: 'zeitung_weglegen' } },
      { id: 'balkonblick', platz: [3.6, 8.1], blick: 0, dauer: 10, pose: 'stehen' },
    ],
  },
  schlafzimmer: {
    mitte: [6.15, 5.9], gaenge: [[7.0, 5.6], [6.05, 7.1]],
    liste: [
      oeffne('kleiderschrank', 'MOEBEL_Kleiderschrank_Tuer_1', 4),
      oeffne('frisierkommode', 'MOEBEL_Frisierkommode_Schublade_1', 2),
      oeffne('fenster', 'FENSTER_Schlafzimmer_Fluegel_links', 6),
    ],
  },
  bettkante: { // bleibt am Bett, sonst passt der Bewegungsmelder nicht mehr
    mitte: [7.45, 5.95], gaenge: [[7.1, 5.8]],
    liste: [oeffne('nachttisch', 'MOEBEL_Nachttisch_Schublade', 2)],
  },
  gaestezimmer: {
    mitte: [5.3, 1.9], gaenge: [[4.9, 2.5], [5.3, 1.6]],
    liste: [
      oeffne('schreibtisch', 'MOEBEL_Gaestezimmer_Schreibtisch_Schublade_1', 2.5),
      { id: 'regal', platz: [5.4, 1.6], blick: 90, dauer: 9, pose: 'stehen' },
      { id: 'tagesdecke', platz: [4.6, 1.7], blick: 270, dauer: 8, pose: 'vorbeugen', hand: [4.1, 1.6, 0.52] },
    ],
  },
  flur: {
    mitte: null, gaenge: [[3.8, 3.95], [6.0, 4.05]], // gerader Flur, jeder Platz ist direkt erreichbar
    liste: [
      oeffne('kommode', 'MOEBEL_Kommode_Schublade_2', 2),
      oeffne('telefonregister', 'DETAIL_Telefonregister_Deckel', 3.5),
      { id: 'standuhr', platz: [4.78, 3.95], blick: 0, dauer: 6, pose: 'stehen' },
      oeffne('einbauschrank', 'MOEBEL_Flur_Einbauschrank_Tuer_3', 3.5),
    ],
  },
};
export const GEHTEMPO = 0.9; // Meter je Sekunde
// Tagsüber geht sie von selbst reihum durch alle Zimmer. Bad und Schlafzimmer gehören dazu, Balkon, Bett und Wohnungstür nicht.
export const RUNDE = ['wohnzimmer', 'kueche', 'gaestezimmer', 'bad', 'flur', 'schlafzimmer'];
// Darf sie das Zimmer wechseln? Läuft der Herd oder ein Wasserhahn, bleibt sie, sonst löste sie von allein einen Alarm aus.
export const darfWandern = (s, lage = {}) => !!lage.frei && !lage.nachts && !lage.hahnAuf && !s.herdAn;

// Darf sie gerade von selbst etwas tun? s: Zustand aus logik.js. lage: was nur die Ansicht weiß
export const darfLeerlauf = (s, lage = {}) => !!TAETIGKEITEN[s.ort] && s.aktiv && !s.radarVerloren
  && !s.notfall && !s.rauchAlarm && !s.rauch.size && !s.schrankOffen && !s.tuerOffen && !s.tuerAlarm
  && !lage.pause && !lage.gesteuert && !lage.handlung && !lage.brennt && !lage.nass;

// geh(punkte, tat): schickt sie los. da(): ist sie angekommen? halt(): bleibt stehen. lass(): sie hört auf.
// tue(tat, dreh): Die Figur fängt damit an. dreh(an) ruft sie, wenn ihre Hand den Wasserhahn auf- oder zudreht. tat.nurZu: Das Teil steht noch offen, sie schließt es nur.
// nochDabei(): Eine Tätigkeit aus mehreren Schritten dauert, bis sie zu Ende ist.
// wechsle(ort): schickt sie in ein anderes Zimmer, die Ablauflogik erfährt davon.
// offen(name): Steht das Teil offen? hahnFrei(name): zu, und das Wasser kann ablaufen. hahn(name, an)
export function neuerLeerlauf({ geh, da, halt, wechsle = () => {}, zeige = () => {}, tue = () => {}, lass = () => {}, nochDabei = () => false, offen, hahnFrei, hahnAn, hahn, zufall = Math.random }) {
  let phase = 'ruhe', rest = 1.5, t = 0, jetzt = null, letzte = null, ort = null, gang = true, meins = [], liegen = new Set(), wunsch = null, getan = 0, soll = 1, reihe = [];
  const pause = (nachts) => (nachts ? 8 : 4) + zufall() * 4;
  const zimmer = (o) => (o === 'bettkante' ? 'schlafzimmer' : o);
  // Jedes Zimmer kommt in einer Runde einmal dran, die Reihenfolge wechselt.
  function naechstesZimmer() {
    const hier = zimmer(ort);
    reihe = reihe.filter((o) => o !== hier);
    if (!reihe.length) { reihe = RUNDE.filter((o) => o !== hier); for (let i = reihe.length - 1; i > 0; i--) { const j = Math.floor(zufall() * (i + 1)); [reihe[i], reihe[j]] = [reihe[j], reihe[i]]; } }
    return reihe.shift();
  }
  // Wasser läuft nie allein weiter. Eine Schranktür bleibt offen, wenn etwas dazwischenkommt, und sie schließt sie, sobald sie wieder Zeit hat.
  function raeumeAuf() {
    for (const name of meins) if (hahnAn(name)) hahn(name, false);
    meins = [];
  }
  function ende(sek) {
    if (phase === 'gehen') halt();
    if (phase === 'tun') { if (jetzt.teil) liegen.add(jetzt.teil); lass(); }
    raeumeAuf();
    phase = 'ruhe'; rest = sek; jetzt = null;
  }
  function waehle(nachts) {
    const r = TAETIGKEITEN[ort];
    const will = wunsch && r.liste.find((x) => x.id === wunsch);
    if (will) { wunsch = null; return will; }
    // Abwechselnd eine Tätigkeit und ein paar Schritte, nie zweimal dasselbe.
    const noch = r.liste.find((x) => x.teil && liegen.has(x.teil));
    if (noch) { liegen.delete(noch.teil); if (offen(noch.teil)) return { ...noch, nurZu: true }; }
    gang = !gang;
    const frei = r.liste.filter((x) => (x.id !== letzte || r.liste.length === 1) && (!nachts || x.nachts) && (!x.teil || offen(x.teil) === false) && (!x.hahn || hahnFrei(x.hahn)));
    if (gang || !frei.length) { const g = r.gaenge[Math.floor(zufall() * r.gaenge.length)]; return { id: 'schritte', platz: g, dauer: 2, pose: 'stehen' }; }
    return frei[Math.floor(zufall() * frei.length)];
  }
  const dreh = (an) => {
    const name = jetzt?.hahn;
    if (!name || phase !== 'tun') return;
    if (an && !hahnAn(name)) { meins.push(name); hahn(name, true); }
    if (!an) raeumeAuf();
  };
  let stoerung = false;
  return {
    get phase() { return phase; }, get taetigkeit() { return jetzt; }, get hahnOffen() { return meins.length > 0; },
    // Ein Klick oder ein Beispiel greift ein. Aufgeräumt wird erst im nächsten Bild.
    stoere() { stoerung = true; },
    // Diese Tätigkeit kommt als Nächstes, wenn sie im passenden Zimmer ist. Für die Prüfungen
    wuensche(id) { wunsch = id; if (phase === 'ruhe') rest = 0; },
    // Alles steht wieder am Anfang, zum Beispiel bei einem neuen Beispiel.
    vergiss() { phase = 'ruhe'; rest = 1.5; jetzt = letzte = ort = null; meins = []; liegen.clear(); gang = true; stoerung = false; getan = 0; soll = 1; reihe = []; },
    schritt(dt, neuerOrt, darf, nachts = false, wandert = false) {
      if (stoerung) { stoerung = false; getan = 0; ende(8); }
      if (!darf || neuerOrt !== ort) {
        if (phase !== 'ruhe' || meins.length) ende(3); else rest = Math.max(rest, 1.5);
        if (neuerOrt !== ort) { getan = 0; soll = zufall() < 0.5 ? 1 : 2; gang = true; }
        ort = neuerOrt;
        return;
      }
      if (phase === 'ruhe') {
        if ((rest -= dt) > 0) return;
        if (wandert && getan >= soll) { getan = 0; wechsle(naechstesZimmer()); return; }
        const w = waehle(nachts), { mitte } = TAETIGKEITEN[ort];
        jetzt = { ...w, fertig: null }; letzte = w.id === 'schritte' ? letzte : w.id;
        phase = 'gehen';
        geh(mitte ? [mitte, w.platz] : [w.platz], jetzt);
      } else if (phase === 'gehen') {
        if (!da()) return;
        phase = 'tun'; t = 0; zeige(ort); tue(jetzt, dreh);
      } else {
        t += dt;
        if (t >= jetzt.dauer && !nochDabei()) { if (jetzt.id !== 'schritte') getan++; ende(pause(nachts)); }
      }
    },
  };
}
