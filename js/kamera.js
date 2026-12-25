// Kameralagen: Ein Teil der Wohnung wird ausgeschnitten und so gerahmt, dass er in einen freien Bereich des Bildes passt, egal welches Format.
import * as THREE from 'three';

const grad = Math.PI / 180;
export const GANZ = [-1.3, -0.45, 9.05, 10.7, -0.6]; // die ganze Wohnung mit Balkon und Fußmatte
export const WEIT = [-90, -90, 90, 90, -90];        // drinnen: auch die Landschaft vor den Fenstern
export const UEBERSICHT = { schnitt: null, rahmen: [-0.3, -0.3, 8.9, 9.04], azimut: 40, neigung: 40 };
export const mische = (a, b, t) => a + (b - a) * t;

// Vier Schnittebenen in x und y des Grundrisses, eine unter dem Boden. Es sind immer fünf, sonst müsste die Grafikkarte neu übersetzen.
export function neuerSchnitt(renderer) {
  const e = [[1, 0, 0], [0, 0, -1], [-1, 0, 0], [0, 0, 1], [0, 1, 0]].map((n) => new THREE.Plane(new THREE.Vector3(...n), 90));
  renderer.clippingPlanes = e;
  return ([x0, y0, x1, y1, z]) => { e[0].constant = -x0; e[1].constant = -y0; e[2].constant = x1; e[3].constant = y1; e[4].constant = -z; };
}

const _k = new THREE.PerspectiveCamera(), _v = new THREE.Vector3();
// bild: { schnitt, rahmen, azimut, neigung, fov }. frei: Bereich [links, oben, rechts, unten] in Bildpunkten. b, h: Größe des Bildes.
// Ergebnis: Abstand, Winkel und Versatz in Bildpunkten.
export function rahme(bild, frei, b, h) {
  const hoch = b / h < 0.8, fov = bild.fov ?? (hoch ? 32 : 24), [x0, y0, x1, y1] = bild.rahmen ?? bild.schnitt;
  const hoehen = bild.hoehen ?? [0, 2.5], ziel = new THREE.Vector3((x0 + x1) / 2, bild.hoehen ? (hoehen[0] + hoehen[1]) / 2 : 1.0, -(y0 + y1) / 2);
  const phi = Math.max(0.0005, (90 - bild.neigung) * grad), theta = (hoch ? bild.azimutHoch ?? bild.azimut : bild.azimut) * grad;
  const breite = frei[2] - frei[0], hoehe = frei[3] - frei[1];
  _k.fov = fov; _k.aspect = b / h; _k.near = 0.01; _k.far = 500; _k.updateProjectionMatrix();
  const rand = (r) => {
    _k.position.setFromSphericalCoords(r, phi, theta).add(ziel); _k.lookAt(ziel); _k.updateMatrixWorld();
    const m = [Infinity, Infinity, -Infinity, -Infinity];
    for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of hoehen) {
      _v.set(x, z, -y).project(_k);
      if (_v.z > 1) return null;
      const px = ((_v.x + 1) / 2) * b, py = ((1 - _v.y) / 2) * h;
      m[0] = Math.min(m[0], px); m[1] = Math.min(m[1], py); m[2] = Math.max(m[2], px); m[3] = Math.max(m[3], py);
    }
    return m;
  };
  let nah = 1, fern = 160;
  for (let i = 0; i < 40; i++) { const r = (nah + fern) / 2, m = rand(r); if (m && m[2] - m[0] <= breite && m[3] - m[1] <= hoehe) fern = r; else nah = r; }
  const m = rand(fern);
  return { ziel, r: fern, phi, theta, fov, dx: (frei[0] + frei[2] - m[0] - m[2]) / 2, dy: (frei[1] + frei[3] - m[1] - m[3]) / 2, schnitt: bild.schnitt ? [...bild.schnitt, -0.05].slice(0, 5) : GANZ, ohne: bild.ohne };
}

const kurz = (d) => ((((d + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
// Zwischen zwei Lagen. ueber: Lage der ganzen Wohnung, an der ein Weg von Raum zu Raum in der Mitte vorbeikommt.
export function dazwischen(a, b, t, ueber = null) {
  const L = {
    ohne: t < 0.2 ? a.ohne : t > 0.8 ? b.ohne : [],
    ziel: a.ziel.clone().lerp(b.ziel, t), phi: mische(a.phi, b.phi, t), theta: a.theta + kurz(b.theta - a.theta) * t, fov: mische(a.fov, b.fov, t),
    dx: mische(a.dx, b.dx, t), dy: mische(a.dy, b.dy, t), schnitt: a.schnitt.map((x, i) => mische(x, b.schnitt[i], t)),
  };
  const weite = (l) => Math.log(l.r * Math.tan((l.fov * grad) / 2));
  let w = mische(weite(a), weite(b), t);
  if (ueber) {
    const k = Math.sin(Math.PI * t) ** 2;
    w = mische(w, Math.max(w, weite(ueber)), k);
    L.ziel.lerp(ueber.ziel, k * 0.8);
    L.dx = mische(L.dx, ueber.dx, k); L.dy = mische(L.dy, ueber.dy, k);
    L.schnitt = L.schnitt.map((x, i) => mische(x, ueber.schnitt[i], Math.min(1, k * 1.15)));
  }
  L.r = Math.exp(w) / Math.tan((L.fov * grad) / 2);
  return L;
}
