// Zeigt das Wasser auf dem Boden: Der Boden selbst wird nass, dunkler und glänzt, darauf liegt eine dünne spiegelnde Haut mit gewölbtem Rand.
// Teppiche werden dunkel, und Wände und Möbelfüße ziehen ein paar Zentimeter Feuchte hoch. Gerechnet wird in fluss.js.
//
//   const nass = neuesNass({ renderer, ruhig });
//   for (const m of stoffe) nass.erweitere(m);             // nach dem Bildstil, vor dem Bündeln
//   nass.verbinde(fluss, mindest);                         // erst wenn Wasser kommt. mindest: So tief steht es wenigstens, je Zelle in m
//   nass.schritt(echteSekunden, tempo, rege);              // vor dem Zeichnen
//   nass.zurueck();                                        // blendet aus, zurueck(true) sofort
//
// Der Zustand aus fluss.js kommt nur einige Male je Sekunde auf die Grafikkarte. Dort entsteht in jedem Bild der angezeigte Stand:
// überblendet zwischen den letzten beiden Zuständen und dann noch geglättet, damit der Rand nicht in Zellen vorrückt.
// Solange der Boden trocken ist, steigt der Shader nach einem Vergleich aus.
import * as THREE from 'three';
import { neuerZusatz, rauschwuerfel } from '../oberflaeche.js?v=21f9cb56fc';
import { lage } from '../bewegungsart.js?v=21f9cb56fc';
import { WAND, TEPPICH } from './karte.js?v=21f9cb56fc';

const wert = (value) => ({ value }), HOCH = 0.008;                            // volle Skala der Wassertiefe
const JE_SEKUNDE = [8, 10, 14, 20, 30, 30], WEG = 1.1;                           // Sekunden bis zum trockenen Bild beim Zurücksetzen
const traege = (tempo) => 0.2 + 0.5 / (1 + 0.15 * tempo);                      // Sekunden Glättung: Je langsamer das Wasser vorrückt, desto länger dauert der Schritt in die nächste Zelle

// Ein Bild in der Größe der Karte, das sich aus dem vorigen und den beiden letzten Zuständen fortschreibt
function neuerStand(renderer, nx, ny) {
  const neu = () => new THREE.WebGLRenderTarget(nx, ny, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
  let hier = neu(), dort = neu();
  const u = { tVor: { value: null }, tAlt: { value: null }, tNeu: { value: null }, uMisch: { value: new THREE.Vector2() } }, szene = new THREE.Scene(), kamera = new THREE.Camera();
  const netz = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.ShaderMaterial({
    uniforms: u, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'void main() { gl_Position = vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D tVor, tAlt, tNeu; uniform vec2 uMisch;                  // zwischen den Zuständen, Anteil des Neuen in diesem Bild
      void main() {
        ivec2 p = ivec2(gl_FragCoord.xy);
        vec4 z = mix(texelFetch(tAlt, p, 0), texelFetch(tNeu, p, 0), uMisch.x), w = texelFetch(tVor, p, 0), d = z - w;
        gl_FragColor = w + sign(d) * min(abs(d), max(abs(d) * uMisch.y, vec4(0.0006)));  // kleinere Schritte gingen in der halben Genauigkeit unter
      }`,
  }));
  netz.frustumCulled = false; szene.add(netz);
  return {
    get ziel() { return hier; },
    weg() { hier.dispose(); dort.dispose(); netz.geometry.dispose(); netz.material.dispose(); },
    schreibe(alt, neuer, mix, anteil) {
      u.tVor.value = hier.texture; u.tAlt.value = alt; u.tNeu.value = neuer; u.uMisch.value.set(mix, anteil);
      const ziel = renderer.getRenderTarget(), schatten = renderer.shadowMap.needsUpdate;
      renderer.shadowMap.needsUpdate = false;                                // sonst gälte der Schatten der Wohnung hier als erledigt
      renderer.setRenderTarget(dort); renderer.render(szene, kamera); renderer.setRenderTarget(ziel);
      renderer.shadowMap.needsUpdate = schatten;
      [hier, dort] = [dort, hier];
      return hier.texture;
    },
  };
}

export function neuesNass({ renderer, ruhig = () => false }) {
  const halb = THREE.DataUtils.toHalfFloat;
  const u = { tNass: wert(null), tRausch: wert(null), nassA: wert(new THREE.Vector4()), nassN: wert(new THREE.Vector2(1, 1)), nassZeit: wert(0), nassAn: wert(0) };
  let fluss = null, mindest = null, stand = null, alt, neu, nx, ny, N, art, vertreter, vBoden, vTeppich;

  // Wände und Möbel zeigen die Werte der Zellen davor, sonst bliebe an ihnen ein trockener Streifen.
  // Ebenso reicht das Wasser des Bodens in der Karte ein Stück unter den Teppich und die Nässe des Teppichs ein Stück über seinen Rand hinaus.
  function naechste(gilt) {
    const v = new Int32Array(N).fill(-1);
    for (let c = 0; c < N; c++) if (gilt(art[c])) v[c] = c;
    for (let r = 0; r < 3; r++) { const vor = Int32Array.from(v); for (let c = nx; c < N - nx; c++) if (vor[c] < 0) for (const d of [c + 1, c - 1, c + nx, c - nx, c + nx + 1, c + nx - 1, c - nx + 1, c - nx - 1]) if (vor[d] >= 0) { v[c] = vor[d]; break; } }
    return v;
  }
  const zustand = () => { const t = new THREE.DataTexture(new Uint16Array(N * 4), nx, ny, THREE.RGBAFormat, THREE.HalfFloatType); t.needsUpdate = true; return t; };
  function verbinde(f, mind) {
    if (stand) { stand.weg(); alt.dispose(); neu.dispose(); }
    fluss = f; mindest = mind; ({ nx, ny, N, art } = f.karte);
    alt = zustand(); neu = zustand(); stand = neuerStand(renderer, nx, ny);
    vertreter = naechste((a) => a !== WAND); vBoden = naechste((a) => a !== WAND && a !== TEPPICH); vTeppich = naechste((a) => a === TEPPICH);
    const { x0, y0, zelle } = f.karte;
    u.nassA.value.set(x0, y0, 1 / (nx * zelle), 1 / (ny * zelle)); u.nassN.value.set(nx, ny);
    u.tRausch.value = rauschwuerfel(); u.tNass.value = stand.ziel.texture;
    weg = -1; wach = 0;
  }

  const erweitere = neuerZusatz({
    name: 'nass', uniforms: u,
    kopf: /* glsl */`
      precision highp sampler3D;
      uniform sampler2D tNass; uniform sampler3D tRausch; uniform vec4 nassA; uniform vec2 nassN; uniform float nassZeit, nassAn;
      float hautT = 0.0; vec3 hautN = vec3(0.0, 1.0, 0.0);
      // Weich gerundete Abfrage aus vier linearen, sonst zeichnet sich das Raster am Ufer ab
      vec4 nassBei(vec2 p) {
        vec2 q = (p - nassA.xy) * nassA.zw * nassN - 0.5, f = fract(q); q = floor(q);
        vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
        vec2 a = w0 + w1, b = w2 + w3, u0 = (q - 0.5 + w1 / a) / nassN, u1 = (q + 1.5 + w3 / b) / nassN;
        return (texture2D(tNass, u0) * a.x + texture2D(tNass, vec2(u1.x, u0.y)) * b.x) * a.y + (texture2D(tNass, vec2(u0.x, u1.y)) * a.x + texture2D(tNass, u1) * b.x) * b.y;
      }
      float nassDicke(float t, float r) { return smoothstep(0.05, 0.24, t + (r - 0.5) * 0.07); }`,
    flaeche: /* glsl */`
    if (nassAn > 0.5 && vWelt.y < 0.16 && vWelt.y > -0.02) {
      vec2 p = vec2(vWelt.x, -vWelt.z);
      vec3 flN = normalize(cross(dFdx(vWelt), dFdy(vWelt)));
      vec4 r1 = texture(tRausch, vec3(p * 2.1, 0.3));
      vec4 w = nassBei(p);
      float stoff = step(0.0025, vWelt.y);                                   // Teppiche liegen höher als der Boden
      w.g *= stoff;
      if (w.r + w.g + w.b > 0.002) {
        if (abs(flN.y) > 0.6 && vWelt.y < 0.03) {
          float voll = smoothstep(0.06, 0.62, w.g + (r1.g - 0.5) * 0.22);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.30, 0.29, 0.31), voll);     // vollgesogener Teppich
          float spur = smoothstep(0.1, 0.8, w.b + (r1.r - 0.5) * 0.3) * (1.0 - voll);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.74, 0.72, 0.71), spur);     // nasser Boden, trocknet fleckig ab
          roughnessFactor = mix(roughnessFactor, 0.34, max(spur * 0.8, voll * 0.35));
          float saugt = smoothstep(0.0, 0.06, w.g), t = nassDicke(w.r, r1.g) * mix(1.0, smoothstep(0.88, 1.0, w.g), saugt);
          if (t > 0.002) {
            // Rand: Das Gefälle der Dicke neigt die Haut nach außen, dort bricht sich das Licht.
            float e = 0.007;
            vec2 rand = vec2(nassDicke(nassBei(p + vec2(e, 0.0)).r, r1.g) - nassDicke(w.r, r1.g), nassDicke(nassBei(p + vec2(0.0, e)).r, r1.g) - nassDicke(w.r, r1.g)) / e * 0.0036;
            float regt = 0.25 + 1.6 * w.a;
            vec3 a = texture(tRausch, vec3(p * 3.1 + vec2(nassZeit * 0.031, -nassZeit * 0.024), nassZeit * 0.11)).rgb, b = texture(tRausch, vec3(p * 7.3 - vec2(nassZeit * 0.05, nassZeit * 0.043), 0.5 - nassZeit * 0.17)).rgb;
            vec2 welle = ((a.rg - 0.5) * 0.030 + (b.gb - 0.5) * 0.034) * regt;
            hautN = normalize(vec3(-(rand.x + welle.x), 1.0, rand.y + welle.y));
            hautT = t;
            float dunkel = 0.80 + 0.5 * dot(welle, vec2(1.0));
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.77, 0.80) * dunkel + vec3(0.002, 0.018, 0.030), t);
            roughnessFactor = mix(roughnessFactor, 0.045, t);
            normal = normalize(mix(normal, normalize((viewMatrix * vec4(hautN, 0.0)).xyz), t));
          }
        } else if (abs(flN.y) <= 0.6) {
          float zieht = max(w.b, w.g) * (0.045 + 0.07 * r1.r);
          float n = 1.0 - smoothstep(zieht * 0.72, zieht, vWelt.y);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.58, 0.55), n);
          roughnessFactor = mix(roughnessFactor, 0.4, n * 0.7);
        }
      }
    }`,
    // Mit dem Bodenspiegel der Webseite spiegelt die Haut die Wohnung, sonst nur das Licht der Umgebung.
    licht: (s) => /* glsl */`
    if (hautT > 0.002) {
      vec3 zumAuge = normalize(vViewPosition), hN = normalize((viewMatrix * vec4(hautN, 0.0)).xyz);
      // Senkrecht von oben stünde sonst die helle Decke des Umgebungsbilds milchig im Wasser.
      vec3 hoch = reflectedLight.indirectSpecular;
      outgoingLight -= hoch * hautT * (1.0 - 1.0 / (1.0 + 9.0 * max(hoch.r, max(hoch.g, hoch.b))));
      float nv = clamp(dot(hN, zumAuge), 0.0, 1.0), F = (0.022 + 0.978 * pow(1.0 - nv, 5.0)) * hautT;
      ${s.includes('uniform sampler2D tBoden') ? `
      if (bodenWerte.x > 0.0) {
        vec4 bp = bodenMatrix * vec4(-vViewPosition, 1.0);
        vec3 eben = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        vec2 bu = bp.xy / bp.w + (hN - eben).xy * vec2(0.55, 0.75);
        vec3 b = textureLod(tBoden, bu, 0.6).rgb;
        outgoingLight = mix(outgoingLight, min(b, vec3(4.0)), min(1.0, F * 1.5 + 0.17 * hautT));
      } else` : ''}
      {
        // Ohne Spiegelbild: helle Decke und Fenster als weiche Flecken, die mit den Wellen zittern
        vec3 r = inverseTransformDirection(reflect(-zumAuge, hN), viewMatrix);
        vec2 z = vec2(vWelt.x, -vWelt.z) + vec2(r.x, -r.z) / max(0.25, r.y) * 2.4;
        float hell = smoothstep(0.42, 0.66, texture(tRausch, vec3(z * 0.16, 0.7)).r);
        outgoingLight += outgoingLight * hell * hautT * 0.55 + (F + 0.03 * hautT) * dot(outgoingLight, vec3(0.6)) * vec3(0.85, 0.96, 1.0);
      }
    }`,
  });

  let takt = 1 / 30, seit = 0, wach = 0, weg = -1, eile = 0;                  // seit: Weg zwischen den Zuständen, wach: Sekunden Nachlauf, weg: Sekunden seit dem Zurücksetzen
  function lade(t) {
    const { tief, satt, feucht, qx, qy, SAUGT } = fluss, roh = t.image.data;
    for (let c = nx + 1; c < N - nx; c++) {
      const v = vertreter[c], i = c * 4;
      if (v < 0) continue;
      const w = art[c] === TEPPICH && vBoden[c] >= 0 ? vBoden[c] : v, m = art[v] === TEPPICH ? mindest[w] : mindest[v], g = vTeppich[c];
      const h = Math.max(tief[v], tief[w], m), f = m > 0 ? 1 : feucht[v];
      roh[i] = h > 0 ? halb(Math.min(1, h / HOCH)) : 0;
      roh[i + 1] = g >= 0 && satt[g] > 0 ? halb(satt[g] / SAUGT) : 0;
      roh[i + 2] = f > 0 ? halb(f) : 0;
      roh[i + 3] = tief[v] > 0 ? halb(Math.min(1, (Math.abs(qx[v]) + Math.abs(qy[v])) / h * 9)) : 0;
    }
    t.needsUpdate = true;
  }
  const schreibe = (anteil) => { u.tNass.value = stand.schreibe(alt, neu, seit, anteil); };
  return {
    erweitere, verbinde,
    get ziel() { return stand?.ziel; },                                      // der angezeigte Stand: Tiefe, Teppich, Feuchte, Bewegung
    get an() { return u.nassAn.value > 0; },
    // naechster(): wird gerufen, bevor ein neuer Zustand hochgeladen wird. Ergebnis: Ändert sich das Bild?
    schritt(dt, tempo, rege, bewegt, naechster) {
      if (!stand) return false;
      if (rege) { wach = 3; u.nassAn.value = 1; }
      if (wach <= 0) return false;
      wach -= dt;
      eile += ((bewegt && !ruhig() ? Math.min(3, 0.8 + tempo * 0.12) : 0) - eile) * (1 - Math.exp(-dt * (bewegt ? 4 : 1.2)));
      if (eile < 0.01 && !bewegt) eile = 0;
      u.nassZeit.value = (u.nassZeit.value + dt * eile) % 1000;                // alle Faktoren von nassZeit im Shader ergeben mal 1000 ganze Kacheln, der Umlauf ist unsichtbar
      if (weg < 0 && rege && !bewegt && eile === 0) return false;              // steht still
      // Nie öfter laden, als fluss.js rechnet: Sonst stünde der Zustand in Echtzeit jedes zweite Mal still.
      seit += dt / Math.max(takt, fluss.TAKT / Math.max(0.1, tempo));
      if (seit >= 1) { seit = Math.min(1, seit - 1); [alt, neu] = [neu, alt]; naechster(); lade(neu); }
      if (weg < 0) schreibe(1 - Math.exp(-dt / traege(tempo)));
      else {
        const war = 1 - lage(weg / WEG); weg += dt;
        schreibe(1 - (1 - lage(Math.min(1, weg / WEG))) / war);                // beginnt und endet langsam, nach WEG Sekunden steht genau null da
        if (weg >= WEG) weg = -1;
      }
      if (wach <= 0 && weg < 0) { eile = 0; u.nassAn.value = 0; return false; }
      return true;
    },
    stufe(n) { takt = 1 / JE_SEKUNDE[n]; },
    zurueck(sofort = false) {
      if (!stand || !u.nassAn.value) return;
      for (const t of [alt, neu]) { t.image.data.fill(0); t.needsUpdate = true; }
      if (sofort) { schreibe(1); wach = eile = 0; weg = -1; u.nassAn.value = 0; } else { wach = 3; weg = 0; }
    },
  };
}
