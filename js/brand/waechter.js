// Vergleicht die Bildzeit im Brand mit der kurz davor. Ist das Bild dauerhaft mehr als um die Hälfte langsamer, wird der Brand schlichter,
// unter zwölf Bildern je Sekunde übernimmt zuletzt das einfache Feuer. Gezählt werden nur Bilder, denen ein gezeichnetes voranging.
const FENSTER = 45, FAKTOR = 1.5, FLUESSIG = 1 / 57, ZU_LANGSAM = 1 / 12;                           // bei 57 Bildern je Sekunde und mehr ist nichts zu tun

// Mittel ohne die langsamsten 15 Prozent: Ein einzelner Hänger zählt nicht.
function mittel(werte) { const s = [...werte].sort((a, b) => a - b); s.length = Math.max(1, Math.ceil(s.length * 0.85)); return s.reduce((a, b) => a + b, 0) / s.length; }

// senke(): eine Stufe schlichter. Ergebnis false: Es gibt keine mehr.
export function neuerWaechter({ senke, gibAuf }) {
  let davor = [], jetzt = [], basis = 0, schlecht = 0, pause = 0, hoch = 0, summe = 0;
  const neu = (sek = 0) => { jetzt = []; summe = 0; pause = sek; };
  return {
    get basis() { return basis; }, get mittel() { return jetzt.length ? mittel(jetzt) : 0; },
    neu,
    // sek: Zeit seit dem letzten Bild
    bild(sek, brennt) {
      if (document.hidden) { neu(1); return; }
      // Nach einem verdeckten Tab ist ein Bild sehr lang. Sind es viele hintereinander, ist das Gerät wirklich so langsam.
      if (sek >= 0.25 && ++hoch < 8) { neu(0.5); return; }
      if (sek < 0.25) hoch = 0;
      if (!brennt) { basis = 0; schlecht = 0; neu(0.5); davor.push(sek); if (davor.length > 60) davor.shift(); return; }
      if (!basis) basis = davor.length >= 15 ? mittel(davor) : 1 / 40;
      if ((pause -= sek) > 0) return;
      jetzt.push(sek); summe += sek;
      if (summe < 1.5 || (jetzt.length < FENSTER && summe < 3)) return;
      const m = mittel(jetzt), grenze = Math.max(FLUESSIG, basis * FAKTOR);
      schlecht = m > grenze ? schlecht + (m > grenze * 1.6 ? 2 : 1) : 0;
      if (schlecht >= 2) { schlecht = 0; if (!senke() && m > ZU_LANGSAM) gibAuf(); neu(0.6); } else neu();
    },
  };
}
