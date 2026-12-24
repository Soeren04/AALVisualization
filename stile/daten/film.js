// Letzter Schliff wie im Labor: Kontrast, Sättigung, Farbstich in Schatten und Lichtern, Randabfall und Korn.
// Der Pass gehört hinter OutputPass, die Farben sind schon für den Bildschirm gerechnet.
//
//   const pass = filmPass({ kontrast: 1.08, saettigung: 1.05, schatten: '#2a3550', lichter: '#fff2dd', stich: 0.1, vignette: 0.14, korn: 0.012 });
//   pass.stelle(breite, hoehe);
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const VERTEX = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRAGMENT = /* glsl */`
uniform sampler2D tDiffuse;
uniform vec2 groesse;
uniform vec3 schatten, lichter;
uniform float kontrast, saettigung, stich, vignette, korn;
varying vec2 vUv;

float zufall(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

void main() {
  vec4 bild = texture2D(tDiffuse, vUv);
  vec3 c = bild.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, saettigung);
  // S-Kurve um Mittelgrau, Schwarz und Weiß bleiben stehen
  vec3 s = clamp(c, 0.0, 1.0);
  c = mix(c, s * s * (3.0 - 2.0 * s), kontrast - 1.0);
  l = clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
  c += (schatten - 0.5) * stich * (1.0 - l) * (1.0 - l) + (lichter - 1.0) * stich * l * l * 2.0;
  vec2 q = (vUv - 0.5) * vec2(min(groesse.x / groesse.y, 1.8), 1.0);
  c *= 1.0 - vignette * smoothstep(0.25, 1.05, length(q));
  float n = zufall(gl_FragCoord.xy) + zufall(gl_FragCoord.xy + 17.0) - 1.0;
  c += n * korn * (0.35 + 0.65 * sqrt(clamp(1.0 - l, 0.0, 1.0)));
  gl_FragColor = vec4(c, bild.a);
}`;

export function filmPass({ kontrast = 1, saettigung = 1, schatten = '#808080', lichter = '#ffffff', stich = 0, vignette = 0, korn = 0 } = {}) {
  const farbe = (f) => { const c = new THREE.Color(f); c.convertLinearToSRGB(); return new THREE.Vector3(c.r, c.g, c.b); };
  const pass = new ShaderPass(new THREE.ShaderMaterial({
    name: 'Film', vertexShader: VERTEX, fragmentShader: FRAGMENT, depthTest: false, depthWrite: false,
    uniforms: {
      tDiffuse: { value: null }, groesse: { value: new THREE.Vector2(1, 1) }, schatten: { value: farbe(schatten) }, lichter: { value: farbe(lichter) },
      kontrast: { value: kontrast }, saettigung: { value: saettigung }, stich: { value: stich }, vignette: { value: vignette }, korn: { value: korn },
    },
  }));
  pass.stelle = (b, h) => pass.uniforms.groesse.value.set(b, h);
  return pass;
}
