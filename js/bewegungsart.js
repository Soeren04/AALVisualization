// Wie sich etwas bewegt: Tür, Schublade, Klappe, Hahn, Schalter. Nur Rechnung, kein 3D, für sich prüfbar (test/bewegung.html).
// Jede Art hat einen Verlauf der Geschwindigkeit. Daraus folgt der Ort, am Ende genau 1. Eingriffe mittendrin bremsen weich.

// schritte: [Sekunden, Geschwindigkeit danach], Anfang und Ende in Ruhe. los: Teil vor dem Lösen (Klinke, Magnet, Dichtung).
// prall: Am Anschlag federt es um diesen Anteil zurück und legt sich wieder an, nie darüber hinaus.
export function neuerVerlauf(schritte, los = [], prall = 0, hin = 0.08, her = 0.18) {
  const t = [0], v = [0], x = [0];
  const an = (dt, tempo) => { x.push(x.at(-1) + (dt * (v.at(-1) + tempo)) / 2); t.push(t.at(-1) + dt); v.push(tempo); };
  for (const [dt, tempo] of [...los, ...schritte]) an(dt, tempo);
  const ganz = x.at(-1), geloest = los.reduce((a, [dt]) => a + dt, 0), schlag = t.at(-1);
  for (let i = 0; i < x.length; i++) { x[i] /= ganz; v[i] /= ganz; }
  if (prall) { an(hin / 2, (-2 * prall) / hin); an(hin / 2, 0); an(her / 2, (2 * prall) / her); an(her / 2, 0); }
  x[x.length - 1] = 1;
  return { t, v, x, dauer: t.at(-1), los: geloest, schlag };
}
const art = ({ los = [], auf, zu = auf, prall = 0, hin, her, ...mehr }) => ({
  auf: neuerVerlauf(auf, los, prall, hin, her), weiter: neuerVerlauf(auf, [], prall, hin, her), zu: neuerVerlauf(zu), ...mehr,
});

export const ARTEN = {
  // Klinke herunter, dann kommt das Blatt langsam in Schwung und läuft aus. Zu: bremsen, dann satt ins Schloss
  zimmertuer: art({ los: [[0.15, 0]], auf: [[0.1, 0.1], [0.28, 1], [0.3, 0.92], [0.45, 0.16], [0.2, 0]], zu: [[0.35, 1], [0.35, 0.85], [0.22, 0.3], [0.08, 0.36], [0.06, 0]], klinke: 'feder' }),
  // Griff eine Vierteldrehung, er bleibt quer, bis der Flügel wieder zu ist
  fenster: art({ los: [[0.3, 0]], auf: [[0.12, 0.08], [0.3, 1], [0.3, 0.9], [0.45, 0.16], [0.2, 0]], zu: [[0.35, 1], [0.35, 0.8], [0.25, 0.22], [0.1, 0.26], [0.07, 0]], klinke: 'dreh' }),
  // Der Magnet hält kurz fest und zieht am Ende heran
  schranktuer: art({ los: [[0.05, 0.1], [0.07, 0.04]], auf: [[0.16, 1], [0.25, 0.95], [0.35, 0.3], [0.1, 0]], zu: [[0.25, 1], [0.3, 0.75], [0.14, 0.22], [0.05, 0.5], [0.05, 0]], prall: 0.012, hin: 0.09, her: 0.2 }),
  // Die Dichtung saugt, dann löst sie sich. Schwer und voll, deshalb träge
  kuehlschrank: art({ los: [[0.12, 0.04], [0.14, 0.05]], auf: [[0.16, 0.9], [0.25, 1], [0.5, 0.2], [0.2, 0]], zu: [[0.35, 1], [0.4, 0.6], [0.2, 0.16], [0.1, 0.3], [0.07, 0]], prall: 0.004 }),
  // Bullauge mit Schnappverschluss
  bullauge: art({ los: [[0.12, 0.02]], auf: [[0.18, 1], [0.25, 0.9], [0.4, 0.25], [0.12, 0]], zu: [[0.3, 1], [0.35, 0.7], [0.15, 0.22], [0.06, 0.4], [0.04, 0]], prall: 0.008 }),
  schublade: art({ los: [[0.07, 0.12]], auf: [[0.2, 1], [0.25, 0.9], [0.25, 0.35], [0.07, 0]], zu: [[0.18, 1], [0.3, 0.8], [0.2, 0.25], [0.05, 0]], prall: 0.01, hin: 0.07, her: 0.15 }),
  // Klappt nach unten auf: Die Hand hält gegen das Gewicht
  klappe: art({ los: [[0.07, 0.06], [0.06, 0.03]], auf: [[0.3, 0.8], [0.2, 1], [0.35, 0.25], [0.2, 0]], zu: [[0.3, 0.9], [0.3, 0.9], [0.2, 0.25], [0.06, 0.36], [0.05, 0]], prall: 0.004 }),
  // Klappt nach oben auf, lehnt sich an und wird mit der Hand abgelegt
  deckel: art({ auf: [[0.3, 0.9], [0.25, 1], [0.25, 0.3], [0.15, 0]], zu: [[0.3, 0.9], [0.25, 0.7], [0.22, 0.2], [0.05, 0]], prall: 0.006 }),
  // Fach am Dosierer: schnappt auf und klickt zu
  fach: art({ los: [[0.08, 0.04]], auf: [[0.07, 1], [0.12, 0.85], [0.09, 0]], zu: [[0.12, 1], [0.12, 0.5], [0.05, 0.6], [0.04, 0]], prall: 0.025, hin: 0.08, her: 0.14 }),
  hahn: art({ auf: [[0.15, 1], [0.2, 0.9], [0.2, 0]], zu: [[0.15, 1], [0.2, 0.8], [0.2, 0.15], [0.06, 0]] }),
  // Kippt über den Druckpunkt
  wippe: art({ auf: [[0.05, 0.25], [0.03, 1], [0.03, 0]] }),
  taste: art({ auf: [[0.05, 1], [0.05, 0]], zu: [[0.05, 1], [0.11, 0]] }),
  // Ziehen und loslassen: Am Ende hängt sie immer wieder oben
  kette: art({ auf: [[0.1, 1], [0.12, 0.8], [0.13, 0]], federt: true }),
  regler: art({ auf: [[0.12, 1], [0.2, 0.9], [0.16, 0]] }),
  // Rastet in Stufen ein
  waehler: art({ auf: [[0.05, 1], [0.08, 0.1], [0.05, 1], [0.08, 0.1], [0.05, 1], [0.08, 0.1], [0.05, 1], [0.08, 0]] }),
  heben: art({ los: [[0.07, 0.1]], auf: [[0.18, 1], [0.2, 0.6], [0.2, 0]], zu: [[0.18, 1], [0.2, 0.5], [0.14, 0.18], [0.04, 0]] }),
  schieber: art({ auf: [[0.1, 1], [0.18, 0]] }),
  // Von Hand geschwenkt, ohne Anschlag
  schwenk: art({ auf: [[0.2, 1], [0.2, 0.8], [0.35, 0]] }),
  // Einmal angestoßen, läuft von selbst aus
  rolle: art({ auf: [[0.12, 1], [0.9, 0]] }),
  // Zwei Züge mit der Hand
  vorhang: art({ auf: [[0.25, 1], [0.35, 0.55], [0.3, 0.95], [0.3, 0.6], [0.4, 0]] }),
  // Gurt: gleichmäßig, unten setzt er auf
  rollladen: art({ auf: [[0.25, 1], [1.7, 1], [0.25, 0.4], [0.2, 0]], zu: [[0.25, 1], [1.6, 1], [0.25, 0.35], [0.1, 0]] }),
  hand: art({ auf: [[0.2, 1], [0.3, 0]] }),
};

// m: { name, tuer, dreht, winkel in Grad, weg in Metern, hoch: fährt der Zug senkrecht, hub: um wie viel die Mitte beim Öffnen steigt, achse, wasser, schaltet, groesse: Kanten in Metern }
export function artVon({ name, tuer, dreht, winkel = 0, weg = 0, hoch, hub = 0, achse, wasser, schaltet, groesse }) {
  if (/^FENSTER_/.test(name) || tuer === 'Balkon') return 'fenster';
  if (tuer) return 'zimmertuer';
  if (/Kette/i.test(name)) return 'kette';
  const gross = Math.max(...groesse);
  if (!dreht) {
    if (wasser === 'spuelung' || /taste$/i.test(name) || (weg < 0.006 && !hoch)) return 'taste';
    if (hoch) return 'heben';
    return weg < 0.05 ? 'schieber' : 'schublade';
  }
  if (/Kuehlschrank_Tuer|Gefrier|Eisfach/.test(name)) return 'kuehlschrank';
  if (/Waschmaschine_Tuer/.test(name)) return 'bullauge';
  if (/Dosierer.*Klappe/.test(name)) return 'fach';
  if (wasser === 'griff') return 'hahn';
  if (!/Hebel/.test(name) && (winkel < 20 || (schaltet && winkel < 45))) return 'wippe';
  if (/Waehler/.test(name)) return 'waehler';
  if (/Rolle$/.test(name)) return 'rolle';
  if (gross < 0.06) return 'regler';
  if (/Fluegel|Auslauf|Kranz|Klinge|Hebel/.test(name)) return 'schwenk';
  if (achse === 'z') return 'schranktuer';
  return hub < 0 ? 'klappe' : 'deckel';
}

// Dauer in Sekunden für den ganzen Weg: Großes und Schweres ist langsamer. Zu geht es etwas schneller.
const eng = (x, von, bis) => Math.max(von, Math.min(bis, x));
export function dauerVon(art, { name = '', winkel = 0, weg = 0, groesse = [0, 0, 0] } = {}) {
  const [a, b, c] = [...groesse].sort((x, y) => y - x), bogen = Math.sqrt(winkel / 100), { auf, zu } = ARTEN[art];
  const lang = {
    zimmertuer: () => 1.45 * eng(bogen, 0.95, 1.25) * (/Wohnungstuer/.test(name) ? 1.12 : 1),
    fenster: () => 1.7 * eng(bogen, 0.9, 1.2),
    schranktuer: () => (0.95 + 0.45 * Math.min(1, (a * b) / 0.65)) * eng(bogen, 0.8, 1.15),
    kuehlschrank: () => 1.2 + 0.25 * Math.min(1, a * b),
    schublade: () => 0.62 + 0.8 * weg + 0.3 * Math.min(1, (a * b * c) / 0.08),
    klappe: () => (0.75 + 1.1 * Math.sqrt(b) * eng(a, 0.3, 1)) * eng(bogen, 0.7, 1.1),
    deckel: () => (0.4 + 0.95 * Math.sqrt(b)) * eng(bogen, 0.8, 1.1),
    regler: () => 0.3 + (0.25 * winkel) / 100,
    heben: () => 0.38 + 1.6 * weg,
    schwenk: () => 0.45 + 0.4 * bogen,
  }[art]?.() ?? auf.dauer;
  return { auf: lang, zu: (lang * zu.dauer * (['regler', 'heben', 'schwenk'].includes(art) || lang === auf.dauer ? 1 : 1.2)) / auf.dauer };
}

// Ruhelage bei einem Zwischenwert, zum Beispiel eine Tür, die dem Scrollen folgt
export const lage = (a) => a * a * a * (a * (6 * a - 15) + 10);

// Ein Lauf merkt sich Ort und Tempo. Alles steht in Feldern, je Bild entsteht nichts Neues.
export const neuerLauf = (x = 0) => ({ x, v: 0, ziel: x, laeuft: false, haelt: false, ereignis: null, auf: false, voll: false, t: 0, x0: x, weg: 0, b: 0, bt: 0, k: null, f: 1, dauer: 0 });

function bremse(l, lang, platz) {
  l.b = l.bt = 0;
  if (Math.abs(l.v) < 1e-5) return;
  l.bt = Math.max(1e-3, Math.min(lang, (2 * platz) / Math.abs(l.v)));
  l.b = l.v * l.bt;
}
// Fährt von hier nach ziel (0 bis 1). dauern: aus dauerVon. Läuft es noch, geht das alte Tempo weich in den neuen Weg über.
export function plane(l, art, dauern, ziel, warte = 0) {
  const a = ARTEN[art], d = ziel - l.x, auf = d > 0, voll = auf && l.x < 0.01 && Math.abs(l.v) < 0.05;
  l.k = auf ? (voll ? a.auf : a.weiter) : a.zu;
  l.f = ((auf ? dauern.auf / a.auf.dauer : dauern.zu / a.zu.dauer)) * Math.max(0.4, Math.sqrt(Math.abs(d)));
  l.dauer = l.k.dauer * l.f;
  bremse(l, l.dauer * 0.4, l.v * d > 0 ? Math.abs(d) * 0.5 : (l.v > 0 ? 1 - l.x : l.x) * 0.85);
  Object.assign(l, { x0: l.x, ziel, weg: d - l.b / 2, t: l.v ? 0 : -warte, auf, voll, laeuft: true, haelt: false, ereignis: null });
}
// Hält weich an, wo es gerade ist.
export function halte(l) {
  bremse(l, 0.25, (l.v > 0 ? 1 - l.x : l.x) * 0.85);
  Object.assign(l, { x0: l.x, weg: 0, k: null, t: 0, dauer: l.bt, laeuft: true, haelt: true, ereignis: null });
}
// Ein Schritt. l.ereignis danach: 'griff' (jemand fasst an), 'gleitet' (geht gleich los), 'los' (löst sich), 'schlag' (Anschlag oder zu) oder null
export function geh(l, dt) {
  l.ereignis = null;
  if (!l.laeuft) return;
  const vorher = l.t;
  const t = (l.t += dt);
  if (t <= 0) return;
  const { k } = l, n = t / l.f, war = vorher / l.f;
  if (k) {
    if (war < k.schlag && n >= k.schlag) l.ereignis = 'schlag';
    else if (k.los && war < k.los && n >= k.los) l.ereignis = 'los';
    else if (vorher <= 0) l.ereignis = k.los ? 'griff' : 'gleitet';
  }
  if (t >= l.dauer && t >= l.bt) {
    l.x = l.haelt ? eng(l.x0 + l.b / 2, 0, 1) : l.ziel;
    l.v = 0; l.laeuft = false;
    return;
  }
  let x = l.x0, v = 0;
  if (l.b) {
    const s = Math.min(1, t / l.bt);
    x += l.b * (s - s * s * s + (s * s * s * s) / 2);
    v += (l.b / l.bt) * (1 - 3 * s * s + 2 * s * s * s);
  }
  if (k) {
    if (n >= k.dauer) x += l.weg;
    else {
      let i = 1;
      while (k.t[i] < n) i++;
      const lang = k.t[i] - k.t[i - 1], s = (n - k.t[i - 1]) / lang, a = k.v[i - 1], d = k.v[i] - a;
      x += l.weg * (k.x[i - 1] + lang * (a * s + d * (s * s * s - (s * s * s * s) / 2)));
      v += (l.weg * (a + d * s * s * (3 - 2 * s))) / l.f;
    }
  }
  l.x = x < 0 ? 0 : x > 1 ? 1 : x;
  l.v = v;
}

// Klinke: Soll sie gerade unten sein? Beim Öffnen, bis das Blatt in Schwung ist, beim Schließen kurz vor dem Schloss.
export function klinkeUnten(l, art) {
  if (ARTEN[art].klinke === 'dreh') return l.x > 0 || (l.laeuft && l.auf);
  if (!l.laeuft || l.haelt) return false;
  return l.auf ? l.voll && l.t > 0 && l.t / l.f < 0.42 : l.x < 0.18;
}
// Weich an einen Sollwert, ohne Überschwingen. k: { x, v }, rate: höher ist schneller. Ergebnis: bewegt es sich noch?
export function folge(k, soll, rate, dt) {
  const d = k.x - soll, e = Math.exp(-rate * dt), c = k.v + rate * d;
  k.x = soll + (d + c * dt) * e;
  k.v = (k.v - rate * c * dt) * e;
  if (Math.abs(k.x - soll) > 0.002 || Math.abs(k.v) > 0.02) return true;
  k.x = soll; k.v = 0;
  return false;
}
