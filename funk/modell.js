// Rechenkern des Funknetz-Simulators, ohne Oberfläche.
// Signal: Dämpfung über die Entfernung plus Verlust je Wand. Laufzeit: 15 ms, dazu 25 ms je Zwischenstation und ein Aufschlag bei schwachem Signal.
// Die Zahlen stammen aus einem Planungswerkzeug für Funknetze (cwache.de/topo.html). Es ist eine Modellrechnung, gemessen ist nichts.

export const REGEL = {
  sendeleistung: 3, beiEinemMeter: 40, exponent: 2.2, // dBm, dB, ohne Einheit
  aussen: 14, innen: 12, fliesen: 16, tuer: 2, badtuer: 4, offen: 0.5, fenster: 3, // Verlust in dB
  gut: -65, stabil: -75, grenze: -85, // dBm. Unter der Grenze kommt keine Verbindung zustande
  grundzeit: 15, jeStation: 25, schwach: 20, sehrSchwach: 115, // ms, Aufschlag unter -75 und unter -80 dBm
};

// art: zentrale, station (Netzstrom, leitet weiter), melder (Batterie, leitet nie weiter), geraet (Netzstrom, hier nicht als Station gerechnet)
// belegt: Der Hersteller oder die Gerätedaten nennen das Weiterleiten ausdrücklich.
const G = (id, name, netz, art, quelle, mehr = {}) => ({ id, name, netz, art, quelle, ...mehr });
export const GERAETE = [
  G('zentrale', 'Zentrale', 'beide', 'zentrale', 'GERAET_01_Zentrale_Green_ZBT2'),
  G('radar_bad', 'Radar Bad', 'zigbee', 'station', 'GERAET_05_Radar_FP1E', { modell: 'Aqara FP400' }),
  G('radar_kueche', 'Radar Küche', 'zigbee', 'station', 'GERAET_X2_Radar_Kueche', { modell: 'Sonoff SNZB-06P', belegt: true }),
  G('radar_wohnzimmer', 'Radar Wohnzimmer', 'zigbee', 'station', 'GERAET_X1_Radar_Wohnzimmer', { modell: 'Sonoff SNZB-06P', belegt: true }),
  G('sicherung', 'Herdabschaltung', 'zigbee', 'station', 'GERAET_07_Unterverteilung_Herd', { modell: 'Sonoff ZBMINIR2 und NodOn SEM-4-3-20' }),
  G('knopf_bad', 'Knopf im Bad', 'zigbee', 'melder', 'GERAET_06_Taster_Abbruch', { modell: 'Aqara Mini Switch T1' }),
  G('bewegung_kueche', 'Bewegungsmelder Küche', 'zigbee', 'melder', 'GERAET_10_Bewegung_Kueche', { modell: 'Sonoff SNZB-03P' }),
  G('bewegung_bett', 'Bewegungsmelder Bett', 'zigbee', 'melder', 'GERAET_15_Bewegung_Bett', { modell: 'Sonoff SNZB-03P' }),
  G('bettsensor', 'Bettsensor', 'zigbee', 'melder', 'GERAET_X4_Bettsensor', { modell: 'Druckstreifen 80 cm' }),
  G('rauch_schlafzimmer', 'Rauchmelder Schlafzimmer', 'zigbee', 'melder', 'GERAET_11_Rauch_Schlafzimmer', { modell: 'Heiman HS1SA-E' }),
  G('rauch_flur', 'Rauchmelder Flur', 'zigbee', 'melder', 'GERAET_11_Rauch_Flur', { modell: 'Heiman HS1SA-E' }),
  G('rauch_wohnzimmer', 'Rauchmelder Wohnzimmer', 'zigbee', 'melder', 'GERAET_X3_Rauch_Wohnzimmer', { modell: 'Heiman HS1SA-E' }),
  G('rauch_gaestezimmer', 'Rauchmelder Gästezimmer', 'zigbee', 'melder', 'GERAET_X10_Rauch_Gaestezimmer', { modell: 'Heiman HS1SA-E' }),
  G('besuchsknopf', 'Besuchsknopf', 'zigbee', 'melder', 'GERAET_X5_Besuchsknopf', { modell: 'Aqara H1' }),
  G('steckdose_bad', 'Steckdose Bad', 'thread', 'station', 'GERAET_17_Orientierungslicht_Bad', { modell: 'IKEA GRILLPLATS' }),
  G('steckdose_flur', 'Steckdose Flur', 'thread', 'station', 'GERAET_17_Orientierungslicht_Flur', { modell: 'IKEA GRILLPLATS' }),
  G('steckdose_schlafzimmer', 'Steckdose Schlafzimmer', 'thread', 'station', 'GERAET_17_Orientierungslicht_Schlafzimmer', { modell: 'IKEA GRILLPLATS' }),
  G('steckdose_kueche', 'Steckdose Küche', 'thread', 'station', 'GERAET_17_Steckdose_Kueche', { modell: 'IKEA GRILLPLATS' }),
  G('steckdose_kamera', 'Steckdose der Kamera', 'thread', 'station', 'GERAET_X6_Steckdose_Schrankkamera', { modell: 'IKEA GRILLPLATS' }),
  G('wasser_bad', 'Wassermelder', 'thread', 'melder', 'GERAET_12_Wasser_Bad', { modell: 'IKEA KLIPPBOK' }),
  G('bewegung_flur', 'Bewegungsmelder Flur', 'thread', 'melder', 'GERAET_16_Bewegung_Flur', { modell: 'IKEA MYGGSPRAY' }),
  G('wohnungstuer', 'Kontakt Wohnungstür', 'thread', 'melder', 'GERAET_19_Kontakt_Wohnungstuer', { modell: 'IKEA MYGGBETT' }),
  G('balkontuer', 'Kontakt Balkontür', 'thread', 'melder', 'GERAET_X11_Kontakt_Balkontuer', { modell: 'IKEA MYGGBETT' }),
  G('schrank', 'Kontakt Medikamentenschrank', 'thread', 'melder', 'GERAET_14_Kontakt_Medikamente', { modell: 'IKEA MYGGBETT' }),
];

// Wände, Türen und Fenster aus dem Grundriss des 3D-Modells: [x0, y0, x1, y1, Verlust, Tür?]
export function hindernisse(wohnung, tuerenOffen = false) {
  const [bx0, , , by1] = wohnung.raeume.Bad, dick = ([a, b, c, d]) => Math.min(c - a, d - b);
  const amBad = ([a, b, c, d]) => (Math.abs(c - bx0) < 0.02 && b < by1) || (Math.abs(b - by1) < 0.02 && a >= bx0 - 0.15);
  return [
    ...wohnung.waende.map((w) => [...w, dick(w) > 0.2 ? REGEL.aussen : amBad(w) ? REGEL.fliesen : REGEL.innen]),
    ...wohnung.tueren.map(([name, ...r]) => [...r, name === 'Wohnungstuer' ? REGEL.badtuer : tuerenOffen ? REGEL.offen : name === 'T_Bad' ? REGEL.badtuer : REGEL.tuer]),
    ...wohnung.fenster.map((f) => [...f.rechteck, REGEL.fenster]),
  ];
}

// Länge der Strecke im Rechteck. Wer eine Ecke nur streift, verliert entsprechend weniger
function darin(ax, ay, bx, by, [x0, y0, x1, y1]) {
  let t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay;
  for (const [p, d, u, o] of [[ax, dx, x0, x1], [ay, dy, y0, y1]]) {
    if (Math.abs(d) < 1e-9) { if (p <= u || p >= o) return 0; continue; }
    const a = (u - p) / d, b = (o - p) / d; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    if (t0 >= t1) return 0;
  }
  return (t1 - t0) * Math.hypot(dx, dy);
}

export function signal(a, b, waende) {
  const weit = Math.max(0.5, Math.hypot(a.x - b.x, a.y - b.y)); let wand = 0, zahl = 0;
  for (const w of waende) {
    const s = darin(a.x, a.y, b.x, b.y, w); if (!s) continue;
    const teil = Math.min(1, s / Math.min(w[2] - w[0], w[3] - w[1])); wand += w[4] * teil; if (teil > 0.5) zahl++;
  }
  return { weit, wand, zahl, dbm: REGEL.sendeleistung - REGEL.beiEinemMeter - 10 * REGEL.exponent * Math.log10(weit) - wand };
}

export const stufe = (dbm) => (dbm >= REGEL.gut ? 'gut' : dbm >= REGEL.stabil ? 'stabil' : dbm >= REGEL.grenze ? 'schwach' : 'weg');
// Wegwahl: Ein schwacher Abschnitt kostet so viel wie mehrere gute, angelehnt an die Verbindungskosten 1 bis 7 bei Zigbee
const kosten = (dbm) => ({ gut: 1, stabil: 3, schwach: 7, weg: Infinity })[stufe(dbm)] + (REGEL.gut - dbm) / 1000;

// liste: Geräte eines Netzes mit x, y, aus. Ergebnis je Gerät: weg (Kennungen bis zur Zentrale), abschnitte, ms
export function rechne(liste, waende) {
  const an = liste.filter((g) => !g.aus), leitet = (g) => g.art === 'zentrale' || g.art === 'station', netz = an.filter(leitet);
  const paar = new Map(), zwischen = (a, b) => { const k = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id; if (!paar.has(k)) paar.set(k, signal(a, b, waende)); return paar.get(k); };
  const best = new Map(netz.map((g) => [g.id, { k: g.art === 'zentrale' ? 0 : Infinity, vor: null }])), offen = new Set(netz);
  while (offen.size) {
    let u = null; for (const g of offen) if (!u || best.get(g.id).k < best.get(u.id).k) u = g;
    offen.delete(u); const ku = best.get(u.id).k; if (ku === Infinity) break;
    for (const v of offen) { const k = ku + kosten(zwischen(u, v).dbm); if (k < best.get(v.id).k) best.set(v.id, { k, vor: u }); }
  }
  const zurZentrale = (g) => { const weg = [g]; while (g.art !== 'zentrale') { g = best.get(g.id).vor; weg.push(g); } return weg; };
  const aus = new Map();
  for (const g of liste) {
    if (g.aus || g.art === 'zentrale') { aus.set(g.id, { weg: [], abschnitte: [], ms: Infinity, schwaechstes: -Infinity }); continue; }
    let weg = null;
    if (g.art === 'station') { if (best.get(g.id).k < Infinity) weg = zurZentrale(g); }
    else { let k = Infinity, e = null; for (const s of netz) { const x = best.get(s.id).k + kosten(zwischen(g, s).dbm); if (x < k) { k = x; e = s; } } if (e) weg = [g, ...zurZentrale(e)]; }
    if (!weg) { const z = an.filter((x) => x !== g && leitet(x)).map((x) => zwischen(g, x).dbm); aus.set(g.id, { weg: [], abschnitte: [], ms: Infinity, schwaechstes: Math.max(-Infinity, ...z) }); continue; }
    const abschnitte = weg.slice(1).map((b, i) => ({ von: weg[i].id, nach: b.id, ...zwischen(weg[i], b) })), schwaechstes = Math.min(...abschnitte.map((s) => s.dbm));
    const zuschlag = schwaechstes < -80 ? REGEL.sehrSchwach : schwaechstes < REGEL.stabil ? REGEL.schwach : 0;
    aus.set(g.id, { weg: weg.map((x) => x.id), abschnitte, schwaechstes, zuschlag, ms: REGEL.grundzeit + REGEL.jeStation * (weg.length - 2) + zuschlag });
  }
  return aus;
}

export function aufstellen(wohnung, netz) {
  const ort = Object.fromEntries(wohnung.geraete.map(([n, , x, y]) => [n, { x, y }]));
  return GERAETE.filter((g) => g.netz === netz || g.netz === 'beide').map((g) => { if (!ort[g.quelle]) throw Error('Kein Ort für ' + g.quelle); return { ...g, ...ort[g.quelle], aus: false }; });
}
