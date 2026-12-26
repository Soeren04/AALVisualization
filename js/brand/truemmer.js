// Trümmer: Balken und Brocken fliegen, prallen auf, rollen über ihre Kanten aus und bleiben auf der flachen Seite liegen.
// Die Höhe über dem Boden folgt immer der Lage des Stücks, es steckt deshalb nie im Boden und schwebt nicht.
import * as THREE from 'three';

const wurf = () => Math.random();
const weich = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const KALT = 14;                                                              // Sekunden, bis ein Stück ausgeglüht ist

// grund(x, y, h): Höhe der Fläche darunter samt Asche. fest(x, y, h): Wand. zone: was frei bleibt (zone.js), dort zerfällt auch, was schon liegt
export function neueTruemmer({ material, meiste, grund, fest: wand, zone }) {
  const LUFT = 0.12, fest = (x, y, h) => wand(x, y, h) || zone.bei(x, y) < LUFT;
  const v = new THREE.Vector3(), form = new THREE.IcosahedronGeometry(0.5, 1), p0 = form.attributes.position, halb = new THREE.Vector3();
  for (let i = 0; i < p0.count; i++) {
    v.fromBufferAttribute(p0, i);
    const k = 0.72 + 0.5 * Math.abs(Math.sin(v.x * 9.1 + v.y * 5.3) * Math.cos(v.z * 7.7));
    v.clampScalar(-0.36, 0.36).multiplyScalar(k * 1.3); p0.setXYZ(i, v.x, v.y, v.z);
    halb.set(Math.max(halb.x, Math.abs(v.x)), Math.max(halb.y, Math.abs(v.y)), Math.max(halb.z, Math.abs(v.z)));
  }
  form.computeVertexNormals();
  const netz = new THREE.InstancedMesh(form, material, meiste), liste = [], M = new THREE.Matrix4(), S = new THREE.Vector3();
  netz.count = 0; netz.castShadow = netz.receiveShadow = true; netz.frustumCulled = false; netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  let bewegt = 0, runde = 0;

  function neu(x, y, h, vx, vy, vh, gross = 1) {
    if (liste.length >= meiste || zone.bei(x, y) < LUFT) return;
    const balken = wurf() < 0.6, s = (0.04 + 0.05 * wurf()) * gross, g = new THREE.Vector3(balken ? s * (4 + 6 * wurf()) : s * 1.8, s, s * (1 + wurf()));
    const lang = Math.max(g.x, g.z) * halb.x, w = Math.min(9, 0.9 / lang) * (0.4 + wurf());
    liste.push({ x, y, h, vx, vy, vh, q: new THREE.Quaternion().random(), wx: (wurf() - 0.5) * w, wy: (wurf() - 0.5) * w, wz: (wurf() - 0.5) * w, g, ax: g.x * halb.x, ay: g.y * halb.y, az: g.z * halb.z, boden: 0, liegt: false, alt: 0, fort: 0 });
  }
  // Teilschritt im freien Flug und beim Ausrollen
  function teil(p, h, k) {
    const { q } = p;
    p.vh -= 9.81 * h; p.h += p.vh * h;
    const x = p.x + p.vx * h, y = p.y + p.vy * h, hoch = Math.max(0.2, p.h);
    if (fest(x, p.y, hoch)) p.vx *= -0.3; else p.x = x;
    if (fest(p.x, y, hoch)) p.vy *= -0.3; else p.y = y;
    const e = h / 2, { x: a, y: b, z: c, w: d } = q;
    q.set(a + e * (p.wx * d + p.wy * c - p.wz * b), b + e * (p.wy * d + p.wz * a - p.wx * c), c + e * (p.wz * d + p.wx * b - p.wy * a), d - e * (p.wx * a + p.wy * b + p.wz * c)).normalize();
    // Zweite Zeile der Drehung: wie weit die drei Achsen nach oben zeigen
    const ux = 2 * (q.x * q.y + q.w * q.z), uy = 1 - 2 * (q.x * q.x + q.z * q.z), uz = 2 * (q.y * q.z - q.w * q.x);
    const stand = p.boden + k * Math.sqrt((ux * p.ax) ** 2 + (uy * p.ay) ** 2 + (uz * p.az) ** 2);
    if (p.h > stand + 0.004) return;
    if (p.vh < -1) {                                                           // Aufprall: ein Teil des Schwungs geht in die Drehung
      const s = -p.vh * 0.22 / Math.max(0.05, p.ax);
      p.wx += (wurf() - 0.5) * s; p.wz += (wurf() - 0.5) * s; p.wy *= 0.6;
      p.vx *= 0.6; p.vy *= 0.6; p.vh *= -0.24;
      if (p.h < stand) p.h = stand;
      return;
    }
    p.h = stand; p.vh = 0;
    // Das Gewicht zieht die flache Seite nach unten, Reibung nimmt Schwung heraus.
    const vz = uy < 0 ? -1 : 1, nx = 2 * (q.x * q.y - q.w * q.z) * vz, nz = 2 * (q.y * q.z + q.w * q.x) * vz, lang = Math.max(p.ax, p.az);
    const zug = 24 * Math.max(0.15 * lang, lang - p.ay) / (lang * lang + p.ay * p.ay), om = Math.sqrt(zug), f = Math.exp(-h * (0.75 * om + 3)), z = zug * h;
    p.wx = (p.wx - nz * z) * f; p.wz = (p.wz + nx * z) * f; p.wy *= Math.exp(-h * 5);
    const t = Math.hypot(p.vx, p.vy), r = t > 0 ? Math.max(0, 1 - 4 * h / t) : 0;
    p.vx *= r; p.vy *= r;
    if (t < 0.02 && Math.abs(nx) + Math.abs(nz) < 0.004 && Math.abs(p.wx) + Math.abs(p.wy) + Math.abs(p.wz) < 0.05) { p.liegt = true; p.vx = p.vy = p.wx = p.wy = p.wz = 0; }
  }
  // rest: unter 1 schrumpfen die Stücke beim Zurücksetzen
  function schritt(dt, rest = 1) {
    let neuBild = rest < 1;
    bewegt = 0; runde = (runde + 1) % 20;
    const n = Math.max(1, Math.ceil(dt / (dt > 0.13 ? 1 / 75 : 1 / 120) - 1e-6)), h = dt / n;
    for (let i = 0; i < liste.length; i++) {
      const p = liste[i], kalt = p.liegt && p.alt > KALT && !p.fort;
      if (p.fort >= 1 && rest === 1) continue;
      if (kalt && rest === 1 && i % 20 !== runde) continue;
      if (p.fort || (p.liegt && zone.bei(p.x, p.y) < 0.02)) p.fort = Math.min(1, p.fort + dt * 1.2 + 0.001);
      const ziel = grund(p.x, p.y, p.h);
      if (p.liegt && ziel < p.boden - 0.03) { p.liegt = false; p.boden = ziel; } // die Fläche darunter ist weg
      else if (!kalt || rest < 1) p.boden += (ziel - p.boden) * (p.liegt ? 1 - Math.exp(-dt * 1.5) : 1); // Asche wächst darunter an
      else continue;
      neuBild = true;
      p.alt += dt;
      const k = (1 - 0.45 * weich(1, KALT, p.alt)) * (1 - p.fort) * rest;                     // glüht aus und schrumpft
      if (!p.liegt) { bewegt++; for (let m = 0; m < n && !p.liegt; m++) teil(p, h, k); }
      if (p.liegt) p.h = p.boden + k * p.ay;
      M.compose(v.set(p.x, p.h, -p.y), p.q, S.copy(p.g).multiplyScalar(Math.max(1e-4, k)));
      netz.setMatrixAt(i, M);
    }
    netz.count = liste.length;
    if (neuBild) netz.instanceMatrix.needsUpdate = true;
  }
  return { netz, liste, neu, schritt, get bewegt() { return bewegt; }, get ruht() { return liste.every((p) => p.fort >= 1 || (p.liegt && p.alt > KALT && !p.fort)); }, leer() { liste.length = 0; netz.count = 0; bewegt = 0; } };
}
