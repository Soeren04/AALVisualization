// Starre Körper für alles, was im Brand kippt, fällt oder rutscht. Jedes Teil ist ein Quader mit einigen Punkten auf der Oberfläche.
// Die Punkte stoßen an Boden, Wände, stehende Möbel und an den Träger, von dem etwas herunterrutscht. Umkippen, Aufprall und
// Nachfedern ergeben sich daraus, nichts davon ist eine fertige Kurve. Gerechnet wird in Weltkoordinaten (y nach oben, z = -Grundriss).
import { Z, X0, Y0, NX, NY } from './feld.js?v=2dbea4fb4c';

const G = 9.81, FUGE = 0.003, FEDERN = 0.24, MAXPUNKTE = 48;
export const TEILSCHRITT = 1 / 120;

// stuetze(x, h, z, k): { nr, tief } eines stehenden Möbels, in dessen Oberkante der Punkt steckt, sonst null
// hoehe(x, z): so hoch liegt dort schon etwas. zone: was frei bleibt (zone.js), ihr Rand hält wie eine Wand
export function neueKoerper({ daten, stuetze, hoehe = () => 0, zone }) {
  // ---------- Wände, Stürze, Brüstungen und der Rand des Balkons ----------
  const [bx0, by0, bx1, by1] = daten.balkon, D = 0.3, oben = daten.raumhoehe, tuer = daten.tuerhoehe, fest = [];
  const dazu = ([x0, y0, x1, y1], h0, h1) => fest.push([x0, x1, -y1, -y0, h0, h1]);
  for (const w of daten.waende) dazu(w, -1, 9);
  for (const [, ...r] of daten.tueren) dazu(r, tuer, 9);
  for (const f of daten.fenster) { dazu(f.rechteck, -1, f.bruestung); dazu(f.rechteck, f.sturz, 9); }
  dazu([bx0 - D, by0, bx0, by1 + D], -1, 9); dazu([bx1, by0, bx1 + D, by1 + D], -1, 9); dazu([bx0, by1, bx1, by1 + D], -1, 9);
  // Je Feld des Grundrisses steht bereit, was dort im Weg sein kann.
  const nah = new Array(NX * NY).fill(null);
  fest.forEach((f, n) => {
    for (let j = Math.max(0, (-f[3] - Y0) / Z | 0); j <= Math.min(NY - 1, (-f[2] - Y0) / Z | 0); j++) for (let i = Math.max(0, (f[0] - X0) / Z | 0); i <= Math.min(NX - 1, (f[1] - X0) / Z | 0); i++) (nah[i + j * NX] ??= []).push(n);
  });
  const boden = (z) => (z < -9.04 ? -0.01 : 0);

  // ---------- Berührungen, jedes Bild wiederverwendet ----------
  const K = Array.from({ length: MAXPUNKTE }, () => ({ rx: 0, ry: 0, rz: 0, nx: 0, ny: 0, nz: 0, ux: 0, uy: 0, uz: 0, ziel: 0, masse: 0, quer: 0, j: 0, tx: 0, ty: 0, tz: 0, mu: 0, prall: 0 }));
  let zahl = 0;
  const A = new Float64Array(6);                                              // Kehrwert der Trägheit in Weltachsen: xx yy zz xy xz yz
  function beruehrt(k, h, rx, ry, rz, nx, ny, nz, luecke, ux, uy, uz, mu) {
    if (zahl >= MAXPUNKTE) return;
    const c = K[zahl++];
    c.rx = rx; c.ry = ry; c.rz = rz; c.nx = nx; c.ny = ny; c.nz = nz; c.ux = ux; c.uy = uy; c.uz = uz; c.mu = mu; c.j = c.tx = c.ty = c.tz = 0;
    const a = ry * nz - rz * ny, b = rz * nx - rx * nz, d = rx * ny - ry * nx;
    c.masse = 1 / (1 + a * a * A[0] + b * b * A[1] + d * d * A[2] + 2 * (a * b * A[3] + a * d * A[4] + b * d * A[5]));
    c.quer = 1 / (1 + (rx * rx + ry * ry + rz * rz) * k.imax);
    const vn = (k.vx + k.wy * rz - k.wz * ry - ux) * nx + (k.vy + k.wz * rx - k.wx * rz - uy) * ny + (k.vz + k.wx * ry - k.wy * rx - uz) * nz;
    c.ziel = luecke > 0 ? -luecke / h : Math.min(0.5, Math.max(0, -luecke - FUGE) * 0.12 / h);
    c.prall = 0;
    if (vn < -0.7) { c.prall = -FEDERN * vn; k.stoss = Math.max(k.stoss, -vn); }
  }
  function stosse(k, c, jx, jy, jz) {
    k.vx += jx; k.vy += jy; k.vz += jz;
    const a = c.ry * jz - c.rz * jy, b = c.rz * jx - c.rx * jz, d = c.rx * jy - c.ry * jx;
    k.wx += A[0] * a + A[3] * b + A[4] * d; k.wy += A[3] * a + A[1] * b + A[5] * d; k.wz += A[4] * a + A[5] * b + A[2] * d;
  }
  function drehung(k) {
    const { qx: x, qy: y, qz: z, qw: w, R } = k;
    R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - w * z); R[2] = 2 * (x * z + w * y);
    R[3] = 2 * (x * y + w * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - w * x);
    R[6] = 2 * (x * z - w * y); R[7] = 2 * (y * z + w * x); R[8] = 1 - 2 * (x * x + y * y);
  }

  // Ein Teilschritt. h höchstens 1/60 s
  function teil(k, h) {
    const { R, P } = k, t = k.traeger;
    k.vy -= G * h; k.stoss = k.auf = 0; k.t += h;
    const { ix, iy, iz } = k;
    A[0] = R[0] * R[0] * ix + R[1] * R[1] * iy + R[2] * R[2] * iz; A[1] = R[3] * R[3] * ix + R[4] * R[4] * iy + R[5] * R[5] * iz; A[2] = R[6] * R[6] * ix + R[7] * R[7] * iy + R[8] * R[8] * iz;
    A[3] = R[0] * R[3] * ix + R[1] * R[4] * iy + R[2] * R[5] * iz; A[4] = R[0] * R[6] * ix + R[1] * R[7] * iy + R[2] * R[8] * iz; A[5] = R[3] * R[6] * ix + R[4] * R[7] * iy + R[5] * R[8] * iz;
    zahl = 0;
    const voraus = 0.001 + 2 * h * Math.hypot(k.vx, k.vy, k.vz);              // Ecken, die im nächsten Teilschritt aufsetzen könnten
    for (let i = 0; i < P.length; i += 3) {
      const px = P[i], py = P[i + 1], pz = P[i + 2];
      if (py !== py) continue;                                                // NaN: Dieses Bein ist schon weggebrannt
      const rx = R[0] * px + R[1] * py + R[2] * pz, ry = R[3] * px + R[4] * py + R[5] * pz, rz = R[6] * px + R[7] * py + R[8] * pz;
      const x = k.x + rx, y = k.y + ry, z = k.z + rz, luft = y - boden(z) - k.grund - (k.ohne ? hoehe(x, z) : 0);
      if (luft < voraus) beruehrt(k, h, rx, ry, rz, 0, 1, 0, luft, 0, 0, 0, 0.55);
      else {
        const s = stuetze(x, y, z, k);
        if (s && s.tief > k.dulde) { beruehrt(k, h, rx, ry, rz, 0, 1, 0, k.dulde - s.tief, 0, 0, 0, 0.45); k.auf = s.nr; }
      }
      if (t) {                                                                // auf dem Träger, der selbst gerade kippt oder absackt
        const a = x - t.x, b = y - t.y, c = z - t.z, T = t.R, lx = T[0] * a + T[3] * b + T[6] * c, ly = T[1] * a + T[4] * b + T[7] * c, lz = T[2] * a + T[5] * b + T[8] * c;
        const tief = t.oy + t.hy - ly;
        if (tief > -0.002 && tief < 0.12 && T[4] > 0.35 && Math.abs(lx - t.ox) < t.hx && Math.abs(lz - t.oz) < t.hz)
          beruehrt(k, h, rx, ry, rz, T[1], T[4], T[7], -tief, t.vx + t.wy * c - t.wz * b, t.vy + t.wz * a - t.wx * c, t.vz + t.wx * b - t.wy * a, 0.35);
      }
      const luecke = zone.da && y < 2.3 ? zone.bei(x, -z) : 1;
      if (luecke < 0) {
        const a = zone.bei(x + 0.05, -z) - zone.bei(x - 0.05, -z), c = zone.bei(x, -z + 0.05) - zone.bei(x, -z - 0.05), g = Math.hypot(a, c) || 1;
        beruehrt(k, h, rx, ry, rz, a / g, 0, c / g, luecke, 0, 0, 0, 0.1);
      }
      const liste = nah[Math.max(0, Math.min(NX - 1, (x - X0) / Z | 0)) + Math.max(0, Math.min(NY - 1, (-z - Y0) / Z | 0)) * NX];
      if (liste) for (const n of liste) {
        const f = fest[n];
        if (x <= f[0] || x >= f[1] || z <= f[2] || z >= f[3] || y <= f[4] || y >= f[5] || k.frei?.includes(n)) continue;
        const a = x - f[0], b = f[1] - x, c = z - f[2], d = f[3] - z, o = f[5] < 8 ? f[5] - y : 9, m = Math.min(a, b, c, d, o);
        if (m === o) beruehrt(k, h, rx, ry, rz, 0, 1, 0, -m, 0, 0, 0, 0.3);
        else beruehrt(k, h, rx, ry, rz, m === a ? -1 : m === b ? 1 : 0, 0, m === c ? -1 : m === d ? 1 : 0, -m, 0, 0, 0, 0.3);
      }
    }
    for (let runde = zahl > 1 ? (k.stoss ? 14 : 5) : 1; runde > 0; runde--) for (let n = 0; n < zahl; n++) {
      const c = K[n], { rx, ry, rz, nx, ny, nz } = c;
      let vx = k.vx + k.wy * rz - k.wz * ry - c.ux, vy = k.vy + k.wz * rx - k.wx * rz - c.uy, vz = k.vz + k.wx * ry - k.wy * rx - c.uz;
      const vor = c.j;
      c.j = Math.max(0, vor + (c.ziel - (vx * nx + vy * ny + vz * nz)) * c.masse);
      const j = c.j - vor;
      if (j) stosse(k, c, nx * j, ny * j, nz * j);
      if (!c.j) continue;                                                     // Reibung hält höchstens mu mal den Druck
      vx = k.vx + k.wy * rz - k.wz * ry - c.ux; vy = k.vy + k.wz * rx - k.wx * rz - c.uy; vz = k.vz + k.wx * ry - k.wy * rx - c.uz;
      const vn = vx * nx + vy * ny + vz * nz;
      let tx = c.tx - (vx - vn * nx) * c.quer, ty = c.ty - (vy - vn * ny) * c.quer, tz = c.tz - (vz - vn * nz) * c.quer;
      const l = Math.hypot(tx, ty, tz), grenze = c.mu * c.j;
      if (l > grenze) { const f = grenze / l; tx *= f; ty *= f; tz *= f; }
      stosse(k, c, tx - c.tx, ty - c.ty, tz - c.tz);
      c.tx = tx; c.ty = ty; c.tz = tz;
    }
    const tempo = k.vx * k.vx + k.vy * k.vy + k.vz * k.vz + 0.1 * (k.wx * k.wx + k.wy * k.wy + k.wz * k.wz);
    if (tempo > 0.5) k.gefallen = true;
    // Kurz vor der Ruhe schluckt die Reibung den Rest, sonst zittert der Körper auf seinen Ecken.
    const f = Math.exp(-h * (zahl > 2 && tempo < 0.05 && k.gefallen ? 9 : 0.35));
    k.vx *= f; k.vz *= f; k.wx *= f; k.wy *= f; k.wz *= f; if (zahl > 2) k.vy *= f;
    const w = Math.hypot(k.wx, k.wy, k.wz);
    if (w > 24) { const g = 24 / w; k.wx *= g; k.wy *= g; k.wz *= g; }
    k.x += k.vx * h; k.y += k.vy * h; k.z += k.vz * h;
    const { qx, qy, qz, qw } = k, e = h / 2;
    k.qx += e * (k.wx * qw + k.wy * qz - k.wz * qy); k.qy += e * (k.wy * qw + k.wz * qx - k.wx * qz); k.qz += e * (k.wz * qw + k.wx * qy - k.wy * qx); k.qw += e * (-k.wx * qx - k.wy * qy - k.wz * qz);
    const l = 1 / Math.hypot(k.qx, k.qy, k.qz, k.qw);
    k.qx *= l; k.qy *= l; k.qz *= l; k.qw *= l;
    drehung(k);
    // Zurückfedern erst nach dem Aufsetzen, sonst kehrt der Körper schon in der Luft um.
    for (let n = 0; n < zahl; n++) {
      const c = K[n];
      if (!c.prall || !c.j) continue;
      const { rx, ry, rz, nx, ny, nz } = c, j = (c.prall - (k.vx + k.wy * rz - k.wz * ry - c.ux) * nx - (k.vy + k.wz * rx - k.wx * rz - c.uy) * ny - (k.vz + k.wx * ry - k.wy * rx - c.uz) * nz) * c.masse;
      if (j > 0) stosse(k, c, nx * j, ny * j, nz * j);
    }
    const nach = Math.hypot(k.wx, k.wy, k.wz);
    if (nach > 12) { const g = 12 / nach; k.wx *= g; k.wy *= g; k.wz *= g; }    // sonst surren kleine Teile nach dem Aufprall wie Kreisel
    k.ruhe = zahl && tempo < 0.0012 && (k.gefallen || k.t > 3.5) && !(t && !t.schlaeft) ? k.ruhe + h : 0;
    if (k.ruhe > 0.2) { k.schlaeft = true; k.vx = k.vy = k.vz = k.wx = k.wy = k.wz = 0; }
  }

  return {
    boden, teil, drehung,
    wand(x, y, z) { for (const f of fest) if (x > f[0] && x < f[1] && z > f[2] && z < f[3] && y > f[4] && y < f[5]) return true; return false; },
    // m: Mitte des Quaders, halb: halbe Kanten, s: Schwerpunkt neben der Mitte. rand: So weit bleiben die Punkte seitlich innen.
    neu({ mx, my, mz, hx, hy, hz, sx = 0, sy = 0, sz = 0, grund = 0, rand = 0 }) {
      const k = {
        x: mx + sx, y: my + sy, z: mz + sz, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, R: new Float64Array(9), P: null,
        hx, hy, hz, ox: -sx, oy: -sy, oz: -sz, ix: 0, iy: 0, iz: 0, imax: 0, grund, t: 0, ruhe: 0, stoss: 0, auf: 0, dulde: 0, gefallen: false, schlaeft: false, traeger: null, frei: null, ohne: 0,
      };
      drehung(k);
      const dick = 0.03, a = Math.max(dick, hx) ** 2, b = Math.max(dick, hy) ** 2, c = Math.max(dick, hz) ** 2;
      k.ix = 3 / (b + c + 3 * (sy * sy + sz * sz)); k.iy = 3 / (a + c + 3 * (sx * sx + sz * sz)); k.iz = 3 / (a + b + 3 * (sx * sx + sy * sy));
      k.imax = Math.max(k.ix, k.iy, k.iz);
      const stufen = (h) => (h > 0.45 ? [-1, 0, 1] : h > 0.004 ? [-1, 1] : [0]), P = [], X = Math.max(0.005, hx - rand), Zz = Math.max(0.005, hz - rand);
      for (const i of stufen(hx)) for (const l of stufen(hy)) for (const m of stufen(hz)) if (i || l || m) P.push(k.ox + i * X, k.oy + l * hy, k.oz + m * Zz);
      k.P = P;
      return k;
    },
    // Was beim Loslassen schon ineinander steckt (Zarge in der Wand, Kissen im Sofa), wird nicht auseinandergeschoben.
    dulde(k) {
      const { P, R } = k; let tief = 0; k.frei = null;
      const X = (a, b, c) => k.x + R[0] * a + R[1] * b + R[2] * c, Y = (a, b, c) => k.y + R[3] * a + R[4] * b + R[5] * c, W = (a, b, c) => k.z + R[6] * a + R[7] * b + R[8] * c;
      for (let i = 0; i < P.length; i += 3) { const s = stuetze(X(P[i], P[i + 1], P[i + 2]), Y(P[i], P[i + 1], P[i + 2]), W(P[i], P[i + 1], P[i + 2]), k); if (s) tief = Math.max(tief, s.tief); }
      k.dulde = tief + 0.002;
      const mx = X(k.ox, k.oy, k.oz), my = Y(k.ox, k.oy, k.oz), mz = W(k.ox, k.oy, k.oz), weit = (n) => Math.abs(R[n]) * k.hx + Math.abs(R[n + 1]) * k.hy + Math.abs(R[n + 2]) * k.hz;
      const x0 = mx - weit(0), x1 = mx + weit(0), y0 = my - weit(3), y1 = my + weit(3), z0 = mz - weit(6), z1 = mz + weit(6);
      fest.forEach((f, n) => { if (Math.min(x1 - f[0], f[1] - x0, z1 - f[2], f[3] - z0, y1 - f[4], f[5] - y0) > 0.02) (k.frei ??= []).push(n); });
    },
  };
}
