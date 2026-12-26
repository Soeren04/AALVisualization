// Was Margarete beim Hinunterscrollen tut, als feste Spur: Weg und Blick alle 1/60 Sekunde, dazu die Bewegungen in ihrer natürlichen Länge.
// Die Szene (film.js) zählt Sekunden der Wohnung, dort vergehen in einem Bild Minuten. Hier zählt, wie lange ein Mensch dafür braucht: ihre eigene Zeit t.
// Beides ist fest verbunden. Das Scrollen gibt vor, wie weit sie sein soll, und sie geht dorthin, statt zu springen. Zurück gilt dieselbe Spur, aber gehen kann sie nur vorwärts: Sie dreht sich um (kehrt in margarete.js).
import { neuerLaeufer, winkel, TEMPO } from './gang.js?v=212f5724b6';
import { STAND, zug } from './handgriff.js?v=212f5724b6';

const FEIN = 60, WARTET = 0.35, SCHLEIFE = 1.6; // Stützstellen je Sekunde. Pausen und Schleifen dauern in ihrer Zeit nicht länger
const vomBlick = (grad) => Math.PI - (grad * Math.PI) / 180;
const NAHTLOS = /^(bett|boden_liegen)/; // schließen genau aneinander an

// k: koerper.js, bett: { platz, blick }
export function neuerFilmplan(szene, { k, bett }) {
  const { weg, tut = [] } = szene, spur = [], anker = [], clips = [{ name: 'gang', von: 0, ueber: 0 }], halte = [0], l = neuerLaeufer();
  // Ins Bett und auf den Boden geht sie nicht, das ist eine Bewegung.
  const gleich = (a, b) => a[3] || b[3] || Math.hypot(a[1] - b[1], a[2] - b[2]) < 0.02,  jetzt = () => spur.length / FEIN;
  const schreibe = (steht) => spur.push({ x: l.x, z: l.z, r: l.r, v: steht ? 0 : l.v, w: steht ? 0 : l.w, weg: steht ? 0 : l.weg, dreh: steht ? 0 : l.dreh });
  const steh = (sek) => { for (let i = Math.round(sek * FEIN); i > 0; i--) schreibe(true); };
  const verbinde = (sek) => { const t = jetzt(), a = anker.at(-1); if (a && sek <= a[0] + 1e-6) { a[1] = t; return; } anker.push([sek, t]); };
  const lauf = () => { let n = 0; while (!l.frei && n++ < 60 * FEIN) { l.schritt(1 / FEIN, TEMPO); schreibe(false); } };
  const ruhe = () => { if (jetzt() > halte.at(-1) + 0.05) halte.push(jetzt()); };

  // Erst der Reihe nach: stehen oder gehen
  const strecken = [];
  for (let i = 1; i < weg.length; i++) {
    const geht = !gleich(weg[i - 1], weg[i]), s = strecken.at(-1);
    if (s && s.geht === geht) s.punkte.push(weg[i]); else strecken.push({ geht, punkte: [weg[i - 1], weg[i]] });
  }
  if (!strecken.length) strecken.push({ geht: false, punkte: [weg[0], [weg[0][0] + 1, ...weg[0].slice(1)]] });
  { // Anfangsblick: was sie als Erstes tut, sonst wohin sie als Erstes geht
    const g = strecken.find((s) => s.geht)?.punkte, t = tut.find(([von, , , w = {}]) => w.blick !== undefined && (!g || von < g[0][0]));
    l.stelle(weg[0][1], -weg[0][2], szene.blick !== undefined ? vomBlick(szene.blick) : t ? vomBlick(t[3].blick) : g ? Math.atan2(g[1][1] - g[0][1], g[0][2] - g[1][2]) : vomBlick(180));
  }
  if (/^bett/.test(tut[0]?.[2]) && tut[0][0] <= weg[0][0]) l.stelle(bett.platz[0], -bett.platz[1], vomBlick(bett.blick));
  schreibe(true);
  const lege = (name, dauer, w, mehr = {}) => { clips.push({ name, von: jetzt() < 0.1 ? 0 : jetzt(), bis: jetzt() + dauer, rasch: w?.rasch ?? 1, ueber: NAHTLOS.test(name) && (/^bett|^stuerzen/.test(clips.at(-1).name) || jetzt() < 0.1) ? 0 : 0.35, w, ...mehr }); steh(dauer); };
  const stehtWieder = () => { if (clips.at(-1).name !== 'gang') clips.push({ name: 'gang', von: jetzt(), ueber: 0.4 }); };
  const offen = [...tut], blickBei = (pose, w) => w.blick ?? (/^bett/.test(pose) ? bett.blick : undefined); // vor das Bett stellt sie sich mit dem Rücken
  strecken.forEach((s, nr) => {
    const [sa] = s.punkte[0], [sb] = s.punkte.at(-1), bis1 = strecken[nr + 1]?.punkte.at(-1)[0] ?? sb;
    verbinde(sa);
    if (s.geht) {
      stehtWieder();
      const ziel = offen.find(([von, , pose, w = {}]) => von >= sb - 0.5 && von < bis1 && blickBei(pose, w) !== undefined), ab = spur.length;
      l.geh(s.punkte.slice(1).map(([, x, y]) => [x, -y]), ziel ? vomBlick(blickBei(ziel[2], ziel[3] ?? {})) : null);
      lauf();
      let i = ab; // Zwischenpunkte dort, wo sie ihnen am nächsten kommt
      for (const [sek, x, y] of s.punkte.slice(1, -1)) { let best = 9; for (let j = i; j < spur.length; j++) { const d = Math.hypot(spur[j].x - x, spur[j].z + y); if (d < best - 1e-4) { best = d; i = j; } } anker.push([sek, i / FEIN]); }
      verbinde(sb); ruhe();
      return;
    }
    let sek = sa;
    while (offen.length && offen[0][0] < sb - 0.01) {
      const [von, bis, pose, w = {}] = offen.shift();
      if (/^bett/.test(pose)) l.stelle(bett.platz[0], -bett.platz[1], vomBlick(bett.blick));
      if (von > sek + 0.05) { stehtWieder(); steh(Math.min(von - sek, WARTET)); }
      if (w.blick !== undefined && Math.abs(winkel(vomBlick(w.blick) - l.r)) > 0.03) { l.geh([], vomBlick(w.blick)); lauf(); }
      ruhe(); verbinde(Math.max(von, sek));
      const kette = k.hat(`${pose}_an`);
      if (kette) lege(`${pose}_an`, k.dauer(`${pose}_an`), w);
      const stand = STAND[w.teil], ab = k.fasst(pose) + 0.04, i0 = spur.length;
      if (stand) { // Die Hand bleibt am Griff, bis das Teil steht. Tritt sie dabei zurück, wandert sie mit.
        lege(pose, k.dauer(pose) + stand.dauer, w, { halt: [ab, stand.dauer] });
        if (stand.schritt) { const [p, q] = [stand.platz, stand.schritt]; for (let i = i0; i < spur.length; i++) { const f = zug(zug(((i - i0) / FEIN - ab) / stand.dauer)); spur[i].x = p[0] + (q[0] - p[0]) * f; spur[i].z = -(p[1] + (q[1] - p[1]) * f); } l.stelle(spur.at(-1).x, spur.at(-1).z, l.r); }
      } else lege(pose, k.info[pose]?.schleife ? Math.min(SCHLEIFE, bis - von) : k.dauer(pose) / (w.rasch ?? 1), w);
      if (kette) { ruhe(); lege(`${pose}_aus`, k.dauer(`${pose}_aus`), w); }
      ruhe(); verbinde(bis); sek = bis;
    }
    if (sb > sek + 0.05) { if (!/liegen$/.test(clips.at(-1).name)) stehtWieder(); steh(Math.min(sb - sek, WARTET)); }
    ruhe();
  });
  verbinde(weg.at(-1)[0]); if (halte.length > 1) halte[halte.length - 1] = jetzt(); else halte.push(jetzt());
  k.gangspur(spur, 1 / FEIN); // Takt und Anteil der Schritte an jeder Stelle, so sieht jede Stelle vor und zurück gleich aus

  const lang = (spur.length - 1) / FEIN, angehalten = ({ halt }, t) => (!halt || t < halt[0] ? t : Math.max(halt[0], t - halt[1]));
  const lies = (von, nach, x) => { const i = anker.findIndex((a) => a[von] > x); if (i < 0) return anker.at(-1)[nach]; if (!i) return anker[0][nach]; const a = anker[i - 1], b = anker[i]; return a[nach] + ((b[nach] - a[nach]) * (x - a[von])) / (b[von] - a[von] || 1); };
  // Abschnitte der Spur: steht, geht oder dreht sich auf der Stelle. bis: letzte Stützstelle
  const laeufe = [];
  spur.forEach((s, i) => { const kurz = !(s.weg > 0) && !s.w && (spur[i - 1]?.w || spur[i - 1]?.weg) && (spur[i + 2]?.w || spur[i + 2]?.weg), art = kurz ? laeufe.at(-1).art : s.weg > 0 ? 'geht' : s.w ? 'dreht' : 'steht', a = laeufe.at(-1); if (a?.art === art) a.bis = i; else laeufe.push({ art, von: i, bis: i }); });
  return {
    FEIN, laeufe, lauf(t) { const i = Math.max(0, Math.min(spur.length - 1, Math.round(t * FEIN))); return laeufe.findIndex((a) => a.bis >= i); },
    szene, spur, clips, halte, anker, lang,
    zeit: (sek) => Math.min(lang, lies(0, 1, sek)), sekunde: (t) => lies(1, 0, t),
    // Mitten im Schritt bleibt sie nicht stehen. Sie geht bis zur nächsten Ruhestelle, oder sie ist noch gar nicht losgegangen.
    ruhestelle(t) { const i = halte.findIndex((h) => h > t + 1e-6); if (i < 0) return lang; const a = halte[i - 1] ?? 0, b = halte[i]; return Math.min(lang, t - a > Math.min(0.2 * (b - a), 0.5) ? b : a); },
    bei(t) { // wo sie dann ist
      const f = Math.max(0, Math.min(spur.length - 1, t * FEIN)), i = Math.floor(f), a = spur[i], b = spur[Math.min(spur.length - 1, i + 1)], g = f - i, m = (n) => a[n] + (b[n] - a[n]) * g;
      return { x: m('x'), z: m('z'), r: a.r + winkel(b.r - a.r) * g, v: m('v'), w: m('w'), gang: [a.gang, b.gang, g] };
    },
    // Die Bewegungen zur Zeit t, unten zuerst, mit Gewicht. Zwischen zweien wird weich überblendet.
    haltung(t) {
      const aus = []; let rest = 1;
      for (let i = clips.findLastIndex((c) => c.von <= t + 1e-9); i >= 0 && rest > 1e-3; i--) {
        const c = clips[i], u = c.ueber ? Math.min(1, (t - c.von) / c.ueber) : 1, g = rest * u * u * (3 - 2 * u);
        if (g > 1e-4) aus.unshift({ clip: c, name: c.name, t: angehalten(c, Math.max(0, Math.min((c.bis ?? 0) - c.von, t - c.von)) * (c.rasch ?? 1)), g });
        rest -= g;
      }
      return aus;
    },
  };
}
