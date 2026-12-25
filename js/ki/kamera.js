// Die Kamera im Medikamentenschrank: nimmt die Wohnung von ihrem Platz aus auf, so wie sie gerade ist.
// Maße in Metern im Schrank: x an der Wand entlang, y von der Wand weg, z nach oben.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const BREITE = 640, HOEHE = 426;
export const LAGE = { ort: [0, 0.12, 0.49], ziel: [-0.06, 0.09, 0.1], winkel: 88 }; // Linse der Kamera, waagerechter Bildwinkel in Grad
const FACH = 0.0465, DOSIERER = [-0.07, 0.135], DOSENPLATZ = [[0.08, 0.044], [-0.062, 0.044], [-0.195, 0.044]];
// Mitte und halbe Größe der zehn Stellen, auf die das Netz schaut
const STELLEN = { ...Object.fromEntries(DOSENPLATZ.map(([x, y], i) => [`dose${i + 1}`, [x, y, 0.262, 0.049, 0.038]])), ...Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`fach${i + 1}`, [DOSIERER[0] + 0.1395 - i * FACH, DOSIERER[1] + 0.001, 0.046, 0.0245, 0.047]])) };

export function neueSchrankkamera({ szene, renderer, schrank, ohne = () => [] }) {
  const kamera = new THREE.PerspectiveCamera(50, BREITE / HOEHE, 0.004, 20);
  const wand = 0.175; // die Rückwand liegt so weit hinter der Mitte des Schranks
  const inWelt = (x, y, z) => schrank.localToWorld(new THREE.Vector3(wand - y, z, -x));
  // Gelesen wird aus einer Kopie in Bytes, denn halbe Kommazahlen gibt nicht jeder Browser zurück. Mit sRGB im Ziel wandelt die Grafikkarte selbst um.
  const ziel = new THREE.WebGLRenderTarget(BREITE, HOEHE, { type: THREE.HalfFloatType, samples: 4 }), bytes = new THREE.WebGLRenderTarget(BREITE, HOEHE, { colorSpace: THREE.SRGBColorSpace, depthBuffer: false });
  const kopie = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { bild: { value: ziel.texture } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D bild; varying vec2 v; void main() { gl_FragColor = vec4(clamp(texture2D(bild, v).rgb, 0.0, 1.0), 1.0); }',
  }));
  const roh = new Uint8Array(BREITE * HOEHE * 4);
  // Nichts abschneiden. Es bleiben fünf Ebenen, sonst müsste die Grafikkarte alles neu übersetzen, und die Seite hinge beim ersten Öffnen.
  const offen = renderer.clippingPlanes.map((e) => new THREE.Plane(e.normal.clone(), 1000));

  function richte({ ort, ziel: z, winkel } = LAGE, rollen = 0) {
    schrank.updateWorldMatrix(true, false);
    kamera.fov = (2 * Math.atan((Math.tan((winkel * Math.PI) / 360) * HOEHE) / BREITE) * 180) / Math.PI;
    kamera.position.copy(inWelt(...ort));
    kamera.up.copy(inWelt(0, -1, 0)).sub(inWelt(0, 0, 0)); // oben im Bild ist die Rückwand
    kamera.lookAt(inWelt(...z));
    kamera.rotateZ(rollen);
    kamera.updateProjectionMatrix(); kamera.updateMatrixWorld(true);
  }
  function ecken() {
    const aus = {};
    for (const [n, [x, y, z, a, b]] of Object.entries(STELLEN)) aus[n] = [[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([sx, sy]) => { const p = inWelt(x + sx * a, y + sy * b, z).project(kamera); return [(p.x + 1) / 2, (1 - p.y) / 2]; });
    return aus;
  }
  return {
    kamera, richte, ecken, inWelt,
    // Ergebnis: ImageData, ohne Filter und Bildstil
    nimmAuf() {
      const alt = { t: renderer.getRenderTarget(), e: renderer.clippingPlanes, s: renderer.shadowMap.autoUpdate, m: szene.matrixWorldAutoUpdate }, weg = ohne().filter((o) => o?.visible);
      for (const o of weg) o.visible = false;
      renderer.clippingPlanes = offen; szene.matrixWorldAutoUpdate = true;
      renderer.setRenderTarget(ziel); renderer.clear(); renderer.render(szene, kamera);
      renderer.setRenderTarget(bytes); kopie.render(renderer);
      renderer.readRenderTargetPixels(bytes, 0, 0, BREITE, HOEHE, roh);
      renderer.setRenderTarget(alt.t); renderer.clippingPlanes = alt.e; szene.matrixWorldAutoUpdate = alt.m;
      for (const o of weg) o.visible = true;
      const px = new ImageData(BREITE, HOEHE), d = px.data;
      for (let y = 0; y < HOEHE; y++) for (let x = 0, q = (HOEHE - 1 - y) * BREITE * 4, p = y * BREITE * 4; x < BREITE; x++, q += 4, p += 4) { d[p] = roh[q]; d[p + 1] = roh[q + 1]; d[p + 2] = roh[q + 2]; d[p + 3] = 255; }
      return px;
    },
  };
}
