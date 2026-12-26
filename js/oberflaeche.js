// Hängt Zusätze an vorhandene Materialien, ohne sie zu ersetzen. Kopien, etwa für das gebündelte Zeichnen, bekommen sie mit,
// und was der Bildstil der Webseite schon ergänzt hat (Glas, Bodenspiegel), bleibt erhalten.
import * as THREE from 'three';

const ORT_V = /* glsl */`
{
  vec4 ortWelt = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
    ortWelt = batchingMatrix * ortWelt;
  #endif
  #ifdef USE_INSTANCING
    ortWelt = instanceMatrix * ortWelt;
  #endif
  vWelt = (modelMatrix * ortWelt).xyz;
}`;

// zusatz: { name, uniforms, kopf, flaeche, licht, ecke }
//   kopf     Funktionen und Uniforms des Fragmentshaders, vWelt ist der Ort in der Welt
//   flaeche  steht hinter den Normalen: diffuseColor, roughnessFactor, normal und totalEmissiveRadiance lassen sich ändern
//   licht    steht vor der Ausgabe: outgoingLight lässt sich ändern. Auch als Funktion, die den bisherigen Shader bekommt
//   ecke     Vertexshader hinter der Projektion: mvPosition und vWelt sind bekannt
// Das Rauschen tRausch teilen sich alle Zusätze eines Materials, denn mehr als 16 Bilder je Material gibt es nicht.
const RAUSCHEN = '\n#ifndef RAUSCHEN\n#define RAUSCHEN\nuniform sampler3D tRausch;\n#endif\n', rauschen = { value: null };
export function neuerZusatz({ name, uniforms, kopf: roh = '', flaeche = '', licht = '', ecke = '', eckenkopf = '' }) {
  const fertig = new WeakSet(), kopf = roh.replace(/uniform sampler3D tRausch;/g, RAUSCHEN), geteilt = 'tRausch' in uniforms ? { tRausch: rauschen } : {};
  return function erweitere(m) {
    if (fertig.has(m)) return m;
    fertig.add(m);
    const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey, kopie = m.clone;
    const eigen = (n, value) => Object.defineProperty(m, n, { value, writable: true, configurable: true, enumerable: false });
    eigen('onBeforeCompile', (s, r) => {
      vorher.call(m, s, r);
      Object.assign(s.uniforms, uniforms, geteilt);
      // Mehrere Zusätze stehen in der Reihenfolge, in der sie dazukamen.
      if (!s.vertexShader.includes('/*ecke*/')) {
        s.vertexShader = s.vertexShader.replace('#include <common>', 'varying vec3 vWelt;\n#include <common>\n/*eckenkopf*/').replace('#include <project_vertex>', `#include <project_vertex>\n${ORT_V}\n/*ecke*/`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWelt;\n/*kopf*/')
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n/*flaeche*/').replace('#include <opaque_fragment>', '/*licht*/\n#include <opaque_fragment>');
      }
      const dazu = (text, marke, neu) => text.replace(`/*${marke}*/`, () => `${neu}\n/*${marke}*/`);
      s.vertexShader = dazu(dazu(s.vertexShader, 'eckenkopf', eckenkopf), 'ecke', ecke);
      s.fragmentShader = dazu(dazu(dazu(s.fragmentShader, 'kopf', kopf), 'flaeche', flaeche), 'licht', typeof licht === 'function' ? licht(s.fragmentShader) : licht);
    });
    eigen('customProgramCacheKey', () => `${schluessel.call(m)}|${name}`);
    eigen('clone', () => erweitere(kopie.call(m)));
    m.needsUpdate = true;
    return m;
  };
}

// Kachelbares Rauschen in drei Richtungen: r grob, g fein, b sehr fein, a rissig. Es gibt nur einen Würfel für alle Zusätze.
let wuerfel = null;
export const rauschwuerfel = () => (rauschen.value = wuerfel ??= baueRauschen());
function baueRauschen(N = 32) {
  let keim = 90017;
  const wurf = () => (keim = (keim * 16807) % 2147483647) / 2147483647;
  const lage = (z) => {
    const g = Float32Array.from({ length: z ** 3 }, wurf), w = (t) => t * t * (3 - 2 * t);
    return (x, y, k) => {
      const s = z / N, X = x * s, Y = y * s, K = k * s, i = X | 0, j = Y | 0, l = K | 0, a = w(X - i), b = w(Y - j), c = w(K - l);
      const p = (u, v, q) => g[((l + q) % z) * z * z + ((j + v) % z) * z + ((i + u) % z)];
      const m = (u, v, t) => u + (v - u) * t;
      return m(m(m(p(0, 0, 0), p(1, 0, 0), a), m(p(0, 1, 0), p(1, 1, 0), a), b), m(m(p(0, 0, 1), p(1, 0, 1), a), m(p(0, 1, 1), p(1, 1, 1), a), b), c);
    };
  };
  const A = lage(4), B = lage(8), C = lage(16), punkte = Array.from({ length: 48 }, () => [wurf() * N, wurf() * N, wurf() * N]);
  const d = new Uint8Array(N ** 3 * 4), kurz = (v) => Math.min(Math.abs(v), N - Math.abs(v));
  for (let k = 0, n = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, n += 4) {
    const a = A(i, j, k), b = B(i, j, k), c = C(i, j, k);
    let e = 1e9, f = 1e9;
    for (const [x, y, z] of punkte) { const q = kurz(i - x) ** 2 + kurz(j - y) ** 2 + kurz(k - z) ** 2; if (q < e) { f = e; e = q; } else if (q < f) f = q; }
    d[n] = 255 * (0.55 * a + 0.3 * b + 0.15 * c);
    d[n + 1] = 255 * (0.6 * b + 0.4 * c);
    d[n + 2] = 255 * c;
    d[n + 3] = 255 * Math.min(1, (Math.sqrt(f) - Math.sqrt(e)) / 3.2);                              // 0 im Riss
  }
  const t = new THREE.Data3DTexture(d, N, N, N);
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
