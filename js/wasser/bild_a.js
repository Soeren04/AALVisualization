// Wasser in Bad und Küche mit eigenen Shadern: Strahl, Spritzer, Wellen, Film, Überlauf und Pfütze.
// Die Szene wird dafür kein zweites Mal gezeichnet. Vor dem ersten Wasser je Bild wird nur das fertige Bild kopiert (Abzug),
// daraus holen sich Brechung und Spiegelung ihre Farben. In der Stufe „niedrig“ fällt auch das weg.
// Gerechnet wird im Grundriss (x, y, z), in three.js liegt dieser Punkt bei (x, z, -y).
import * as THREE from 'three';

const G = 9.81;
const STUFEN = {
  hoch: { abzug: 1, schritte: 6, ringe: 8, tropfen: 260, takt: 1 / 120, fein: 1 },
  mittel: { abzug: 1, schritte: 4, ringe: 5, tropfen: 120, takt: 1 / 90, fein: 0 },
  niedrig: { abzug: 0, schritte: 0, ringe: 3, tropfen: 50, takt: 1 / 90, fein: 0 },
}; // takt: Bei 1 cm Raster und 3,4 cm Tiefe schaukeln sich die Wellen ab etwa 1/80 Sekunde auf
const NUR_ALPHA = { blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor };
const BODEN = [[6.38, 0, 8.6, 3.1], [6.6, 3.1, 7.4, 3.22], [0, 3.22, 8.6, 4.72]], SPERREN = [[6.9, 0, 8.6, 0.75], [6.42, 1.45, 6.82, 1.95]];

const klemme = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const weich = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const wert = (value) => ({ value });
const wuerfel = (keim) => () => (keim = (keim * 16807) % 2147483647) / 2147483647;
const wurf = wuerfel(4711), um0 = () => wurf() * 2 - 1;
const drin = ([x0, y0, x1, y1], x, y, mehr = 0) => x > x0 - mehr && x < x1 + mehr && y > y0 - mehr && y < y1 + mehr;

// ---------- Bilder aus dem Rechner ----------

const NATIV = typeof Float16Array !== 'undefined';
// Bild mit halber Genauigkeit, das sich aus einem Float32Array auffrischen lässt
function halbbild(nx, ny, kanaele, wiederholt) {
  const n = nx * ny * kanaele, roh = new Float32Array(n), f16 = NATIV ? new Float16Array(n) : null, daten = f16 ? new Uint16Array(f16.buffer) : new Uint16Array(n);
  const bild = new THREE.DataTexture(daten, nx, ny, { 1: THREE.RedFormat, 2: THREE.RGFormat, 4: THREE.RGBAFormat }[kanaele], THREE.HalfFloatType);
  bild.minFilter = bild.magFilter = THREE.LinearFilter;
  if (wiederholt) { bild.wrapS = bild.wrapT = THREE.RepeatWrapping; bild.minFilter = THREE.LinearMipmapLinearFilter; bild.generateMipmaps = true; }
  const frisch = () => { if (f16) f16.set(roh); else for (let i = 0; i < n; i++) daten[i] = THREE.DataUtils.toHalfFloat(roh[i]); bild.needsUpdate = true; };
  return { bild, roh, frisch };
}

function perlin(N, Z, zufall) {
  const rx = [], ry = [], aus = new Float32Array(N * N), s = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  for (let i = 0; i < Z * Z; i++) { const w = zufall() * 2 * Math.PI; rx.push(Math.cos(w)); ry.push(Math.sin(w)); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i / N) * Z, y = (j / N) * Z, a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, p = s(u), q = s(v);
    const k = (c, d) => { const n = ((b + d) % Z) * Z + ((a + c) % Z); return rx[n] * (u - c) + ry[n] * (v - d); };
    const o = k(0, 0) + (k(1, 0) - k(0, 0)) * p, m = k(0, 1) + (k(1, 1) - k(0, 1)) * p;
    aus[j * N + i] = 1.6 * (o + (m - o) * q);
  }
  return aus;
}
// Kachelbares Rauschen. r: weich mit 8 Zellen, g und b: dessen Steigung je Kachel, a: rauer aus mehreren Lagen
function rauschbild() {
  const N = 128, zufall = wuerfel(99), t = halbbild(N, N, 4, true), w = perlin(N, 8, zufall), lagen = [[4, 0.5], [8, 0.36], [16, 0.25], [32, 0.16]].map(([z, k]) => [perlin(N, z, zufall), k]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, r = j * N + ((i + 1) % N), l = j * N + ((i + N - 1) % N), o = ((j + 1) % N) * N + i, u = ((j + N - 1) % N) * N + i;
    t.roh.set([w[k], ((w[r] - w[l]) * N) / 2, ((w[o] - w[u]) * N) / 2, lagen.reduce((s, [f, a]) => s + f[k] * a, 0)], 4 * k);
  }
  t.frisch();
  return t.bild;
}
// Kachel voller Bläschen. r: 1 in der Mitte, 0 am Rand, g: Kennzahl, b und a: Lage in der Blase
function blasenbild() {
  const N = 256, zufall = wuerfel(5), t = halbbild(N, N, 4, true), liste = [];
  for (let v = 0; v < 6000 && liste.length < 420; v++) {
    const r = 2.6 + 10.5 * zufall() ** 3.2 * (1 - v / 9000), x = zufall() * N, y = zufall() * N;
    const nah = (a, b) => { const d = Math.abs(a - b); return Math.min(d, N - d); };
    if (liste.every((b) => Math.hypot(nah(b.x, x), nah(b.y, y)) > (b.r + r) * 0.97)) liste.push({ x, y, r, k: zufall() });
  }
  for (const { x, y, r, k } of liste) for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) {
    const dx = (i - x) / r, dy = (j - y) / r, d = Math.hypot(dx, dy);
    if (d < 1) t.roh.set([1 - d, k, dx, dy], 4 * (((j + N) % N) * N + ((i + N) % N)));
  }
  t.frisch();
  return t.bild;
}

// Kachel mit acht kurzen Wellen je Seite aus allen Richtungen, in zwei Phasen. Dreht der Shader zwischen beiden weiter, läuft jede Welle
// in ihre eigene Richtung. steig: Steigung beider Phasen, krumm: Krümmung (xx, yy, xy) je Phase
function wellenbilder() {
  const N = 128, zufall = wuerfel(31), steig = halbbild(N, N, 4, true), krumm = [halbbild(N, N, 4, true), halbbild(N, N, 4, true)], liste = [];
  while (liste.length < 26) { const w = zufall() * 6.2832, l = 6.9 + 2.4 * zufall(), i = Math.round(l * Math.cos(w)), j = Math.round(l * Math.sin(w)); liste.push([i, j, zufall() * 6.2832, 0.4 + zufall()]); }
  let summe = 0;
  for (const [i, j, , a] of liste) summe += (a * a * (i * i + j * j) * 39.48) / 4;
  const mal = 1 / Math.sqrt(summe);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = 4 * (y * N + x), S = [0, 0, 0, 0], C = [0, 0, 0], D = [0, 0, 0];
    for (const [i, j, f, a] of liste) {
      const w = 6.2832 * ((i * x + j * y) / N) + f, c = Math.cos(w) * a * mal, s = Math.sin(w) * a * mal, u = 6.2832 * i, v = 6.2832 * j;
      S[0] -= u * s; S[1] -= v * s; S[2] += u * c; S[3] += v * c;
      C[0] -= u * u * c; C[1] -= v * v * c; C[2] -= u * v * c; D[0] -= u * u * s; D[1] -= v * v * s; D[2] -= u * v * s;
    }
    steig.roh.set(S, k); krumm[0].roh.set(C, k); krumm[1].roh.set(D, k);
  }
  for (const b of [steig, ...krumm]) b.frisch();
  return { uSteig: wert(steig.bild), uKrummC: wert(krumm[0].bild), uKrummS: wert(krumm[1].bild) };
}

// ---------- Gemeinsame Shaderteile ----------

// Was eine weiße, matte Stelle ohne die Sonne abstrahlt
const STREU = `
uniform samplerCube uUmgebung;
uniform vec2 uUmgebungKraft; // Stärke, gröbste Stufe
vec3 zuWelt(vec3 d) { return d * mat3(viewMatrix); }
vec3 streulicht(vec3 p, vec3 n) {
  vec3 s = textureLod(uUmgebung, n, uUmgebungKraft.y).rgb * uUmgebungKraft.x;
  #if NUM_HEMI_LIGHTS > 0
    s += mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, n.y * .5 + .5) * RECIPROCAL_PI;
  #endif
  #if NUM_POINT_LIGHTS > 0
    vec3 pv = (viewMatrix * vec4(p, 1.)).xyz; IncidentLight l;
    for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
      getPointLightInfo(pointLights[i], pv, l);
      s += l.color * max(0., dot(n, zuWelt(l.direction))) * RECIPROCAL_PI;
    }
  #endif
  return s;
}`;
const GLATT = `
// Glatte Kurve durch ein grobes Raster (B-Spline)
vec4 glatt(sampler2D t, vec2 u, vec2 raster) {
  vec2 p = u * raster - .5, i = floor(p), f = p - i, e = 1. - f;
  vec2 a = e * e * e / 6., b = 2. / 3. - f * f * (1. - .5 * f), d = f * f * f / 6.;
  vec2 g0 = a + b, g1 = 1. - g0, h0 = (i - .5 + b / g0) / raster, h1 = (i + 1.5 + d / g1) / raster;
  return mix(mix(textureLod(t, h1, 0.), textureLod(t, vec2(h0.x, h1.y), 0.), g0.x), mix(textureLod(t, vec2(h1.x, h0.y), 0.), textureLod(t, h0, 0.), g0.x), g0.y);
}`;
const KOPF_V = `
#include <common>
#include <lights_pars_begin>
#include <fog_pars_vertex>
#define PLAN(w) vec2((w).x, -(w).z)
uniform sampler2D uRausch;
uniform float uZeit;
varying vec3 vWelt;
#ifdef USE_FOG
  #define NEBEL vFogDepth = -mvPosition.z;
#else
  #define NEBEL
#endif
// naeher: rückt die Haut ein Stück zur Kamera, damit sie nicht mit ihrem Untergrund flimmert
#define SETZE(naeher) vec4 mvPosition = viewMatrix * vec4(vWelt, 1.); mvPosition.xyz *= 1. - (naeher) / length(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition; NEBEL`;

const KOPF = `
#include <common>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <fog_pars_fragment>
#define PLAN(w) vec2((w).x, -(w).z)
uniform mat4 projectionMatrix;
uniform vec3 uRaumA, uRaumB; // Wände um das Wasser
uniform float uZeit, uPixel; // uPixel: Breite eines Bildpunkts in einem Meter Entfernung
uniform sampler2D uAbzug, uRausch;
varying vec3 vWelt;
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
#endif
${STREU}
${GLATT}

// Macht aus einer fertigen Bildfarbe wieder einen Lichtwert: Nebel, Farbraum und Tonabbildung rückwärts.
vec3 entwickle(vec3 c) {
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float nebel = 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float nebel = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    c = max(vec3(0.), (c - fogColor * nebel) / max(1. - nebel, .03));
  #endif
  #ifndef LINEAR
    c = sRGBTransferEOTF(vec4(c, 1.)).rgb;
  #endif
  #ifdef NEUTRAL
    float spitze = max(c.r, max(c.g, c.b));
    if (spitze > .76) {
      spitze = min(spitze, .985);
      float alt = .0576 / (1. - spitze) + .52, f = 1. / (.15 * (alt - spitze) + 1.);
      c = max(vec3(0.), (c + (f - 1.) * spitze) / f) * alt / spitze;
    }
    float y = max(0., min(c.r, min(c.g, c.b)));
    c += y < .04 ? .4 * sqrt(y) - y : .04;
  #endif
  return c;
}
// Außerhalb des Bildes wird gespiegelt statt festgehalten, das gibt keine Schlieren.
vec3 abzug(vec2 b) { b = clamp(1. - abs(1. - abs(b)), .001, .999); return entwickle(textureLod(uAbzug, b, 0.).rgb); }
vec3 aufBild(vec3 p) { vec4 k = projectionMatrix * viewMatrix * vec4(p, 1.); return vec3(k.xy / k.w * .5 + .5, k.w); }

float sonnenlicht(vec3 p) {
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    DirectionalLightShadow s = directionalLightShadows[0];
    return getShadow(directionalShadowMap[0], s.shadowMapSize, s.shadowIntensity, s.shadowBias, s.shadowRadius, directionalShadowMatrix[0] * vec4(p, 1.));
  #else
    return 1.;
  #endif
}
vec3 zurSonne() {
  #if NUM_DIR_LIGHTS > 0
    return zuWelt(directionalLights[0].direction);
  #else
    return vec3(0., 1., 0.);
  #endif
}
vec3 sonnenfarbe() {
  #if NUM_DIR_LIGHTS > 0
    return directionalLights[0].color;
  #else
    return vec3(0.);
  #endif
}
float bisWand(vec3 p, vec3 d) {
  vec3 e = d + step(abs(d), vec3(1e-5)) * 1e-4, t = max((uRaumA - p) / e, (uRaumB - p) / e);
  return min(t.x, min(t.y, t.z));
}
// Wie weit reicht das Spiegelbild? Negativ: Der Blick geht nach oben, dort hilft das fertige Bild nicht weiter.
float bisSeite(vec3 p, vec3 d) {
  vec3 e = d + step(abs(d), vec3(1e-5)) * 1e-4, t = max((uRaumA - p) / e, (uRaumB - p) / e); float w = min(t.x, t.z);
  return t.y < w ? -1. : w;
}
// Spiegelbild von Sonne und Lampen als kleine helle Scheibe. streu: Unruhe der Oberfläche in einem Bildpunkt
vec3 glanz(vec3 p, vec3 r, float streu, float sonne) {
  float b = 7e-4 + streu;
  vec3 s = sonnenfarbe() * sonne * exp((dot(r, zurSonne()) - 1.) / b) / (PI2 * b);
  #if NUM_POINT_LIGHTS > 0
    vec3 pv = (viewMatrix * vec4(p, 1.)).xyz; IncidentLight l;
    for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
      getPointLightInfo(pointLights[i], pv, l);
      vec3 d = zuWelt(l.direction); float w = length(pointLights[i].position - pv), c = 1.2e-3 + .0018 / (w * w) + streu;
      if (bisWand(p, d) > w - .1) s += l.color * exp((dot(r, d) - 1.) / c) / (PI2 * c);
    }
  #endif
  return s;
}
float streuung(vec3 n) { vec3 a = dFdx(n), b = dFdy(n); return min(.06, .6 * (dot(a, a) + dot(b, b))); }
// Gewölbte Kanten fangen das Licht einer hohen hellen Wand als schmalen Strich. sonne: 0 im Schatten
vec3 zumLicht(float sonne) { return normalize(mix(vec3(-.45, .8, -.4), zurSonne(), sonne * .8)); }
vec3 strichlicht(vec3 r, float streu, float sonne) {
  #if NUM_HEMI_LIGHTS > 0
    float eng = 1. / (.012 + 4. * streu), h = clamp(r.y, -.55, .95); vec2 zu = normalize(zumLicht(sonne).xz) * sqrt(1. - h * h);
    return (hemisphereLights[0].skyColor + sonnenfarbe() * sonne * .6) * .20 * sqrt(eng) * exp((dot(r, vec3(zu.x, h, zu.y)) - 1.) * eng);
  #else
    return vec3(0.);
  #endif
}
float fresnel(float nv) { float e = 1. - nv, q = e * e; return .028 + .972 * q * q * e; }

// Farbe, die ein Strahl aus der Umgebung mitbringt: aus dem Abzug, wo der getroffene Ort im Bild ist, sonst aus der Umgebungskarte.
// Deren helle Leuchten kommen immer dazu, der Abzug kennt sie nicht.
vec3 ausRichtung(vec3 p, vec3 d, float weit, float rau, float grenze) {
  vec3 e = textureLod(uUmgebung, d, uUmgebungKraft.y * rau * (2. - rau)).rgb * uUmgebungKraft.x, leuchten = max(e - 1.1, vec3(0.));
  e -= leuchten; leuchten = min(leuchten, vec3(grenze));
  #if NUM_HEMI_LIGHTS > 0
    e += mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, smoothstep(-.5, .6, d.y)) * .26;
  #endif
  #ifdef ABZUG
    vec3 k = aufBild(p + d * weit);
    float rand = min(min(k.x, k.y), min(1. - k.x, 1. - k.y)), da = step(0., weit) * step(.05, k.z) * smoothstep(0., .08, rand);
    if (da > 0.) e = mix(e, abzug(k.xy), da);
  #endif
  return e + leuchten;
}
// Grund mal Faktor plus eigenes Licht. Ohne Abzug legt sich dasselbe als durchsichtige Schicht über das Bild.
vec3 ersatz = vec3(.5); // Lichtwert für alles, was außerhalb des Bildes liegt
void ausgabe(vec2 bild, float nass, vec3 faktor, vec3 licht, float da) {
  #ifdef ABZUG
    vec2 fern = max(-bild, bild - 1.);
    vec3 c = mix(abzug(bild), ersatz, smoothstep(0., .12, max(fern.x, fern.y)));
    c = mix(c, pow(c, vec3(1.22)) * vec3(.80, .815, .82), nass);
    gl_FragColor = vec4(c * faktor + licht, 1.);
  #else
    faktor *= mix(vec3(1.), vec3(.70, .66, .60), nass);
    gl_FragColor = vec4(licht + max(faktor - 1., 0.) * .5, 1.);
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  float deckt = da;
  #ifndef ABZUG
    deckt *= 1. - clamp(dot(pow(faktor, vec3(.4545)), vec3(.3333)), 0., 1.);
  #endif
  gl_FragColor = vec4(gl_FragColor.rgb * da, deckt);
}`;

// Dünnes Wasser auf festem Grund. steig: Steigung der Wasserhaut in der Fläche, dick: Wasserdicke
const DUENN = `
void duenn(vec3 P, vec3 Nb, vec3 steig, float dick, float nass, float weit, float matt, float mehr, float da) {
  vec3 V = normalize(cameraPosition - P), N = normalize(Nb - steig);
  float NV = clamp(dot(N, V), .05, 1.), F = min(.85, fresnel(NV) + mehr * (1. - NV) * (1. - NV)), streu = streuung(N) + matt, sonne = sonnenlicht(P + Nb * .012);
  // Die gewölbte Haut lenkt das Licht: zum Licht hin wird der Grund dunkler, gegenüber heller.
  vec3 L = zumLicht(sonne), quer = L - Nb * dot(L, Nb);
  float hell = 1. + clamp(dot(steig, quer) * 1.15, -.5, .8);
  vec3 R = reflect(-V, N); R += Nb * max(0., .02 - dot(R, Nb)); R = normalize(R);
  vec3 licht = (ausRichtung(P, R, weit, min(.5, sqrt(streu) * .9), 3.) + glanz(P, R, streu * 1.6 + 2e-4, sonne)) * F * (1. - matt * 6.);
  licht += strichlicht(R, streu, sonne) * smoothstep(.06, .25, length(steig));
  ausgabe(aufBild(P - steig * dick * 1.6).xy, nass, vec3(hell * (1. - F)), licht, da);
}`;

// ---------- Form der Becken ----------

// Rastert die Dreiecke der Szene aus der Richtung w in ein Höhenbild. u, v und w sind Achsen der Welt, w zeigt zum Betrachter.
// gross: Teile, die im Grundriss weniger als diesen Anteil einnehmen, zählen nicht (Griffe, Stöpsel).
function rastere(szene, eigene, [U, V, W], u0, v0, nu, nv, zelle, unten, oben, gross = 0) {
  const aus = new Float32Array(nu * nv).fill(-9), box = new THREE.Box3(), kasten = new THREE.Box3(), e = new THREE.Vector3();
  for (const a of [u0, u0 + nu * zelle]) for (const b of [v0, v0 + nv * zelle]) for (const c of [unten, oben]) kasten.expandByPoint(e.fromArray([0, 1, 2].map((i) => U[i] * a + V[i] * b + W[i] * c)));
  const reihe = (m, [x, y, z]) => [m[0] * x + m[1] * y + m[2] * z, m[4] * x + m[5] * y + m[6] * z, m[8] * x + m[9] * y + m[10] * z, m[12] * x + m[13] * y + m[14] * z];
  szene.traverseVisible((m) => {
    if (!m.isMesh || m.isBatchedMesh || !m.geometry.attributes.position || [m.material].flat().some((s) => s.transparent || !s.isMaterial)) return;
    for (let o = m; o; o = o.parent) if (o === eigene) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    if (!box.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld).intersectsBox(kasten)) return;
    if (gross && Math.min((box.max.x - box.min.x) / (kasten.max.x - kasten.min.x), (box.max.z - box.min.z) / (kasten.max.z - kasten.min.z)) < gross) return;
    const P = m.geometry.attributes.position, I = m.geometry.index, M = m.matrixWorld.elements, Q = new Float32Array(P.count * 3);
    const ru = reihe(M, U), rv = reihe(M, V), rw = reihe(M, W);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      Q[3 * i] = (ru[0] * x + ru[1] * y + ru[2] * z + ru[3] - u0) / zelle - 0.5;
      Q[3 * i + 1] = (rv[0] * x + rv[1] * y + rv[2] * z + rv[3] - v0) / zelle - 0.5;
      Q[3 * i + 2] = rw[0] * x + rw[1] * y + rw[2] * z + rw[3];
    }
    const zahl = I ? I.count : P.count;
    for (let t = 0; t < zahl; t += 3) {
      const a = 3 * (I ? I.getX(t) : t), c = 3 * (I ? I.getX(t + 1) : t + 1), d = 3 * (I ? I.getX(t + 2) : t + 2);
      if (Math.max(Q[a + 2], Q[c + 2], Q[d + 2]) < unten || Math.min(Q[a + 2], Q[c + 2], Q[d + 2]) > oben) continue;
      const i0 = Math.max(0, Math.ceil(Math.min(Q[a], Q[c], Q[d]))), i1 = Math.min(nu - 1, Math.floor(Math.max(Q[a], Q[c], Q[d])));
      const j0 = Math.max(0, Math.ceil(Math.min(Q[a + 1], Q[c + 1], Q[d + 1]))), j1 = Math.min(nv - 1, Math.floor(Math.max(Q[a + 1], Q[c + 1], Q[d + 1])));
      const ux = Q[c] - Q[a], uy = Q[c + 1] - Q[a + 1], vx = Q[d] - Q[a], vy = Q[d + 1] - Q[a + 1], det = ux * vy - uy * vx;
      if (Math.abs(det) < 1e-9) continue;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = i - Q[a], py = j - Q[a + 1], s = (px * vy - py * vx) / det, r = (ux * py - uy * px) / det;
        if (s < -1e-4 || r < -1e-4 || s + r > 1.0001) continue;
        const h = Q[a + 2] + s * (Q[c + 2] - Q[a + 2]) + r * (Q[d + 2] - Q[a + 2]), k = j * nu + i;
        if (h <= oben && h > aus[k]) aus[k] = h;
      }
    }
  });
  return aus;
}
const HOCH = [[1, 0, 0], [0, 0, -1], [0, 1, 0]];

// Höhenbild der Schale von oben. So passen Tiefe, Ufer und Wellenrand zum echten Becken.
function tasteBecken(szene, eigene, b) {
  const xs = b.umriss.map((p) => p[0]), ys = b.umriss.map((p) => p[1]), rand = 0.02;
  const x0 = Math.min(...xs) - rand, y0 = Math.min(...ys) - rand, breit = Math.max(...xs) + rand - x0, tief = Math.max(...ys) + rand - y0;
  const zelle = breit > 1 ? 0.01 : 0.0075, nx = Math.ceil(breit / zelle), ny = Math.ceil(tief / zelle), n = nx * ny, unten = b.boden_z - 0.04;
  const grund = rastere(szene, eigene, HOCH, x0, y0, nx, ny, zelle, unten, b.rand_z + 0.004, 0.6), abstand = new Float32Array(n);
  let innen = 0, leer = 0;
  const U = b.umriss, m = U.length;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) * zelle, y = y0 + (j + 0.5) * zelle, k = j * nx + i;
    let nah = Infinity, ja = false;
    for (let a = 0, c = m - 1; a < m; c = a++) {
      const [ax, ay] = U[a], [bx, by] = U[c], dx = bx - ax, dy = by - ay, t = klemme(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1));
      nah = Math.min(nah, (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2);
      if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) ja = !ja;
    }
    abstand[k] = Math.sqrt(nah) * (ja ? 1 : -1);
    if (ja) { innen++; if (grund[k] < unten) leer++; }
  }
  const eigen = leer > innen * 0.4; // keine Schale gefunden: Mulde aus dem Umriss
  for (let k = 0; k < n; k++) {
    if (eigen) grund[k] = b.boden_z + (b.rand_z - b.boden_z) * (1 - klemme(abstand[k] / (breit > 1 ? 0.09 : 0.13)) ** 0.55);
    else if (grund[k] < unten) grund[k] = abstand[k] > 0 ? b.boden_z : b.rand_z;
  }
  const form = halbbild(nx, ny, 4);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, l = i ? k - 1 : k, r = i < nx - 1 ? k + 1 : k, u = j ? k - nx : k, o = j < ny - 1 ? k + nx : k;
    form.roh.set([grund[k] - b.boden_z, abstand[k], (grund[r] - grund[l]) / (r - l) / zelle, (grund[o] - grund[u]) / ((o - u) / nx) / zelle], 4 * k);
  }
  form.frisch();
  // Ein Netz für Wasserfläche und Film
  const orte = [], idx = [], nr = new Int32Array(n).fill(-1);
  for (let k = 0; k < n; k++) if (abstand[k] > -0.012) { nr[k] = orte.length / 3; orte.push(x0 + ((k % nx) + 0.5) * zelle, y0 + (Math.floor(k / nx) + 0.5) * zelle, 0); }
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = nr[j * nx + i], c = nr[j * nx + i + 1], d = nr[(j + 1) * nx + i], e = nr[(j + 1) * nx + i + 1];
    if (a >= 0 && c >= 0 && d >= 0 && e >= 0) idx.push(a, c, e, a, e, d);
  }
  const netz = new THREE.BufferGeometry();
  netz.setAttribute('position', new THREE.Float32BufferAttribute(orte, 3));
  netz.setIndex(idx);
  const u = { uForm: wert(form.bild), uGitter: wert(new THREE.Vector4(x0, y0, 1 / (nx * zelle), 1 / (ny * zelle))), uRaster: wert(new THREE.Vector2(nx, ny)) };
  const bei = (x, y) => { const i = Math.floor((x - x0) / zelle), j = Math.floor((y - y0) / zelle); return i < 0 || j < 0 || i >= nx || j >= ny ? null : grund[j * nx + i]; };
  return { x0, y0, zelle, nx, ny, grund, abstand, netz, u, bei };
}

// ---------- Wellen ----------

// Wellengleichung auf dem Raster des Beckens. An der Schale laufen die Wellen zurück.
function neueWellen({ nx, ny, zelle, x0, y0, grund }) {
  const n = nx * ny, h = new Float32Array(n), v = new Float32Array(n), k = new Float32Array(n), saum = [];
  const welle = halbbild(nx, ny, 4), krumm = halbbild(nx, ny, 4), W = welle.roh, K = krumm.roh;
  let rest = 0, bei = -1, kraft = 0;
  function lies() {
    kraft = 0;
    const a = 1 / (2 * zelle), b = 1 / (zelle * zelle);
    for (let j = 1; j < ny - 1; j++) for (let p = j * nx + 1, e = p + nx - 2; p < e; p++) {
      if (!k[p]) continue;
      const m = h[p], l = k[p - 1] ? h[p - 1] : m, r = k[p + 1] ? h[p + 1] : m, u = k[p - nx] ? h[p - nx] : m, o = k[p + nx] ? h[p + nx] : m, q = 4 * p;
      W[q] = m; W[q + 1] = (r - l) * a; W[q + 2] = (o - u) * a;
      K[q] = (l + r - 2 * m) * b; K[q + 1] = (u + o - 2 * m) * b; K[q + 2] = (h[p + nx + 1] - h[p + nx - 1] - h[p - nx + 1] + h[p - nx - 1]) * b * 0.25;
      if (m > kraft) kraft = m; else if (-m > kraft) kraft = -m;
    }
    for (let i = 0; i < saum.length; i += 2) for (let c = 0; c < 3; c++) W[4 * saum[i] + c] = W[4 * saum[i + 1] + c];
    welle.frisch(); krumm.frisch();
  }
  return {
    u: { uWelle: wert(welle.bild), uKrumm: wert(krumm.bild) },
    get kraft() { return kraft; },
    neuerTakt() { bei = -1; },                                              // die Wellen laufen weiter, nur in anderen Schritten
    stelle(spiegel, TAKT) {
      if (Math.abs(spiegel - bei) < 0.0015) return;
      bei = spiegel;
      const q = (TAKT / zelle) ** 2 * G;
      for (let i = 0; i < n; i++) { const d = spiegel - grund[i]; k[i] = d > 0.0015 ? q * Math.min(d, 0.034) : 0; if (!k[i]) h[i] = v[i] = 0; }
      for (let i = 0; i < nx; i++) k[i] = k[n - 1 - i] = 0;
      for (let j = 0; j < ny; j++) k[j * nx] = k[j * nx + nx - 1] = 0;
      saum.length = 0; W.fill(0); K.fill(0);
      for (let i = nx + 1; i < n - nx - 1; i++) if (!k[i]) for (const d of [1, -1, nx, -nx, nx + 1, nx - 1, 1 - nx, -1 - nx]) if (k[i + d]) { saum.push(i, i + d); break; }
    },
    // Druckstoß mit Ausgleich drumherum, damit kein Wasser dazukommt
    stoss(x, y, stark, r) {
      const cx = (x - x0) / zelle - 0.5, cy = (y - y0) / zelle - 0.5, R = r / zelle, w = Math.ceil(R * 2.6);
      for (let j = Math.max(1, Math.floor(cy - w)); j <= Math.min(ny - 2, cy + w); j++) for (let i = Math.max(1, Math.floor(cx - w)); i <= Math.min(nx - 2, cx + w); i++) {
        const q = ((i - cx) ** 2 + (j - cy) ** 2) / (R * R), p = j * nx + i;
        if (k[p]) v[p] -= stark * (1 - q) * Math.exp(-q);
      }
    },
    schritt(dt, TAKT, stoesse) {
      rest = Math.min(rest + dt, 0.08);
      if (rest < TAKT) return;
      const bremse = Math.exp(-TAKT * 0.62), zaeh = TAKT * 1.4;
      while (rest >= TAKT) {
        rest -= TAKT;
        stoesse?.(TAKT);
        for (let j = 1; j < ny - 1; j++) for (let p = j * nx + 1, e = p + nx - 2; p < e; p++) {
          const c = k[p];
          if (!c) continue;
          const a = h[p];
          v[p] = (v[p] + c * ((k[p - 1] ? h[p - 1] : a) + (k[p + 1] ? h[p + 1] : a) + (k[p - nx] ? h[p - nx] : a) + (k[p + nx] ? h[p + nx] : a) - 4 * a)) * bremse;
        }
        // Kurze Wellen verlieren ihre Kraft schneller.
        for (let j = 1; j < ny - 1; j++) for (let p = j * nx + 1, e = p + nx - 2; p < e; p++) if (k[p]) {
          const a = v[p];
          v[p] = a + zaeh * ((k[p - 1] ? v[p - 1] : a) + (k[p + 1] ? v[p + 1] : a) + (k[p - nx] ? v[p - nx] : a) + (k[p + nx] ? v[p + nx] : a) - 4 * a);
          h[p] = (h[p] + v[p]) * 0.9997;
        }
      }
      lies();
    },
    ruhe() { h.fill(0); v.fill(0); W.fill(0); K.fill(0); kraft = 0; welle.frisch(); krumm.frisch(); },
  };
}

// ---------- Wasserfläche im Becken ----------

const BECKEN = `
uniform sampler2D uForm; uniform vec4 uGitter; uniform vec2 uRaster;
uniform vec4 uAuf, uAb;     // Auftreffstelle mit Stärke und Tempo, Abfluss mit Wirbel und Trichtertiefe
uniform vec4 uQuelle;       // Mitte und Reichweite, solange das Wasser noch nicht den ganzen Boden bedeckt, dazu Ringweite
vec2 aufGitter(vec2 p) { return (p - uGitter.xy) * uGitter.zw; }
// Abstand zum Ufer der dünnen Lache zwischen Strahl und Abfluss
float lache(vec2 p) {
  vec2 a = uAb.xy - uQuelle.xy, b = p - uQuelle.xy;
  float l = length(b - a * clamp(dot(a, b) / max(dot(a, a), 1e-6), 0., 1.));
  return uQuelle.z - l + (textureLod(uRausch, p * 1.1 + uZeit * .004, 0.).r * .11 + textureLod(uRausch, p * 3.3, 0.).r * .035) * min(1., uQuelle.z * 2.);
}`;
const FLAECHE_V = `${KOPF_V}
${STREU} ${BECKEN}
uniform sampler2D uWelle; uniform vec3 uHoehe;
varying vec3 vStreu;
void main() {
  vec2 p = position.xy;
  // Über dem Abfluss rücken die Punkte zusammen, damit der Trichter rund wird.
  vec2 a = p - uAb.xy; float l = length(a);
  if (uAb.z > 0. && l < .12) p = uAb.xy + a * mix(1., l / .12, uAb.z);
  float h = textureLod(uWelle, aufGitter(p), 0.).r, r = length(p - uAuf.xy);
  h += uAuf.z * (-.007 * exp(-r * r / 1.4e-4) + .0032 * exp(-pow((r - .024) / .012, 2.)));
  l = length(p - uAb.xy);
  h -= uAb.w / (1. + l * l / 2.6e-4);
  vec2 f = textureLod(uForm, aufGitter(p), 0.).rg;
  if (uHoehe.y > uHoehe.z) h = mix(h, uHoehe.x + f.r + .0004 - uHoehe.y, smoothstep(.009, -.001, f.g));
  vWelt = vec3(p.x, uHoehe.y + h, -p.y);
  vStreu = streulicht(vWelt, vec3(0., 1., 0.));
  SETZE(0.)
}`;
// Vor dem Abzug trägt die Fläche sich in den Alphakanal ein. So weiß die Brechung später, welche Bildpunkte wirklich unter Wasser
// liegen und wo Hahn, Griff oder Rand davorstehen.
const MARKE_F = 'void main() { gl_FragColor = vec4(250. / 255.); }';
const FLAECHE_F = `${KOPF} ${BECKEN}
uniform sampler2D uWelle, uKrumm, uBlasen, uSteig, uKrummC, uKrummS;
uniform vec3 uHoehe; // Boden, Spiegel, Oberkante
uniform float uRege; // wie aufgewühlt das Wasser ist
varying vec3 vStreu;

// Kurze Wellen, am Strahl am stärksten
vec2 rege(vec2 p) {
  float r = length(p - uAuf.xy), fleck = .75 + .55 * textureLod(uRausch, p * .55 + uZeit * .013, 0.).r;
  return uRege * fleck * vec2(.0075 + .030 * exp(-r * 3.2), .0022 + .036 * exp(-r * 6.5));
}
vec2 kurz(vec2 p, vec2 stark, float px) {
  vec4 a = textureLod(uSteig, p * 2.3, max(0., log2(px * 294.))), b = textureLod(uSteig, p.yx * 4.7 + .3, max(0., log2(px * 602.)));
  float s = uZeit * 11., t = uZeit * 18.;
  return (a.xy * cos(s) + a.zw * sin(s)) * stark.x + (b.yx * cos(t) + b.wz * sin(t)) * stark.y;
}
vec3 kurzkrumm(vec2 p, vec2 stark, float px) {
  float s = uZeit * 11., t = uZeit * 18., la = max(0., log2(px * 294.)), lb = max(0., log2(px * 602.)); vec2 q = p.yx * 4.7 + .3;
  return (textureLod(uKrummC, p * 2.3, la).xyz * cos(s) + textureLod(uKrummS, p * 2.3, la).xyz * sin(s)) * 2.3 * stark.x + 4.7 * stark.y * (textureLod(uKrummC, q, lb).yxz * cos(t) + textureLod(uKrummS, q, lb).yxz * sin(t));
}

float grundBei(vec2 p) { return textureLod(uForm, aufGitter(p), 0.).r; }
float offen(vec2 p) { vec2 u = aufGitter(p); return u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1. ? -1. : textureLod(uForm, u, 0.).g; }
// Kräuselwellen um die Auftreffstelle
vec2 kraeusel(vec2 d, float r) {
  float u = textureLod(uRausch, d * .19 + uZeit * .06, 0.).r * 3.2 + textureLod(uRausch, d * .43 - uZeit * .11, 0.).r * 1.5;
  float s = cos(r * 250. - uZeit * 66. + u) * exp(-r * 15.) * .30 + cos(r * 138. - uZeit * 43. - u * 1.4) * exp(-r * 8.) * .16;
  return d * s * uAuf.z * smoothstep(.012, .035, r);
}
// Lichtkringel: Wo die Wellen das Licht bündeln, wird der Boden heller.
float kringel(vec3 b, vec2 schraeg, float px) {
  float t = uHoehe.y - b.y; vec2 p = PLAN(b) + schraeg * t;
  vec3 k = (glatt(uKrumm, aufGitter(p), uRaster).xyz + kurzkrumm(p, min(rege(p), vec2(.0062, .0030) / max(t, .02)), px)) * .25 * t;
  return min(4., 1.06 / (abs((1. + k.x) * (1. + k.y) - k.z * k.z) + .10));
}
// Rauschen, das von der Mitte weg treibt
float treibt(vec2 a, float fein, float tempo) {
  float s = 0.;
  for (int k = 0; k < 2; k++) { float z = uZeit * tempo + float(k) * .5, ph = fract(z); s += (1. - abs(2. * ph - 1.)) * textureLod(uRausch, a * fein * (1.4 - .8 * ph) + floor(z) * vec2(.37, .61) + float(k) * .43, 0.).a; }
  return s;
}
// Bläschen treiben nach außen und platzen einzeln.
void blasen(vec2 a, float dicht, float px, vec2 zumLicht, vec3 weiss, inout vec3 faktor, inout vec3 licht) {
  for (int k = 0; k < 3; k++) {
    float z = uZeit * .5 + float(k) * .37, ph = fract(z), nr = floor(z), gross = k == 0 ? .16 : k == 1 ? .10 : .065;
    vec2 q = a * (1.22 - .44 * ph) / gross + nr * vec2(.37, .61) + float(k) * .43;
    vec4 b = textureLod(uBlasen, q, max(0., log2(px * 256. / gross)));
    float haufen = .5 + .9 * textureLod(uRausch, a * 5.5 + nr * .31 + float(k) * .2, 0.).a;
    float da = smoothstep(0., .10, b.r) * step(b.g, dicht * haufen * (1. - pow(abs(2. * ph - 1.), 3.)) * (k == 0 ? .55 : 1.1));
    if (da <= 0.) continue;
    float ring = smoothstep(.34, .04, b.r), punkt = smoothstep(.30, .0, length(b.ba - zumLicht * .5)), gegen = smoothstep(.45, .1, length(b.ba + zumLicht * .62));
    faktor *= 1. - da * (.18 + .34 * ring);
    licht += weiss * da * (.10 + .26 * ring * (.5 + .5 * dot(b.ba, zumLicht)) + .9 * punkt + .16 * gegen);
  }
}
void main() {
  vec2 p = PLAN(vWelt), u = aufGitter(p);
  vec4 f0 = textureLod(uForm, u, 0.);
  float tief = vWelt.y - uHoehe.x - f0.r, rand = uHoehe.y > uHoehe.z ? f0.g : 1.;
  if (tief < -.012 || rand < 0.) discard;
  vec3 V = normalize(cameraPosition - vWelt);
  float px = distance(cameraPosition, vWelt) * uPixel, da = 1.;

  vec2 g = glatt(uWelle, u, uRaster).yz + kurz(p, rege(p), px), a = p - uAuf.xy; float r = length(a) + 1e-4;
  if (uAuf.z > .01) {
    g += kraeusel(a / r, r);
    float w = (r - .024) / .012;
    g += a / r * uAuf.z * (.007 * 2. * r / 1.4e-4 * exp(-r * r / 1.4e-4) - .0032 * 2. * w / .012 * exp(-w * w));
  }
  vec2 ab = p - uAb.xy; float l = length(ab) + 1e-4, wirbel = 1.;
  if (uAb.z > .001) { // Trichter mit Wirbelarmen
    g += ab / l * uAb.w * 2. * l / 2.6e-4 / pow(1. + l * l / 2.6e-4, 2.);
    float w = atan(ab.y, ab.x) * 2. - 17. * log(l + .02) - uZeit * 11. + 1.3 * textureLod(uRausch, ab * 2.1 + uZeit * .05, 0.).r, arm = uAb.z * exp(-l * 9.) * smoothstep(.006, .03, l);
    g += (ab / l * .8 + vec2(-ab.y, ab.x) / l * .35) * sin(w) * .20 * arm;
    float ring = (l - .047) / .011;
    wirbel = 1. + arm * .55 * cos(w) - uAb.z * (.55 * exp(-l * l / 7e-4) - .45 * exp(-ring * ring));
  }
  // An der Schale zieht sich das Wasser hoch, über der Oberkante und am Rand einer Lache wölbt es sich.
  float steil = length(f0.ba), breit = max(.0036, px * 1.3), ufer = max(tief, 0.) / max(steil, .35);
  g += f0.ba / max(steil, 1e-3) * min(1., steil) * .95 * exp(-ufer / breit);
  if (uQuelle.z < 1.6) {
    float e = lache(p);
    da = smoothstep(-.5, .5, e / px);
    if (da <= 0.) discard;
    g += normalize(vec2(lache(p + vec2(.004, 0.)), lache(p + vec2(0., .004))) - e + 1e-6) * .55 * exp(-max(e, 0.) / breit);
  }
  float wulst = rand < .02 ? smoothstep(.014, .001, rand) : 0.;
  if (wulst > 0.) g = g * (1. - wulst) + vec2(offen(p + vec2(.01, 0.)) - f0.g, offen(p + vec2(0., .01)) - f0.g) * wulst * min(90., (uHoehe.y - uHoehe.z) * 14000.);

  vec3 N = normalize(vec3(-g.x, 1., g.y));
  float streu = streuung(N), F = fresnel(max(dot(N, V), .02));

  // Gebrochener Blick bis zum Grund
  vec3 D = refract(-V, N, .7502);
  float weg = max(vWelt.y - uHoehe.x, 0.) / max(-D.y, .15);
  #if SCHRITTE > 0
    float ende = weg, vor = 0., frei = max(tief, 0.), fall = weg / float(SCHRITTE);
    for (int i = 1; i <= SCHRITTE; i++) {
      float s = fall * float(i), f = vWelt.y + D.y * s - uHoehe.x - grundBei(PLAN(vWelt + D * s));
      if (f <= 0.) { weg = mix(vor, s, frei / max(frei - f, 1e-5)); break; }
      vor = s; frei = f;
    }
  #else
    weg = min(weg, max(tief, 0.) / max(-D.y, .15));
  #endif
  vec3 B = vWelt + D * weg;

  float sonne = sonnenlicht(vWelt), kraft = luminance(sonnenfarbe()) * sonne, direkt = clamp(kraft * .5, 0., 1.);
  vec3 sL = refract(-zurSonne(), vec3(0., 1., 0.), .7502), weiss = vStreu + sonnenfarbe() * sonne * max(0., zurSonne().y) * RECIPROCAL_PI;
  float hell = 1. + (kringel(B, -PLAN(sL) / max(-sL.y, .3), px) - 1.) * mix(.42, .95, direkt) * smoothstep(0., .035, uHoehe.y - B.y);
  vec3 T = exp(-vec3(.44, .10, .045) * (weg + vWelt.y - B.y));
  float strich = ufer / (.0011 + px * 1.3), saum = (ufer - .0030 - px * 2.4) / (.0011 + px * 1.2), wand = min(1., steil);
  vec3 faktor = T * hell * wirbel * (1. - .42 * wand * exp(-strich * strich)), licht = weiss * (vec3(.03, .10, .12) * (1. - T.r) * .6 + .13 * wand * exp(-saum * saum));

  vec2 bild = gl_FragCoord.xy;
  #ifdef ABZUG
    // Wo läge dieser Punkt ohne Wasser im Bild? Steht dort etwas davor, geht es zurück bis zum letzten freien Punkt und gespiegelt weiter.
    vec2 hier = gl_FragCoord.xy / vec2(textureSize(uAbzug, 0));
    bild = aufBild(B).xy;
    if (textureLod(uAbzug, clamp(bild, .001, .999), 0.).a > .988) {
      float lo = 0., hi = 1.;
      for (int i = 0; i < 5; i++) { float m = (lo + hi) * .5; if (textureLod(uAbzug, clamp(mix(hier, bild, m), .001, .999), 0.).a < .988) lo = m; else hi = m; }
      bild = mix(hier, bild, max(0., 2. * lo - 1.));
    }
    ersatz = (vStreu + sonnenfarbe() * sonnenlicht(B) * max(0., zurSonne().y) * RECIPROCAL_PI) * vec3(.84, .78, .68);
  #endif

  if (uAuf.z > .01 && r < .16) {
    // Wolke aus mitgerissener Luft unter der Auftreffstelle, darüber Schaum
    vec2 unten = PLAN(vWelt + D * .025) - uAuf.xy; float ru = length(unten);
    float wolke = treibt(unten, 5., 1.3), wolke2 = treibt(unten, 13., 2.6);
    float luft = uAuf.z * smoothstep(1.05, .1, ru / .052 - .60 * wolke - .40 * wolke2);
    faktor *= 1. - luft * .80; licht += weiss * vec3(.88, .96, .97) * luft * (.70 + .22 * wolke2 + .12 * wolke);
    float dicht = uAuf.z * smoothstep(.125, .02, r + .03 * wolke);
    blasen(a, dicht, px, normalize(mix(vec2(-.45, .4), PLAN(zurSonne()), sonne) + 1e-4), weiss, faktor, licht);
  }

  // Spiegelbild: Schale, solange der Strahl unter dem Rand bleibt, sonst der Raum
  vec3 R = reflect(-V, N); R.y = max(R.y, .015); R = normalize(R);
  float weit = bisSeite(vWelt, R), zumRand = (uHoehe.z - vWelt.y) / R.y;
  if (zumRand > 0.) { float auss = offen(PLAN(vWelt + R * zumRand)), hier = max(f0.g, .002); if (auss < 0.) weit = zumRand * hier / (hier - auss); }
  licht = licht * (1. - F) + (ausRichtung(vWelt, R, weit, clamp(sqrt(streu) * 1.2, .14, .4), 1.3) + glanz(vWelt, R, streu * 1.6, sonne)) * F;
  if (wulst > 0.) licht += strichlicht(R, streu, sonne) * wulst;
  ausgabe(bild, 0., faktor * (1. - F), licht, da);
}`;

// ---------- Film im leeren Becken ----------

const FILM_V = `${KOPF_V} ${BECKEN}
uniform vec3 uHoehe;
void main() {
  vWelt = vec3(position.x, uHoehe.x + textureLod(uForm, aufGitter(position.xy), 0.).r + .0012, -position.y);
  SETZE(.005)
}`;
// Der Strahl schießt flach auseinander, dann springt das Wasser in einem Ring auf seine volle Dicke und läuft zum Abfluss.
const FILM_F = `${KOPF} ${DUENN} ${BECKEN}
uniform vec3 uHoehe; uniform vec2 uFilm; // uFilm: Deckkraft, Stärke des Strahls
float hoehe(vec2 p) {
  vec2 a = p - uAuf.xy, e = p - uAb.xy; float r = length(a) + 1e-4, l = length(e) + 1e-3, w = atan(a.y, a.x); vec2 d = a / r;
  float R = uQuelle.w * (1. + .07 * sin(2. * w + uZeit * .9) + .05 * sin(3. * w - uZeit * 1.7 + 1.) + .035 * sin(5. * w + uZeit * 3.1) + .02 * sin(9. * w - uZeit * 5.3));
  float sprung = uFilm.y * smoothstep(R - .002, R + .007, r) + 1. - uFilm.y, innen = uFilm.y * (1. - smoothstep(R - .015, R, r));
  float h = .0005 + innen * (.00010 * textureLod(uRausch, vec2(w * .1592 * 3., r * 3. - uZeit * 3.), 0.).r + .00007 * cos(r * 900. - uZeit * 60.) * exp(-r * 30.));
  vec2 zug = normalize(d * uFilm.y * .05 / (r + .03) - e / l * (.03 / (l + .05) + .3)); // weg vom Strahl, hin zum Abfluss
  float wo = 0.;
  for (int k = 0; k < 2; k++) { float ph = fract(uZeit * 1.3 + float(k) * .5); vec2 q = p - zug * ph * .10; wo += (1. - abs(2. * ph - 1.)) * (textureLod(uRausch, q * 4.3 + float(k) * .37, 0.).r + .45 * textureLod(uRausch, q * 9.7 + float(k) * .61, 0.).r); }
  float x = (r - R - .006) / .006, buckel = exp(-x * x) * uFilm.y;
  return h + sprung * (.0019 + .00075 * wo) + .0009 * buckel * (1. + .6 * wo);
}
// Abstand zum Rand des Films: So weit reicht die Lache, und so hoch treibt der Schwung das Wasser die Schale hinauf.
float saum(vec2 p) {
  vec4 f = textureLod(uForm, aufGitter(p), 0.); float r = length(p - uAuf.xy);
  float hoch = mix(.014, .075, smoothstep(2.4, 1.1, r / uQuelle.w) * uFilm.y) + .006 * textureLod(uRausch, p * 2.1 + uZeit * .03, 0.).r;
  return min(lache(p), (hoch - f.r) / max(length(f.ba), .3));
}
void main() {
  vec2 p = PLAN(vWelt); vec4 f = textureLod(uForm, aufGitter(p), 0.);
  float px = distance(cameraPosition, vWelt) * uPixel, e = saum(p);
  float da = uFilm.x * smoothstep(-.5, .5, e / px) * smoothstep(3.4, 2.2, length(f.ba));
  if (da < .004) discard;
  const float S = .0011;
  float h = hoehe(p); vec2 g = (vec2(hoehe(p + vec2(S, 0.)), hoehe(p + vec2(0., S))) - h) / S;
  vec2 zumUfer = vec2(saum(p + vec2(.004, 0.)), saum(p + vec2(0., .004))) - e;
  g = g * 1.35 + normalize(zumUfer + 1e-6) * .5 * exp(-max(e, 0.) / max(.003, px * 1.2));
  vec3 Nb = normalize(vec3(-f.b, 1., f.a));
  duenn(vWelt, Nb, vec3(g.x, 0., -g.y), h, .06, .5, 0., .1, da);
}`;

// ---------- Strahl ----------

const FADEN = `
uniform float uVerlauf[34]; uniform float uRest;
uniform vec4 uAustritt, uWurf; // Ort und Radius, Richtung im Grundriss, waagrechtes und senkrechtes Tempo
float offenBei(float alter) { float i = clamp((alter + uRest) * 60., 0., 32.); int a = int(i); return mix(uVerlauf[a], uVerlauf[a + 1], fract(i)); }
float hash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float welle1(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(hash1(i), hash1(i + 1.), f) * 2. - 1.; }
float tempo(float q) { return uWurf.w * pow(max(q, .002), .6); }
vec3 mitte(float T, float q) {
  float w = uWurf.z * pow(max(q, .002), .35), tau = uZeit - T, schwank = T * T * .034;
  return uAustritt.xyz + vec3(uWurf.x * w * T + welle1(tau * 27.) * schwank, -(tempo(q) * T + 4.905 * T * T), -uWurf.y * w * T + welle1(tau * 24. + 40.) * schwank);
}
// Halbmesser: wird mit dem Tempo dünner, schwingt in sich und schnürt sich ein, bis der Strahl reißt
float dicke(float phi, float T, float q) {
  float v0 = tempo(q), v = v0 + 9.81 * T, tau = uZeit - T;
  float r = uAustritt.w * pow(max(q, 1e-4), .2) * smoothstep(0., .04, q) * sqrt(v0 / v);
  float wuchs = .34 * sqrt(7.2e-5 / max(r * r * r, 1e-10)), riss = .016 * exp(min(.62 * T * wuchs, 4.8));
  float ein = 1. + min(riss, 2.4) * sin(6.2832 * tau * 52. + 2.6 * welle1(tau * 17.));
  float rund = .10 * cos(2. * phi + 1.1 + 5. * T) * cos(T * 34. + .6) + .04 * cos(3. * phi - 11. * T + welle1(tau * 7.));
  float unruhe = smoothstep(.03, .26, T) * (.12 * welle1(tau * 33.) + .13 * sin(phi + 4. * welle1(tau * 13.)) * welle1(tau * 37. + 9.) + .08 * sin(2. * phi + 5. * welle1(tau * 21.)) * welle1(tau * 61.));
  return r * sqrt(max(0., ein)) * (1. + rund + unruhe);
}`;
const STRAHL_V = `${KOPF_V} ${FADEN}
uniform vec2 uFall; // Dauer bis zum Auftreffen, Höhe dort
varying vec3 vLage; // Winkel, Alter, Öffnung
void main() {
  float T = position.y * uFall.x, q = offenBei(T), r = dicke(position.x, T, q);
  vWelt = mitte(T, q) + r * vec3(cos(position.x), 0., sin(position.x));
  vWelt.y = max(vWelt.y, uFall.y);
  vLage = vec3(position.x, T, q);
  SETZE(0.)
}`;
const STRAHL_F = `${KOPF} ${FADEN}
uniform vec2 uGrund; // Höhe, auf die er trifft, und wie tief das Wasser dort ist (0 bis 1)
varying vec3 vLage;
void main() {
  float phi = vLage.x, T = vLage.y, q = vLage.z, r = dicke(phi, T, q);
  if (r < 2.5e-4) discard;
  float v = tempo(q) + 9.81 * T, tau = uZeit - T, unten = smoothstep(.01, .24, T), hoch = vWelt.y - uGrund.x;
  float rp = (dicke(phi + .06, T, q) - r) / (.06 * r), rs = (dicke(phi, T + .002, offenBei(T + .002)) - r) / (.002 * v);
  // Riefen, die mit dem Wasser fallen und nach unten unruhiger werden
  vec4 f1 = textureLod(uRausch, vec2(phi / PI2, tau * 2.1), 0.), f2 = textureLod(uRausch, vec2(phi / PI2 * 2. + .3, tau * 7.7), 0.);
  float k = mix(.09, .20, unten), m = mix(.010, .085, unten);
  rp += (f1.g * k + f2.g * 2. * m) / PI2; rs -= r * (f1.b * 2.1 * k + f2.b * 7.7 * m) / v;
  // Kurz über dem Wasser stehen feine Ringe auf dem Strahl.
  rs += .42 * exp(-max(hoch, 0.) / .010) * cos(hoch * 1450.) * step(0., hoch);
  vec3 er = vec3(cos(phi), 0., sin(phi)), ep = vec3(-er.z, 0., er.x);
  vec3 N = normalize(er - ep * rp + vec3(0., rs, 0.)), V = normalize(cameraPosition - vWelt);
  if (dot(N, V) < 0.) N = normalize(N - V * dot(N, V) * 1.02);
  float F = fresnel(max(dot(N, V), .015)), streu = streuung(N), sonne = sonnenlicht(vWelt);

  // Durch den Faden hindurch: vorne hinein, hinten hinaus
  vec3 D = refract(-V, N, .7502);
  float s = clamp(-2. * r * dot(D, er) / max(dot(D.xz, D.xz), .05), 0., 5. * r);
  vec3 X = vWelt + D * s, c = mitte(T, q), hinten = normalize(vec3(X.x - c.x, 0., X.z - c.z) + 1e-6);
  vec3 N2 = normalize(hinten + vec3(-hinten.z, 0., hinten.x) * (f2.r * 3. * m + f1.r * k) - vec3(0., rs * .8, 0.));
  vec3 E = refract(D, -N2, 1.333);
  if (dot(E, E) < .01) E = reflect(D, -N2);
  float weit = bisWand(X, E);
  if (E.y < -.03) weit = min(weit, max(.03, (X.y - uGrund.x) / -E.y));
  float NV = max(dot(N, V), 0.);
  vec3 R = reflect(-V, N), karte = textureLod(uUmgebung, E, 1.).rgb * uUmgebungKraft.x;
  vec3 innen = mix(ausRichtung(X, E, min(weit, 1.6), 0., 14.), min(karte * 1.5, vec3(2.2)), .36) * mix(.42, 1.06, smoothstep(.06, .52, NV)) + glanz(X, E, .012, sonne) * .25;
  vec3 aussen = (ausRichtung(vWelt, R, min(bisWand(vWelt, R), 1.6), .03, 14.) + glanz(vWelt, R, streu * 1.6 + 3e-4, sonne)) * F;
  // Mitgerissene Luft macht den Strahl unten streifig hell.
  float luft = unten * smoothstep(-.1, .9, f2.r + .6 * f1.r) * .34;
  vec3 weiss = (streulicht(vWelt, vec3(0., 1., 0.)) + sonnenfarbe() * sonne * .3) * (.86 + .14 * dot(N, V));
  luft = max(luft, uGrund.y * .92 * smoothstep(.024, .004, hoch + .010 * f2.r + .007 * f1.r));
  #ifdef ABZUG
    ausgabe(vec2(.5), 0., vec3(0.), mix(innen * (1. - F) * vec3(.94, .975, .98) + aussen, weiss, luft), smoothstep(2.5e-4, 6e-4, r));
  #else
    ausgabe(vec2(.5), 0., vec3(mix(.72, .40, smoothstep(.5, .1, dot(N, V)))), aussen + weiss * (.06 + luft * .7), smoothstep(2.5e-4, 6e-4, r));
  #endif
}`;

function neuerStrahl(a, b, teilen) {
  const N = 200, S = 22, orte = [], idx = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= S; i++) orte.push((i / S) * 2 * Math.PI, j / N, 0);
  for (let j = 0; j < N; j++) for (let i = 0; i < S; i++) { const k = j * (S + 1) + i; idx.push(k, k + 1, k + S + 1, k + 1, k + S + 2, k + S + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(orte, 3));
  g.setIndex(idx);
  // Der Bogen zeigt vom nächsten Beckenrand weg.
  let nah = Infinity, rx = 0, ry = 1;
  for (let i = 0, k = b.umriss.length - 1; i < b.umriss.length; k = i++) {
    const [ax, ay] = b.umriss[i], [bx, by] = b.umriss[k], dx = bx - ax, dy = by - ay, t = klemme(((a.ort[0] - ax) * dx + (a.ort[1] - ay) * dy) / (dx * dx + dy * dy || 1));
    const x = a.ort[0] - ax - t * dx, y = a.ort[1] - ay - t * dy, l = Math.hypot(x, y);
    if (l < nah && l > 1e-6) { nah = l; rx = x / l; ry = y / l; }
  }
  const voll = 0.75, r = Math.sqrt(a.menge / 1000 / (Math.PI * voll)) * 1.08, wurfweite = 0.15, verlauf = new Float32Array(34);
  const u = {
    uVerlauf: wert(verlauf), uRest: wert(0), uAustritt: wert(new THREE.Vector4(a.ort[0], a.ort[2], -a.ort[1], r)),
    uWurf: wert(new THREE.Vector4(rx, ry, wurfweite, voll)), uFall: wert(new THREE.Vector2(0.3, 0)), uGrund: wert(new THREE.Vector2(b.boden_z, 0)),
  };
  const netz = new THREE.Mesh(g, teilen({ vertexShader: STRAHL_V, fragmentShader: STRAHL_F, uniforms: u, depthWrite: true }, a.ort));
  netz.renderOrder = 3; netz.visible = false;
  let rest = 0;
  const auf = { x: a.ort[0], y: a.ort[1], stark: 0, tempo: 0 };
  return {
    netz, u, auf, ort: a.ort,
    // ziel: Höhe, auf die der Strahl trifft
    schritt(dt, anteil, ziel) {
      rest += dt;
      while (rest >= 1 / 60) { rest -= 1 / 60; verlauf.copyWithin(1, 0); verlauf[0] = anteil; }
      u.uRest.value = rest;
      verlauf[0] = anteil;
      const hoch = Math.max(0.01, a.ort[2] - ziel), da = verlauf.some((w) => w > 0.004);
      netz.visible = da;
      u.uFall.value.set(Math.sqrt((2 * (hoch + 0.03)) / G), ziel - 0.012);
      // Was jetzt unten ankommt, hat den Hahn vor der Fallzeit verlassen.
      const v0 = (q) => voll * Math.max(q, 0.002) ** 0.6;
      let T = Math.sqrt((2 * hoch) / G), q = 0;
      for (let i = 0; i < 3; i++) { q = verlauf[Math.min(33, Math.round((T + rest) * 60))]; const v = v0(q); T = (Math.sqrt(v * v + 2 * G * hoch) - v) / G; }
      const w = wurfweite * Math.max(q, 0.002) ** 0.35;
      auf.x = a.ort[0] + rx * w * T; auf.y = a.ort[1] + ry * w * T; auf.stark = q; auf.tempo = v0(q) + G * T;
      return da;
    },
    ruhe() { verlauf.fill(0); netz.visible = false; auf.stark = 0; },
  };
}

// ---------- Tropfen ----------

const TROPFEN_V = `${KOPF_V}
attribute vec4 iOrt, iWeg; uniform float uPixel;
varying vec4 vForm; varying float vDa;
void main() {
  vWelt = vec3(iOrt.x, iOrt.z, -iOrt.y);
  vec4 mvPosition = viewMatrix * vec4(vWelt, 1.);
  vec3 v = (viewMatrix * vec4(iWeg.x, iWeg.z, -iWeg.y, 0.)).xyz;
  // So weit fliegt der Tropfen, solange das Auge ihn festhält.
  vec2 s = v.xy * .009; float l = length(s), weit = -mvPosition.z * uPixel, r = max(iOrt.w, weit * .62);
  vec2 e = l > 1e-5 ? s / l : vec2(0., 1.);
  float lang = r + l * .5;
  mvPosition.xy += e * position.y * lang + vec2(e.y, -e.x) * position.x * r;
  vForm = vec4(position.xy, lang / r, r);
  vDa = clamp(iOrt.w * iOrt.w / (r * r), .12, 1.) * mix(1., .42, smoothstep(1., 6., lang / r));
  gl_Position = projectionMatrix * mvPosition; NEBEL
}`;
const TROPFEN_F = `${KOPF}
varying vec4 vForm; varying float vDa;
void main() {
  // Kugel mit gestreckter Mitte
  float y = vForm.y * vForm.z, kern = vForm.z - 1.; vec2 n = vec2(vForm.x, sign(y) * max(0., abs(y) - kern));
  float d = dot(n, n), px = distance(cameraPosition, vWelt) * uPixel / vForm.w;
  if (d > 1.) discard;
  vec3 k = vec3(n, sqrt(1. - d)), N = zuWelt(k), V = normalize(cameraPosition - vWelt), R = reflect(-V, N);
  float F = fresnel(k.z), sonne = sonnenlicht(vWelt), rand = smoothstep(1., 1. - 1.4 * min(px, .7), sqrt(d));
  // Eine Kugel zeigt ihre Umgebung auf dem Kopf.
  vec3 D = refract(-V, N, .62), weiss = streulicht(vWelt, vec3(0., 1., 0.)) + sonnenfarbe() * sonne * .3;
  vec3 licht = (ausRichtung(vWelt, R, 1., .1, 14.) + glanz(vWelt, R, .008, sonne)) * F + weiss * (.10 + .95 / (1. + .30 * kern) * smoothstep(.55, .05, length(k.xy - vec2(-.32, .42)))) + sonnenfarbe() * sonne * .5 * smoothstep(.93, .99, dot(D, zurSonne()));
  vec2 bild = aufBild(vWelt).xy - k.xy * vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * .05;
  ausgabe(bild, 0., vec3(mix(1.35, .62, smoothstep(-.9, .7, k.y)) * (1. - F)), licht, rand * vDa);
}`;

function neueTropfen(zahl, teilen, ort) {
  const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(zahl * 4), b = new Float32Array(zahl * 4);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const iOrt = new THREE.InstancedBufferAttribute(a, 4), iWeg = new THREE.InstancedBufferAttribute(b, 4);
  iOrt.usage = iWeg.usage = THREE.DynamicDrawUsage;
  g.setAttribute('iOrt', iOrt); g.setAttribute('iWeg', iWeg);
  g.instanceCount = 0;
  const netz = new THREE.Mesh(g, teilen({ vertexShader: TROPFEN_V, fragmentShader: TROPFEN_F, uniforms: {}, depthWrite: false }, ort));
  netz.renderOrder = 3; netz.visible = false;
  let n = 0;
  return {
    netz, grenze: zahl,
    get zahl() { return n; },
    neu(x, y, z, vx, vy, vz, r) { if (n < this.grenze) { a.set([x, y, z, r], 4 * n); b.set([vx, vy, vz, 0], 4 * n); n++; } },
    // landet(x, y, z, r, vz): nimmt den Tropfen aus der Luft, wenn er etwas trifft
    schritt(dt, landet) {
      for (let i = 0; i < n; i++) {
        const k = 4 * i;
        a[k] += b[k] * dt; a[k + 1] += b[k + 1] * dt; a[k + 2] += b[k + 2] * dt - 0.5 * G * dt * dt; b[k + 2] -= G * dt;
        if (a[k + 2] < -0.05 || landet(a[k], a[k + 1], a[k + 2], a[k + 3], b[k + 2])) { n--; a.copyWithin(k, 4 * n, 4 * n + 4); b.copyWithin(k, 4 * n, 4 * n + 4); i--; }
      }
      g.instanceCount = n; netz.visible = n > 0;
      iOrt.needsUpdate = iWeg.needsUpdate = true;
    },
    leere() { n = 0; g.instanceCount = 0; netz.visible = false; },
  };
}

// ---------- Überlauf ----------

const BAND_V = `${KOPF_V}
attribute vec3 aHaut; attribute vec2 aBand; uniform sampler2D uFluss; uniform vec3 uBand;
varying vec3 vHaut; varying vec2 vBand;
void main() {
  float c = textureLod(uFluss, vec2(aBand.x / uBand.x, .5), 0.).r;
  // Auf dem Rand steht das Wasser hoch, darunter ist es nur ein Film.
  vWelt = position + aHaut * (.0010 + .0022 * smoothstep(0., .4, c) * smoothstep(.02, -.004, aBand.y));
  vHaut = aHaut; vBand = aBand;
  SETZE(.0025)
}`;
const BAND_F = `${KOPF} ${DUENN}
uniform sampler2D uFluss; uniform vec3 uBand; // Länge des Bandes, Weg bis zum Boden, Drehsinn
uniform vec3 uLaengs;
varying vec3 vHaut; varying vec2 vBand;
// Abstand zum Ufer der Bahnen, mit Steigung. Oben ein geschlossener Film, weiter unten einzelne Bahnen, die sich verbinden.
vec3 bahnen(vec2 q, vec4 f) {
  vec4 m = textureLod(uRausch, vec2(q.y * .8 + uZeit * .006, q.x * .5), 0.), m2 = textureLod(uRausch, vec2(q.y * 2.6 - uZeit * .013, q.x * 1.1 + .4), 0.);
  float unten = smoothstep(.02, .30, q.y), u = q.x + (.030 * m.r + .010 * m2.r) * smoothstep(-.03, .12, q.y);
  vec2 g1 = vec2(1.9, .55), g2 = vec2(3.1, .34);
  vec4 a = textureLod(uRausch, vec2(u * g1.x, q.y * g1.y - uZeit * .010), 0.), b = textureLod(uRausch, vec2(u * g2.x + .31, q.y * g2.y + uZeit * .006), 0.);
  float oben = smoothstep(.012, -.02, q.y), menge = f.r * mix(1.75, 1.15, unten) + oben * smoothstep(.03, .3, f.r) * 1.3 - mix(.72, 1.02, unten);
  vec3 w = vec3(menge + mix(a.r, b.r, unten), mix(a.gb * g1, b.gb * g2, unten));
  return w;
}
void main() {
  vec4 f = textureLod(uFluss, vec2(vBand.x / uBand.x, .5), 0.);
  if (f.r < .004) discard;
  float px = distance(cameraPosition, vWelt) * uPixel;
  vec3 w = bahnen(vBand, f);
  float e = w.x / max(length(w.yz), 14.);
  vec2 hin = w.yz / max(length(w.yz), 1e-3);
  // Vorne läuft die Zunge herunter, nach dem Zudrehen reißt der Film von oben her ab.
  vec4 z = textureLod(uRausch, vec2(vBand.x * 2.3, .2), 0.), z2 = textureLod(uRausch, vec2(vBand.x * 5.7, .7), 0.);
  float zunge = f.g + z.r * .05 + z2.r * .018 - vBand.y, riss = vBand.y - f.b - z2.r * .02;
  if (zunge < e) { e = zunge; hin = vec2(z.g * .115 + z2.g * .1, -1.); hin /= length(hin); }
  if (riss < e) { e = riss; hin = vec2(0., 1.); }
  float da = smoothstep(-.5, .5, e / px);
  if (da < .004) discard;
  float breit = max(.0028, px * 1.15), auf = smoothstep(.01, -.02, vBand.y), dick = mix(.0010, .0030, auf) + .0012 * exp(-max(zunge, 0.) / .02);
  vec2 g = hin * min(.8, dick / breit * 1.1) * (.62 + .5 * z.r + .4 * textureLod(uRausch, vBand.yx * 5.1, 0.).r) * exp(-max(e, 0.) / breit);
  // Rollwellen
  vec4 r1 = textureLod(uRausch, vec2(vBand.x * 3.1 + .1 * z.r, vBand.y * 2.2 - uZeit * 1.35), 0.), r2 = textureLod(uRausch, vec2(vBand.x * 7.3, vBand.y * 5.2 - uZeit * 3.4), 0.);
  g += (r1.gb * vec2(3.1, 2.2) * .0011 + r2.gb * vec2(7.3, 5.2) * .00042) * mix(1., .45, auf) * smoothstep(0., .006, e);
  vec3 Nb = normalize(vHaut), ab = normalize(cross(Nb, uLaengs)) * uBand.z;
  duenn(vWelt, Nb, uLaengs * g.x + ab * g.y, dick, .10, min(bisWand(vWelt + Nb * .02, reflect(normalize(vWelt - cameraPosition), Nb)), 3.), 0., .25, da);
}`;

// Ein Band je Seite des Beckens, von der Innenkante über den Rand und die Lippe bis zum Boden, abgetastet am echten Modell
function neuerUeberlauf(szene, eigene, b, stellen, teilen) {
  const seiten = {};
  for (const s of stellen) (seiten[`${Math.round(s.nx)},${Math.round(s.ny)}`] ??= []).push(s);
  const baender = [];
  for (const liste of Object.values(seiten)) {
    const { nx, ny } = liste[0], quer = Math.abs(nx) > 0.5, laengs = (s) => (quer ? s.y : s.x), kante = quer ? liste[0].x * nx : liste[0].y * ny;
    liste.sort((p, q) => laengs(p) - laengs(q));
    const teil = liste.length > 1 ? (laengs(liste.at(-1)) - laengs(liste[0])) / (liste.length - 1) : 0.05, a0 = laengs(liste[0]) - teil / 2, lang = teil * liste.length;
    const U = quer ? [0, 0, -1] : [1, 0, 0], W = [nx, 0, -ny], Z = 0.01, nu = Math.max(2, Math.round(lang / Z)), nt = 16, nh = Math.ceil((b.rand_z + 0.01) / Z);
    const oben = rastere(szene, eigene, [U, W, [0, 1, 0]], a0, kante - nt * Z, nu, nt, Z, b.rand_z - 0.0016, b.rand_z + 0.02);
    const seite = rastere(szene, eigene, [U, [0, 1, 0], W], a0, 0, nu, nh, Z, kante - 0.12, kante + 0.012);
    const orte = [], haut = [], band = [], idx = [], H = [0.004, 0.009, 0.015, 0.022, 0.030, 0.037, 0.043, 0.050, 0.062, 0.085, 0.12, 0.16, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.62, 0.7, 0.78, 0.85].filter((h) => h < b.rand_z - 0.003);
    const reihen = 9 + H.length;
    let weg = 0;
    for (let i = 0; i < nu; i++) {
      const u = a0 + (i + 0.5) * Z, punkte = [];
      let innen = nt - 1;
      while (innen > 0 && oben[(innen - 1) * nu + i] > -8) innen--;
      const w0 = kante - (nt - innen) * Z, zo = (w) => { const j = klemme(Math.round((w - kante) / Z + nt - 0.5), innen, nt - 1), z = oben[j * nu + i]; return z > -8 ? z : b.rand_z; };
      for (let k = 0; k < 9; k++) { const w = w0 + (kante - 0.004 - w0) * (k / 8); punkte.push([w, zo(w)]); }
      const spitze = punkte.at(-1)[1];
      for (const h of H) {
        const z = Math.max(0.0015, spitze - h), j = klemme(Math.floor(z / Z), 0, nh - 1);
        let w = -9;
        for (let d = -1; d <= 1; d++) w = Math.max(w, seite[j * nu + klemme(i + d, 0, nu - 1)]);
        punkte.push([w > -8 ? w : kante, z]);
      }
      punkte.push([punkte.at(-1)[0], 0.0015]);
      let s = 0;
      const wege = punkte.map(([w, z], k) => (k ? (s += Math.hypot(w - punkte[k - 1][0], z - punkte[k - 1][1])) : 0)), null0 = wege[8];
      weg = Math.max(weg, s - null0);
      punkte.forEach(([w, z], k) => {
        const [wa, za] = punkte[Math.max(0, k - 1)], [wb, zb] = punkte[Math.min(punkte.length - 1, k + 1)], l = Math.hypot(wb - wa, zb - za) || 1, nw = -(zb - za) / l, nz = (wb - wa) / l;
        orte.push(quer ? w * nx : u, z, quer ? -u : -w * ny); haut.push(quer ? nw * nx : 0, nz, quer ? 0 : -nw * ny); band.push(u - a0, wege[k] - null0);
      });
      if (i) for (let k = 0; k < reihen; k++) { const p = i * (reihen + 1) + k, q = p - reihen - 1; idx.push(q, p, p + 1, q, p + 1, q + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(orte, 3));
    g.setAttribute('aHaut', new THREE.Float32BufferAttribute(haut, 3));
    g.setAttribute('aBand', new THREE.Float32BufferAttribute(band, 2));
    g.setIndex(idx);
    const fluss = halbbild(liste.length, 1, 4), m = liste.length;
    const u = { uFluss: wert(fluss.bild), uBand: wert(new THREE.Vector3(lang, weg, nx < -0.5 || ny > 0.5 ? 1 : -1)), uLaengs: wert(new THREE.Vector3(...U)) };
    const netz = new THREE.Mesh(g, teilen({ vertexShader: BAND_V, fragmentShader: BAND_F, uniforms: u, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }, [liste[0].x + nx * 0.2, liste[0].y + ny * 0.2]));
    netz.renderOrder = 2; netz.visible = false;
    const c = new Float32Array(m), vorn = new Float32Array(m).fill(-0.08), riss = new Float32Array(m).fill(-0.1);
    let da = false;
    baender.push({
      netz,
      get da() { return da; },
      // stelle(x, y, stark) wird für jede Stelle gerufen, an der Wasser unten ankommt, kante(…) für die Lippe
      schritt(dt, lippe, fuss, staerke = 1) {
        da = false;
        for (let k = 0; k < m; k++) {
          const s = liste[k], q = Math.max(0, s.fluss);
          if (q > 0) {
            const ziel = klemme(0.34 + 0.66 * Math.sqrt(q / 0.016));
            if (c[k] < 0.01) { vorn[k] = -0.08; riss[k] = -0.1; }
            c[k] += (ziel - c[k]) * (1 - Math.exp(-dt * (c[k] < ziel ? 2.2 : 0.9)));
            vorn[k] = Math.min(weg + 0.1, vorn[k] + dt * (vorn[k] < 0 ? 0.12 : 0.36)); riss[k] = -0.1;
          } else if (c[k] > 0) {
            riss[k] += dt * (riss[k] < 0.03 ? 0.05 : 0.2); c[k] *= Math.exp(-dt * 0.42);
            vorn[k] = Math.min(weg + 0.1, vorn[k] + dt * 0.2);
            if (c[k] < 0.03 || riss[k] > weg) c[k] = 0;
          }
          if (c[k] > 0) {
            da = true;
            const o = laengs(s) + um0() * teil * 0.5, x = quer ? s.x : o, y = quer ? o : s.y;
            if (vorn[k] > 0.045 && riss[k] < 0.05 && wurf() < dt * (0.4 + 3 * c[k])) lippe(x, y, nx, ny);
            if (vorn[k] > weg - 0.01 && wurf() < dt * 5 * c[k]) fuss(x, y, nx, ny, c[k]);
          }
        }
        if (!da && !netz.visible) return;
        netz.visible = da;
        const R = fluss.roh, bei = (f, k) => f[klemme(k, 0, m - 1)];
        for (let k = 0; k < m; k++) { R[4 * k] = ((bei(c, k - 1) + 2 * c[k] + bei(c, k + 1)) / 4) * staerke; R[4 * k + 1] = Math.max(vorn[k], (bei(vorn, k - 1) + bei(vorn, k + 1)) / 2 - 0.05); R[4 * k + 2] = riss[k]; }
        fluss.frisch();
      },
      leere() { c.fill(0); vorn.fill(-0.08); riss.fill(-0.1); da = false; netz.visible = false; },
    });
  }
  return baender;
}

// ---------- Pfütze ----------

const PFUETZE_V = `${KOPF_V}
uniform vec4 uPlatz;
void main() { vec2 p = mix(uPlatz.xy, uPlatz.zw, position.xy); vWelt = vec3(p.x, .0013, -p.y); SETZE(.003) }`;
const PFUETZE_F = `${KOPF} ${DUENN}
uniform sampler2D uTiefe; uniform vec4 uGitter; uniform vec2 uRaster; // Tiefe in mm, Steigung in mm je m, Nässe
uniform vec4 uRinge[RINGE];     // Ort, Alter, Stärke
uniform vec4 uKasten[4]; uniform vec4 uKastenHoehe; uniform vec4 uRaeume[RAEUME];
uniform float uUnruhe;          // Zittern der ganzen Pfütze
void main() {
  vec2 p = PLAN(vWelt); vec4 raum = vec4(0.);
  for (int i = 0; i < RAEUME; i++) { vec4 k = uRaeume[i]; if (all(greaterThan(p, k.xy)) && all(lessThan(p, k.zw))) raum = k; }
  if (raum.z == 0.) discard;
  vec3 blick = vWelt - cameraPosition; float weitweg = length(blick), px = weitweg * uPixel;
  float flach = px * weitweg / max(.02, cameraPosition.y); // so tief reicht ein Bildpunkt über den Boden
  vec4 r1 = textureLod(uRausch, p * 1.15, 0.), r2 = textureLod(uRausch, p.yx * 3.4 + .4, 0.), r3 = textureLod(uRausch, p * 11.3 + .1, 0.);
  vec4 f = glatt(uTiefe, (p + vec2(r2.r, r1.r) * .006 - uGitter.xy) * uGitter.zw, uRaster);
  float hoch = f.r - 1.25 - .36 * r1.r - .24 * r2.r - .035 * r3.r;
  vec2 steil = f.gb - (.36 * 1.15 * r1.gb + .24 * 3.4 * r2.bg + .035 * 11.3 * r3.gb); float s = length(steil);
  float e = hoch / max(s, 9.); // Abstand zum Ufer
  float fuss = mix(px, flach, abs(dot(steil / max(s, 1e-3), normalize(blick.xz * vec2(1., -1.))))), da = smoothstep(-.5, .5, e / fuss);
  float feucht = smoothstep(.40, .85, f.a + .20 * r1.r + .16 * r2.r + .05 * r3.r) * step(.02, f.a);
  if (max(da, feucht) < .01) discard;

  vec2 g = vec2(0.); float mitte = smoothstep(.002, .02, e);
  float breit = max(.0060, fuss * 1.3), dick = min(max(f.r, 1.6), 3.2) * 1e-3;
  g += steil / max(s, 1e-3) * min(.75, 1.5 * dick / breit) * exp(-max(e, 0.) / breit) * da;
  if (uUnruhe > .001 && da > 0.) {
    vec4 w1 = textureLod(uRausch, p * 2.9 + uZeit * vec2(.13, .19), 0.), w2 = textureLod(uRausch, p * 6.7 - uZeit * vec2(.41, .23), 0.);
    g += (w1.gb * .00055 + w2.gb * .00038) * uUnruhe * mitte;
  }
  for (int i = 0; i < RINGE; i++) {
    vec4 k = uRinge[i]; vec2 d = p - k.xy; float l = length(d) + 1e-4, x = l - .19 * k.z - .006, w = .012 + .040 * k.z, lang = .015 + .014 * k.z;
    if (k.w > .001 && abs(x) < 2.5 * w) g += d / l * k.w * sin(x * 6.2832 / lang) * exp(-x * x / (w * w)) * mitte * smoothstep(0., .012, l) * smoothstep(0., .06, k.z) * smoothstep(.55, .2, fuss / lang);
  }
  vec3 V = normalize(-blick), N = normalize(vec3(-g.x, 1., g.y)), R = reflect(-V, N); R.y = max(R.y, .02);
  // Was sich spiegelt: Wände des Raums, davor Wanne und Schränke
  vec2 e2 = PLAN(R) + step(abs(PLAN(R)), vec2(1e-5)) * 1e-4, t = max((raum.xy - p) / e2, (raum.zw - p) / e2);
  float weit = min(t.x, t.y); if (weit * R.y > 2.5) weit = -1.;
  for (int i = 0; i < 4; i++) {
    vec4 k = uKasten[i]; vec2 a = (k.xy - p) / e2, b = (k.zw - p) / e2; float rein = max(min(a.x, b.x), min(a.y, b.y)), raus = min(max(a.x, b.x), max(a.y, b.y));
    if (rein > -.02 && rein < raus && rein * R.y < uKastenHoehe[i] && (weit < 0. || rein < weit)) weit = max(rein, 0.);
  }
  duenn(vWelt, vec3(0., 1., 0.), vec3(g.x, 0., -g.y), dick, mix(.62 * feucht, 1., da), weit, .05 * (1. - da), .60 * da, max(da, feucht * .8));
}`;

function neuePfuetze(teilen, boden, sperren, hoehen, ringzahl) {
  const u = {
    uTiefe: wert(null), uGitter: wert(new THREE.Vector4()), uRaster: wert(new THREE.Vector2(1, 1)), uPlatz: wert(new THREE.Vector4()), uUnruhe: wert(0),
    uRinge: wert(Array.from({ length: 8 }, () => new THREE.Vector4())),
    uKasten: wert(Array.from({ length: 4 }, (_, i) => new THREE.Vector4(...(sperren[i] ?? [-90, -90, -90, -90])))), uKastenHoehe: wert(new THREE.Vector4(...[0, 1, 2, 3].map((i) => hoehen[i] ?? 0.4))),
    uRaeume: wert(boden.map((r) => new THREE.Vector4(...r))),
  };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const netz = new THREE.Mesh(g, teilen({ vertexShader: PFUETZE_V, fragmentShader: PFUETZE_F, uniforms: u, depthWrite: false }, [boden[0][0] + 0.1, boden[0][1] + 0.1]));
  netz.renderOrder = 1; netz.visible = false;
  let feld = null, bild, rand, version = -1, warte = 0, naechster = 0, still = 0;
  function richteEin(pf) {
    feld = pf; bild = halbbild(pf.nx, pf.ny, 4);
    u.uTiefe.value = bild.bild; u.uRaster.value.set(pf.nx, pf.ny); u.uGitter.value.set(pf.x0, pf.y0, 1 / (pf.nx * pf.zelle), 1 / (pf.ny * pf.zelle));
    // Wände und Möbel übernehmen die Tiefe davor, sonst bliebe zwischen Pfütze und Wand ein trockener Streifen.
    rand = [];
    const schon = new Set(), frei = (i, j) => { const x = pf.x0 + (i + 0.5) * pf.zelle, y = pf.y0 + (j + 0.5) * pf.zelle; return boden.some((r) => drin(r, x, y)) && !sperren.some((r) => drin(r, x, y)); };
    for (const weit of [1, 2]) for (let j = 2; j < pf.ny - 2; j++) for (let i = 2; i < pf.nx - 2; i++) {
      if (frei(i, j)) continue;
      const nachbarn = [];
      for (let b = -weit; b <= weit; b++) for (let a = -weit; a <= weit; a++) if (Math.max(Math.abs(a), Math.abs(b)) === weit && frei(i + a, j + b)) nachbarn.push((j + b) * pf.nx + i + a);
      if (nachbarn.length && !schon.has(j * pf.nx + i)) { rand.push([j * pf.nx + i, nachbarn]); schon.add(j * pf.nx + i); }
    }
  }
  function frische(pf) {
    const { nx, ny, zelle, tiefe, nass } = pf, R = bild.roh;
    let neu = 0; // größte Änderung seit dem letzten Mal
    let i0 = nx, i1 = -1, j0 = ny, j1 = -1;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, t = tiefe[k] * 1000, w = nass[k];
      if (Math.abs(R[4 * k] - t) > neu) neu = Math.abs(R[4 * k] - t);
      if (Math.abs(R[4 * k + 3] - w) > neu) neu = Math.abs(R[4 * k + 3] - w);
      R[4 * k] = t; R[4 * k + 3] = w;
      if (t > 0 || w > 0.02) { if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; }
    }
    still = neu > 0.004 ? 0 : still + 1;
    if (i1 < 0) { if (netz.visible) bild.frisch(); netz.visible = false; return; }
    for (const [k, nachbarn] of rand) { let t = 0, w = 0, z = 0; for (const n of nachbarn) { const a = R[4 * n]; if (a > 0) { t += a; z++; } w = Math.max(w, R[4 * n + 3]); } R[4 * k] = z ? t / z : 0; R[4 * k + 3] = w; }
    i0 = Math.max(1, i0 - 2); i1 = Math.min(nx - 2, i1 + 2); j0 = Math.max(1, j0 - 2); j1 = Math.min(ny - 2, j1 + 2);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = 4 * (j * nx + i); R[k + 1] = (R[k + 4] - R[k - 4]) / (2 * zelle); R[k + 2] = (R[k + 4 * nx] - R[k - 4 * nx]) / (2 * zelle); }
    bild.frisch();
    netz.visible = true;
    u.uPlatz.value.set(pf.x0 + i0 * zelle, pf.y0 + j0 * zelle, pf.x0 + (i1 + 1) * zelle, pf.y0 + (j1 + 1) * zelle);
  }
  return {
    netz,
    ring(x, y, stark) { const r = u.uRinge.value[naechster]; naechster = (naechster + 1) % ringzahl(); r.set(x, y, 0, stark); u.uUnruhe.value = Math.min(1, u.uUnruhe.value + stark * 0.12); },
    // Steht hier Wasser?
    nass(x, y) { if (!feld) return false; const i = Math.floor((x - feld.x0) / feld.zelle), j = Math.floor((y - feld.y0) / feld.zelle); return i >= 0 && j >= 0 && i < feld.nx && j < feld.ny && feld.tiefe[j * feld.nx + i] > 0.0008; },
    schritt(dt, pf) {
      if (!pf) return false;
      if (feld !== pf) richteEin(pf);
      warte -= dt;
      if (pf.version !== version && warte <= 0) {
        version = pf.version; warte = pf.menge > 0 && still < 20 ? 0.03 : 0.3;
        frische(pf);
      }
      if (!netz.visible) return false;
      let an = still < 20;
      for (const r of u.uRinge.value) if (r.w > 0.001) { r.z += dt; r.w *= Math.exp(-dt * 2.6); an = true; } else r.w = 0;
      u.uUnruhe.value *= Math.exp(-dt * 0.9);
      return an || u.uUnruhe.value > 0.01;
    },
    leere() { netz.visible = false; version = -1; still = 0; for (const r of u.uRinge.value) r.w = 0; u.uUnruhe.value = 0; if (bild) { bild.roh.fill(0); bild.frisch(); } },
  };
}

// ---------- Zusammenbau ----------

export function neuesWasserbild({ szene, kamera, renderer, becken, auslaesse, boden = BODEN, sperren = SPERREN, zielbild = () => null, mitPfuetze = true }) {
  const gruppe = new THREE.Group();
  gruppe.name = 'Wasser';
  let stufe = STUFEN.hoch, zeit = 0, abzugBild = -1, puls = 0, linear = false, bereit = false, kopie = null;
  const mass = new THREE.Vector2(), abzug = new THREE.FramebufferTexture(4, 4);
  abzug.minFilter = abzug.magFilter = THREE.LinearFilter;
  const licht = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog]);
  const alle = {
    uAbzug: wert(abzug), uRausch: wert(rauschbild()), uBlasen: wert(blasenbild()), ...wellenbilder(), uUmgebung: wert(null), uUmgebungKraft: wert(new THREE.Vector2(0.3, 5)), uZeit: wert(0), uPixel: wert(0.001),
  };
  const stoffe = [];
  function richte(m) {
    m.defines = { SCHRITTE: stufe.schritte, RINGE: stufe.ringe, RAEUME: boden.length };
    if (stufe.abzug) m.defines.ABZUG = '';
    if (linear) m.defines.LINEAR = ''; else if (renderer.toneMapping === THREE.NeutralToneMapping) m.defines.NEUTRAL = '';
    m.needsUpdate = true;
  }
  // ort: ein Punkt im Raum, dessen Wände sich im Wasser spiegeln
  function teilen(angaben, ort) {
    const r = boden.find((k) => drin(k, ort[0], ort[1])) ?? [ort[0] - 1.6, ort[1] - 1.6, ort[0] + 1.6, ort[1] + 1.6];
    const raum = { uRaumA: wert(new THREE.Vector3(r[0], 0, -r[3])), uRaumB: wert(new THREE.Vector3(r[2], 2.5, -r[1])) };
    const m = new THREE.ShaderMaterial({ lights: true, fog: true, transparent: true, premultipliedAlpha: true, ...angaben, uniforms: { ...licht, ...alle, ...raum, ...angaben.uniforms } });
    richte(m);
    stoffe.push(m);
    return m;
  }

  // Kopiert das bis hierher fertige Bild, einmal je Zeichnung und erst, wenn das erste Wasser an der Reihe ist.
  function vorZeichnen() {
    const nr = renderer.info.render.frame, ziel = renderer.getRenderTarget();
    if (abzugBild === nr || !stufe.abzug || (ziel && (!kopie || ziel !== zielbild()))) return;
    abzugBild = nr;
    if (ziel) { loese(ziel); return; }
    renderer.getDrawingBufferSize(mass);
    if (abzug.image.width !== mass.x || abzug.image.height !== mass.y) { abzug.dispose(); abzug.image.width = mass.x; abzug.image.height = mass.y; }
    renderer.copyFramebufferToTexture(abzug);
  }
  // Mit Nachbearbeitung entsteht das Bild in einem Zwischenbild mit mehreren Abtastungen je Punkt, die hier gemittelt werden.
  function loese(ziel) {
    const gl = renderer.getContext(), p = renderer.properties.get(ziel), von = p.__webglMultisampledFramebuffer ?? p.__webglFramebuffer, { width: b, height: h } = ziel;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, von);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, renderer.properties.get(kopie).__webglFramebuffer);
    gl.blitFramebuffer(0, 0, b, h, 0, 0, b, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, von);
  }
  function passe() {
    const ziel = zielbild();
    if (!!ziel !== linear || !bereit) { bereit = true; linear = !!ziel; stoffe.forEach(richte); uebersetze(); }
    if (ziel && stufe.abzug && gruppe.visible && (kopie?.width !== ziel.width || kopie.height !== ziel.height)) {
      kopie?.dispose();
      kopie = new THREE.WebGLRenderTarget(ziel.width, ziel.height, { type: ziel.texture.type, depthBuffer: false });
      renderer.initRenderTarget(kopie);
    }
    alle.uAbzug.value = linear && kopie ? kopie.texture : abzug;
  }
  // In Spiegelbildern und Umgebungsbildern fehlt das Wasser, dort passt der Abzug nicht.
  szene.onBeforeRender = (r, s, k, ziel) => { gruppe.visible = !ziel || ziel === zielbild(); };
  const nimm = (netz) => { netz.onBeforeRender = vorZeichnen; netz.frustumCulled = false; gruppe.add(netz); return netz; };

  const strahlen = {}, mulden = {}, ueberlauf = {};
  for (const [n, a] of Object.entries(auslaesse)) { strahlen[n] = neuerStrahl(a, becken[a.becken], teilen); nimm(strahlen[n].netz); }
  const einer = Object.values(auslaesse)[0].ort, tropfen = neueTropfen(STUFEN.hoch.tropfen, teilen, einer);
  nimm(tropfen.netz);
  const hoehen = sperren.map((r) => { const b = Object.values(becken).find((k) => drin(r, ...k.abfluss)); return b ? b.rand_z : 0.42; });
  const pfuetze = neuePfuetze(teilen, boden, sperren, hoehen, () => stufe.ringe);
  if (mitPfuetze) nimm(pfuetze.netz);
  function mulde(n) {
    if (mulden[n]) return mulden[n];
    szene.updateMatrixWorld();
    const b = becken[n], form = tasteBecken(szene, gruppe, b), wellen = neueWellen(form);
    const u = {
      ...form.u, ...wellen.u, uHoehe: wert(new THREE.Vector3(b.boden_z, 0, b.rand_z)), uFilm: wert(new THREE.Vector2()), uRege: wert(0),
      uAuf: wert(new THREE.Vector4(0, 0, 0, 0)), uAb: wert(new THREE.Vector4(...b.abfluss, 0, 0)), uQuelle: wert(new THREE.Vector4(...b.abfluss, 0, 0.1)),
    };
    const flaeche = nimm(new THREE.Mesh(form.netz, teilen({ vertexShader: FLAECHE_V, fragmentShader: FLAECHE_F, uniforms: u, depthWrite: true }, b.abfluss)));
    const film = nimm(new THREE.Mesh(form.netz, teilen({ vertexShader: FILM_V, fragmentShader: FILM_F, uniforms: u, depthWrite: false }, b.abfluss)));
    const marke = new THREE.Mesh(form.netz, teilen({ vertexShader: FLAECHE_V, fragmentShader: MARKE_F, uniforms: u, depthWrite: false, ...NUR_ALPHA }, b.abfluss));
    marke.frustumCulled = false; gruppe.add(marke);
    marke.renderOrder = 0.5; flaeche.renderOrder = 1; film.renderOrder = 2; flaeche.visible = film.visible = marke.visible = false;
    return (mulden[n] = { form, wellen, flaeche, film, marke, u, reich: 0 });
  }

  // Spritzer an der Auftreffstelle: aus vollem Becken steil, von der blanken Schale flach
  let schuld = 0;
  function spritze(dt, auf, z, nassGrad) {
    schuld += dt * auf.stark * (90 + 80 * nassGrad);
    for (; schuld > 1; schuld--) {
      const w = wurf() * 2 * Math.PI, steil = nassGrad > 0.5 ? 0.9 + 0.55 * wurf() : 0.12 + 0.6 * wurf() ** 1.6, v = (0.35 + 0.95 * wurf() ** 2) * Math.min(1.2, auf.tempo / 2.4) * (nassGrad > 0.5 ? 1 : 1.2);
      const r = 0.0005 + 0.0014 * wurf() ** 4, weit = 0.006 + 0.016 * wurf();
      tropfen.neu(auf.x + Math.cos(w) * weit, auf.y + Math.sin(w) * weit, z + 0.003, Math.cos(w) * v * Math.cos(steil), Math.sin(w) * v * Math.cos(steil), v * Math.sin(steil), r);
    }
  }
  function landet(x, y, z, r, vz) {
    for (const [n, m] of Object.entries(mulden)) {
      const g = m.form.bei(x, y);
      if (g === null || z > becken[n].rand_z + 0.004) continue;
      const w = m.flaeche.visible ? m.u.uHoehe.value.y : -1;
      if (z > Math.max(g, w)) return false;
      if (w > g + 0.004) m.wellen.stoss(x, y, Math.min(1, r / 0.0015) * 0.00016 * Math.min(3, -vz), 0.013);
      return true;
    }
    if (sperren.some((s, i) => drin(s, x, y, -0.004) && z < hoehen[i])) return true;
    if (z > 0.002) return false;
    if (pfuetze.nass(x, y)) pfuetze.ring(x, y, Math.min(0.10, 0.04 * Math.min(2.4, r / 0.001)));
    if (r > 0.0011) for (let i = 0; i < 3; i++) { const w = wurf() * 6.28; tropfen.neu(x, y, 0.004, Math.cos(w) * 0.25, Math.sin(w) * 0.25, 0.4 + 0.5 * wurf(), 0.0005 + 0.0003 * wurf()); }
    return true;
  }

  function schritt(dt, stand) {
    let bewegt = false;
    passe();
    zeit = (zeit + dt) % 3600;
    alle.uZeit.value = zeit;
    alle.uUmgebung.value = szene.environment;
    alle.uUmgebungKraft.value.set(szene.environmentIntensity, Math.max(1, (szene.environment?.mipmaps?.length || 6) - 1));
    renderer.getDrawingBufferSize(mass);
    alle.uPixel.value = (2 * Math.tan((kamera.fov * Math.PI) / 360)) / kamera.zoom / mass.y;
    puls += (um0() - puls) * Math.min(1, dt * 16);

    const treffer = {};
    for (const [n, s] of Object.entries(strahlen)) {
      const a = auslaesse[n], lage = stand.becken[a.becken], b = becken[a.becken], w = stand.auslass[n] ?? {}, an = w.anteil ?? 0, m = mulden[a.becken];
      const unten = Math.max(lage.spiegel, m?.form.bei(s.auf.x, s.auf.y) ?? b.boden_z);
      const da = s.schritt(dt, an, unten + 0.001);
      if (an === 0 && w.fluss > 0 && wurf() < dt * (1.2 + w.fluss * 900)) tropfen.neu(s.ort[0], s.ort[1], s.ort[2] - 0.004, 0, 0, -0.05, 0.0021); // der Hahn tropft nach
      if (!da) continue;
      bewegt = true;
      s.u.uGrund.value.set(unten, weich(0.01, 0.06, unten - (m?.form.bei(s.auf.x, s.auf.y) ?? b.boden_z)));
      if (s.auf.stark > 0.01) treffer[a.becken] ??= { ...s.auf, z: unten };
      if (s.auf.stark > 0.1 && wurf() < dt * 14 * s.auf.stark) { const T = 0.5 + 0.5 * wurf(), h = (s.ort[2] - unten) * T; tropfen.neu(s.ort[0] + (s.auf.x - s.ort[0]) * Math.sqrt(T) + um0() * 0.006, s.ort[1] + (s.auf.y - s.ort[1]) * Math.sqrt(T) + um0() * 0.006, s.ort[2] - h, um0() * 0.12, um0() * 0.12, -Math.sqrt(0.5 + 2 * G * h), 0.0006 + 0.0007 * wurf()); }
    }
    for (const [n, b] of Object.entries(becken)) {
      const lage = stand.becken[n], hier = treffer[n], liter = lage.liter ?? 0;
      if (!hier && !mulden[n] && liter <= 0) continue;
      const m = mulde(n), { u, wellen } = m, auf = u.uAuf.value, ab = u.uAb.value, quelle = u.uQuelle.value, ruhig = 1 - Math.exp(-dt * 4);
      // Kurz vor dem Überlaufen hebt sich die Fläche über die Kante.
      const spiegel = lage.spiegel + 0.0035 * weich(b.rand_z - 0.012, b.rand_z + 0.002, lage.spiegel), grund = m.form.bei(hier?.x ?? b.abfluss[0], hier?.y ?? b.abfluss[1]) ?? b.boden_z;
      const tief = spiegel - b.boden_z, dort = Math.max(0, spiegel - grund);
      m.flaeche.visible = tief > 0.0025 && liter > 0; m.marke.visible = m.flaeche.visible && stufe.abzug > 0;
      u.uHoehe.value.set(b.boden_z, spiegel, b.rand_z + 0.0008);
      const satt = weich(0.006, 0.05, dort), stark = hier ? hier.stark : 0;
      if (hier) { auf.x = hier.x; auf.y = hier.y; auf.w = hier.tempo; quelle.x += (hier.x - quelle.x) * ruhig; quelle.y += (hier.y - quelle.y) * ruhig; } else { quelle.x += (b.abfluss[0] - quelle.x) * ruhig * 0.4; quelle.y += (b.abfluss[1] - quelle.y) * ruhig * 0.4; }
      auf.z += (stark * weich(0.002, 0.02, dort) - auf.z) * (hier ? 1 : 1 - Math.exp(-dt * 6));
      const sprung = (0.030 + 0.38 * auslassmenge(n)) * Math.sqrt(Math.max(stark, 0.05)), ziel = Math.max(reichweite(m.form, liter), hier ? sprung * 1.75 : 0);
      m.reich += (ziel - m.reich) * (1 - Math.exp(-dt * (ziel > m.reich ? 3 : 1.6)));
      quelle.z = Math.min(m.reich, lage.reich ?? Infinity); quelle.w = sprung;

      // Der Film gehört zum blanken Boden, die Fläche übernimmt ab ein paar Millimetern.
      const duenn = 1 - weich(0.004, 0.012, dort), film = m.film.visible = duenn > 0.01 && m.reich > 0.02 && (hier || liter > 0);
      if (film) { u.uFilm.value.set(duenn, stark); bewegt = true; }
      m.stark = stark;
      if (hier) spritze(dt, hier, Math.max(spiegel, grund), satt);
      if (!m.flaeche.visible) { if (wellen.kraft) wellen.ruhe(); ab.z = ab.w = 0; continue; }

      wellen.stelle(spiegel, stufe.takt);
      wellen.schritt(dt, stufe.takt, hier && ((t) => {
        const st = stark * satt;
        wellen.stoss(hier.x + um0() * 0.012, hier.y + um0() * 0.012, st * t * (0.03 + 0.34 * puls + 0.16 * um0()), 0.022);
        if (wurf() < t * 16) { const w = wurf() * 6.28, d = 0.03 + 0.12 * wurf(); wellen.stoss(hier.x + Math.cos(w) * d, hier.y + Math.sin(w) * d, st * 0.0011 * um0(), 0.018); }
      }));
      const unruhe = Math.max(stark * satt, lage.ablauf > 0.05 ? 0.25 * weich(0.2, 0.03, tief) : 0);
      u.uRege.value += (unruhe - u.uRege.value) * (1 - Math.exp(-dt * (unruhe > u.uRege.value ? 1.6 : 0.45)));
      const sog = lage.ablauf > 0.02 ? weich(0.17, 0.05, tief) * weich(0.004, 0.02, tief) : 0;
      ab.z += (sog - ab.z) * (1 - Math.exp(-dt * 2.5));
      ab.w = ab.z * Math.min(0.055, tief + 0.012);
      if (wellen.kraft > 3e-5 || u.uRege.value > 0.01 || hier || ab.z > 0.005 || lage.ablauf > 0) bewegt = true;
    }

    for (const n of new Set((stand.ueberlaufstellen ?? []).filter((s) => s.fluss > 0).map((s) => s.becken ?? 'Wanne'))) {
      if (ueberlauf[n]) continue;
      szene.updateMatrixWorld();
      ueberlauf[n] = neuerUeberlauf(szene, gruppe, becken[n], stand.ueberlaufstellen.filter((s) => (s.becken ?? 'Wanne') === n), teilen);
      for (const k of ueberlauf[n]) nimm(k.netz);
    }
    for (const [n, liste] of Object.entries(ueberlauf)) for (const k of liste) {
      const lippe = becken[n].rand_z - 0.042;
      k.schritt(dt, (x, y, nx, ny) => tropfen.neu(x + nx * 0.001, y + ny * 0.001, lippe, nx * 0.03 + um0() * 0.02, ny * 0.03 + um0() * 0.02, -0.05, 0.0014 + 0.0009 * wurf()),
        (x, y, nx, ny, c) => { pfuetze.ring(x + nx * 0.02, y + ny * 0.02, 0.035 * c); if (wurf() < 0.4) tropfen.neu(x + nx * 0.01, y + ny * 0.01, 0.006, nx * 0.25 * wurf() + um0() * 0.15, ny * 0.25 * wurf() + um0() * 0.15, 0.3 + 0.4 * wurf(), 0.0007); }, stand.becken[n].band);
      if (k.da) bewegt = true;
    }
    if (pfuetze.schritt(dt, stand.pfuetze)) bewegt = true;
    if (tropfen.zahl) bewegt = true;
    tropfen.schritt(dt, landet);
    return bewegt;
  }
  // So weit kommt eine Lache von 2,6 mm: erst rund, dann zwischen den Längswänden
  function reichweite({ nx, ny, zelle }, liter) {
    const A = liter / 2.6, r = (Math.min(nx, ny) * zelle - 0.04) / 2;
    return A < Math.PI * r * r ? Math.sqrt(A / Math.PI) : r + (A - Math.PI * r * r) / (4 * r);
  }
  const mengen = {};
  const auslassmenge = (n) => (mengen[n] ??= Math.max(...Object.values(auslaesse).filter((a) => a.becken === n).map((a) => a.menge)));

  // Alle Shader übersetzt die Grafikkarte vorab im Hintergrund, sonst stockt das Bild beim ersten Wasser.
  const probe = new THREE.Group(), punkt = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(9, 3));
  for (const [vertexShader, fragmentShader, mehr] of [[FLAECHE_V, FLAECHE_F, { depthWrite: true }], [FLAECHE_V, MARKE_F, { depthWrite: false, ...NUR_ALPHA }], [FILM_V, FILM_F, { depthWrite: false }], [BAND_V, BAND_F, { depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }]])
    probe.add(new THREE.Mesh(punkt, teilen({ vertexShader, fragmentShader, uniforms: {}, ...mehr }, einer)));
  function uebersetze() {
    const vorher = renderer.getRenderTarget();
    renderer.setRenderTarget(zielbild());
    for (const g of [probe, gruppe]) renderer.compile(g, kamera, szene);
    renderer.setRenderTarget(vorher);
  }

  return {
    gruppe, schritt, passe,
    qualitaet(q) { stufe = STUFEN[q] ?? STUFEN.hoch; tropfen.grenze = stufe.tropfen; stoffe.forEach(richte); uebersetze(); for (const m of Object.values(mulden)) m.wellen.neuerTakt(); },
    // nur: leert ein einzelnes Becken
    leere(nur = null) {
      for (const [n, s] of Object.entries(strahlen)) if (!nur || auslaesse[n].becken === nur) s.ruhe();
      for (const [n, m] of Object.entries(mulden)) { if (nur && n !== nur) continue; m.wellen.ruhe(); m.flaeche.visible = m.film.visible = m.marke.visible = false; m.reich = m.u.uRege.value = 0; m.u.uAuf.value.z = m.u.uAb.value.z = m.u.uAb.value.w = 0; }
      for (const [n, liste] of Object.entries(ueberlauf)) if (!nur || n === nur) for (const k of liste) k.leere();
      if (!nur) { tropfen.leere(); pfuetze.leere(); }
    },
  };
}
