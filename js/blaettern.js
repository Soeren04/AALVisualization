// Das Hinunterscrollen: Aus der Scrollposition wird eine Stelle im Film. Die Texte liegen fest im Bild und blenden ein und aus.
import { FILM, neueVorstellung, sekunde } from './sim/film.js?v=357d32128a';

// Alles in Bildschirmhöhen. Jede Szene: Kamerafahrt, erster Teil, zweiter Teil.
// vor einer Szene: So lange läuft sie schon, bevor der erste Text kommt. laenger: So viel länger bleibt der erste Text stehen.
const FAHRT = 0.9, SZENE = 2.65, ANFANG = [0.35];
FILM.forEach((s, i) => ANFANG.push(ANFANG[i] + SZENE + (s.vor ?? 0) + (s.laenger ?? 0)));
const SCHLUSS = ANFANG[FILM.length];
const halte = (x) => Math.max(0, Math.min(1, x));

// Welche Szene an Stelle u läuft. fahrt: 0 noch beim vorigen Bild, 1 angekommen. Rein gerechnet, geprüft in test/ablaeufe.js.
export function stelleBei(u) {
  if (u < ANFANG[0]) return { nr: -1, fahrt: 1, teil: 0, anteil: 0 };
  const nr = ANFANG.findLastIndex((a) => u >= a), v = u - ANFANG[nr], vor = (FILM[nr]?.vor ?? 0) + (FILM[nr]?.laenger ?? 0), w = v - vor;
  return { nr, fahrt: halte(v / FAHRT), teil: w < 1.8 ? 0 : 1, anteil: w < 1.8 ? halte((v - 0.7) / (1 + vor)) : halte((w - 1.8) / 0.75) };
}
// Deckkraft einer Tafel: k 0 ist der Auftakt, danach zwei je Szene, zuletzt der Schluss.
export function deckkraft(k, u) {
  if (k === 0) return 1 - halte((u - 0.12) / 0.25);
  const nr = Math.floor((k - 1) / 2), v = u - ANFANG[nr] - (FILM[nr]?.vor ?? 0), n = v - (FILM[nr]?.laenger ?? 0);
  if (nr === FILM.length) return halte((v - 0.7) / 0.2);
  return (k - 1) % 2 === 0 ? Math.min(halte((v - 0.7) / 0.18), 1 - halte((n - 1.72) / 0.12)) : Math.min(halte((n - 1.86) / 0.12), 1 - halte((n - 2.62) / 0.14));
}
export const LAENGE = SCHLUSS + 0.95;

// Wer schnell scrollt, sieht trotzdem das Ende: So viele Sekunden wartet das Bild höchstens, bis Margarete in einer Szene mit bis fertig ist. Es wartet nur auf dem letzten Stück, sonst schafft sie es ohnehin nicht.
const WARTET = 8, STUECK = 20;
// sekundeVon(szene): wie weit Margarete darin ist, oder null
export function neuesBlaettern({ film, tafeln, daten, ruhig, sekundeVon = () => null }) {
  let hoehe = 1, breite = 0, u = 0, alt = null, gewartet = 0, frisch = false;
  const vorstellungen = new Map();
  const zu = (nr) => { if (!vorstellungen.has(nr)) vorstellungen.set(nr, neueVorstellung(FILM[nr], daten)); return vorstellungen.get(nr); };

  // Ansagen und Nachrichten kommen aus der Ablauflogik und stehen nicht noch einmal in der Seite.
  tafeln.forEach((t, k) => {
    const szene = FILM[Math.floor((k - 1) / 2)], sagt = t.querySelector('.sagt'), schreibt = t.querySelector('.nachricht p');
    if (!sagt && !schreibt) return;
    const v = neueVorstellung(szene, daten);
    v.stelle(szene.zeit[1].at(-1)[1]);
    if (sagt) sagt.textContent = `„${v.ansage()}“`;
    if (schreibt) schreibt.textContent = v.meldung();
  });

  // Die Höhe zählt nur beim Drehen des Geräts neu, nicht wenn die Adressleiste verschwindet.
  function miss() {
    if (innerWidth === breite && Math.abs(innerHeight - hoehe) < 160) return;
    const stelle = hoehe > 1 ? scrollY / hoehe : null;
    breite = innerWidth; hoehe = innerHeight;
    film.style.height = `${Math.round(LAENGE * hoehe + innerHeight)}px`;
    if (stelle !== null) scrollTo(0, stelle * hoehe);
    alt = null;
  }
  addEventListener('resize', miss);
  miss();
  u = scrollY / hoehe;

  return {
    neu() { frisch = true; },
    get u() { return u; },
    zu, geheZu(nr) { scrollTo({ top: (ANFANG[nr] + (FILM[nr].vor ?? 0) + 1) * hoehe, behavior: ruhig.matches ? 'auto' : 'smooth' }); },
    // Ergebnis: Stelle im Film oder null, wenn sich nichts geändert hat. gesprungen: zu weit für eine Fahrt
    schritt(dt) {
      const soll = Math.min(LAENGE, Math.max(0, scrollY / hoehe)), weit = Math.abs(soll - u), gesprungen = weit > 3.2;
      u = gesprungen || ruhig.matches || weit < 0.0004 ? soll : u + (soll - u) * (1 - Math.exp(-dt * 9));
      const nr = ANFANG.findLastIndex((a) => (alt ?? u) >= a), bis = FILM[nr]?.bis, grenze = ANFANG[nr + 1] - 0.002, fehlt = bis ? bis - (sekundeVon(FILM[nr]) ?? bis) : 0;
      if (bis && alt !== null && u > grenze && !gesprungen && !ruhig.matches && fehlt > 0 && fehlt < STUECK && gewartet < WARTET) { gewartet += dt; u = grenze; } else if (u < grenze) gewartet = 0;
      if (alt === u && !frisch) return null;
      alt = u; frisch = false;
      const s = stelleBei(u), szene = FILM[s.nr] ?? null, sek = !szene ? 0 : szene.ab !== undefined && s.fahrt < 0.6 ? szene.ab : sekunde(szene, s.teil, s.anteil);
      tafeln.forEach((t, k) => {
        const d = deckkraft(k, u);
        t.style.opacity = d.toFixed(3);
        t.classList.toggle('zu', d < 0.02);
      });
      return { ...s, szene, sek, gesprungen };
    },
    // Ansage und Nachricht erscheinen, wenn die Logik sie auslöst.
    melde(nr, v) {
      const hat = (art) => v.ereignisse.some((e) => e.art === art && (art !== 'meldung' || e.an === 'Claudia'));
      for (const t of [tafeln[1 + nr * 2], tafeln[2 + nr * 2]]) {
        t.querySelector('.sagt')?.classList.toggle('da', hat('ansage'));
        t.querySelector('.nachricht')?.classList.toggle('da', hat('meldung'));
      }
    },
  };
}
