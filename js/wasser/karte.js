// Karte des Bodens, abgeleitet aus wohnung.json und dem Modell: Wo darf Wasser stehen, wo bremst ein Türspalt, wo liegt ein Teppich,
// welche Möbel stehen im Weg? Gerechnet wird im Grundriss (x, y). Zeilen laufen in y.
import * as THREE from 'three';

export const WAND = 0, FLIESE = 1, HOLZ = 2, TEPPICH = 3;
const RAND = 3;                                                               // Zellen Luft um die Wohnung

// stuecke: [{ name, tief, netze: [{ geometrie, lage }] }], tief ist die Unterkante, lage die Matrix im Raum
// Kommt in kleinen Happen, damit der Aufbau nebenher läuft, ohne dass ein Bild hängt. Das Ergebnis ist der letzte Wert.
export function* neueKarte({ daten, stuecke, zelle = 0.05 }) {
  const [B, T] = daten.innenmass, nx = Math.ceil(B / zelle) + 2 * RAND, ny = Math.ceil(T / zelle) + 2 * RAND, x0 = -RAND * zelle, y0 = -RAND * zelle, N = nx * ny;
  const art = new Uint8Array(N), tuer = new Int8Array(N).fill(-1), teppich = new Int8Array(N).fill(-1), moebel = new Uint8Array(N);
  const drin = ([a, b, c, d], x, y) => x >= a && x < c && y >= b && y < d;
  const { Bad, Kueche } = daten.raeume, tueren = daten.tueren.filter(([n]) => !/Wohnungstuer|Balkon/.test(n)); // die beiden nach draußen sind dicht
  const raeume = Object.values(daten.raeume);
  for (let j = 0; j < ny; j++, yield) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) * zelle, y = y0 + (j + 0.5) * zelle, c = i + j * nx;
    if (raeume.some((r) => drin(r, x, y))) art[c] = drin(Bad, x, y) || drin(Kueche, x, y) ? FLIESE : HOLZ;
    const t = tueren.findIndex(([, a, b, d, e]) => drin([a + 0.03, b, d - 0.03, e], x, y));  // 3 cm Zarge je Seite
    if (t >= 0) { art[c] = HOLZ; tuer[c] = t; }
    if (daten.waende.some((w) => drin(w, x, y))) art[c] = WAND;
  }

  // Punkte auf allen Dreiecken, die dem Boden nahe kommen
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  function* taste(netze, unten, oben, tu) {
    for (const { geometrie, lage: w } of netze) {
      const p = geometrie.attributes.position, idx = geometrie.index, zahl = idx ? idx.count : p.count;
      for (let t = 0; t < zahl; t += 3) {
        if (t % 600 === 0) yield;
        const [u, v, q] = idx ? [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)] : [t, t + 1, t + 2];
        a.fromBufferAttribute(p, u).applyMatrix4(w); b.fromBufferAttribute(p, v).applyMatrix4(w); d.fromBufferAttribute(p, q).applyMatrix4(w);
        if (Math.min(a.y, b.y, d.y) > oben || Math.max(a.y, b.y, d.y) < unten) continue;
        const m = Math.min(300, Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(d), a.distanceTo(d)) / (zelle * 0.6))));
        for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) {
          const f = i / m, g = j / m, r = 1 - f - g, h = a.y * r + b.y * f + d.y * g;
          if (h < unten || h > oben) continue;
          const I = Math.floor((a.x * r + b.x * f + d.x * g - x0) / zelle), J = Math.floor((-(a.z * r + b.z * f + d.z * g) - y0) / zelle);
          if (I >= 0 && J >= 0 && I < nx && J < ny) tu(I + J * nx);
        }
      }
    }
  }
  const teppiche = [];
  for (const { name, tief, netze } of stuecke) {
    if (/Teppich|Laeufer|orleger/.test(name)) {
      const nr = teppiche.length;
      teppiche.push({ name, zellen: 0 });
      yield* taste(netze, -0.01, 0.03, (c) => { if (art[c] && teppich[c] < 0) { teppich[c] = nr; art[c] = TEPPICH; teppiche[nr].zellen++; } });
    } else if (tief < 0.03) yield* taste(netze, 0.003, 0.035, (c) => { moebel[c] = 1; });
  }
  for (let c = 0; c < N; c++) if (moebel[c] && art[c] !== TEPPICH && tuer[c] < 0) art[c] = WAND; // auf dem Teppich saugt auch, was unter dem Tischbein liegt
  return { nx, ny, N, zelle, x0, y0, art, tuer, teppich, moebel, teppiche, tueren: tueren.map(([n]) => n), bei: (x, y) => { const i = Math.floor((x - x0) / zelle), j = Math.floor((y - y0) / zelle); return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : i + j * nx; } };
}
