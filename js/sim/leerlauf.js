// Was Margarete von selbst tut, solange sie aktiv ist und niemand sie steuert.
// Reine Zeitlogik ohne 3D. Sie liest den Zustand der Ablauflogik und ändert ihn nie: Ob das Radar Bewegung sieht, entscheidet allein logik.js.
// Gezählt wird in echten Sekunden, nicht in Simulationszeit. Koordinaten wie im Grundriss.
// platz: wo sie steht. blick: 0 zum Balkon, 90 nach rechts. hand: Ziel der Hände [x, y, z]. pose: Bewegung der Figur (#206).
// teile und hahn: [Name im Modell, von, bis] in Sekunden ab Ankunft.
const TUER = (nr) => `MOEBEL_Bad_Spiegelschrank_Tuer_${nr}`;
export const TAETIGKEITEN = {
  bad: {
    mitte: [7.5, 1.9], gaenge: [[7.45, 1.35], [7.4, 2.4], [7.7, 2.1]],
    liste: [
      { id: 'haende', platz: [7.12, 1.7], blick: 270, dauer: 10, pose: 'waschen', hand: [6.62, 1.7, 0.95], hahn: ['DETAIL_Bad_Waschtischarmatur_Hebel', 1.5, 7.5], nachts: true },
      { id: 'spiegelschrank', platz: [7.12, 1.62], blick: 270, dauer: 10, pose: 'greifen_hoch', hand: [6.5, 1.55, 1.45], teile: [[TUER(1), 1, 8.5]] },
      { id: 'hochschrank', platz: [7.35, 2.5], blick: 270, dauer: 11, pose: 'greifen_hoch', hand: [6.7, 2.55, 1.35], teile: [['MOEBEL_Bad_Hochschrank_Tuer_Oben', 1, 9.5]] },
      { id: 'handtuch', platz: [8.0, 2.75], blick: 100, dauer: 7, pose: 'greifen', hand: [8.53, 2.65, 1.1], nachts: true },
      { id: 'waschmittel', platz: [7.52, 2.05], blick: 90, dauer: 9, pose: 'greifen', hand: [8.0, 2.14, 0.76], teile: [['MOEBEL_Waschmaschine_Fach', 1.5, 7.5]] },
    ],
  },
  kueche: {
    mitte: [1.9, 2.2], gaenge: [[2.35, 2.5], [1.3, 1.8]],
    liste: [
      { id: 'haende', platz: [0.9, 2.1], blick: 270, dauer: 10, pose: 'waschen', hand: [0.33, 2.1, 1.0], hahn: ['DETAIL_Kueche_Spuelarmatur_Griff_Kalt', 1.5, 7.5], nachts: true },
      { id: 'oberschrank', platz: [1.0, 2.8], blick: 270, dauer: 10, pose: 'greifen_hoch', hand: [0.4, 2.8, 1.6], teile: [['MOEBEL_Kueche_Oberschraenke_Tuer_4', 1, 8.5]] },
      { id: 'besteck', platz: [1.3, 2.7], blick: 270, dauer: 9, pose: 'greifen', hand: [0.85, 2.7, 0.88], teile: [['MOEBEL_Kuechenzeile_Besteckschublade', 1, 7.5]] },
      { id: 'anrichte', platz: [2.3, 1.82], blick: 90, dauer: 9, pose: 'greifen', hand: [2.75, 1.82, 0.85], teile: [['MOEBEL_Kueche_Anrichte_Schublade_1', 1, 7.5]] },
      { id: 'hinaussehen', platz: [1.75, 1.55], blick: 180, dauer: 9, pose: 'stehen' },
    ],
  },
  wohnzimmer: {
    mitte: [2.5, 7.5], gaenge: [[3.2, 6.9], [1.9, 7.75]],
    liste: [
      { id: 'schublade', platz: [1.2, 7.15], blick: 270, dauer: 11, pose: 'greifen', hand: [0.75, 6.95, 0.75], teile: [['MOEBEL_Wohnzimmer_Schrankwand_Schublade_1', 1, 9.5]] },
      { id: 'schreibfach', platz: [1.2, 7.65], blick: 270, dauer: 12, pose: 'greifen', hand: [0.6, 7.65, 0.95], teile: [['MOEBEL_Wohnzimmer_Schrankwand_Klappe_schreibfach', 1, 10.5]] },
      { id: 'vitrine', platz: [1.0, 7.3], blick: 257, dauer: 9, pose: 'greifen_hoch', hand: [0.36, 7.15, 1.6], teile: [['MOEBEL_Wohnzimmer_Schrankwand_Tuer_vitrine_r', 1, 7.5]] },
      { id: 'veilchen', platz: [0.95, 8.15], blick: 5, dauer: 9, pose: 'greifen', hand: [0.98, 8.7, 1.05] },
      { id: 'sessel', platz: [3.92, 7.22], blick: 270, dauer: 28, pose: 'stehen', sitz: 'sessel' },
      { id: 'zeitung', platz: [0.94, 6.54], blick: 90, dauer: 3, pose: 'zeitung_nehmen', hand: [1.65, 6.44, 0.2], folge: { weg: [[0.94, 7.2], [2.4, 7.3], [3.5, 7.22]], sitz: 'zeitung', dort: 40, zurueck: 'zeitung_weglegen' } },
      { id: 'balkonblick', platz: [3.6, 8.1], blick: 0, dauer: 10, pose: 'stehen' },
    ],
  },
  schlafzimmer: {
    mitte: [6.15, 5.9], gaenge: [[7.0, 5.6], [6.05, 7.1]],
    liste: [
      { id: 'kleiderschrank', platz: [6.2, 6.65], blick: 265, dauer: 12, pose: 'greifen_hoch', hand: [5.6, 6.55, 1.4], teile: [['MOEBEL_Kleiderschrank_Tuer_1', 1, 10.5]] },
      { id: 'frisierkommode', platz: [7.5, 5.8], blick: 90, dauer: 9, pose: 'greifen', hand: [7.95, 5.75, 0.72], teile: [['MOEBEL_Frisierkommode_Schublade_1', 1, 7.5]] },
      { id: 'fenster', platz: [6.25, 8.3], blick: 50, dauer: 14, pose: 'greifen_hoch', hand: [6.76, 8.8, 1.5], teile: [['FENSTER_Schlafzimmer_Fluegel_links', 1.5, 12]] },
    ],
  },
  bettkante: { // bleibt am Bett, sonst passt der Bewegungsmelder nicht mehr
    mitte: [7.45, 5.95], gaenge: [[7.1, 5.8]],
    liste: [{ id: 'nachttisch', platz: [7.6, 6.1], blick: 80, dauer: 8, pose: 'greifen', hand: [7.95, 6.27, 0.52], teile: [['MOEBEL_Nachttisch_Schublade', 1, 6.5]] }],
  },
  gaestezimmer: {
    mitte: [5.3, 1.9], gaenge: [[4.9, 2.5], [5.3, 1.6]],
    liste: [
      { id: 'schreibtisch', platz: [5.45, 1.15], blick: 195, dauer: 10, pose: 'greifen', hand: [5.32, 0.75, 0.72], teile: [['MOEBEL_Gaestezimmer_Schreibtisch_Schublade_1', 1, 8.5]] },
      { id: 'regal', platz: [5.4, 1.6], blick: 90, dauer: 9, pose: 'stehen' },
      { id: 'tagesdecke', platz: [4.6, 1.7], blick: 270, dauer: 8, pose: 'vorbeugen', hand: [4.1, 1.6, 0.52] },
    ],
  },
  flur: {
    mitte: null, gaenge: [[3.8, 3.95], [6.0, 4.05]], // gerader Flur, jeder Platz ist direkt erreichbar
    liste: [
      { id: 'kommode', platz: [2.6, 3.88], blick: 0, dauer: 9, pose: 'greifen', hand: [2.6, 4.25, 0.76], teile: [['MOEBEL_Kommode_Schublade_2', 1, 7.5]] },
      { id: 'telefonregister', platz: [3.35, 3.95], blick: 5, dauer: 9, pose: 'greifen', hand: [3.41, 4.45, 0.75], teile: [['DETAIL_Telefonregister_Deckel', 1, 7.5]] },
      { id: 'standuhr', platz: [4.78, 3.95], blick: 0, dauer: 6, pose: 'stehen' },
      { id: 'einbauschrank', platz: [7.35, 3.85], blick: 95, dauer: 11, pose: 'greifen_hoch', hand: [8.0, 3.75, 1.4], teile: [['MOEBEL_Flur_Einbauschrank_Tuer_3', 1, 9.5]] },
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

// geh(punkte, tat): schickt sie los. da(): ist sie angekommen? halt(): bleibt stehen. tue(tat): die Figur fängt damit an, lass(): sie hört auf.
// nochDabei(): Eine Tätigkeit aus mehreren Schritten dauert, bis sie zu Ende ist.
// wechsle(ort): schickt sie in ein anderes Zimmer, die Ablauflogik erfährt davon.
// offen(name), stelle(name, an): bewegliche Teile. hahnFrei(name): zu, und das Wasser kann ablaufen. hahn(name, an)
export function neuerLeerlauf({ geh, da, halt, wechsle = () => {}, zeige = () => {}, tue = () => {}, lass = () => {}, nochDabei = () => false, offen, stelle, hahnFrei, hahnAn, hahn, zufall = Math.random }) {
  let phase = 'ruhe', rest = 1.5, t = 0, jetzt = null, letzte = null, ort = null, gang = true, meins = [], getan = 0, soll = 1, reihe = [];
  const pause = (nachts) => (nachts ? 8 : 4) + zufall() * 4;
  const zimmer = (o) => (o === 'bettkante' ? 'schlafzimmer' : o);
  // Jedes Zimmer kommt in einer Runde einmal dran, die Reihenfolge wechselt.
  function naechstesZimmer() {
    const hier = zimmer(ort);
    reihe = reihe.filter((o) => o !== hier);
    if (!reihe.length) { reihe = RUNDE.filter((o) => o !== hier); for (let i = reihe.length - 1; i > 0; i--) { const j = Math.floor(zufall() * (i + 1)); [reihe[i], reihe[j]] = [reihe[j], reihe[i]]; } }
    return reihe.shift();
  }
  // Schließt nur, was sie selbst geöffnet hat und was noch so steht.
  function raeumeAuf() {
    for (const [art, name] of meins) {
      if (art === 'teil' && offen(name)) stelle(name, false);
      if (art === 'hahn' && hahnAn(name)) hahn(name, false);
    }
    meins = [];
  }
  function ende(sek) {
    if (phase === 'gehen') halt();
    if (phase === 'tun') lass();
    raeumeAuf();
    phase = 'ruhe'; rest = sek; jetzt = null;
  }
  function waehle(nachts) {
    const r = TAETIGKEITEN[ort];
    // Abwechselnd eine Tätigkeit und ein paar Schritte, nie zweimal dasselbe.
    gang = !gang;
    const frei = r.liste.filter((x) => (x.id !== letzte || r.liste.length === 1) && (!nachts || x.nachts) && (x.teile ?? []).every(([n]) => offen(n) === false) && (!x.hahn || hahnFrei(x.hahn[0])));
    if (gang || !frei.length) { const g = r.gaenge[Math.floor(zufall() * r.gaenge.length)]; return { id: 'schritte', platz: g, dauer: 2, pose: 'stehen' }; }
    return frei[Math.floor(zufall() * frei.length)];
  }
  const schalte = (art, [name, von, bis], tun) => {
    const ich = meins.some((m) => m[0] === art && m[1] === name);
    if (!ich && t >= von && t < bis && !jetzt.fertig?.has(name)) { meins.push([art, name]); tun(name, true); }
    if (ich && t >= bis) {
      meins = meins.filter((m) => m[1] !== name);
      (jetzt.fertig ??= new Set()).add(name);
      if (art === 'teil' ? offen(name) : hahnAn(name)) tun(name, false);
    }
  };
  let stoerung = false;
  return {
    get phase() { return phase; }, get taetigkeit() { return jetzt; }, get hahnOffen() { return meins.some(([a]) => a === 'hahn'); },
    // Ein Klick oder ein Beispiel greift ein. Aufgeräumt wird erst im nächsten Bild: Klickt jemand auf die Tür, die sie gerade geöffnet hat, geht sie einfach zu.
    stoere() { stoerung = true; },
    // Alles steht wieder am Anfang, zum Beispiel bei einem neuen Beispiel.
    vergiss() { phase = 'ruhe'; rest = 1.5; jetzt = letzte = ort = null; meins = []; gang = true; stoerung = false; getan = 0; soll = 1; reihe = []; },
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
        phase = 'tun'; t = 0; zeige(ort); tue(jetzt);
      } else {
        t += dt;
        for (const x of jetzt.teile ?? []) schalte('teil', x, stelle);
        if (jetzt.hahn) schalte('hahn', jetzt.hahn, hahn);
        if (t >= jetzt.dauer && !nochDabei()) { if (jetzt.id !== 'schritte') getan++; ende(pause(nachts)); }
      }
    },
  };
}
