// Rauchschicht unter der Decke. Gerechnet wird nur, wie dick sie über jedem Fleck des Grundrisses ist: Sie breitet sich im Zimmer aus
// und zieht erst durch eine offene Tür, wenn sie bis unter den Türsturz reicht. Gezeichnet wird sie als Körper: Der Shader geht den
// Blickstrahl entlang und hält an Wänden an. Zur Anschauung, keine Brandberechnung.
import * as THREE from 'three';
import { Z, X0, Y0, NX, NY } from './feld.js?v=72cde6a83c';

const N = NX * NY, WAND = 0, RAUM = 1, TUER = 2, MEISTE = 1.45;               // tiefer sinkt sie nicht, sonst sieht man nichts mehr
const TAKT = 0.1, wert = (value) => ({ value });

export function neueRauchschicht({ daten, haut }) {
  const oben = daten.raumhoehe, sturz = oben - daten.tuerhoehe, [B, T] = daten.innenmass;
  const art = new Uint8Array(N), dick = new Float32Array(N), bild = new Uint8Array(N * 4), tueren = new Map(), offen = [];
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const x = X0 + (i + 0.5) * Z, y = Y0 + (j + 0.5) * Z, c = i + j * NX, in_ = ([a, b, d, e]) => x > a && x < d && y > b && y < e;
    if (Object.values(daten.raeume).some(in_)) art[c] = RAUM;
  }
  for (const [name, x0, y0, x1, y1] of daten.tueren) {
    if (x0 < 0 || y1 > T) continue;                                            // Wohnungs- und Balkontür führen hinaus
    const l = [], quer = x1 - x0 > y1 - y0;
    for (let c = 0; c < N; c++) {
      const x = X0 + (c % NX + 0.5) * Z, y = Y0 + ((c / NX | 0) + 0.5) * Z;
      if (art[c] === WAND && (quer ? x > x0 && x < x1 && y > y0 - 0.1 && y < y1 + 0.1 : y > y0 && y < y1 && x > x0 - 0.1 && x < x1 + 0.1)) { art[c] = TUER; l.push(c); }
    }
    tueren.set(name.replace('T_', ''), l);
  }
  for (let c = 0; c < N; c++) { if (art[c]) offen.push(c); bild[c * 4 + 1] = art[c] === WAND ? 255 : 0; bild[c * 4 + 2] = art[c] === TUER ? 255 : 0; }
  const zu = new Uint8Array(N), tSchicht = new THREE.DataTexture(bild, NX, NY);
  Object.assign(tSchicht, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); tSchicht.needsUpdate = true;

  // Nachbarn gleichen sich der Reihe nach aus, hin und zurück. So läuft der Rauch in wenigen Durchgängen durch ein ganzes Zimmer.
  const paare = [1, NX].map((n) => Int32Array.from(offen.filter((c) => art[c + n])));
  function zieh(liste, n, richtung) {
    for (let k = richtung > 0 ? 0 : liste.length - 1; k >= 0 && k < liste.length; k += richtung) {
      const c = liste[k], d = c + n;
      if (zu[c] || zu[d]) continue;
      let q = dick[c] - dick[d];
      if (art[c] === TUER || art[d] === TUER) q = Math.max(0, dick[c] - sturz) - Math.max(0, dick[d] - sturz);
      q *= 0.42; dick[c] -= q; dick[d] += q;
    }
  }
  // Ruß bleibt, auch wenn der Rauch abgezogen ist. Wände selbst bekommen den Wert daneben, damit er in Zimmerecken nicht abfällt.
  const russ = new Float32Array(N), rand = [];
  for (let c = NX; c < N - NX; c++) if (!art[c]) { const n = [1, -1, NX, -NX, NX + 1, NX - 1, -NX + 1, -NX - 1].map((m) => c + m).filter((d) => art[d]); if (n.length) rand.push([c, n]); }
  let uebrig = 0, meist = 0;
  function takt(feld) {
    // Quelle: Jede brennende Zelle gibt Rauch in die Säule über sich.
    for (const i of feld.brennt) { const o = feld.ort[i], c = o % NX + (o / (NX * 27) | 0) * NX; if (art[c]) dick[c] += 0.0085 * feld.kraftVon(i); }
    for (let runde = 0; runde < 2; runde++) { zieh(paare[0], 1, 1); zieh(paare[1], NX, 1); zieh(paare[0], 1, -1); zieh(paare[1], NX, -1); }
    const rest = Math.exp(-TAKT / (feld.brennt.length ? 45 : 11));
    meist = 0;
    for (const c of offen) { dick[c] = Math.min(MEISTE, dick[c] * rest); if (dick[c] > meist) meist = dick[c]; bild[c * 4] = Math.round(dick[c] / 2 * 255); }
    for (const c of offen) if (dick[c] > russ[c]) russ[c] += (dick[c] - russ[c]) * 0.012;
    for (const [c, n] of rand) { let w = 0; for (const d of n) w = Math.max(w, russ[d]); russ[c] = w; }
    if (meist < 0.012 && !feld.brennt.length) { dick.fill(0); meist = 0; for (const c of offen) bild[c * 4] = 0; }
    tSchicht.needsUpdate = true;
  }

  const u = { ...haut.u, tSchicht: wert(tSchicht), uHell: wert(1), uInnen: wert(0), uDichte: wert(1), uTiefe: wert(1.6), uUeber: wert(0), uSchritte: wert(16) };
  const unten = 0.75, UEBER = 0.95, form = new THREE.BoxGeometry(B, oben + UEBER - unten, T).translate(B / 2, (oben + UEBER + unten) / 2, -T / 2);
  const netz = new THREE.Mesh(form, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, side: THREE.BackSide, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: u,
    vertexShader: 'varying vec3 vOrt; void main() { vOrt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      precision highp sampler3D;
      uniform sampler3D tFeld, tRausch; uniform sampler2D tSchicht; uniform vec3 feldA, feldG; uniform float uZeit, uFlacker, uHell, uInnen, uDichte, uRest, uSchein, uTiefe, uUeber;
      varying vec3 vOrt;
      uniform int uSchritte;
      void main() {
        vec3 A = vec3(0.0, ${oben.toFixed(2)} - uTiefe, ${(-T).toFixed(2)}), E = vec3(${B.toFixed(2)}, ${oben.toFixed(2)} + uUeber, 0.0);   // nur so tief, wie der Rauch gerade reicht
        vec3 r = normalize(vOrt - cameraPosition), k = 1.0 / r, a = (A - cameraPosition) * k, e = (E - cameraPosition) * k, n3 = min(a, e), f3 = max(a, e);
        float von = max(0.0, max(n3.x, max(n3.y, n3.z))), bis = min(f3.x, min(f3.y, f3.z));
        if (bis <= von) discard;
        // Erst die nächste Wand suchen. Die Schritte durch den Rauch sind länger, als eine Innenwand dick ist.
        float weit = 0.07 / max(0.05, length(r.xz)), w = von + max(0.0, (cameraPosition.y + r.y * von - ${oben.toFixed(2)}) / max(0.0001, -r.y));
        for (int i = 0; i < 72; i++) {
          w += weit;
          if (w >= bis) break;
          vec3 p = cameraPosition + r * w;
          vec2 g = texture2D(tSchicht, (vec2(p.x, -p.z) + 0.35) / vec2(${(NX * Z).toFixed(2)}, ${(NY * Z).toFixed(2)})).gb;
          if (g.x > 0.55 || (g.y > 0.5 && p.y > ${daten.tuerhoehe.toFixed(2)})) break;
        }
        bis = min(bis, w);
        float schritt = (bis - von) / float(uSchritte), wackel = 0.3 + 0.4 * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        float durch = 1.0; vec3 farbe = vec3(0.0);
        for (int i = 0; i < uSchritte; i++) {
          vec3 p = cameraPosition + r * (von + (float(i) + wackel) * schritt);
          float drueber = max(0.0, p.y - ${oben.toFixed(2)});                                         // ohne Decke quillt er über die Wände hinaus
          vec2 zug = drueber > 0.0 ? (texture(tRausch, vec3(p.xz * 0.3, uZeit * 0.03)).rg - 0.5) * 1.6 * drueber : vec2(0.0);
          vec4 s = texture2D(tSchicht, (vec2(p.x, -p.z) + zug + 0.35) / vec2(${(NX * Z).toFixed(2)}, ${(NY * Z).toFixed(2)}));
          float d = s.r * 2.0 * uRest;
          if (d < 0.02) continue;
          vec4 n = texture(tRausch, vec3(p.x * 0.42, p.y * 0.6 - uZeit * 0.035, p.z * 0.42) + vec3(uZeit * 0.021, 0.0, uZeit * 0.013));
          vec4 m = texture(tRausch, p * vec3(1.15, 1.5, 1.15) + vec3(-uZeit * 0.04, uZeit * 0.05, uZeit * 0.03) + n.rgb * 0.35);
          float saum = ${oben.toFixed(2)} - d + (n.r - 0.5) * 0.75 + (m.r - 0.5) * 0.4;                // die Unterkante wallt
          float voll = smoothstep(saum - 0.10, saum + 0.42, p.y) * smoothstep(0.0, 0.3, d) * (0.35 + 1.3 * m.g);
          if (drueber > 0.0) voll *= smoothstep(d * (0.2 + 1.1 * n.r), 0.0, drueber + (m.r - 0.5) * 0.35) * 0.9;
          if (voll < 0.01) continue;
          float l = texture(tFeld, (vec3(p.x, p.y - 0.25, -p.z) - feldA) * feldG).a, x = l * l * 2.6;
          float t = exp(-voll * schritt * mix(2.4, 3.6, uInnen) * uDichte);
          vec3 c = mix(vec3(0.020, 0.018, 0.017), vec3(0.115, 0.108, 0.102), m.r * uHell) + vec3(1.0, 0.27, 0.05) * (x / (1.0 + x)) * 0.20 * (0.5 + m.g) * uFlacker * uSchein;
          farbe += durch * (1.0 - t) * c;
          durch *= t;
          if (durch < 0.03) break;
        }
        float alpha = (1.0 - durch) * mix(0.72, 0.97, uInnen);
        gl_FragColor = vec4(farbe * mix(0.72, 0.97, uInnen), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  netz.frustumCulled = false; netz.visible = false; netz.renderOrder = 7;
  return {
    netz, dick, russ, u,
    get da() { return meist > 0; }, get meist() { return meist; },
    tuer(name, geschlossen) { for (const c of tueren.get(name) ?? []) zu[c] = geschlossen ? 1 : 0; },
    schritte(n) { u.uSchritte.value = n; },
    schritt(dt, feld, { innen, hell }) {
      for (uebrig = Math.min(uebrig + dt, 0.6); uebrig >= TAKT; uebrig -= TAKT) if (meist > 0 || feld.brennt.length) takt(feld);
      u.uTiefe.value = Math.min(oben - unten, meist + 0.62);
      u.uUeber.value = innen ? 0 : Math.min(UEBER, meist * 0.8);
      u.uInnen.value = innen ? 1 : 0; u.uHell.value = hell;
      netz.renderOrder = innen ? 5 : 7;                                        // von oben kommen die Flammen danach und dämpfen sich selbst
      netz.visible = meist > 0.02;
    },
    leer() { dick.fill(0); russ.fill(0); meist = uebrig = 0; for (const c of offen) bild[c * 4] = 0; tSchicht.needsUpdate = true; netz.visible = false; },
  };
}
