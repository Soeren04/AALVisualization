// Letzter Schliff: Kontrast und Sättigung.
// Der Pass gehört hinter OutputPass, die Farben sind schon für den Bildschirm gerechnet.
//
//   const pass = filmPass({ kontrast: 1.08, saettigung: 1.05 });
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const VERTEX = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRAGMENT = /* glsl */`
uniform sampler2D tDiffuse;
uniform float kontrast, saettigung;
varying vec2 vUv;

void main() {
  vec4 bild = texture2D(tDiffuse, vUv);
  vec3 c = bild.rgb;
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, saettigung);
  // S-Kurve um Mittelgrau, Schwarz und Weiß bleiben stehen
  vec3 s = clamp(c, 0.0, 1.0);
  gl_FragColor = vec4(mix(c, s * s * (3.0 - 2.0 * s), kontrast - 1.0), bild.a);
}`;

export function filmPass({ kontrast = 1, saettigung = 1 } = {}) {
  return new ShaderPass(new THREE.ShaderMaterial({
    name: 'Film', vertexShader: VERTEX, fragmentShader: FRAGMENT, depthTest: false, depthWrite: false,
    uniforms: { tDiffuse: { value: null }, kontrast: { value: kontrast }, saettigung: { value: saettigung } },
  }));
}
