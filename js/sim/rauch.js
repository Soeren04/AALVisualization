// Vereinfachte Rauchausbreitung zur Anschauung, keine Brandberechnung.
// Je Raum gibt es eine Schicht unter der Decke. Erst wenn sie bis unter den Türsturz reicht, zieht Rauch in den Nachbarraum.

export const MELDERRAEUME = ['Flur', 'Schlafzimmer', 'Gaestezimmer', 'Wohnzimmer']; // Küche und Bad bekommen keinen, dort löst er durch Dunst falsch aus
const AUSLOESEN = 0.07, KLAR = 0.02; // Schichtdicke in Metern

export function neuerRauch(daten) {
  const flaeche = {}, sturz = daten.raumhoehe - daten.tuerhoehe;
  for (const [r, [x0, y0, x1, y1]] of Object.entries(daten.raeume)) flaeche[r] = (x1 - x0) * (y1 - y0);
  const tueren = Object.keys(flaeche).filter((r) => r !== 'Flur');
  const m = {
    ort: null, orte: new Set(), dauer: 0, glut: 0, geloescht: false,
    dicke: Object.fromEntries(Object.keys(flaeche).map((r) => [r, 0])),
    fluss: Object.fromEntries(tueren.map((r) => [r, 0])), // > 0: vom Zimmer in den Flur
    zu: new Set(),
    // Brennt es schon, kommt der Raum dazu.
    entzuende(raum) { if (!m.ort || m.geloescht) { m.orte.clear(); m.dauer = 0; } m.orte.add(raum); m.ort = raum; m.geloescht = false; },
    loesche() { m.geloescht = true; },
    // Meldet über rueckruf(raum, an), wenn ein Rauchmelder umschaltet.
    schritt(dt, rueckruf = () => {}) {
      for (let rest = dt; rest > 1e-9; rest -= 0.5) teil(Math.min(0.5, rest), rueckruf);
    },
  };
  const an = new Set();
  function teil(dt, rueckruf) {
    if (m.ort && !m.geloescht) {
      m.dauer += dt;
      m.glut = Math.min(1, m.dauer / 100);
      for (const r of m.orte) m.dicke[r] += (dt * 0.16 * Math.min(1, m.dauer / 60)) / flaeche[r];
    } else {
      m.glut = Math.max(0, m.glut - dt / 12);
      for (const r in m.dicke) m.dicke[r] *= Math.exp(-dt / 100);
    }
    for (const r of tueren) {
      const a = m.dicke[r], b = m.dicke.Flur;
      const hoch = Math.max(a, b), tief = Math.min(a, b);
      let q = m.zu.has(r) ? 0.004 * (hoch - tief) : 0.9 * Math.max(0, hoch - Math.max(tief, sturz));
      q = Math.min(q, (hoch - tief) * 1.5) * Math.sign(a - b); // m³/s
      m.dicke[r] -= (q * dt) / flaeche[r];
      m.dicke.Flur += (q * dt) / flaeche.Flur;
      m.fluss[r] = q;
    }
    for (const r in m.dicke) m.dicke[r] = Math.min(2.2, Math.max(0, m.dicke[r]));
    for (const r of MELDERRAEUME) {
      if (!an.has(r) && m.dicke[r] >= AUSLOESEN) { an.add(r); rueckruf(r, true); }
      else if (an.has(r) && m.dicke[r] < KLAR) { an.delete(r); rueckruf(r, false); }
    }
  }
  return m;
}
