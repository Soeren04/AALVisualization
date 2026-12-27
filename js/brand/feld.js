// Brand als Rechenmodell auf einem Raster aus 10-cm-Würfeln über der ganzen Wohnung. Zur Anschauung, keine Brandberechnung.
// Jede Zelle weiß, was in ihr steht, wie heiß sie ist, wie weit sie verkohlt und wie viel schon verbrannt ist. Brennende Zellen heizen
// vor allem ihre Nachbarn auf, deshalb wandert eine Front. Heißes Gas zündet darüber, seltene Funken springen über Lücken.
// Gerechnet wird im Grundriss (x, y, Höhe). Raster: x zuerst, dann Höhe, dann y.
import * as THREE from 'three';

export const Z = 0.1, X0 = -0.35, Y0 = -0.35, H0 = -0.05, NX = 93, NH = 27, NY = 110;
const N = NX * NH * NY, REIHE = NX, EBENE = NX * NH;
const LUFT = 0, STOFF = 1, FEST = 2;                                          // fest: Wand, Decke, Boden. Sie verkohlen, verschwinden aber nicht
const TAKT = 0.1;

// Was zum größten Teil aus Metall, Glas oder Keramik besteht, brennt nicht: Es verrußt, bleibt ganz und fällt höchstens herunter.
const HART = /Metall|Chrom|Messing|Emaille|Glas|Spiegel|Keramik|Fliese|Stein|Terrakotta/i, HARTES = /^FENSTER|Kuehlschrank|Heizkoerper|Backofen|Kochfeld|Spuele$|Waschmaschine|_Wanne|_WC$|Spuelkasten|armatur|Brausegarnitur|griff$|Fliesenspiegel/i;
// [Zündschwelle, Brenndauer in Sekunden, Asche]. Beschläge und Geschirr in einem Möbel gehen mit ihm unter.
const ARTEN = [
  [/Stoff|Wolle|Vorhang|Leinen|Teppich|Papier|Karton|Spitze|Bast|Blatt|Bluete|Korb/i, [0.6, 17, 0.7]],
  [/Holz|Zarge|Front|Moebel|Senf|Petrol|Lack|Bild|Leder|Kunststoff|Gummi|Essen|Wachs/i, [1.0, 34, 1]],
  [/Metall|Chrom|Messing|Emaille|Glas|Spiegel|Keramik|Fliese|Stein|Terrakotta|Geraet/i, [3.4, 38, 0.6]],
];
const artVon = (name) => (ARTEN.find(([r]) => r.test(name)) ?? ARTEN[1])[1];

export const zelle = (x, h, y) => ((x - X0) / Z | 0) + ((h - H0) / Z | 0) * REIHE + ((y - Y0) / Z | 0) * EBENE;
const drin = (i, k, j) => i > 0 && k > 0 && j > 0 && i < NX - 1 && k < NH - 1 && j < NY - 1;

// Das Zerlegen dauert auf schwachen Geräten länger als ein Bild. Deshalb eine Funktion*: Der Aufrufer rechnet sie in Häppchen ab.
// einheiten: netze sind Kopien der Ruhelage [{ n, lage }], damit offene Türen und versunkene Wände nicht stören.
// zone: was frei bleibt (zone.js)
export function* neuesFeld({ daten, einheiten, zone = null }) {
  const art = new Uint8Array(N), boden = new Uint8Array(N), hart = new Uint8Array(N);
  const schwelle = new Float32Array(N), dauer = new Float32Array(N), rest = new Float32Array(N);
  const hitze = new Float32Array(N), kohle = new Float32Array(N), glut = new Float32Array(N), weg = new Float32Array(N), alter = new Float32Array(N);
  const zustand = new Uint8Array(N);                                          // 0 unberührt, 1 brennt, 2 ausgebrannt

  // ---------- Modell in Zellen zerlegen ----------
  const korn = (i) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); }; // fester Zufall je Zelle, macht die Front unregelmäßig
  const nimm = (c, s, d, a) => {
    if (art[c] === FEST) return;
    if (art[c] === STOFF) { if (s < schwelle[c]) { schwelle[c] = s; dauer[c] = d; } return; }
    art[c] = STOFF; schwelle[c] = s; dauer[c] = d; rest[c] = a;
  };
  const kasten = (x0, y0, x1, y1, h0, h1) => {
    for (let j = Math.floor((y0 - Y0) / Z + 0.001); j <= Math.floor((y1 - Y0) / Z - 0.001); j++)
      for (let k = Math.max(0, Math.floor((h0 - H0) / Z + 0.001)); k <= Math.min(NH - 1, Math.floor((h1 - H0) / Z - 0.001)); k++)
        for (let i = Math.floor((x0 - X0) / Z + 0.001); i <= Math.floor((x1 - X0) / Z - 0.001); i++)
          if (i >= 0 && j >= 0 && i < NX && j < NY) art[i + k * REIHE + j * EBENE] = FEST;
  };
  yield;
  const oben = daten.raumhoehe, loch = [];
  for (const [x0, y0, x1, y1] of daten.waende) kasten(x0, y0, x1, y1, 0, oben);
  for (const [, x0, y0, x1, y1] of daten.tueren) { loch.push([x0, y0, x1, y1, 0, daten.tuerhoehe]); kasten(x0, y0, x1, y1, daten.tuerhoehe, oben); }
  for (const f of daten.fenster) { kasten(...f.rechteck, 0, f.bruestung); kasten(...f.rechteck, f.sturz, oben); }
  // Türöffnungen sind schmaler als das Raster gerundet wird, deshalb danach noch einmal freiräumen.
  for (const [x0, y0, x1, y1, h0, h1] of loch) for (let y = y0 - 0.02; y < y1 + 0.05; y += 0.05) for (let x = x0 + 0.05; x < x1 - 0.04; x += 0.05) for (let h = h0 + 0.05; h < h1 - 0.05; h += 0.05) art[zelle(x, h, y)] = LUFT;
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const x = X0 + (i + 0.5) * Z, y = Y0 + (j + 0.5) * Z;
    art[i + j * EBENE] = FEST;
    if (y < 9.04) art[i + (NH - 1) * REIHE + j * EBENE] = FEST;
    const [k0, b0] = [daten.raeume.Kueche, daten.raeume.Bad], fliese = (r) => x > r[0] && x < r[2] && y > r[1] && y < r[3];
    if (x > 0 && x < 8.6 && y > 0 && y < 8.74 && !fliese(b0) && !fliese(k0)) boden[i + j * EBENE] = 1; // Parkett glimmt mit
  }

  yield;
  let arbeit = 0;                                                             // Proben seit der letzten Pause
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), brennbar = einheiten.filter((e) => e.brennbar);
  for (const e of brennbar) {
    const zellen = new Map(), tuch = new Set();                                                 // Zelle: höchste Stelle des Teils darin
    let festes = 0, alles = 0;
    for (const { n, lage: w, nr } of e.netze) {
      const [s, d, asche] = artVon([n.material].flat()[0].name ?? ''), p = n.geometry.attributes.position, idx = n.geometry.index, zahl = idx ? idx.count : p.count;
      const ecken = new Float32Array(p.count * 3), h1 = HART.test([n.material].flat()[0].name ?? ''), weich = e.weiche.has(nr);
      for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i).applyMatrix4(w); ecken[i * 3] = a.x; ecken[i * 3 + 1] = a.y; ecken[i * 3 + 2] = -a.z; }
      arbeit += p.count * 2;
      for (let t = 0; t < zahl; t += 3) {
        const u = (idx ? idx.getX(t) : t) * 3, v = (idx ? idx.getX(t + 1) : t + 1) * 3, q = (idx ? idx.getX(t + 2) : t + 2) * 3;
        a.set(ecken[u], ecken[u + 1], ecken[u + 2]); b.set(ecken[v], ecken[v + 1], ecken[v + 2]); c.set(ecken[q], ecken[q + 1], ecken[q + 2]);
        const m = Math.max(1, Math.ceil(Math.sqrt(Math.max(a.distanceToSquared(b), b.distanceToSquared(c), a.distanceToSquared(c))) / 0.07));
        alles += m * m; if (h1) festes += m * m;
        for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) {
          const f = i / m, g = j / m, r = 1 - f - g, x = a.x * r + b.x * f + c.x * g, h = a.y * r + b.y * f + c.y * g, y = a.z * r + b.z * f + c.z * g;
          const I = (x - X0) / Z | 0, K = (h - H0) / Z | 0, J = (y - Y0) / Z | 0;
          if (!drin(I, Math.max(1, K), J)) continue;
          let o = I + Math.max(1, K) * REIHE + J * EBENE;
          // Bilder und Uhren stecken im Raster schon in der Wand, sie zählen zur Luft davor.
          if (art[o] === FEST) { const l = [1, -1, EBENE, -EBENE, REIHE, -REIHE].find((z) => art[o + z] !== FEST); if (l === undefined) continue; o += l; }
          nimm(o, s, d, asche);
          if (art[o] === STOFF && !(zellen.get(o) >= h)) zellen.set(o, h);
          if (weich) tuch.add(o);
        }
        if ((arbeit += m * m + 8) > 30000) { arbeit = 0; yield; }
      }
    }
    e.zellen = Int32Array.from(zellen.keys()); e.kante = Float32Array.from(zellen.values());
    e.hart = HARTES.test(e.name) || festes > alles * 0.6;
    for (const i of e.zellen) hart[i] |= e.hart && !tuch.has(i) ? 1 : 2;
  }
  yield;
  for (let i = 0; i < N; i++) hart[i] = hart[i] === 1 ? 1 : 0;                 // teilt es die Zelle mit Brennbarem, brennt sie
  const ort = new Int32Array(N);                    // Zelle, in der der Stoff gerade liegt. Weicht ab, sobald ein Möbel gefallen ist
  for (let i = 0; i < N; i++) ort[i] = i;
  const grenze = new Float32Array(N).fill(1), hoechstens = new Float32Array(N).fill(1); // so viel verbrennt höchstens, der Rest bleibt als Kohle liegen
  yield;
  for (let i = 0; i < N; i++) if (art[i] === STOFF) { schwelle[i] *= 0.65 + 0.7 * korn(i); dauer[i] *= 0.75 + 0.5 * korn(i + 7); }
  // Eine Tischplatte verkohlt und bricht, sie löst sich nicht in Fetzen auf.
  for (const e of brennbar) if (/tisch(?!lampe)/i.test(e.name)) { e.platte = true; for (const i of e.zellen) hoechstens[i] = grenze[i] = 0.32; }
  yield;
  const start = { schwelle: schwelle.slice(), dauer: dauer.slice() };
  for (let i = 0; i < N; i++) if (boden[i]) { start.schwelle[i] = 2.6 + 1.6 * korn(i); start.dauer[i] = 16 + 12 * korn(i + 3); }
  schwelle.set(start.schwelle); dauer.set(start.dauer);
  yield;
  // Flächen liegen oft am Rand einer Zelle. Die Nachbarn in der Luft zeigen deshalb die Werte der nächsten Zelle mit Stoff.
  const vertreter = new Int32Array(N).fill(-1), nachbarn = [-1, 1, REIHE, -REIHE, EBENE, -EBENE];
  for (let i = 0; i < N; i++) if (art[i]) vertreter[i] = i;
  yield;
  for (let runde = 0; runde < 2; runde++) {
    const vor = vertreter.slice();
    for (let i = EBENE; i < N - EBENE; i++) {
      if (vor[i] < 0) for (const n of nachbarn) if (vor[i + n] >= 0) { vertreter[i] = vor[i + n]; break; }
      if (i % 60000 === 0) yield;
    }
    yield;
  }
  let sichtbar = new Int32Array(N), n2 = 0;
  for (let i = 0; i < N; i++) if (vertreter[i] >= 0) sichtbar[n2++] = i;
  sichtbar = sichtbar.slice(0, n2);
  yield;
  const frei = new Uint8Array(N);                                             // hier kann eine Flamme heraus
  for (let i = EBENE; i < N - EBENE; i++) { if (art[i] !== LUFT || boden[i]) for (const n of nachbarn) if (n !== -REIHE && art[i + n] === LUFT) { frei[i] = 1; break; } if (i % 60000 === 0) yield; }
  for (let i = 0; i < N; i++) if (boden[i] && art[i + REIHE] === LUFT) frei[i] = 1;
  yield;
  const flaechen = [], stoffe = [], russt = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (art[i] === STOFF && !hart[i]) stoffe.push(i);
  // Ruß nimmt an, was nicht brennt. Auch die Wand hinter Möbeln, man sieht sie, wenn sie fort sind.
  yield;
  for (let i = EBENE; i < N - EBENE; i++) {
    let nimmt = hart[i];
    if (!nimmt && art[i] === FEST) { nimmt = frei[i]; for (const n of nachbarn) if (art[i + n] !== FEST) nimmt = 1; }
    if (nimmt) { russt[i] = 1; flaechen.push(i); }
    if (i % 60000 === 0) yield;
  }
  // Ecken im Mauerwerk zeigen ihren Nachbarn, sonst bliebe dort ein heller Streifen.
  for (let i = EBENE; i < N - EBENE; i++) if (art[i] === FEST && !russt[i]) for (const n of nachbarn) if (russt[i + n]) { vertreter[i] = i + n; break; }

  yield;
  // ---------- Licht des Feuers: gröberes Raster, in dem sich die Helligkeit durch die Luft ausbreitet ----------
  const LX = 47, LH = 14, LY = 55, LN = LX * LH * LY, licht = new Float32Array(LN), quelle = new Float32Array(LN), dunst = new Float32Array(LN), zu = new Uint8Array(LN);
  const wurzel = new Float32Array(LN), durch = new Float32Array(LN), breit = new Float32Array(NX * LH * LY), hoch = new Float32Array(NX * NH * LY);
  for (let j = 0; j < LY; j++, j % 12 || (yield)) for (let k = 0; k < LH; k++) for (let i = 0; i < LX; i++) {
    let voll = 0, stoff = 0;
    for (const [p, q, r] of [[0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 1], [0, 1, 0], [1, 1, 0], [0, 1, 1], [1, 1, 1]]) {
      const x = i * 2 + p, h = k * 2 + q, y = j * 2 + r;
      if (x < NX && h < NH && y < NY && art[x + h * REIHE + y * EBENE] === FEST) voll++; else if (x < NX && h < NH && y < NY && art[x + h * REIHE + y * EBENE] === STOFF) stoff++;
    }
    durch[i + k * LX + j * LX * LH] = 0.152 * (1 - 0.055 * stoff);            // hinter Möbeln wird es dunkler
    zu[i + k * LX + j * LX * LH] = voll >= 5 ? 1 : 0;
  }
  // Eine geschlossene Tür hält den Feuerschein zurück.
  const oeffnung = new Map(daten.tueren.map(([name, x0, y0, x1, y1]) => {
    const quer = x1 - x0 > y1 - y0, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, liste = new Set();
    for (let a = 0.05; a < (quer ? x1 - x0 : y1 - y0); a += 0.1) for (let h = 0.05; h < daten.tuerhoehe; h += 0.1) {
      const x = quer ? x0 + a : mx, y = quer ? my : y0 + a, c2 = ((x - X0) / Z >> 1) + ((h - H0) / Z >> 1) * LX + ((y - Y0) / Z >> 1) * LX * LH;
      if (!zu[c2]) liste.add(c2);
    }
    return [name.replace('T_', ''), [...liste]];
  }));
  const lichtzelle = (i) => (i % NX >> 1) + (Math.max(1, (i / REIHE | 0) % NH >> 1) * LX) + ((i / EBENE | 0) >> 1) * LX * LH;
  function verteileLicht(schritte) {
    const S = LX, E = LX * LH;
    for (let r = 0; r < schritte; r++) {
      const vor = r % 2 === 0;
      for (let m = 0; m < LN - 2 * E; m++) {
        const i = vor ? E + m : LN - E - 1 - m, x = i % LX;
        if (zu[i] || x === 0 || x === LX - 1) { licht[i] = 0; continue; }
        licht[i] = quelle[i] + durch[i] * (licht[i - 1] + licht[i + 1] + (licht[i - S] || 0) + (licht[i + S] || 0) + licht[i - E] + licht[i + E]);
      }
    }
  }

  // ---------- Brennen ----------
  const brennt = [], glimmt = [];
  // Türen sind beweglich: hier sagt, welche Zelle des Türblatts gerade in einer Zelle des Raums steht, fort, was aus seiner Zelle weg ist.
  const hier = new Int32Array(N).fill(-1), fort = new Uint8Array(N);
  let loescht = 0;                                                            // Sekunden seit dem Löschen
  const geschuetzt = (i) => !!zone?.da && zone.zelle(i % NX + (i / EBENE | 0) * NX) < 0;
  let zeit = 0, uebrig = 0, geaendert = false, verbrannt = 0;
  const asche = new Float32Array(NX * NY), ereignisse = [];
  const wurf = Math.random;
  const aus = () => { hitze.fill(0); kohle.fill(0); glut.fill(0); weg.fill(0); grenze.set(hoechstens); alter.fill(0); zustand.fill(0); licht.fill(0); quelle.fill(0); dunst.fill(0); asche.fill(0); schwelle.set(start.schwelle); dauer.set(start.dauer); for (let i = 0; i < N; i++) ort[i] = i; hier.fill(-1); fort.fill(0); brennt.length = glimmt.length = 0; ereignisse.length = 0; zeit = uebrig = verbrannt = loescht = naechstes = leer = 0; herd = null; geaendert = true; };
  const kannBrennen = (i) => ((art[i] === STOFF && !hart[i]) || boden[i]) && zustand[i] === 0;
  function zuende(i) { if (loescht || !kannBrennen(i) || geschuetzt(ort[i])) return false; zustand[i] = 1; alter[i] = 0; brennt.push(i); return true; }
  function waerme(i, m) {
    if (loescht || geschuetzt(ort[i])) return;
    if (kannBrennen(i)) { hitze[i] += m; kohle[i] = Math.min(0.36, Math.max(kohle[i], hitze[i] / schwelle[i] * 0.34)); if (hitze[i] >= schwelle[i]) zuende(i); }
    else if (russt[i]) kohle[i] = Math.min(0.9, kohle[i] + m * 0.08);
  }

  // Ein Strahl durch das Raster. Ergebnis: getroffene Zelle oder -1
  function strahl(i, dx, dh, dy, weit) {
    let x = i % NX + 0.5, h = (i / REIHE | 0) % NH + 0.5, y = (i / EBENE | 0) + 0.5;
    for (let s = 1; s <= weit; s++) {
      x += dx; h += dh; y += dy;
      if (!drin(x | 0, h | 0, y | 0)) return h >= NH - 1 && y < NY ? (x | 0) + (NH - 1) * REIHE + (y | 0) * EBENE : h < 1 && x > 0 && x < NX && y > 0 && y < NY ? (x | 0) + (y | 0) * EBENE : -1;
      let c2 = (x | 0) + (h | 0) * REIHE + (y | 0) * EBENE;
      if (hier[c2] >= 0) c2 = hier[c2]; else if (art[c2] === LUFT || fort[c2]) continue;
      if (c2 === i) continue;
      if (zustand[c2] === 0 || art[c2] === FEST || russt[c2]) return c2;
      if (wurf() < 0.35) return c2;                                           // brennt schon und schirmt ab
    }
    return -1;
  }
  const kraftVon = (i) => { const t = alter[i] / dauer[i]; return Math.min(1, alter[i] * 0.5) * Math.min(1, (1 - t) * 1.7) * (boden[i] ? 0.35 : 1); };

  // Flammen schlagen nur aus dem, was gerade brennt. Ist das Holz außen verkohlt, bleibt Glut.
  const flammt = (i) => (zustand[i] !== 1 ? 0 : Math.min(1, alter[i] * 0.6) * Math.max(0, Math.min(1, (11 + 6 * korn(i + 3) - alter[i]) / 5)) * Math.min(1, (1 - alter[i] / dauer[i]) * 2.5) * (boden[i] ? 0.3 : 1));

  // ---------- Glutnester ----------
  // An einer Wand, einer Tür oder an Margaretes freiem Weg ginge das Feuer sonst aus, obwohl ringsum noch alles steht. Solange etwas brennen kann,
  // zündet Glut deshalb das Nächstgelegene wieder an: selten bei großem Feuer, bald, wenn es fast aus ist.
  let herd = null, naechstes = 0, leer = 0;                                   // herd: wo zuletzt etwas brannte, null: Es schwelt nichts mehr
  const xy = (i) => [i % NX, (i / REIHE | 0) % NH, i / EBENE | 0];
  function nest(i, r = 2.3) {
    const [x, h, y] = xy(i), w = Math.ceil(r);
    let zahl = 0;
    for (let b = -w; b <= w; b++) for (let k = -w; k <= w; k++) for (let a = -w; a <= w; a++) if (a * a + b * b + k * k <= r * r && h + k >= 0 && drin(x + a, Math.max(1, h + k), y + b) && zuende(i + a + k * REIHE + b * EBENE)) zahl++;
    return zahl;
  }
  // Durch eine Wand geht es zuletzt. Erst kommt, was im selben Zimmer oder durch die Tür zu erreichen ist.
  function wandZwischen([a, , b], x, y) {
    const n = Math.max(Math.abs(x - a), Math.abs(y - b)), k = 10 * REIHE;
    for (let s = 1; s < n; s++) if (art[(a + (x - a) * s / n | 0) + k + (b + (y - b) * s / n | 0) * EBENE] === FEST) return 900;
    return 0;
  }
  function schwele() {
    const n = brennt.length, quellen = [];
    for (let k = 0; k < 10; k++) { const l = glimmt.length && (k % 2 || !n) ? glimmt : brennt; if (l.length) quellen.push(xy(ort[l[(wurf() * l.length) | 0]])); }
    if (quellen.length) herd = quellen[0]; else quellen.push(herd);
    let best = 1e9, ziel = -1, von = null;
    for (let k = 0; k < 700; k++) {
      const i = stoffe[(wurf() * stoffe.length) | 0];
      if (!kannBrennen(i) || geschuetzt(ort[i])) continue;
      const [x, h, y] = xy(ort[i]);
      for (const q of quellen) { let d = (x - q[0]) ** 2 + (y - q[2]) ** 2 + 0.4 * (h - q[1]) ** 2; if (d < best && (d += wandZwischen(q, x, y)) < best) { best = d; ziel = i; von = q; } }
    }
    naechstes = zeit + (n < 80 ? 1.2 : n < 400 ? 2.5 : 5) * (0.7 + 0.6 * wurf());
    if (ziel < 0) { if (++leer > 6 && !n) herd = null; return; }
    leer = 0;
    const [x, h, y] = von, weit = Math.hypot(xy(ort[ziel])[0] - x, xy(ort[ziel])[2] - y) * Z;
    if (weit > 0.4 && weit < 3) ereignisse.push({ art: 'funke', von: mitte(x + h * REIHE + y * EBENE), nach: mitte(ort[ziel]), hoch: 0.3 + 0.2 * wurf(), dauer: 0.35 + weit * 0.28 });
    nest(ziel);
  }

  function takt() {
    zeit += TAKT;
    if (herd && !loescht && brennt.length < 1500 && zeit >= naechstes) schwele();
    // Gelöscht geht das Feuer nicht auf einen Schlag aus, sondern Stelle für Stelle in etwa vier Sekunden.
    if (loescht) loescht += TAKT;
    for (let n = brennt.length - 1; n >= 0; n--) {
      if (loescht && wurf() < TAKT / Math.max(0.15, 4 - loescht) * 1.6) { const i = brennt[n]; zustand[i] = 2; brennt[n] = brennt[brennt.length - 1]; brennt.pop(); glimmt.push(i); continue; }
      const i = brennt[n], t = (alter[i] += TAKT) / dauer[i], f = kraftVon(i);
      if (geschuetzt(ort[i])) { zustand[i] = 2; brennt[n] = brennt[brennt.length - 1]; brennt.pop(); glimmt.push(i); continue; } // Margarete kommt hierher
      // Dicht hinter der Front glüht es, danach ist das Holz schwarz und nur noch stellenweise heiß.
      kohle[i] = Math.min(1, Math.max(kohle[i], 0.36 + alter[i] * 0.13));
      glut[i] = Math.min(1, alter[i] * 0.7) * (0.22 + 0.78 * Math.exp(-Math.max(0, alter[i] - 2.5) / 4.5)) * (0.45 + 0.55 * korn(i));
      if (!boden[i]) {
        const neu = Math.max(0, Math.min(grenze[i], (t - 0.34) / 0.64)), mehr = neu - weg[i];
        if (mehr > 0) { weg[i] = neu; const o = ort[i]; asche[(o % NX) + (o / EBENE | 0) * NX] += mehr * rest[i]; verbrannt += mehr; }
      }
      if (t >= 1) { zustand[i] = 2; brennt[n] = brennt[brennt.length - 1]; brennt.pop(); glimmt.push(i); continue; }
      if (loescht || wurf() > 0.85 * f) continue;
      const w = wurf();
      let dx = wurf() * 2 - 1, dy = wurf() * 2 - 1, dh, weit, stark = 0.3;
      if (w < 0.56) { dh = wurf() * 2 - 0.75; const l = Math.hypot(dx, dy, dh) || 1; dx /= l; dy /= l; dh /= l; weit = 2; } // die Nachbarn
      else if (w < 0.8) { dx *= 0.35; dy *= 0.35; dh = 1; weit = 7; stark = 0.24; } // heißes Gas steigt
      else if (w < 0.95) { const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; dh = wurf() * 0.6 - 0.15; weit = 5; stark = 0.13; }
      else { dx *= 0.4; dy *= 0.4; dh = -1; weit = 14; stark = 0.26; }         // Brennendes fällt herunter
      const ziel = strahl(ort[i], dx, dh, dy, weit);
      if (ziel >= 0) {
        waerme(ziel, stark);
        if (art[ziel] === FEST && !boden[ziel]) for (const m of nachbarn) if (art[ziel + m] === FEST && frei[ziel + m] && Math.abs(m) !== quer(dx, dh, dy)) kohle[ziel + m] = Math.min(0.9, kohle[ziel + m] + stark * 0.03);
      }
    }
    for (let n = glimmt.length - 1; n >= 0; n--) {
      const i = glimmt[n];
      glut[i] *= loescht ? 0.93 : 0.988;
      if (glut[i] < 0.01) { glut[i] = 0; glimmt[n] = glimmt[glimmt.length - 1]; glimmt.pop(); }
    }
    // Ein großer Funke fliegt weiter und zündet, wo er landet.
    if (!loescht && brennt.length > 60 && wurf() < Math.min(0.02, brennt.length / 60000)) funke(ort[brennt[(wurf() * brennt.length) | 0]], wurf() * 6.283, 0.8 + 2.2 * wurf());
    // Strahlungshitze: Steht der Raum in Flammen, entzündet sich auch, was kein Funke trifft.
    if (!loescht && brennt.length > 250) for (let n = 0; n < 500; n++) {
      const i = stoffe[(wurf() * stoffe.length) | 0], hell = licht[(i % NX >> 1) + (Math.max(1, (i / REIHE | 0) % NH >> 1) * LX) + ((i / EBENE | 0) >> 1) * LX * LH];
      if (hell > 0.22) waerme(i, Math.min(0.16, (hell - 0.22) * 0.4));
    }
    // Ruß verläuft weich über Wand, Decke und Boden.
    for (let n = 0; n < 1600; n++) {
      const i = flaechen[(wurf() * flaechen.length) | 0];
      let summe = 0, zahl = 0;
      for (const m of nachbarn) if (russt[i + m]) { summe += kohle[i + m]; zahl++; }
      if (zahl) kohle[i] += 0.45 * Math.max(boden[i] ? 0 : -0.12, summe / zahl - kohle[i]);

    }
    geaendert = true;
  }
  // Achse, auf der der Strahl die Wand trifft. In diese Richtung breitet sich der Ruß nicht aus, sonst käme er drüben heraus.
  const quer = (dx, dh, dy) => { const a = Math.abs(dx), h = Math.abs(dh), y = Math.abs(dy); return h > a && h > y ? REIHE : a > y ? 1 : EBENE; };
  function funke(i, winkel, weit) {
    const x = i % NX + 0.5, h = (i / REIHE | 0) % NH + 0.5, y = (i / EBENE | 0) + 0.5, n = weit / Z, dx = Math.cos(winkel), dy = Math.sin(winkel), hoch = 4 + wurf() * 6;
    for (let s = 1; s <= n * 1.8; s++) {
      const t = s / n, X = x + dx * s, Y = y + dy * s, H = Math.min(NH - 2, h + 4 * hoch * t * (1 - t) + (t > 1 ? -(t - 1) * 30 : 0));
      if (X < 1 || Y < 1 || X >= NX - 1 || Y >= NY - 1) return;
      const ende = H < 1 || art[(X | 0) + (H | 0) * REIHE + (Y | 0) * EBENE] !== LUFT;
      if (!ende || s < 4) continue;
      const c2 = (X | 0) + Math.max(0, H | 0) * REIHE + (Y | 0) * EBENE;
      ereignisse.push({ art: 'funke', von: mitte(i), nach: mitte(c2), hoch: hoch * Z, dauer: 0.35 + weit * 0.28 });
      waerme(c2, 1.3);
      return;
    }
  }
  const mitte = (i) => [X0 + (i % NX + 0.5) * Z, Y0 + ((i / EBENE | 0) + 0.5) * Z, H0 + ((i / REIHE | 0) % NH + 0.5) * Z];

  yield;
  return {
    art, boden, hart, ort, lichtzelle, flammt, kohle, glut, weg, zustand, vertreter, frei, brennt, licht, asche, ereignisse, LX, LH, LY, mitte, kraftVon, brennbar,
    get zeit() { return zeit; }, get verbrannt() { return verbrannt; },
    get aktiv() { return brennt.length > 0 || glimmt.length > 0 || !!herd; },
    get geaendert() { const g = geaendert; geaendert = false; return g; },
    aus,
    entzuende(x, y, h, r = 0.22) {
      loescht = 0;
      let zahl = 0, nah = -1, best = 2.5;                                      // steht dort nichts Brennbares, fängt das Nächste an
      for (let j = Math.max(0, (y - Y0 - 2.5) / Z | 0); j <= Math.min(NY - 1, (y - Y0 + 2.5) / Z | 0); j++) for (let k = 0; k < NH; k++) for (let i = Math.max(0, (x - X0 - 2.5) / Z | 0); i <= Math.min(NX - 1, (x - X0 + 2.5) / Z | 0); i++) {
        const c2 = i + k * REIHE + j * EBENE;
        if (!kannBrennen(c2) || geschuetzt(c2)) continue;
        const e = Math.hypot(X0 + (i + 0.5) * Z - x, Y0 + (j + 0.5) * Z - y, H0 + (k + 0.5) * Z - h);
        if (e < r && zuende(c2)) zahl++; else if (e < best) { best = e; nah = c2; }
      }
      if (zahl < 4 && nah >= 0) zahl += nest(nah);
      if (zahl) { herd = xy(nah >= 0 ? nah : zelle(x, h, y)); naechstes = zeit + 2; }
      return zahl;
    },
    // Ein zusammengebrochenes Teil brennt in höchstens zwanzig Sekunden aus, ohne Sprung: Der erreichte Stand bleibt.
    // rest: Anteil, der dabei verbrennt. Was darunter liegt, bleibt als Kohle zurück.
    zerfalle(zellen, rest = 1) {
      for (const i of zellen) grenze[i] = Math.max(weg[i], rest);
      if (loescht) return;
      for (const i of zellen) {
        if (zustand[i] === 0 && zuende(i)) dauer[i] = 14 + 8 * wurf();
        else if (zustand[i] === 1) { const uebrig = dauer[i] - alter[i], ziel = 9 + 9 * wurf(); if (uebrig > ziel) { const t = alter[i] / dauer[i]; dauer[i] = ziel / (1 - t); alter[i] = t * dauer[i]; } }
      }
    },
    loesche() { if (!loescht) loescht = TAKT; herd = null; },
    get geloescht() { return loescht > 0; },

    // Türblatt e steht woanders als in Ruhe. nach: Feld mit der Zelle im Raum für jede seiner Zellen, null: wieder in Ruhe
    versetze(e, nach) {
      for (const c2 of e.steht ?? []) hier[c2] = -1;
      for (const i of e.zellen) fort[i] = nach ? 1 : 0;
      e.steht = nach;
      if (nach) nach.forEach((c2, n) => { if (art[c2] !== FEST) hier[c2] = e.zellen[n]; });
    },
    tuer(name, geschlossen) { for (const i of oeffnung.get(name) ?? []) zu[i] = geschlossen ? 1 : 0; },
    schritt(dt) { uebrig = Math.min(uebrig + dt, TAKT * 6); let n = 0; while (uebrig >= TAKT) { uebrig -= TAKT; if (brennt.length || glimmt.length || herd) { takt(); n++; } } return n; },
    // Werte für die Grafikkarte: r verkohlt, g glüht, b verbrannt
    // russ: Wie tief der Rauch über jedem Fleck des Grundrisses gestanden hat. Das passt in den Kanal für Verbranntes ganz oben in der Decke, die nicht brennt.
    schreibe(ziel, russ) {
      for (let k = 0; k < sichtbar.length; k++) {
        const n = sichtbar[k] * 4, v = vertreter[sichtbar[k]];
        ziel[n] = kohle[v] * 255; ziel[n + 1] = glut[v] * 255; ziel[n + 2] = weg[v] * 255;
      }
      for (let j = 0, c = 0; j < NY; j++) for (let i = 0; i < NX; i++, c++) ziel[(i + (NH - 1) * REIHE + j * EBENE) * 4 + 2] = Math.min(1, russ[c] / 1.6) * 255;
    },
    // Helligkeit im vierten Kanal, vom groben Raster weich auf das feine gebracht. So reicht eine Textur für beides.
    schreibeLicht(ziel, schritte = 4) {
      quelle.fill(0);
      for (const i of brennt) { const q = lichtzelle(ort[i]); quelle[q] = Math.min(0.42, quelle[q] + 0.075 * kraftVon(i)); }
      for (const i of glimmt) { const q = lichtzelle(ort[i]); quelle[q] = Math.min(0.42, quelle[q] + 0.004 * glut[i]); }
      verteileLicht(schritte);
      const S = LX, E = LX * LH, unten = (i, n) => Math.max(0, Math.min(n - 2, (i - 1) >> 1)), teil = (i) => (i === 0 ? 0 : i % 2 ? 0.25 : 0.75);
      for (let i = 0; i < LN; i++) wurzel[i] = Math.min(255, 255 * Math.sqrt(licht[i] * 0.5));
      for (let j = 0, z = 0; j < LY; j++) for (let k = 0; k < LH; k++) for (let i = 0, o = k * S + j * E; i < NX; i++, z++) { const a = o + unten(i, LX), f = teil(i); breit[z] = wurzel[a] * (1 - f) + wurzel[a + 1] * f; }
      for (let j = 0, z = 0; j < LY; j++) for (let k = 0; k < NH; k++) { const a = (unten(k, LH) + j * LH) * NX, f = teil(k); for (let i = 0; i < NX; i++, z++) hoch[z] = breit[a + i] * (1 - f) + breit[a + i + NX] * f; }
      for (let j = 0, z = 3; j < NY; j++) { const a = unten(j, LY) * EBENE, f = teil(j); for (let i = 0; i < EBENE; i++, z += 4) ziel[z] = hoch[a + i] * (1 - f) + hoch[a + i + EBENE] * f; }
    },
  };
}
