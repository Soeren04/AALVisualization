// Dunklere Ecken und weiche Schatten unter Möbeln, allein aus der Tiefe gerechnet (Horizontsuche wie bei GTAO).
// Gesucht wird in halber Größe, geglättet und vergrößert mit Blick auf die Tiefe, damit an Kanten keine Säume entstehen.
//
//   const pass = eckenPass({ staerke: 0.9, radius: 0.5, ton: '#1c1410' }, { teiler: 2, richtungen: 3, schritte: 4 });
//   pass.tiefe = tiefentextur;
//   pass.stelle(kamera);                     // nach jeder Änderung an der Kamera
//
// ton ist die Farbe, bei der die dunkelste Ecke stehen bleibt. Der Pass rechnet im linearen Bild, er gehört vor OutputPass.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERTEX = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }`;

const TIEFE = /* glsl */`
uniform sampler2D tTiefe;
uniform float near, far;
float weit(vec2 uv) { float d = textureLod(tTiefe, uv, 0.0).x; return near * far / (far - d * (far - near)); }`;

const SUCHE = /* glsl */`
${TIEFE}
uniform vec2 groesse, voll;      // Größe dieses Bildes und der Tiefe
uniform vec4 linse;              // 1/P0, 1/P5, P8, P9
uniform float radius;
varying vec2 vUv;
const float PI = 3.14159265;
vec3 ort(vec2 uv, float d) { return vec3((uv * 2.0 - 1.0 + linse.zw) * linse.xy * d, -d); }
vec3 ort(vec2 uv) { return ort(uv, weit(uv)); }

void main() {
  float d = weit(vUv);
  if (d > 40.0) { gl_FragColor = vec4(1.0, d, 0.0, 1.0); return; }
  vec3 p = ort(vUv, d), v = normalize(-p);
  // Normale aus der Tiefe: auf jeder Achse der Nachbar, der besser zur Fläche passt
  vec2 e = 1.0 / voll;
  vec3 l = p - ort(vUv - vec2(e.x, 0.0)), r = ort(vUv + vec2(e.x, 0.0)) - p;
  vec3 u = p - ort(vUv - vec2(0.0, e.y)), o = ort(vUv + vec2(0.0, e.y)) - p;
  vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(u.z) < abs(o.z) ? u : o));
  p += n * 0.0015 * d;                                   // gegen Selbstverdunklung durch die Stufen der Tiefe

  float weite = clamp(radius / d / linse.y * 0.5 * groesse.y, 4.0, groesse.y * 0.22);
  // Muster aus 4 x 4 Bildpunkten, das die Glättung danach wieder auflöst
  vec2 z = mod(gl_FragCoord.xy, 4.0);
  float drehung = (fract((z.x + floor(z.y * 2.0 + z.x * 0.5)) * 0.25 + z.y * 0.0625) + 0.03) , schub = fract(dot(z, vec2(0.75, 0.3125)) + 0.1);
  float summe = 0.0;
  for (int i = 0; i < RICHTUNGEN; i++) {
    float phi = (float(i) + drehung) * PI / float(RICHTUNGEN);
    vec2 w = vec2(cos(phi), sin(phi));
    vec3 q = vec3(w, 0.0), oq = q - dot(q, v) * v, achse = normalize(cross(oq, v));
    vec3 pn = n - achse * dot(n, achse);
    float ln = length(pn), cn = clamp(dot(pn, v) / max(ln, 1e-4), 0.0, 1.0);
    float g = (dot(oq, pn) < 0.0 ? -1.0 : 1.0) * acos(cn);
    float tief0 = cos(g + PI * 0.5), tief1 = cos(g - PI * 0.5), c0 = tief0, c1 = tief1;
    for (int j = 0; j < SCHRITTE; j++) {
      float t = (float(j) + schub) / float(SCHRITTE);
      vec2 s = w * (1.2 + t * t * weite) / groesse;
      vec3 a = ort(vUv + s) - p, b = ort(vUv - s) - p;
      float la = length(a), lb = length(b);
      c0 = max(c0, mix(tief0, dot(a, v) / la, clamp(1.7 - 1.7 * la / radius, 0.0, 1.0)));
      c1 = max(c1, mix(tief1, dot(b, v) / lb, clamp(1.7 - 1.7 * lb / radius, 0.0, 1.0)));
    }
    float h0 = -acos(clamp(c1, -1.0, 1.0)), h1 = acos(clamp(c0, -1.0, 1.0)), sg = sin(g);
    summe += ln * 0.25 * (2.0 * cn + 2.0 * (h0 + h1) * sg - cos(2.0 * h0 - g) - cos(2.0 * h1 - g));
  }
  gl_FragColor = vec4(clamp(summe / float(RICHTUNGEN), 0.0, 1.0), d, 0.0, 1.0);
}`;

// Glätten entlang einer Achse. Schräge Flächen zählen als eine Fläche: Die Tiefe wird mit ihrer Neigung verglichen.
const GLATT = /* glsl */`
uniform sampler2D tBild;
uniform vec2 schritt;
varying vec2 vUv;
void main() {
  vec2 m = textureLod(tBild, vUv, 0.0).xy;
  vec2 a1 = textureLod(tBild, vUv - schritt, 0.0).xy, b1 = textureLod(tBild, vUv + schritt, 0.0).xy;
  float links = m.y - a1.y, rechts = b1.y - m.y, neigung = abs(links) < abs(rechts) ? links : rechts;
  float eng = 1.0 / (0.004 + 0.008 * m.y), s = m.x, g = 1.0;
  for (int i = -4; i <= 4; i++) {
    if (i == 0) continue;
    float k = float(i);
    vec2 t = textureLod(tBild, vUv + schritt * k, 0.0).xy;
    float w = exp(-k * k * 0.09) * max(0.0, 1.0 - abs(t.y - m.y - neigung * k) * eng);
    s += t.x * w;
    g += w;
  }
  gl_FragColor = vec4(s / g, m.y, 0.0, 1.0);
}`;

const AUFTRAG = /* glsl */`
${TIEFE}
uniform sampler2D tDiffuse, tBild;
uniform vec2 klein;
uniform float staerke, ferne;
uniform vec3 ton;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  float d = weit(vUv);
  vec2 q = vUv * klein - 0.5, f = fract(q);
  ivec2 i = ivec2(floor(q)), rand = ivec2(klein) - 1;
  float s = 0.0, g = 0.0;
  for (int k = 0; k < 4; k++) {
    ivec2 v = ivec2(k % 2, k / 2);
    vec2 t = texelFetch(tBild, clamp(i + v, ivec2(0), rand), 0).xy;
    float w = (v.x == 1 ? f.x : 1.0 - f.x) * (v.y == 1 ? f.y : 1.0 - f.y) + 0.02;
    w /= 0.004 + abs(t.y - d) / d;
    s += t.x * w;
    g += w;
  }
  float offen = s / g;
  float hell = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  // Wo die Sonne hinscheint, bleibt weniger Eckenschatten übrig
  float k = staerke * (1.0 - 0.45 * smoothstep(0.7, 2.5, hell)) * (1.0 - smoothstep(ferne * 0.6, ferne, d));
  gl_FragColor = vec4(c.rgb * mix(vec3(1.0), mix(ton, vec3(1.0), offen), k), c.a);
}`;

export function eckenPass({ staerke = 0.9, radius = 0.5, ton = '#000000', ferne = 24 } = {}, { teiler = 2, richtungen = 3, schritte = 4 } = {}) {
  const pass = new Pass();
  const stoff = (fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false });
  const art = { type: THREE.HalfFloatType, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
  const a = new THREE.WebGLRenderTarget(8, 8, art), b = a.clone(), voll = new THREE.Vector2(8, 8), klein = new THREE.Vector2(8, 8);
  const gemeinsam = { tTiefe: { value: null }, near: { value: 0.1 }, far: { value: 100 } };
  const suche = stoff(SUCHE, { ...gemeinsam, groesse: { value: klein }, voll: { value: voll }, linse: { value: new THREE.Vector4() }, radius: { value: radius } }, { RICHTUNGEN: richtungen, SCHRITTE: schritte });
  const glatt = stoff(GLATT, { tBild: { value: null }, schritt: { value: new THREE.Vector2() } });
  const auftrag = stoff(AUFTRAG, { ...gemeinsam, tDiffuse: { value: null }, tBild: { value: a.texture }, klein: { value: klein }, staerke: { value: staerke }, ferne: { value: ferne }, ton: { value: new THREE.Color(ton) } });
  const quad = new FullScreenQuad();
  const male = (renderer, material, ziel) => { quad.material = material; renderer.setRenderTarget(ziel); quad.render(renderer); };
  pass.name = 'Ecken';
  pass.werte = auftrag.uniforms;
  pass.suche = suche.uniforms;
  Object.defineProperty(pass, 'tiefe', { set(t) { gemeinsam.tTiefe.value = t; } });
  pass.stelle = (kamera) => {
    const e = kamera.projectionMatrix.elements;
    suche.uniforms.linse.value.set(1 / e[0], 1 / e[5], e[8], e[9]);
    gemeinsam.near.value = kamera.near;
    gemeinsam.far.value = kamera.far;
  };
  pass.setSize = (x, y) => {
    voll.set(x, y);
    klein.set(Math.max(1, Math.ceil(x / teiler)), Math.max(1, Math.ceil(y / teiler)));
    a.setSize(klein.x, klein.y); b.setSize(klein.x, klein.y);
  };
  pass.render = (renderer, schreiben, lesen) => {
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    male(renderer, suche, a);
    glatt.uniforms.tBild.value = a.texture; glatt.uniforms.schritt.value.set(1 / klein.x, 0);
    male(renderer, glatt, b);
    glatt.uniforms.tBild.value = b.texture; glatt.uniforms.schritt.value.set(0, 1 / klein.y);
    male(renderer, glatt, a);
    auftrag.uniforms.tDiffuse.value = lesen.texture;
    male(renderer, auftrag, pass.renderToScreen ? null : schreiben);
    renderer.autoClear = auto;
  };
  pass.dispose = () => { for (const x of [a, b, suche, glatt, auftrag, quad]) x.dispose(); };
  return pass;
}
