// Malt das Bild mit Pinselstrichen nach: ein Kuwahara-Filter, dessen Fenster sich an der Zeichnung ausrichtet.
// Flächen werden ruhig, Kanten bleiben stehen. Dazu warme Lichter, violette Schatten und Papierkorn.
// Der Pass gehört hinter OutputPass, die Farben sind schon für den Bildschirm gerechnet.
//
//   const pass = malereiPass({ radius: 5, staerke: 1 });
//   pass.stelle(kamera, breite, hoehe);      // nach jeder Größenänderung
//
// Die Tiefe (tDepth) ist freigestellt: Liegt sie an, werden die Striche in der Ferne feiner.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const VERTEX = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// Ohne Felder und mit textureLod, sonst rollt der Übersetzer unter Windows die Schleife aus und braucht Minuten.
const FRAGMENT = /* glsl */`
uniform sampler2D tDiffuse, tDepth;
uniform vec2 groesse;
uniform float near, far, radius, staerke, streckung, farbton, papier, tiefe;
varying vec2 vUv;

const vec3 HELL = vec3(0.299, 0.587, 0.114);
vec3 farbe(vec2 uv) { return textureLod(tDiffuse, uv, 0.0).rgb; }
float hell(vec2 uv) { return dot(farbe(uv), HELL); }
float zufall(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float rauschen(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(zufall(i), zufall(i + vec2(1, 0)), f.x), mix(zufall(i + vec2(0, 1)), zufall(i + vec2(1, 1)), f.x), f.y);
}

// Kurze, breite Pinselzüge: je Feld einer mit eigener Richtung und Helligkeit, der nächste deckt den vorigen
float zuege(vec2 p, float mass) {
  vec2 q = p / mass, feld = floor(q);
  float wert = 0.0;
  for (int i = 0; i < 9; i++) {
    vec2 f = feld + vec2(float(i % 3) - 1.0, float(i / 3) - 1.0);
    float z1 = zufall(f), z2 = zufall(f + 17.3), z3 = zufall(f + 41.7);
    vec2 m = f + vec2(z1, z2);
    float w = rauschen(m * 0.13) * 2.6 - 0.7;
    vec2 a = vec2(cos(w), sin(w)), l = q - m;
    l = vec2(dot(l, a), dot(l, vec2(-a.y, a.x)));
    float borste = rauschen(vec2(l.x * 0.9, l.y * 13.0) + z3 * 50.0) - 0.5;
    float rand = 1.0 - smoothstep(0.62, 1.0, length(l / vec2(1.3, 0.5)) + borste * 0.4);
    wert = mix(wert, z3 - 0.5 + borste * 0.55, rand);
  }
  return wert;
}

// Helligkeitsgefälle an einer Stelle: xx, yy, xy
vec3 gefaelle(vec2 uv, vec2 px) {
  float x = hell(uv + vec2(px.x, 0.0)) - hell(uv - vec2(px.x, 0.0));
  float y = hell(uv + vec2(0.0, px.y)) - hell(uv - vec2(0.0, px.y));
  return vec3(x * x, y * y, x * y);
}

// Ein Sektor zählt umso mehr, je ruhiger er ist
vec4 sektor(vec4 m, vec4 q) {
  vec3 c = m.rgb / m.a, v = abs(q.rgb / m.a - c * c);
  float s = 2500.0 * (v.r + v.g + v.b);
  s *= s;
  return vec4(c, 1.0) / (1.0 + s * s);
}

void main() {
  vec2 px = 1.0 / groesse;
  float r = radius;
  if (tiefe > 0.5) {
    float d = textureLod(tDepth, vUv, 0.0).x;
    r *= mix(1.0, 0.65, smoothstep(2.0, 12.0, near * far / (far - d * (far - near))));
  }
  vec3 g = gefaelle(vUv, px * 1.5) * 2.0;
  for (int i = 0; i < 6; i++) {
    float w = float(i) * 1.0471976;
    g += gefaelle(vUv + vec2(cos(w), sin(w)) * px * r * 0.8, px * 1.5);
  }
  float wurzel = sqrt((g.x - g.y) * (g.x - g.y) + 4.0 * g.z * g.z);
  float l1 = 0.5 * (g.x + g.y + wurzel), l2 = 0.5 * (g.x + g.y - wurzel);
  // Auf glatten Flächen gibt ein großzügiges Rauschen die Strichrichtung vor
  float klar = smoothstep(1e-4, 6e-4, l1);
  float ruhe = rauschen(vUv * groesse / (r * 22.0)) * 1.4 - 0.35;
  float entlang = 0.5 * atan(2.0 * g.z, g.x - g.y + 1e-9) + 1.5707963;
  vec2 achse = normalize(mix(vec2(cos(ruhe), sin(ruhe)), vec2(cos(entlang), sin(entlang)), klar) + 1e-6);
  float a = mix(0.55, (l1 - l2) / (l1 + l2 + 1e-5), klar);
  float lang = r * (1.0 + a * streckung), kurz = r / (1.0 + a * streckung * 0.6);

  vec3 mitte = farbe(vUv);
  // Acht Sektoren in zwei Gruppen: gerade (rechts, oben, links, unten) und dazwischen, eine Spalte je Sektor
  mat4 mg = outerProduct(vec4(mitte, 1.0), vec4(0.06)), ms = mg;
  mat4 qg = outerProduct(vec4(mitte * mitte, 1.0), vec4(0.06)), qs = qg;
  const float ZETA = 0.33, ETA = 8.56;
  for (int i = 0; i < PROBEN; i++) {
    float abstand = sqrt((float(i) + 0.5) / float(PROBEN)), w = float(i) * 2.3999632;
    vec2 v = vec2(cos(w), sin(w)) * abstand;
    vec3 c = farbe(vUv + (achse * v.x * lang + vec2(-achse.y, achse.x) * v.y * kurz) * px);
    vec2 d = 0.70710678 * vec2(v.x - v.y, v.x + v.y);
    vec4 wg = max(vec4(v, -v) + ZETA - ETA * (v * v).yxyx, 0.0);
    vec4 ws = max(vec4(d, -d) + ZETA - ETA * (d * d).yxyx, 0.0);
    wg *= wg;
    ws *= ws;
    float n = exp(-2.2 * abstand * abstand) / (dot(wg + ws, vec4(1.0)) + 1e-5);
    vec4 e = vec4(c, 1.0), f = vec4(c * c, 1.0);
    mg += outerProduct(e, wg * n);
    ms += outerProduct(e, ws * n);
    qg += outerProduct(f, wg * n);
    qs += outerProduct(f, ws * n);
  }
  vec4 summe = sektor(mg[0], qg[0]) + sektor(mg[1], qg[1]) + sektor(mg[2], qg[2]) + sektor(mg[3], qg[3])
             + sektor(ms[0], qs[0]) + sektor(ms[1], qs[1]) + sektor(ms[2], qs[2]) + sektor(ms[3], qs[3]);
  vec3 bild = mix(mitte, summe.rgb / max(summe.a, 1e-6), staerke);

  float h = dot(bild, HELL);
  vec3 warm = vec3(1.045, 1.0, 0.93), kuehl = vec3(0.95, 0.94, 1.09);
  bild *= mix(vec3(1.0), mix(kuehl, warm, smoothstep(0.18, 0.72, h)), farbton);
  bild = mix(vec3(dot(bild, HELL)), bild, 1.0 + 0.16 * farbton);
  vec2 p = vUv * groesse;
  float korn = rauschen(p * 0.55) * 0.6 + rauschen(p * 0.17) * 0.4 - 0.5;
  float strich = zuege(p, r * 5.5) * mix(1.0, 0.35, klar) * (1.0 - 0.6 * smoothstep(0.8, 1.0, h));
  bild *= 1.0 + strich * 0.055 * papier;
  bild += korn * 0.03 * papier;
  gl_FragColor = vec4(clamp(bild, 0.0, 1.0), 1.0);
}`;

export function malereiPass({ radius = 5, staerke = 1, streckung = 1.1, farbton = 1, papier = 1, proben = 48 } = {}) {
  const pass = new ShaderPass({
    name: 'Malerei',
    defines: { PROBEN: proben },
    uniforms: {
      tDiffuse: { value: null }, tDepth: { value: null }, tiefe: { value: 0 },
      groesse: { value: new THREE.Vector2(1, 1) }, near: { value: 0.1 }, far: { value: 100 },
      radius: { value: radius }, staerke: { value: staerke }, streckung: { value: streckung },
      farbton: { value: farbton }, papier: { value: papier },
    },
    vertexShader: VERTEX, fragmentShader: FRAGMENT,
  });
  // radius gilt für 1080 Zeilen und wächst mit der Bildhöhe, damit die Striche gleich groß wirken
  pass.stelle = (kamera, b, h) => {
    const u = pass.uniforms;
    u.groesse.value.set(b, h);
    u.near.value = kamera.near;
    u.far.value = kamera.far;
    u.radius.value = Math.max(2, radius * h / 1080);
    u.tiefe.value = u.tDepth.value ? 1 : 0;
  };
  return pass;
}
