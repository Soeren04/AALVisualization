// Wie Margarete etwas öffnet und schließt: Erst liegt die Hand am Griff, dann bewegt sich das Teil, und die Hand geht mit ihm mit.
// Die Plätze sind am Modell gesucht: Der Arm reicht über den ganzen Bogen, und weder Arm noch Körper kommen dem Blatt in die Quere (test/griffe.html).
// platz, blick: wo sie steht, 0 zum Balkon, 90 nach rechts. weit: so weit öffnet sie es, 1 ist ganz. schritt: So weit tritt sie beim Öffnen zurück.

import { lage } from '../bewegungsart.js?v=01ffa0b280';
export const STAND = {
  MOEBEL_Medikamentenschrank_Tuer: { platz: [4.09, 5.86], blick: 70, pose: 'greifen_hoch_l', weit: 0.7, schritt: [3.79, 5.95], dauer: 2.4 },
  MOEBEL_Bad_Spiegelschrank_Tuer_1: { platz: [7.14, 1.7], blick: 273, pose: 'greifen_l', weit: 1 },
  MOEBEL_Bad_Hochschrank_Tuer_Oben: { platz: [7.3, 2.87], blick: 236, pose: 'greifen_l', weit: 1 },
  MOEBEL_Waschmaschine_Fach: { platz: [7.64, 2.24], blick: 106, pose: 'greifen', weit: 0.75 },
  MOEBEL_Kuechenzeile_Besteckschublade: { platz: [1.16, 2.75], blick: 269, pose: 'greifen', weit: 0.8 },
  MOEBEL_Kueche_Anrichte_Schublade_1: { platz: [2.49, 1.89], blick: 103, pose: 'greifen', weit: 0.75 },
  MOEBEL_Wohnzimmer_Schrankwand_Schublade_1: { platz: [1.12, 6.97], blick: 262, pose: 'vorbeugen', weit: 0.75 },
  MOEBEL_Wohnzimmer_Schrankwand_Klappe_schreibfach: { platz: [0.98, 7.85], blick: 249, pose: 'greifen_l', weit: 1 },
  MOEBEL_Wohnzimmer_Schrankwand_Tuer_vitrine_r: { platz: [0.87, 6.69], blick: 313, pose: 'greifen_hoch_l', weit: 0.5 },
  MOEBEL_Kleiderschrank_Tuer_1: { platz: [6.16, 6.75], blick: 240, pose: 'greifen_l', weit: 1 },
  MOEBEL_Frisierkommode_Schublade_1: { platz: [7.64, 5.93], blick: 112, pose: 'vorbeugen', weit: 0.75 },
  MOEBEL_Nachttisch_Schublade: { platz: [7.72, 6.28], blick: 92, pose: 'vorbeugen', weit: 0.6 },
  MOEBEL_Gaestezimmer_Schreibtisch_Schublade_1: { platz: [5.49, 1.05], blick: 205, pose: 'vorbeugen', weit: 0.75 },
  MOEBEL_Kommode_Schublade_2: { platz: [2.54, 3.81], blick: 5, pose: 'vorbeugen', weit: 0.75 },
  DETAIL_Telefonregister_Deckel: { platz: [3.19, 4.04], blick: 25, pose: 'vorbeugen', weit: 1 },
  MOEBEL_Flur_Einbauschrank_Tuer_3: { platz: [7.43, 3.66], blick: 90, pose: 'greifen_l', weit: 1 },
  FENSTER_Schlafzimmer_Fluegel_links: { platz: [6.47, 8.38], blick: 36, pose: 'greifen_hoch', weit: 1 },
  // Hähne: Die Hand legt den Hebel um, das Teil bewegt sich dabei selbst.
  DETAIL_Bad_Waschtischarmatur_Hebel: { platz: [7.12, 1.66], blick: 274, pose: 'greifen', weit: 1 },
  DETAIL_Kueche_Spuelarmatur_Griff_Kalt: { platz: [0.88, 2.12], blick: 254, pose: 'vorbeugen', weit: 1 },
};
const weich = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (6 * x - 15) + 10));
// Dauer in Sekunden, bis ein Teil von a nach b bewegt ist. So ruhig, wie es eine Hand führt.
export const zugdauer = (name, a, b, teil) => Math.max(0.9, (STAND[name].dauer ?? Math.max(1.5, teil.dauern.auf * 1.3)) * Math.sqrt(Math.abs(b - a) / STAND[name].weit));
export const zug = weich;
// Der Sollwert in bewegung.js zählt nicht gleichmäßig. sollFuer(x): der Wert, bei dem das Teil zum Anteil x offen steht
export function sollFuer(x) { if (x <= 0 || x >= 1) return Math.max(0, Math.min(1, x)); let a = 0, b = 1; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (lage(m) < x) a = m; else b = m; } return b; }

// nach: 0 zu, sonst so weit offen. stelle(name, a): bewegt das Teil. beiGriff: sobald sie zugefasst hat, fertig(gelungen): wenn das Teil steht und die Hand los ist
// klick: statt das Teil zu führen, zum Beispiel beim Wasserhahn
export function neuerHandgriff({ figur, griff, bewegung, stelle }, name, nach, { beiGriff = () => {}, fertig = () => {}, klick = null } = {}) {
  const s = STAND[name], t = bewegung.teile.get(name), k = figur.koerper, von = t.lauf.x, dauer = klick ? 0.6 : zugdauer(name, von, nach, t), laut = (was, kraft = 0.6) => bewegung.melde.laut?.(t, was, kraft);
  let lauf = null, phase = 'greift', wartet = 0, u = 0, gelungen = false;
  const ende = () => { phase = 'aus'; fertig(gelungen); return false; };
  return {
    name, get phase() { return phase; }, get lauf() { return lauf; }, get gelungen() { return gelungen; },
    // Ergebnis: Ist sie noch dabei?
    schritt(dt) {
      if (phase === 'aus') return false;
      if (!lauf) { lauf = figur.tue(s.pose, { hand: griff(name), beide: false }); return lauf?.griff ? true : ende(); }
      if (k.oben() !== lauf) return ende(); // etwas kam dazwischen, das Teil bleibt, wie es ist
      const g = lauf.griff;
      if (phase === 'greift' && lauf.t >= g.von + 0.02) {
        lauf.fest = true;
        if (g.fasst) { phase = 'fuehrt'; beiGriff(); if (klick) klick(); else laut(nach > von ? 'los' : 'griff'); } else if ((wartet += dt) > 1.2) { lauf.fest = false; phase = 'laesst'; } // nicht zu erreichen: Dann bleibt es zu
      } else if (phase === 'fuehrt') {
        u = Math.min(1, u + dt / dauer);
        const a = von + (nach - von) * zug(u);
        if (!klick) stelle(name, u === 1 ? nach : a);
        if (s.schritt) { const [p, q] = [s.platz, s.schritt], f = Math.min(1, a / s.weit); figur.ruecke([p[0] + (q[0] - p[0]) * weich(f), p[1] + (q[1] - p[1]) * weich(f)]); }
        if (u === 1) { phase = 'laesst'; gelungen = true; lauf.fest = false; lauf.t = Math.max(lauf.t, g.bis - 0.1); if (!klick) laut(nach ? 'anschlag' : 'zu', 0.4); }
      } else if (phase === 'laesst' && lauf.t >= g.bis + 0.35) return ende();
      return true;
    },
  };
}
