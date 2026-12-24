// Hähne, Becken, Überlauf und Pfütze als reines Rechenmodell, das Bild dazu steht in eigenen Dateien.
// Längen in Metern, Mengen innen in Kubikmetern und nach außen in Litern, Zeit in simulierten Sekunden.
// Gerechnet wird in festen Takten: Dasselbe Ergebnis, egal in welche Schritte die Zeit zerlegt wird.

const G = 9.81, ZAEH = 1.1e-6;                    // Fallbeschleunigung, Zähigkeit von kühlem Wasser in m²/s
const TAKT = 1 / 16, BODENTAKTE = 3;              // Sekunden; die Pfütze rechnet jeden dritten Takt
const TROCKENTAKTE = 96;                          // alle sechs Sekunden verdunstet etwas

const HAHNZEIT = 0.6, TROPFEN = 4e-6, TROPFZEIT = 0.9; // eine Hahndrehung, Rest im Auslauf und wie schnell er ausläuft
const WULST = 0.0026, ABRISS = 0.0006;            // so hoch steht Wasser über der Kante, bevor es bricht, und bis wohin es weiterläuft
const RANDHOEHE = 0.00245;                        // ruhende Pfütze auf glasierten Fliesen: 2 · Kapillarlänge · sin(halber Randwinkel)
const VERDUNSTUNG = 0.12 / 1000 / 3600;           // 0,12 mm je Stunde bei Zimmerluft
const MELDET = 0.0005;                            // ab dieser Tiefe schlägt der Wassermelder an

function neuerZufall(saat) {
  const wurf = (i, j, k) => {
    let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k + saat * 57, 1597334677);
    n = Math.imul(n ^ (n >>> 15), 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1103515245);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const weich = (t) => t * t * t * (t * (t * 6 - 15) + 10), mische = (a, b, t) => a + (b - a) * t;
  return {
    wurf,
    // Weiches Rauschen von -1 bis 1. Jede Lage liegt anders gedreht, damit sich kein Gitter abzeichnet.
    rauschen(x, y, weite, k) {
      const c = Math.cos(k * 1.9 + 0.5), s = Math.sin(k * 1.9 + 0.5);
      const u = (x * c - y * s) / weite, v = (x * s + y * c) / weite, i = Math.floor(u), j = Math.floor(v);
      const a = weich(u - i), b = weich(v - j);
      return 2 * mische(mische(wurf(i, j, k), wurf(i + 1, j, k), a), mische(wurf(i, j + 1, k), wurf(i + 1, j + 1, k), a), b) - 1;
    },
  };
}

const drin = ([x0, y0, x1, y1], x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
function inhalt(p) {
  let a = 0;
  for (let i = 0, k = p.length - 1; i < p.length; k = i++) a += p[k][0] * p[i][1] - p[i][0] * p[k][1];
  return Math.abs(a) / 2;
}

// Die beiden inneren Schleifen der Pfütze stehen für sich, so übersetzt sie der Browser am schnellsten.
// Strom über die rechte und die hintere Kante jeder Zelle, dann ihr neuer Pegel. Sobald die Schleife eine Zelle verlässt,
// sind alle ihre Kanten berechnet, deshalb darf der Pegel an Ort und Stelle steigen.
function stroeme({ nx, ny, wv, wb, schnell, pegel, grund, qx, qy, gx, rx, gy, ry, TX, GEBEN }) {
  for (let j = 1; j < ny - 1; j++) {
    const ende = j * nx + wb[j], wild = schnell[j];
    let c = j * nx + wv[j], links = 0, h = pegel[c];
    for (; c <= ende; c++) {
      const r = pegel[c + 1], v = pegel[c + nx];
      let f = (qx[c] + gx[c] * (h - r)) * rx[c], o = (qy[c] + gy[c] * (h - v)) * ry[c];
      if (wild) {
        const hier = GEBEN * (h - grund[c]), dort = GEBEN * (r - grund[c + 1]), oben = GEBEN * (v - grund[c + nx]);
        if (f > hier) f = hier; else if (f < -dort) f = -dort;
        if (o > hier) o = hier; else if (o < -oben) o = -oben;
      }
      qx[c] = f; qy[c] = o;
      pegel[c] = h + TX * (links - f + qy[c - nx] - o);
      links = f; h = r;
    }
  }
}
// Antrieb und Bremse an allen Kanten zwischen bedeckten Zellen an die Wassertiefe anpassen. Liefert den stärksten Strom.
function passeAn({ nx, ny, wv, wb, schnell, voll, pegel, grund, qx, qy, gx, rx, gy, ry, GEBEN, GRENZE, GT, RT }) {
  let q = 0;
  for (let j = 1; j < ny - 1; j++) {
    const ende = j * nx + wb[j];
    let eilt = 0;
    for (let c = j * nx + wv[j]; c <= ende; c++) {
      if (!voll[c]) continue;
      const p = pegel[c], z = grund[c], f = qx[c] < 0 ? -qx[c] : qx[c], o = qy[c] < 0 ? -qy[c] : qy[c], m = f > o ? f : o;
      if (m > q) q = m;
      if (m > 0.4 * GEBEN * (p - z)) eilt = 1;
      if (voll[c + 1]) {
        const s = pegel[c + 1], t = grund[c + 1], h = (p > s ? p : s) - (z > t ? z : t), w = h < GRENZE ? h : GRENZE, d = h * h * h;
        if (h > 1e-5) { gx[c] = GT * w; rx[c] = d / (d + RT * w); } else gx[c] = rx[c] = 0;
      }
      if (voll[c + nx]) {
        const s = pegel[c + nx], t = grund[c + nx], h = (p > s ? p : s) - (z > t ? z : t), w = h < GRENZE ? h : GRENZE, d = h * h * h;
        if (h > 1e-5) { gy[c] = GT * w; ry[c] = d / (d + RT * w); } else gy[c] = ry[c] = 0;
      }
    }
    schnell[j] = eilt;
  }
  return q;
}

// ---------- Pfütze ----------
// Flachwasser auf einem Raster: Der Strom über jede Kante folgt dem Gefälle des Spiegels, gebremst durch Trägheit und Reibung.
// Am Rand hält die Oberflächenspannung. In eine trockene Zelle läuft erst dann Wasser, wenn es davor höher steht als ihre
// Schwelle. Bis sie voll ist, gilt sie als teilweise bedeckt, dadurch wandert der Rand auch innerhalb einer Zelle.
function neuePfuetze({ boden, sperren, mass, ort, gefliest, zufall }) {
  const zelle = mass / Math.max(1, Math.round(mass / 0.034)), LUFT = 3;
  const min = (k) => Math.min(...boden.map((r) => r[k])), max = (k) => Math.max(...boden.map((r) => r[k]));
  // Die Fugen laufen genau durch die Mitte einer Zellreihe.
  const x0 = ort[0] + (Math.floor((min(0) - ort[0]) / zelle) - LUFT + 0.5) * zelle, y0 = ort[1] + (Math.floor((min(1) - ort[1]) / zelle) - LUFT + 0.5) * zelle;
  const nx = Math.ceil((max(2) - x0) / zelle) + LUFT, ny = Math.ceil((max(3) - y0) / zelle) + LUFT, N = nx * ny;
  const zahlen = () => new Float32Array(N);

  const offen = new Uint8Array(N), voll = new Uint8Array(N);          // begehbar; ganz bedeckt
  const grund = zahlen(), halt = zahlen(), trocknet = zahlen();        // Höhe des Bodens, Randhöhe, wie lange Feuchte bleibt
  const pegel = zahlen(), vorher = zahlen();                           // Höhe des Bodens plus Wasser, jetzt und einen Schritt davor
  const qx = zahlen(), qy = zahlen();                                  // Strom nach rechts und nach hinten in m²/s
  const gx = zahlen(), rx = zahlen(), gy = zahlen(), ry = zahlen();    // Antrieb und Bremse je Kante
  const fuell = zahlen(), anteil = zahlen(), schwelle = zahlen();   // Füllgrad 0 bis 1 für die Form des Randes
  const tiefe = zahlen(), nass = zahlen();
  const saum = new Int32Array(N), platz = new Int32Array(N).fill(-1), frisch = new Int32Array(N);
  let saumZahl = 0;                                                    // Zellen am Rand der Pfütze, noch nicht ganz bedeckt
  // Je Zeile der Bereich mit Wasser und der mit feuchtem Boden
  const wv = new Int32Array(ny), wb = new Int32Array(ny), fv = new Int32Array(ny), fb = new Int32Array(ny);
  const schnell = new Uint8Array(ny);                                  // Zeilen, in denen der Strom begrenzt werden muss

  const proTafel = Math.round(mass / zelle), { rauschen, wurf } = zufall;
  for (let j = LUFT; j < ny - LUFT; j++) for (let i = LUFT; i < nx - LUFT; i++) {
    const x = x0 + (i + 0.5) * zelle, y = y0 + (j + 0.5) * zelle, c = j * nx + i;
    if (!boden.some((r) => drin(r, x, y)) || sperren.some((r) => drin(r, x, y))) continue;
    offen[c] = 1;
    // Unebenheit in mm, dazu wechselnde Benetzung: Reste von Seife lassen Wasser leichter laufen, Wachs hält es auf.
    let z = 0.95 * rauschen(x, y, 1.3, 1) + 0.6 * rauschen(x, y, 0.55, 2), h = 1 + 0.2 * rauschen(x, y, 0.3, 3) + 0.1 * rauschen(x, y, 0.13, 4), t = 1 + 0.5 * rauschen(x, y, 0.35, 5);
    if (gefliest.some((r) => drin(r, x, y))) {
      const a = Math.round((x - ort[0]) / zelle), b = Math.round((y - ort[1]) / zelle), u = ((a % proTafel) + proTafel) % proTafel, v = ((b % proTafel) + proTafel) % proTafel;
      const p = Math.floor(a / proTafel), q = Math.floor(b / proTafel);
      if (u && v) z += 0.24 * (wurf(p, q, 11) - 0.5) + 0.3 * ((u / proTafel - 0.5) * (wurf(p, q, 12) - 0.5) + (v / proTafel - 0.5) * (wurf(p, q, 13) - 0.5));
      else {
        // Jede Fuge ist anders: manche sauber und tief, manche fast bündig
        const tief = u ? wurf(p, q, 14) : v ? wurf(p, q, 15) : 0.7;
        z -= 0.05 + 0.1 * tief; h *= 0.97 - 0.27 * tief; t *= 1.8;
      }
    } else h *= 1.06;
    grund[c] = z / 1000; halt[c] = h * RANDHOEHE; trocknet[c] = t;
  }
  pegel.set(grund); vorher.set(grund);

  // Form des Randes: Wie viel ringsum schon nass ist, verglichen mit einem geraden Rand an derselben Stelle.
  // In Buchten rückt das Wasser leichter vor, an Spitzen schwerer, in allen Richtungen gleich.
  const kern = [];
  for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (a || b) kern.push([b * nx + a, Math.exp(-(a * a + b * b) / 2)]);
  for (let c = 0; c < N; c++) if (offen[c]) {
    let s = 1;
    for (const [d, w] of kern) if (offen[c + d]) s += w;
    anteil[c] = 1 / s;
  }
  const kd = Int32Array.from(kern, (k) => k[0]), kw = Float64Array.from(kern, (k) => k[1]), kn = kern.length;
  const BIEGUNG = 1.2, HINTEN = 0.2987, EIGEN = 0.345; // wie stark das zählt; Vergleichswert bei leerer Zelle und Zuwachs, bis sie voll ist

  const DT = TAKT * BODENTAKTE, GT = (G * DT) / zelle, RT = 3 * ZAEH * DT, TX = DT / zelle, FL = zelle * zelle;
  const GRENZE = (0.66 / TX) ** 2 / G;            // tieferes Wasser wird träger gerechnet, sonst wäre der Zeitschritt zu groß
  const GEBEN = 0.4 / TX;                         // höchstens so viel ihres Wassers gibt eine Zelle je Schritt über eine Kante ab
  const alles = { nx, ny, wv, wb, schnell, voll, pegel, grund, qx, qy, gx, rx, gy, ry, TX, GEBEN, GRENZE, GT, RT };
  let ruhe = 0, nr = 0;

  function benetzt(c) {
    const j = (c / nx) | 0, i = c - j * nx;
    if (i < wv[j]) wv[j] = i;
    if (i > wb[j]) wb[j] = i;
    if (i < fv[j]) fv[j] = i;
    if (i > fb[j]) fb[j] = i;
  }
  // Antrieb und Bremse der Kante von a nach b
  function kante(a, b, g, r) {
    if (voll[a] & voll[b]) {
      const h = Math.max(pegel[a], pegel[b]) - Math.max(grund[a], grund[b]);
      if (h > 1e-5) { const w = h < GRENZE ? h : GRENZE, d = h * h * h; g[a] = GT * w; r[a] = d / (d + RT * w); return; }
    }
    g[a] = 0; r[a] = voll[a] | voll[b] ? 1 : 0;   // am Rand rechnet der Saum den Strom, hier bleibt er stehen
  }
  function kanten(c) { kante(c, c + 1, gx, rx); kante(c - 1, c, gx, rx); kante(c, c + nx, gy, ry); kante(c - nx, c, gy, ry); }
  function anSaum(c) { if (offen[c] && !voll[c] && platz[c] < 0) { platz[c] = saumZahl; saum[saumZahl++] = c; } }
  function vomSaum(c) {
    const k = platz[c];
    if (k < 0) return;
    const l = saum[--saumZahl];
    saum[k] = l; platz[l] = k; platz[c] = -1;
  }
  function bedecke(c, vor) {
    voll[c] = fuell[c] = vor > 0 ? 1 : 0;
    schnell[(c / nx) | 0] = 1;
    kanten(c);
    if (vor > 0) { vomSaum(c); anSaum(c - 1); anSaum(c + 1); anSaum(c - nx); anSaum(c + nx); }
  }
  // Zustrom aus einer bedeckten Nachbarzelle in eine Randzelle, k ist die Kante und s ihre Richtung
  function herein(n, q, k, s, schwelle) {
    if (!voll[n]) return 0;
    const h = pegel[n] - grund[n];
    let f = 0;
    if (h > 1e-5) { const w = h < GRENZE ? h : GRENZE, d = h * h * h; f = ((s * q[k] + GT * w * (pegel[n] - schwelle)) * d) / (d + RT * w); }
    if (f < 0) f = 0; else if (f > GEBEN * h) f = GEBEN * h;
    q[k] = s * f;
    return f;
  }

  const p = {
    feld: { x0, y0, zelle, nx, ny, tiefe, nass, menge: 0, version: 0 },
    zelleBei(x, y) {
      const i = Math.floor((x - x0) / zelle), j = Math.floor((y - y0) / zelle);
      return i >= 0 && j >= 0 && i < nx && j < ny && offen[j * nx + i] ? j * nx + i : -1;
    },
    tiefeIn: (c) => pegel[c] - grund[c],
    gib(c, m) { pegel[c] += m / FL; benetzt(c); anSaum(c); ruhe = 0; },
    halteFest() { vorher.set(pegel); },
    schritt() {
      if (ruhe > 2) return;
      for (let k = 0; k < saumZahl; k++) {
        const c = saum[k], h = halt[c];
        let v = (pegel[c] - grund[c]) / h, um = 0;
        if (v > 1) v = 1;
        fuell[c] = v;
        for (let i = 0; i < kn; i++) um += kw[i] * fuell[c + kd[i]];
        const s = schwelle[c] = grund[c] + h * Math.max(0.15, 1 - BIEGUNG * ((um + v) * anteil[c] - HINTEN - EIGEN * v));
        if (herein(c - 1, qx, c - 1, 1, s) + herein(c + 1, qx, c, -1, s) + herein(c - nx, qy, c - nx, 1, s) + herein(c + nx, qy, c, -1, s) > 0) benetzt(c);
      }
      stroeme(alles);
      let zahl = 0;
      for (let k = 0; k < saumZahl; k++) { const c = saum[k]; if (pegel[c] >= schwelle[c]) frisch[zahl++] = c; }
      for (let k = 0; k < zahl; k++) bedecke(frisch[k], 1);
      if (++nr % 8) return;
      if (passeAn(alles) > 2e-7) ruhe = 0; else if (++ruhe > 2) { qx.fill(0); qy.fill(0); }
    },
    // Zwischenstand zwischen dem vorigen und dem nächsten Schritt, damit auch in Zeitlupe nichts ruckt
    zeige(phi) {
      let summe = 0;
      for (let j = 0; j < ny; j++) for (let c = j * nx + wv[j], e = j * nx + wb[j]; c <= e; c++) {
        const t = vorher[c] + (pegel[c] - vorher[c]) * phi - grund[c];
        summe += t;
        if (t > 0) { tiefe[c] = t; const n = t * 2000; if (n > nass[c]) nass[c] = n > 1 ? 1 : n; } else tiefe[c] = 0;
      }
      return summe * FL;
    },
    trockne(dt) {
      const e = VERDUNSTUNG * dt;
      let weg = 0, feucht = false, neuerSaum = false;
      for (let j = 0; j < ny; j++) for (let c = j * nx + fv[j], ende = j * nx + fb[j]; c <= ende; c++) {
        const h = pegel[c] - grund[c];
        if (h > 0) {
          feucht = true;
          if (h > e) { pegel[c] -= e; weg += e; } else { pegel[c] = grund[c]; weg += h; if (voll[c]) { bedecke(c, -1); neuerSaum = true; } }
        } else if (nass[c] > 0) {
          const luft = 4 - nass[c - 1] - nass[c + 1] - nass[c - nx] - nass[c + nx];
          nass[c] -= (e / 3.5e-5 / trocknet[c]) * (1 + 0.5 * luft);
          if (nass[c] < 0) nass[c] = 0; else feucht = true;
        }
      }
      if (neuerSaum) {
        while (saumZahl) platz[saum[--saumZahl]] = -1;
        for (let j = 1; j < ny - 1; j++) for (let c = j * nx + wv[j] - 1; c <= j * nx + wb[j] + 1; c++) if (voll[c - 1] | voll[c + 1] | voll[c - nx] | voll[c + nx]) anSaum(c);
      }
      return [weg * FL, feucht];
    },
    wische() {
      let m = 0;
      for (let c = 0; c < N; c++) m += pegel[c] - grund[c];
      pegel.set(grund); vorher.set(grund);
      for (const a of [qx, qy, gx, rx, gy, ry, fuell, voll, tiefe]) a.fill(0);
      wv.fill(nx); wb.fill(-1); platz.fill(-1); saumZahl = 0;
      return m * FL;
    },
    leere() { p.wische(); nass.fill(0); fv.fill(nx); fb.fill(-1); ruhe = nr = 0; },
  };
  p.leere();
  return p;
}

// ---------- Becken ----------
// Ohne Angabe von liter fasst ein Becken halb so viel wie ein Kasten mit seinem Umriss, bei der Wanne rund 200 Liter.
function neuesBecken(d, koerper, stellen) {
  const offen = inhalt(d.umriss), H = d.rand_z - d.boden_z, gross = offen > 0.4;
  const V = d.liter ? d.liter / 1000 : (offen * H) / 2, m = Math.min(0.95, Math.max(0.34, V / (offen * H)));
  const oben = koerper ? (koerper[2] - koerper[0]) * (koerper[3] - koerper[1]) : offen * 1.2;
  // Unten schmal mit Gefälle zum Abfluss, nach oben weiter
  const p = 0.7 / (m - 0.3) - 1, breite = (t) => Math.min(1, (t * H) / 0.006) * (0.3 + 0.7 * t ** p);
  const K = 96, tab = new Float64Array(K + 1), hoch = (k) => (k / K) ** 2;
  for (let k = 1; k <= K; k++) for (let i = 0; i < 8; i++) tab[k] = (i ? tab[k] : tab[k - 1]) + (breite(hoch(k - 1) + ((hoch(k) - hoch(k - 1)) * (i + 0.5)) / 8) * (hoch(k) - hoch(k - 1))) / 8;
  const mal = V / tab[K];
  for (let k = 0; k <= K; k++) tab[k] *= mal;
  const zug = (d.ablauf ?? (gross ? 0.8 : 0.7)) / 1000 / Math.sqrt(H);
  const b = {
    V, H, stellen, zu: d.stoepsel ?? gross, v: 0, rein: 0, raus: 0, ueber: 0, istVoll: false, laeuft: false, war: 0,
    hoehe(v) {
      if (v >= V) return H + (v - V) / oben;
      let a = 0, e = K;
      while (e - a > 1) { const q = (a + e) >> 1; if (tab[q] <= v) a = q; else e = q; }
      const h0 = hoch(a), h1 = hoch(e);
      return (h0 + ((h1 - h0) * (v - tab[a])) / (tab[e] - tab[a])) * H;
    },
    takt(zulauf, melde) {
      const h = b.hoehe(b.v);
      b.rein = zulauf; b.ueber = 0; b.raus = 0;
      if (!b.zu && b.v > 0) {
        // Torricelli, bei dünnem Film nur noch ein Rinnen über den Rand des Abflusses
        const q = Math.max(3e-6, zug * Math.sqrt(h) * Math.min(1, h / 0.004));
        b.raus = Math.min(q, b.v / TAKT + zulauf);
      }
      if (h > H) {
        if (!stellen.length) b.raus += Math.min((b.v - V) / TAKT, (h - H) * 0.4); // ohne Boden daneben greift der Überlauf im Becken
        for (let k = 0; k < stellen.length; k++) {
          const s = stellen[k], u = h - H - s.hoch;
          if (!s.offen) s.offen = u > (stellen[k - 1]?.offen || stellen[k + 1]?.offen ? WULST * 0.85 : WULST);
          else if (u < ABRISS) s.offen = false;
          s.q = s.offen ? 2 * s.breit * u * Math.sqrt(u) : 0;
          b.ueber += s.q;
        }
      } else if (b.laeuft) for (const s of stellen) { s.offen = false; s.q = 0; }
      b.v = Math.max(0, b.v + (b.rein - b.raus - b.ueber) * TAKT);
      if (b.v > b.war) b.war = b.v;
      if (!b.istVoll && h >= H) { b.istVoll = true; melde('voll'); } else if (b.istVoll && h < H - 0.01) b.istVoll = false;
      if (!b.laeuft && b.ueber > 0) { b.laeuft = true; melde('ueber'); } else if (b.laeuft && b.ueber === 0) b.laeuft = false;
      if (b.v <= 0 && b.war > 0) { if (b.war > V * 0.02) melde('leer'); b.war = 0; }
    },
    leere() {
      Object.assign(b, { zu: d.stoepsel ?? gross, v: 0, rein: 0, raus: 0, ueber: 0, istVoll: false, laeuft: false, war: 0 });
      for (const s of stellen) Object.assign(s, { offen: false, q: 0, film: 0, weg: 0 });
    },
  };
  return b;
}

// ---------- alles zusammen ----------
export function neueHydraulik({ becken, auslaesse, boden, sperren = [], melder = null, fliesen = {}, saat = 1 }) {
  const zufall = neuerZufall(saat), hoerer = new Set(), post = [];
  const gefliest = fliesen.flaechen ?? boden.filter((r) => Object.values(becken).some((b) => drin(r, ...b.abfluss)));
  const pf = neuePfuetze({ boden, sperren, mass: fliesen.mass ?? 0.2, ort: fliesen.ort ?? [0, 0], gefliest, zufall });
  const melderzelle = melder ? pf.zelleBei(melder[0], melder[1]) : -1;

  const B = {}, A = {}, stand = { zeit: 0, becken: {}, auslass: {}, ueberlaufstellen: [], pfuetze: pf.feld, melder: { nass: false, tiefe: 0 }, bilanz: {} };
  for (const [name, d] of Object.entries(becken)) {
    const koerper = sperren.find((r) => drin(r, ...d.abfluss)), stellen = [];
    if (koerper) {
      const [x0, y0, x1, y1] = koerper;
      for (const [ax, ay, bx, by, nx, ny] of [[x0, y1, x1, y1, 0, 1], [x0, y1, x0, y0, -1, 0], [x1, y0, x1, y1, 1, 0], [x0, y0, x1, y0, 0, -1]]) {
        const lang = Math.hypot(bx - ax, by - ay), n = Math.round(lang / 0.05);
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
          let zelle = -1;
          for (let w = 0.01; w < 0.08 && zelle < 0; w += 0.01) zelle = pf.zelleBei(x + nx * w, y + ny * w);
          if (zelle < 0) continue;
          const bild = { x, y, nx, ny, fluss: 0, weg: 0, becken: name };
          const s = { bild, zelle, breit: (lang / n) * (0.55 + 0.9 * zufall.wurf(stellen.length, 3, 21)), offen: false, q: 0, film: 0, weg: 0 };
          s.hoch = 0.0005 * (1 + zufall.rauschen(x, y, 0.3, 22)) + 0.0009 * zufall.wurf(stellen.length, 5, 23);
          stellen.push(s); stand.ueberlaufstellen.push(bild);
        }
      }
    }
    B[name] = neuesBecken(d, koerper, stellen);
    stand.becken[name] = { spiegel: d.boden_z, liter: 0, zulauf: 0, ablauf: 0, ueberlauf: 0, stoepsel: B[name].zu };
  }
  for (const [name, d] of Object.entries(auslaesse)) {
    A[name] = { menge: d.menge / 1000, becken: d.becken, an: false, von: 0, nach: 0, t0: 0, dauer: 1, rest: 0 };
    stand.auslass[name] = { an: false, fluss: 0, anteil: 0 };
  }

  let n = 0, rest = 0, ab = 0, feucht = false;    // Takte, angebrochener Takt, Beginn des laufenden Pfützenschritts
  const summe = { zulauf: 0, ablauf: 0, verdunstet: 0, gewischt: 0, unterwegs: 0, kommt: 0 };
  const zeit = () => n * TAKT + rest;
  const melde = (art, name) => post.push({ art, becken: name, zeit: n * TAKT });
  let schuld = null;                              // Becken, das zuletzt übergelaufen ist

  function offenheit(a, t) {
    const s = Math.min(1, Math.max(0, (t - a.t0) / a.dauer));
    return a.von + (a.nach - a.von) * s * s * (3 - 2 * s);
  }

  function bodentakt() {
    pf.halteFest();
    if (melderzelle >= 0) {
      const t = pf.tiefeIn(melderzelle), m = stand.melder;
      if (!m.nass && t >= MELDET) { m.nass = true; melde('melder', schuld); } else if (m.nass && t < MELDET / 2) m.nass = false;
    }
    if (n && n % TROCKENTAKTE === 0 && feucht) {
      const [weg, noch] = pf.trockne(TROCKENTAKTE * TAKT);
      summe.verdunstet += weg;
      if (!noch) { feucht = false; melde('trocken', schuld); }
    }
    summe.kommt = 0;
    for (const name in B) for (const s of B[name].stellen) if (s.weg >= 1 && s.film > 0) {
      const m = s.film < 2e-7 ? s.film : s.film * 0.22;
      s.film -= m; summe.unterwegs -= m; summe.kommt += m;
      pf.gib(s.zelle, m); feucht = true;
    }
    pf.schritt();
    ab = n;
  }

  function takt() {
    if (n % BODENTAKTE === 0) bodentakt();
    for (const name in B) {
      let q = 0;
      for (const k in A) {
        const a = A[k];
        if (a.becken !== name) continue;
        const auf = offenheit(a, (n + 0.5) * TAKT);
        let f = a.menge * auf;
        if (auf === 0 && a.rest > 0) {
          const m = a.rest < 1e-7 ? a.rest : (a.rest * TAKT) / TROPFZEIT;
          a.rest -= m; f += m / TAKT;
        }
        q += f;
      }
      const b = B[name];
      if (q === 0 && (b.v === 0 || (b.zu && b.v <= b.V)) && !b.laeuft) { b.rein = b.raus = 0; b.v === 0 && (b.war = 0); }
      else {
        b.takt(q, (art) => { if (art === 'ueber') schuld = name; melde(art, name); });
        summe.zulauf += q * TAKT; summe.ablauf += b.raus * TAKT; summe.unterwegs += b.ueber * TAKT;
      }
      for (const s of b.stellen) {
        s.film += s.q * TAKT;
        if (s.q > 0) s.weg = Math.min(1, s.weg + (TAKT * 0.35) / becken[name].rand_z); else if (s.film <= 0) s.weg = 0;
      }
    }
    n++;
  }

  function zeige() {
    const t = zeit();
    stand.zeit = t;
    for (const name in B) {
      const b = B[name], z = stand.becken[name], v = Math.max(0, b.v + (b.rein - b.raus - b.ueber) * rest);
      z.liter = v * 1000; z.spiegel = becken[name].boden_z + b.hoehe(v);
      z.zulauf = b.rein * 1000; z.ablauf = b.raus * 1000; z.ueberlauf = b.ueber * 1000; z.stoepsel = b.zu;
      for (const s of b.stellen) { s.bild.fluss = s.q * 1000; s.bild.weg = s.weg; }
    }
    for (const k in A) {
      const a = A[k], z = stand.auslass[k];
      z.an = a.an; z.anteil = offenheit(a, t); z.fluss = (a.menge * z.anteil + (z.anteil === 0 ? a.rest / TROPFZEIT : 0)) * 1000;
    }
    const phi = Math.min(1, (n - ab + rest / TAKT) / BODENTAKTE);
    pf.feld.menge = pf.zeige(phi) * 1000;
    pf.feld.version++;
    if (melderzelle >= 0) stand.melder.tiefe = pf.feld.tiefe[melderzelle];
    const l = stand.bilanz;
    l.zulauf = summe.zulauf * 1000; l.ablauf = summe.ablauf * 1000; l.verdunstet = summe.verdunstet * 1000; l.gewischt = summe.gewischt * 1000;
    l.unterwegs = (summe.unterwegs + summe.kommt * (1 - phi)) * 1000;
  }

  zeige();
  return {
    stand,
    hahn(name, an = !A[name].an) {
      const a = A[name];
      if (!a || a.an === !!an) return;
      a.von = offenheit(a, zeit()); a.nach = an ? 1 : 0; a.t0 = zeit(); a.an = !!an;
      a.dauer = Math.max(0.05, HAHNZEIT * Math.abs(a.nach - a.von));
      if (!an) a.rest = TROPFEN * a.von;
    },
    stoepsel(name, zu = !B[name].zu) { if (B[name]) { B[name].zu = !!zu; stand.becken[name].stoepsel = !!zu; } },
    wische() { summe.gewischt += pf.wische(); summe.kommt = 0; stand.melder.nass = false; zeige(); },
    // dt in simulierten Sekunden
    schritt(dt) {
      if (!(dt > 0)) return;
      rest += dt;
      while (rest >= TAKT - 1e-9) { rest -= TAKT; takt(); }
      if (rest < 0) rest = 0;
      zeige();
      for (const e of post.splice(0)) hoerer.forEach((h) => h(e));
    },
    hoere(f) { hoerer.add(f); return () => hoerer.delete(f); },
    zurueck() {
      n = 0; rest = 0; ab = 0; feucht = false; schuld = null; post.length = 0;
      for (const k in summe) summe[k] = 0;
      for (const k in A) Object.assign(A[k], { an: false, von: 0, nach: 0, t0: 0, dauer: 1, rest: 0 });
      for (const k in B) B[k].leere();
      pf.leere(); stand.melder.nass = false;
      zeige();
    },
  };
}
