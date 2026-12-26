// Margarete antwortet auf die Rückfrage im Bad: Sie hört zu, geht zum Knopf und drückt ihn.
// Reine Zeitlogik ohne 3D wie leerlauf.js. Gezählt wird in echten Sekunden.
// platz, blick, hand und pose haben dieselbe Bedeutung wie dort. Wie die Figur die Pose ausführt, entscheidet sie selbst.
export const KNOPF = { id: 'knopf', platz: [7.5, 1.16], blick: 134, pose: 'druecken', hand: [7.855, 0.82, 0.85] };
export const HOERT = 2.5, HAELT = 0.8, LAESST = 0.7, GEDULD = 15;

// geh(platz): schickt sie los. da(): ist sie angekommen? pose(name, { blick, hand }): Ergebnis: Ist die Haltung erreicht?
// taste(an): der Knopf ist unten oder oben. druecke(): meldet den Druck der Ablauflogik. fertig(): sie steht wieder normal
export function neuerKnopfgang({ geh, da, pose, taste, druecke, fertig }) {
  let phase = null, t = 0, gehoert = 0;
  const weiter = (p) => { phase = p; t = 0; };
  function lass() { if (!phase) return; if (phase !== 'laesst') pose('stehen'); phase = null; fertig(); }
  return {
    get phase() { return phase; },
    // selbst: Wer durch die Wohnung läuft, drückt den Knopf ohne Figur.
    starte(selbst = false) { if (phase) return false; if (selbst) { weiter('haelt'); taste(true); druecke(); } else weiter('hoert'); return true; },
    vergiss() { if (phase) taste(false); phase = null; gehoert = 0; pose('stehen'); },
    // fragt: Die Durchsage läuft oder wartet auf eine Antwort. Ergebnis: Ist sie unterwegs?
    schritt(dt, fragt = false) {
      if (fragt && !gehoert) pose('zuhoeren');
      if (!fragt && gehoert && !phase) pose('stehen');
      gehoert = fragt ? gehoert + dt : 0;
      if (!phase) return false;
      t += dt;
      if (phase === 'hoert' && (!fragt || gehoert >= HOERT)) { weiter('geht'); pose('stehen'); geh(KNOPF.platz); }
      else if (phase === 'geht') { if (da()) weiter('greift'); else if (t > GEDULD) lass(); }
      else if (phase === 'greift') { if (pose(KNOPF.pose, KNOPF)) { weiter('haelt'); taste(true); druecke(); } }
      else if (phase === 'haelt' && t >= HAELT) { weiter('laesst'); taste(false); pose('stehen'); }
      else if (phase === 'laesst' && t >= LAESST) lass();
      return true;
    },
  };
}
