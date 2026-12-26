// Zwischen Hydraulik und Bild: Was in den Becken springen würde, läuft hier weich. Der Strahl folgt dem Hahn, der Spiegel folgt auch
// im Zeitraffer und beim Vorspringen ohne Ruck, und beim Zurücksetzen läuft jedes Becken sichtbar ab. Gerechnet wird nichts, die
// Zeiten in hydraulik.js bleiben, wie sie sind.
//
//   const wannen = neueWannen({ stand: hydraulik.stand, bild, becken, auslaesse });
//   wannen.schritt(echt);                      // einmal je Bild, zeichnet auch. Ergebnis: Bewegt sich etwas?
//   wannen.merke(); hydraulik.zurueck(); wannen.zurueck(sofort);
import { folge, lage } from '../bewegungsart.js?v=b622c64f30';

const LEERT = 1.1;                                                            // Sekunden bis zum leeren Becken
const enge = (x) => Math.max(0, Math.min(1, x));

export function neueWannen({ stand, bild, becken, auslaesse }) {
  const zeige = { ...stand, pfuetze: null, becken: {}, auslass: {} }, wannen = {}, strahlen = {};
  for (const n in auslaesse) { strahlen[n] = { x: 0, v: 0 }; zeige.auslass[n] = { ...stand.auslass[n] }; }
  // ab: Ablaufen, neu: Umkreis neuen Wassers, band: Anteil des gezeichneten Überlaufs
  for (const n in becken) {
    const jetzt = stand.becken[n];
    zeige.becken[n] = { ...jetzt, reich: Infinity, band: 1 };
    wannen[n] = { jetzt, sicht: zeige.becken[n], spiegel: { x: jetzt.spiegel, v: 0 }, liter: { x: 0, v: 0 }, ab: null, neu: null, war: null };
  }
  const boden = (n) => becken[n].boden_z;

  function leere(n) {
    const w = wannen[n];
    bild.leere(n);
    w.ab = w.neu = null; w.sicht.reich = Infinity; w.sicht.band = 1;
    gleiche(w);
  }
  function gleiche(w) {
    w.spiegel.x = w.sicht.spiegel = w.jetzt.spiegel; w.liter.x = w.sicht.liter = w.jetzt.liter; w.spiegel.v = w.liter.v = 0;
  }
  function stelle(n, dt) {
    const w = wannen[n], { jetzt, sicht } = w, { ueberlauf, zulauf } = jetzt;
    Object.assign(sicht, { zulauf, ueberlauf, ablauf: jetzt.ablauf, stoepsel: jetzt.stoepsel });
    let regt = false;
    if (w.ab) {
      const p = (w.ab.t += dt) / LEERT, voll = 1 - lage(enge(p / 0.8));
      if (jetzt.liter > 0 && !w.neu) w.neu = { r: 0 };
      sicht.spiegel = Math.max(jetzt.spiegel, boden(n) + (w.ab.spiegel - boden(n)) * voll);
      sicht.liter = Math.max(jetzt.liter, w.ab.liter * voll, 0.001);
      sicht.ablauf = 0.5 * enge(8 * voll);
      sicht.reich = Math.min(w.ab.reich, 2.2 * (1 - lage(enge((p - 0.5) / 0.5)))); // die Restlache zieht sich zum Abfluss zurück
      sicht.band = w.ab.band * (1 - lage(enge(p / 0.8)));                    // die Bahnen am Rand werden dünner
      if (p >= 1) { if (w.neu) { w.ab = null; sicht.reich = 0; gleiche(w); } else leere(n); }
      regt = true;
    } else {
      // Springt die Uhr vor, steigt der Spiegel trotzdem, statt zu springen.
      const weit = Math.abs(jetzt.spiegel - w.spiegel.x) > 0.0004 || Math.abs(jetzt.liter - w.liter.x) > 0.05;
      if (weit) { folge(w.spiegel, jetzt.spiegel, 14, dt); folge(w.liter, jetzt.liter, 14, dt); regt = true; } else gleiche(w);
      sicht.spiegel = Math.max(boden(n), w.spiegel.x); sicht.liter = Math.max(0, w.liter.x);
      if (sicht.band < 1 && ueberlauf > 0) sicht.band = Math.min(1, sicht.band + dt / 0.6);
    }
    if (w.neu) {
      w.neu.r += dt * 1.6; sicht.reich = Math.max(w.ab ? sicht.reich : 0, w.neu.r); regt = true;
      if (w.neu.r > 2.2) { w.neu = null; if (!w.ab) sicht.reich = Infinity; }
    }
    return regt;
  }
  return {
    schritt(dt) {
      let regt = false;
      zeige.zeit = stand.zeit;
      for (const n in auslaesse) {
        const a = stand.auslass[n], s = strahlen[n], z = zeige.auslass[n];
        if (Math.abs(a.anteil - s.x) > 0.001) { folge(s, a.anteil, 18, dt); regt = true; } else { s.x = a.anteil; s.v = 0; }
        z.anteil = s.x; z.fluss = a.fluss; z.an = a.an;
      }
      for (const n in becken) if (stelle(n, dt)) regt = true;
      return bild.schritt(dt, zeige) || regt;
    },
    merke() { for (const n in wannen) { const { sicht: s } = wannen[n]; wannen[n].war = { t: 0, spiegel: s.spiegel, liter: s.liter, reich: s.reich, band: s.band }; } },
    zurueck(sofort = false) {
      for (const s of Object.values(strahlen)) if (sofort) s.x = s.v = 0;
      for (const n in wannen) {
        const w = wannen[n];
        w.neu = null;
        if (sofort) leere(n); else if (w.war?.liter > 0) w.ab = w.war; else gleiche(w);
      }
      if (sofort) bild.leere();
    },
  };
}
