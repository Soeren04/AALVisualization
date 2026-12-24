// Feine Linien wie in einer Architektenzeichnung. Umrisse und Knicke kommen allein aus der Tiefe.
// Der Pass gehört hinter OutputPass, die Farben sind schon für den Bildschirm gerechnet.
//
//   const pass = kantenPass({ farbe: '#3f4853', staerke: 0.9, breite: 1.2 });
//   pass.uniforms.tDepth.value = tiefentextur;
//   pass.stelle(kamera, breite, hoehe);      // nach jeder Größenänderung und bei neuem near, far oder Blickwinkel
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const VERTEX = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRAGMENT = /* glsl */`
uniform sampler2D tDiffuse, tDepth;
uniform vec2 groesse, halb;
uniform float near, far, staerke, breite, knick, ferne;
uniform vec3 farbe;
varying vec2 vUv;

float tiefe(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  return near * far / (far - d * (far - near));
}
vec3 punkt(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) * halb * z, -z); }

// x = Umriss, y = Knick
vec2 kante(vec2 uv, vec2 schritt) {
  float z = tiefe(uv);
  if (z > far * 0.98) z = far;
  float l = tiefe(uv - vec2(schritt.x, 0.0)), r = tiefe(uv + vec2(schritt.x, 0.0));
  float u = tiefe(uv - vec2(0.0, schritt.y)), o = tiefe(uv + vec2(0.0, schritt.y));
  // Auf einer ebenen Fläche ändert sich 1/z im Bild gleichmäßig, die zweite Ableitung ist dort null.
  float k = 1.0 / z;
  vec2 zweite = abs(vec2(1.0 / l + 1.0 / r, 1.0 / u + 1.0 / o) - 2.0 * k) * z;
  float umriss = smoothstep(0.012, 0.035, max(zweite.x, zweite.y));
  vec3 p = punkt(uv, z);
  vec3 a = punkt(uv - vec2(schritt.x, 0.0), l) - p, b = punkt(uv + vec2(schritt.x, 0.0), r) - p;
  vec3 c = punkt(uv - vec2(0.0, schritt.y), u) - p, d = punkt(uv + vec2(0.0, schritt.y), o) - p;
  vec3 n1 = normalize(cross(a, c)), n2 = normalize(cross(b, d));
  vec3 n3 = normalize(cross(d, a)), n4 = normalize(cross(c, b));
  float w = 1.0 - min(dot(n1, n2), dot(n3, n4));
  return vec2(umriss, smoothstep(knick, knick * 2.4, w) * (1.0 - umriss));
}

void main() {
  vec4 bild = texture2D(tDiffuse, vUv);
  vec2 px = 1.0 / groesse, s = px * breite;
  vec2 e = vec2(0.0);
  // Vier Lagen im Pixel, damit die Linien glatt bleiben
  e += kante(vUv + px * vec2(-0.125, -0.375), s);
  e += kante(vUv + px * vec2(0.375, -0.125), s);
  e += kante(vUv + px * vec2(-0.375, 0.125), s);
  e += kante(vUv + px * vec2(0.125, 0.375), s);
  e *= 0.25;
  float z = tiefe(vUv);
  float weit = mix(1.0, 0.45, smoothstep(ferne * 0.35, ferne, z));
  float linie = clamp(e.x + e.y * 0.6, 0.0, 1.0) * staerke * weit;
  gl_FragColor = vec4(mix(bild.rgb, farbe, linie), bild.a);
}`;

export function kantenPass({ farbe = '#3f4853', staerke = 0.9, breite = 1.2, knick = 0.06, ferne = 14 } = {}) {
  const f = new THREE.Color().setStyle(farbe, THREE.LinearSRGBColorSpace);   // Werte unverändert übernehmen
  const pass = new ShaderPass({
    name: 'Kanten',
    uniforms: {
      tDiffuse: { value: null }, tDepth: { value: null },
      groesse: { value: new THREE.Vector2(1, 1) }, halb: { value: new THREE.Vector2(1, 1) },
      near: { value: 0.1 }, far: { value: 100 },
      farbe: { value: f }, staerke: { value: staerke }, breite: { value: breite },
      knick: { value: knick }, ferne: { value: ferne },
    },
    vertexShader: VERTEX, fragmentShader: FRAGMENT,
  });
  pass.stelle = (kamera, b, h) => {
    const u = pass.uniforms, t = Math.tan(THREE.MathUtils.degToRad(kamera.fov / 2)) / kamera.zoom;
    u.groesse.value.set(b, h);
    u.halb.value.set(t * kamera.aspect, t);
    u.near.value = kamera.near;
    u.far.value = kamera.far;
  };
  return pass;
}
