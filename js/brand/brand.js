// Zeigt den Brand: Oberflächen verkohlen und glühen, Flammen formt der Shader aus Rauschen, Rauch steigt auf und sammelt sich unter der
// Decke (rauch.js), Möbel brechen in Stücken zusammen, Trümmer und Asche bleiben liegen. Das Feuer rechnet feld.js, das Brechen moebel.js.
//
//   const haut = neueHaut(lagebild);                       // gleich beim Aufbau, vor dem Bündeln: haut.erweitere(material)
//   const feuer = neueFeuerstelle({ haut, teile, … });      // kostet nichts, bis es zum ersten Mal brennt. feuer.bereiteVor() rechnet im Leerlauf vor
//   feuer.entzuende(x, y, hoehe);  feuer.schritt(dt, …);  feuer.vorBild();  feuer.stufe(0 bis 5);
//   feuer.loesche();                                       // aus in etwa vier Sekunden, Verkohltes und Trümmer bleiben
//   feuer.zurueck();                                       // weich in gut einer Sekunde, zurueck(true) sofort
import * as THREE from 'three';
import { neuerZusatz, rauschwuerfel } from '../oberflaeche.js?v=4bc7e20309';
import { neuesFeld, Z, X0, Y0, H0, NX, NH, NY } from './feld.js?v=4bc7e20309';
import { neueFlammen } from './flammen.js?v=4bc7e20309';
import { neueMoebel } from './moebel.js?v=4bc7e20309';
import { neueRauchschicht } from './rauch.js?v=4bc7e20309';
import { neueTruemmer } from './truemmer.js?v=4bc7e20309';
import { neueZone } from './zone.js?v=4bc7e20309';

// Flammen, Rauchballen, Trümmer, Felder je Sekunde, Schatten alle … Sekunden, Schatten solange ein Möbel fällt, Schritte durch den Rauch
const STUFEN = [[16, 6, 50, 4, 4, 0.8, 7], [26, 10, 80, 5, 4, 0.4, 9], [38, 14, 120, 6, 3, 0.2, 11], [54, 20, 170, 8, 2.5, 0.1, 14], [76, 28, 230, 10, 2, 0.06, 18], [100, 38, 300, 10, 1.5, 0.03, 26]];
const RUECKWEG = 1.15;                                                        // Sekunden für das weiche Zurücksetzen
const MAX = 100 + 62 + 40, FUNKEN = 140, DECKE = 2.42;
const wurf = () => Math.random(), wert = (value) => ({ value });
const weich = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// steht in mehreren Zusätzen desselben Materials
const REST = '#ifndef REST\n#define REST\nuniform float uRest;\n#endif\n';

// ---------- Zusatz für jedes Material der Wohnung ----------
const KOPF = /* glsl */`
    precision highp sampler3D;
    uniform sampler3D tFeld;
    // Der Fernseher hat ein Bild mehr als alles andere. Sein Rauschen wird deshalb gerechnet.
    #ifdef USE_EMISSIVEMAP
      vec4 rausch(vec3 p) { p *= 6.2832; return 0.5 + 0.22 * vec4(sin(p.x * 3.0 + 2.0 * sin(p.y * 2.0)) + sin(p.z * 5.0 + p.y * 3.0), sin(p.y * 4.0 + 2.0 * sin(p.z * 3.0)) + sin(p.x * 5.0 - p.z * 2.0), sin(p.z * 4.0 + 2.0 * sin(p.x * 2.0)) + sin(p.y * 7.0), sin(p.x * 7.0 + p.y * 5.0) + sin(p.z * 6.0 - p.x * 3.0)); }
    #else
      uniform sampler3D tRausch;
      vec4 rausch(vec3 p) { return texture(tRausch, p); }
    #endif
    uniform vec3 feldA, feldG; uniform float uZeit, uFlacker, uAn, uSchein, uMond; uniform vec4 uHerd[2], uZimmer[2];
${REST}
    vec3 plan(vec3 w) { return vec3(w.x, w.y, -w.z); }
    // Nachts schlucken Ruß und Kohle fast alles Licht. Ein schwacher kühler Schimmer hält ihre Formen lesbar. Was sauber ist, bekommt nichts davon.
    vec3 mondlicht(vec3 farbe, vec3 n) { return (min(farbe, vec3(0.045)) + 0.03) * vec3(0.55, 0.70, 1.0) * uMond * (0.40 + 0.35 * max(0.0, n.y) + 0.45 * max(0.0, dot(n, vec3(0.48, 0.36, 0.80)))); }
    // Schein der Flammen in der Nähe. Er ist gedeckelt, damit die Farbe des Möbels erkennbar bleibt, und flackert nicht überall gleich.
    vec3 feuerschein(vec3 w, vec3 n) {
      float l = texture(tFeld, (plan(w + n * 0.24) - feldA) * feldG).a, e = l * l * 2.3;
      // Dazu das ganze Feuer eines Zimmers als ein großes Licht. Es reicht weiter und zeigt, was dem Feuer zugewandt ist.
      vec3 p = w + n * 0.06;
      for (int i = 0; i < 2; i++) {
        if (uHerd[i].w < 0.001 || p.x < uZimmer[i].x || -p.z < uZimmer[i].y || p.x > uZimmer[i].z || -p.z > uZimmer[i].w) continue;
        vec3 zu = uHerd[i].xyz - w; float d2 = dot(zu, zu);
        e += uHerd[i].w * (0.12 + 0.88 * max(0.0, dot(n, zu) / sqrt(d2 + 0.05))) / ((0.3 + d2) * (1.0 + 0.12 * d2));
      }
      float zucken = 1.0 + uFlacker * (0.16 * sin(uZeit * 8.3 + w.x * 1.9 + 1.7 * sin(uZeit * 3.1 + w.z * 1.3)) + 0.12 * sin(uZeit * 13.7 - w.z * 2.3 + w.y * 1.6));
      return mix(vec3(1.0, 0.30, 0.06), vec3(1.0, 0.56, 0.24), min(1.0, e)) * (e / (1.0 + 1.15 * e)) * zucken * uSchein;
    }`;
// Verkohltes gehört zum Möbel und wandert mit, wenn es fällt oder aufgeht: vRuhe ist der Ort vor dem Brand. vBruch: x Schwund, y Höhe über dem Schnitt, z Art (teile.js)
const LAGE = /* glsl */`
    attribute float teil; uniform highp sampler2D tLage; uniform float uAn; varying vec3 vRuhe; varying vec3 vBruch;`;
const RUHE = /* glsl */`
    vRuhe = vWelt; vBruch = vec3(0.0, 9.0, 0.0);
    if (uAn > 0.5 && teil > 0.5) {
      int nr = int(teil + 0.5); vec4 o = vec4(vWelt, 1.0), b = texelFetch(tLage, ivec2(3, nr), 0), s = texelFetch(tLage, ivec2(4, nr), 0);
      vRuhe = vec3(dot(texelFetch(tLage, ivec2(0, nr), 0), o), dot(texelFetch(tLage, ivec2(1, nr), 0), o), dot(texelFetch(tLage, ivec2(2, nr), 0), o));
      vBruch = vec3(b.x, vRuhe.y - (dot(s.xy, vRuhe.xz) > s.z ? b.y : b.z), s.w);
    }`;
const NORMALE = 'vec3 brandN = normalize(cross(dFdx(vWelt), dFdy(vWelt))); if (dot(brandN, cameraPosition - vWelt) < 0.0) brandN = -brandN;';

// Beim Start der Seite fehlt der Zusatz noch in den Shadern, sonst dauerte ihr Übersetzen länger. haut.probe() übersetzt ihn im Leerlauf, haut.schalteEin() setzt ihn nach und nach ein.
// Solange nichts brennt, kostet er danach eine Abfrage je Bildpunkt. Die Felder sind bis dahin leer.
// Feuer und Helligkeit teilen sich eine Textur: Mehr als 16 Bilder je Material gibt es nicht, und die Punktlichter brauchen viele davon.
export function neueHaut(lagebild) {
  const u = {
    tFeld: wert(null), tRausch: wert(null), tLage: wert(lagebild.bild), uAn: wert(0), uZeit: wert(0), uFlacker: wert(1), uRest: wert(1), uAus: wert(1), uSchein: wert(1), uMond: wert(0), uHerd: wert([new THREE.Vector4(), new THREE.Vector4()]), uZimmer: wert([new THREE.Vector4(), new THREE.Vector4()]),
    feldA: wert(new THREE.Vector3(X0, H0, Y0)), feldG: wert(new THREE.Vector3(1 / (NX * Z), 1 / (NH * Z), 1 / (NY * Z))),
  };
  const flaeche = /* glsl */`
    if (uAn > 0.5) {
      ${NORMALE}
      vec3 ruheN = normalize(cross(dFdx(vRuhe), dFdy(vRuhe))); if (dot(cross(dFdx(vWelt), dFdy(vWelt)), brandN) < 0.0) ruheN = -ruheN;
      vec4 r0 = rausch(vRuhe * vec3(0.37, 0.29, 0.37) + 0.2), r1 = rausch(vRuhe * 1.3), r2 = rausch(vRuhe * 5.3 + 0.37);
      vec3 schub = (r1.rgb - 0.5) * 0.16 + (r2.rgb - 0.5) * 0.07; schub -= ruheN * dot(schub, ruheN); // nur entlang der Fläche, sonst dringt Ruß durch die Wand
      vec4 f = texture(tFeld, (plan(vRuhe - ruheN * 0.015 + schub) - feldA) * feldG) * uRest;
      f.b = vBruch.z > 3.5 ? 0.0 : max(f.b, vBruch.x);
      // Der Rauch hat geschwärzt, was in ihm stand: unter der Decke am stärksten, nach unten immer schwächer.
      float tief = texture(tFeld, vec3((plan(vRuhe + ruheN * 0.12) - feldA) * feldG * vec3(1.0, 0.0, 1.0) + vec3(0.0, ${((NH - 0.5) / NH).toFixed(5)}, 0.0))).b * 1.6 * uRest * 1.2;
      float russ = tief > 0.01 ? smoothstep(0.0, 1.0, (vRuhe.y - 2.5 + tief + ((r0.r - 0.5) * 0.7 + (r1.r - 0.5) * 0.14) * min(1.0, tief)) / tief) * min(1.0, tief * 0.9) : 0.0;
      russ = max(russ, (vBruch.z > 0.5 && vBruch.z < 1.5 ? 0.34 : 0.16) * min(1.0, tief * 0.8)); // ein grauer Film liegt danach überall im Raum, auf Metall mehr
      if (vBruch.z < 1.5) russ = max(russ, smoothstep(2.5 - tief * 0.95, 2.5 - tief * 0.45, vRuhe.y + (r1.r - 0.5) * 0.3) * min(1.0, tief)); // was im Rauch hing, ist ringsum schwarz
      if (vBruch.z > 1.5 && vBruch.z < 2.5 && vRuhe.y > 2.44 && ruheN.y > 0.5) { russ = 0.0; f.r *= 0.35; } // die Mauerkrone sieht man nur von oben, sie zeigt den Grundriss
      if (vBruch.z > 1.5 && vBruch.z < 2.5) f.r *= smoothstep(0.05, 0.45, tief); // dünne Wände teilen sich eine Zelle: schwarz wird nur die Seite, an der es brannte
      vec3 schein = feuerschein(vWelt, brandN); float matt = 0.0;            // matt: wie schwarz es geworden ist
      if (vBruch.z > 0.5 && vBruch.z < 2.5) {                               // Wand, Decke, Metall: Ruß in weichen Schleiern, keine Löcher
        float q = (1.0 - (1.0 - f.r) * (1.0 - 0.92 * russ)) * (0.92 + 0.45 * (r0.g - 0.5) + 0.14 * (r1.r - 0.5) + 0.10 * (r2.r - 0.5)), d = 1.0 - exp(-q * q * 3.0 - q * 0.7);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(0.98, 0.99, 1.0), min(1.0, d * 1.8)) * (1.0 - 0.965 * d);
        diffuseColor.a = max(diffuseColor.a, d * 0.8);
        roughnessFactor = mix(roughnessFactor, 0.95, d);
        #ifdef STANDARD
          metalnessFactor *= 1.0 - d;
        #endif
        totalEmissiveRadiance *= 1.0 - d; matt = d;
      } else {
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), russ * 0.8) * (1.0 - 0.94 * russ); totalEmissiveRadiance *= 1.0 - 0.94 * russ; matt = russ;
        if (f.r + f.b > 0.004 || vBruch.y < 0.1) {
        float bruch = vBruch.y + (r2.r - 0.5) * 0.09;
        if (bruch < 0.0) discard;
        // Große, zusammenhängende Lücken statt vieler kleiner. Der Fußboden bleibt ganz.
        float loch = r1.r * 0.8 + r1.g * 0.25 + r2.r * 0.12 - 0.09, frass = vBruch.z > 3.5 || fract(vBruch.z) > 0.2 ? -1.0 : f.b * 1.12 - loch * 0.9 - 0.14;
        if (f.b > 0.02 && frass > 0.0) discard;
        float braun = smoothstep(0.03, 0.34, f.r + (r1.g - 0.5) * 0.12), schwarz = smoothstep(0.32, 0.66, f.r + (r1.r - 0.5) * 0.34 + (r2.g - 0.5) * 0.16);
        schwarz = max(schwarz, max(smoothstep(0.02, 0.12, f.b), smoothstep(0.12, 0.02, bruch)));   // Bruch- und Brandkanten sind durchgekohlt
        if (vBruch.z > 2.5 && vBruch.z < 3.5 && !gl_FrontFacing) schwarz = max(schwarz, smoothstep(0.02, 0.2, f.r));
        // Verlaufende Risse in zwei Größen: Höhenlinien von verzerrtem Rauschen. Sie laufen mal dicht, mal fehlen sie ganz.
        vec4 r3 = rausch(vRuhe * 2.7 + (r2.gbr - 0.5) * 0.30 + (r1.brg - 0.5) * 0.35);
        float dehn = 0.012 + 0.03 * r1.b, k1 = abs(r3.g - 0.5 + (r2.r - 0.5) * 0.30), k2 = abs(r2.g - r3.r + (r3.b - 0.5) * 0.35);
        float riss = max(1.0 - smoothstep(0.3 * dehn, dehn * 1.6, k1), 0.7 * (1.0 - smoothstep(0.0, 0.05, k2)) * smoothstep(0.46, 0.64, r1.g * 0.6 + r3.b * 0.4));
        riss *= smoothstep(0.30, 0.62, r2.r * 0.6 + r3.r * 0.4);
        vec3 kohle = vec3(0.020, 0.018, 0.017) * (0.45 + 1.5 * r2.g) + 0.016 * smoothstep(0.55, 0.8, r3.r); kohle *= 1.0 - 0.6 * riss;
        float alt = smoothstep(0.22, 0.62, f.b + (r1.g - 0.5) * 0.5 + (r2.b - 0.5) * 0.25) * (1.0 - 0.8 * f.g);
        kohle = mix(kohle, vec3(0.066, 0.064, 0.062) * (0.6 + 0.6 * r2.r), alt * (0.35 + 0.65 * smoothstep(0.3, 0.75, r2.r * 0.5 + r1.r * 0.6)));
        diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.0), vBruch.z > 3.5 ? vec3(0.21, 0.198, 0.19) : vec3(0.22, 0.186, 0.158), braun), kohle, schwarz);
        diffuseColor.a = max(diffuseColor.a, schwarz * 0.8);
        roughnessFactor = mix(roughnessFactor, 0.9, max(braun * 0.7, schwarz));
        #ifdef STANDARD
          metalnessFactor *= 1.0 - schwarz;
        #endif
        normal = normalize(normal + (viewMatrix * vec4(r2.rgb - 0.5 + (r3.gbr - 0.5) * 0.6, 0.0)).xyz * schwarz * 0.8);
        // Glut nur, wo es eben noch gebrannt hat, dort in Flecken und Rissen, und am Rand der Löcher
        float puls = 0.62 + 0.38 * sin(uZeit * (1.3 + r1.b) + r1.r * 25.0 + r3.b * 9.0), fleck = smoothstep(0.50, 0.72, r1.b * 0.45 + r3.r * 0.32 + r2.r * 0.28);
        float saum = max(f.b > 0.02 ? smoothstep(-0.07, 0.0, frass) : 0.0, smoothstep(0.03, 0.0, bruch) * uRest) * smoothstep(0.35, 0.65, r1.r * 0.5 + r2.b * 0.5);
        float hitze = clamp(f.g * schwarz * (riss * (0.05 + 0.6 * fleck) + 1.05 * fleck * r2.b * smoothstep(0.3, 0.85, f.g)) * puls * 1.25 + saum * smoothstep(0.03, 0.4, f.g), 0.0, 1.0);
        totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(0.0), schwarz);
        totalEmissiveRadiance += mix(vec3(0.55, 0.030, 0.002), vec3(1.0, 0.30, 0.045), hitze) * hitze * 1.5;
        schein *= 1.0 + 0.5 * schwarz; matt = max(matt, schwarz);
        }
      }
      totalEmissiveRadiance += diffuseColor.rgb * schein + mondlicht(diffuseColor.rgb, brandN) * matt;
    }`;
  const wenn = (text) => `\n#ifdef MIT_BRAND\n${text}\n#endif\n`, kopf = wenn(KOPF + 'varying vec3 vRuhe; varying vec3 vBruch;');
  const wand = neuerZusatz({ name: 'brand', uniforms: u, kopf, eckenkopf: wenn(LAGE), ecke: wenn(RUHE), flaeche: wenn(flaeche) });
  // Der Fußboden fällt nicht um. Ohne das Lagebild bleibt bei ihm Platz für Bodenspiegel und Wasser.
  const boden = neuerZusatz({ name: 'brandboden', uniforms: u, kopf, eckenkopf: wenn('varying vec3 vRuhe; varying vec3 vBruch;'), ecke: wenn('vRuhe = vWelt; vBruch = vec3(0.0, 9.0, 4.0);'), flaeche: wenn(flaeche) });
  const alle = new Set(), an = new Set();
  // auch für Kopien, etwa beim Bündeln
  function merke(m) {
    if (alle.has(m)) return m;
    alle.add(m);
    const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey, kopie = m.clone, eigen = (n, value) => Object.defineProperty(m, n, { value, writable: true, configurable: true, enumerable: false });
    eigen('onBeforeCompile', (s, r) => { vorher.call(m, s, r); if (an.has(m)) for (const k of ['vertexShader', 'fragmentShader']) s[k] = `#define MIT_BRAND\n${s[k]}`; });
    eigen('customProgramCacheKey', () => schluessel.call(m) + (an.has(m) ? '|an' : ''));
    eigen('clone', () => { const k = merke(kopie.call(m)); if (an.has(m)) an.add(k); return k; });
    return m;
  }
  return {
    u, erweitere: (m) => merke((m.userData.boden ? boden : wand)(m)), hat: (m) => alle.has(m),
    // tu übersetzt die Fassung mit Brand. Gezeichnet wird bis zum Einschalten mit der bisherigen.
    probe(stoffe, tu) { for (const m of stoffe) an.add(m); tu(); for (const m of stoffe) { an.delete(m); m.needsUpdate = true; } },
    * schalteEin() { let n = 0; for (const m of alle) { an.add(m); m.needsUpdate = true; if (++n % 6 === 0) yield; } },
  };
}

export function* neuerBrand({ haut, szene, kamera, renderer, daten, einheiten, lagebild, uebersetze, ruhig, gebrochen, zone, festgehalten, aussehen, vorAnfang, schattenNeu }) {
  const { u } = haut, feld = yield* neuesFeld({ daten, einheiten, zone });
  yield;
  const moebel = yield* neueMoebel({ feld, daten, szene, lagebild, splitter, ruhig, gebrochen, zone, festgehalten, aussehen }), gruppe = new THREE.Group();
  yield;
  gruppe.name = 'Brand';
  let [flammenMax, rauchMax, truemmerMax, hz, schattenHz, schattenFall] = STUFEN[4];
  const feldDaten = new Uint8Array(NX * NH * NY * 4), tFeld = new THREE.Data3DTexture(feldDaten, NX, NH, NY);
  Object.assign(tFeld, { format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 });
  tFeld.needsUpdate = true;
  yield;
  u.tFeld.value = tFeld; u.tRausch.value = rauschwuerfel();
  yield;
  renderer.initTexture(tFeld);
  yield;
  renderer.initTexture(u.tRausch.value);
  yield;
  const schicht = neueRauchschicht({ daten, haut });
  gruppe.add(schicht.netz);
  yield;
  // Trümmer und Asche fangen nur den Feuerschein und glühen nach.
  const glimme = (name, staerke) => neuerZusatz({
    name, uniforms: u, kopf: KOPF,
    flaeche: /* glsl */`
    {
      ${NORMALE}
      vec4 r2 = rausch(vWelt * 6.1), r3 = rausch(vWelt * 2.3 + (r2.rgb - 0.5) * 0.4);
      float g = texture(tFeld, (plan(vWelt) - feldA) * feldG).g * uRest, riss = 1.0 - smoothstep(0.0, 0.06, abs(r3.g - 0.5));
      diffuseColor.rgb *= 0.55 + 0.9 * r2.g;
      totalEmissiveRadiance += (diffuseColor.rgb + 0.01) * feuerschein(vWelt, brandN) * 1.2 + mondlicht(diffuseColor.rgb, brandN);
      totalEmissiveRadiance += vec3(1.0, 0.17, 0.02) * g * (0.12 * g + riss * smoothstep(0.45, 0.7, r2.r)) * (0.7 + 0.3 * sin(uZeit * 1.9 + r2.r * 30.0)) * ${staerke};
    }`,
  });

  // ---------- Flammen und Rauchballen in einem Aufruf, von hinten nach vorn ----------
  // Ohne die Bildtafel fehlen nur die Ballen, die Schicht unter der Decke bleibt. Im verdeckten Fenster wird decode() nie fertig, deshalb die Frist.
  let tQualm = null, geladen = false;
  new THREE.TextureLoader().loadAsync(new URL('./tafeln/rauch.webp', import.meta.url).href).then(async (x) => { await Promise.race([x.image.decode?.(), new Promise((r) => { setTimeout(r, 1500); })]); tQualm = x; }).catch((e) => console.warn('Bildtafel fehlt.', e)).finally(() => { geladen = true; });
  while (!geladen) yield true;
  if (tQualm) { tQualm.generateMipmaps = true; tQualm.minFilter = THREE.LinearMipmapLinearFilter; tQualm.colorSpace = THREE.NoColorSpace; renderer.initTexture(tQualm); yield; }
  yield;
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  const puffer = (n) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); b.setUsage(THREE.DynamicDrawUsage); return b; };
  const aLage = puffer(4), aArt = puffer(4), aFarbe = puffer(3);
  g.setAttribute('lage', aLage); g.setAttribute('art', aArt); g.setAttribute('farbe', aFarbe);
  g.instanceCount = 0;
  const gas = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...u, tQualm: wert(tQualm), uHell: wert(1), uInnen: wert(0), uTempo: wert(1), tSchicht: schicht.u.tSchicht },
    // lage: Ort und Breite. art: Sorte (0 Flamme, 1 Ballen), Bild oder Zufall, Deckung, Drehung oder Höhe der Flamme. farbe: Kraft
    vertexShader: /* glsl */`
      attribute vec4 lage, art; attribute vec3 farbe; uniform float uInnen; varying vec2 vUv; varying vec4 vArt; varying vec3 vFarbe; varying vec3 vOrt; varying float vUnten; varying vec3 vP;
      void main() {
        vUv = uv; vArt = art; vFarbe = farbe; vOrt = lage.xyz; vUnten = 0.0; vP = lage.xyz;
        vec2 p = position.xy;
        if (art.x < 0.5) {                                                  // Flamme: steht auf ihrem Fuß und wendet sich zur Kamera, von oben gesehen legt sie sich etwas ins Bild
          vec3 zu = normalize(cameraPosition - lage.xyz), schirm = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 oben = normalize(mix(vec3(0.0, 1.0, 0.0), schirm, mix(0.55, 0.12, uInnen))), seite = normalize(cross(oben, zu));
          vP += seite * p.x * lage.w + oben * uv.y * art.w;
          vec4 m = viewMatrix * vec4(vP, 1.0), nah = projectionMatrix * vec4(m.xyz * (1.0 - min(0.5, 0.72 / length(m.xyz))), 1.0);
          gl_Position = projectionMatrix * m;
          gl_Position.z = nah.z / nah.w * gl_Position.w;                      // Nur die Tiefe rückt vor: Möbelkanten schneiden die Flamme nicht hart ab.
        } else {
          vec4 m = modelViewMatrix * vec4(lage.xyz, 1.0);
          float c = cos(art.w), s = sin(art.w); vec2 q = mat2(c, s, -s, c) * p;
          m.xyz -= normalize(m.xyz) * min(lage.w * 0.45, length(m.xyz) * 0.2);  // vor Wände und Möbel, sonst schneiden sie den Ballen hart ab
          m.xy += q * lage.w; vUnten = 0.5 - q.y;
          gl_Position = projectionMatrix * m;
        }
      }`,
    fragmentShader: /* glsl */`
      precision highp sampler3D;
      uniform sampler2D tQualm, tSchicht; uniform sampler3D tFeld, tRausch; uniform vec3 feldA, feldG; uniform float uHell, uFlacker, uAus, uZeit, uSchein, uInnen, uTempo;
      varying vec2 vUv; varying vec4 vArt; varying vec3 vFarbe; varying vec3 vOrt; varying float vUnten; varying vec3 vP;
      vec4 bild(sampler2D t, vec2 raster, float nr) {
        nr = min(nr, raster.x * raster.y - 1.001);
        float a = floor(nr), b = a + 1.0; vec2 q = clamp(vUv, 0.004, 0.996);
        vec4 A = texture2D(t, (vec2(mod(a, raster.x), raster.y - 1.0 - floor(a / raster.x)) + q) / raster);
        vec4 B = texture2D(t, (vec2(mod(b, raster.x), raster.y - 1.0 - floor(b / raster.x)) + q) / raster);
        return mix(A, B, nr - a);
      }
      vec4 rausch(vec3 p) { return texture(tRausch, p); }
      vec4 schicht(vec3 p) { return texture2D(tSchicht, (vec2(p.x, -p.z) + 0.35) / vec2(${(NX * Z).toFixed(2)}, ${(NY * Z).toFixed(2)})); }
      void main() {
        if (vArt.x < 0.5) {
          // Alle Flammen lesen dasselbe Rauschen am selben Ort im Raum. Wo sich zwei überdecken, passen ihre Zungen zusammen.
          // Das Rauschen steigt auf, das feine schneller als das grobe, und verzerrt sich dabei selbst: So rollt sich die Flamme ein und reißt oben ab.
          float t = uZeit * uTempo, y = vUv.y, x = (vUv.x - 0.5) * 2.0;
          vec4 n1 = rausch(vec3(vP.x * 0.60, vP.y * 0.30 - t * 0.36, vP.z * 0.60));
          if (1.0 - x * x - y < -0.95) discard;
          vec4 n2 = rausch(vec3(vP.x * 1.4, vP.y * 0.62 - t * 1.0, vP.z * 1.4) + (n1.gbr - 0.5) * 0.25);
          vec3 q = vP + ((n1.rgb - 0.5) * 0.55 + (n2.rgb - 0.5) * 0.30) * vec3(1.0, 0.6, 1.0) * (0.15 + y) * min(1.0, vArt.w);
          vec4 n3 = rausch(vec3(q.x * 1.9, q.y * 0.52 - t * 1.05, q.z * 1.9)), n4 = rausch(vec3(q.x * 4.2, q.y * 1.15 - t * 2.5, q.z * 4.2));
          x += ((n1.r - 0.5) * 1.1 + (n2.r - 0.5) * 0.5) * y;
          float saeule = rausch(vec3(q.x * 1.05 + 0.3, t * 0.13, q.z * 1.05)).r;                                                 // wo gerade eine hohe Zunge steht
          float f = (1.0 - x * x) * (0.28 + 0.85 * smoothstep(0.34, 0.66, saeule)) - y + (n3.r - 0.5) * (0.20 + 1.50 * y) + (n4.g - 0.5) * (0.08 + 0.55 * y);
          f *= smoothstep(1.0, 0.84, y) * smoothstep(1.0, 0.80, abs(vUv.x - 0.5) * 2.0);
          if (uInnen > 0.5) f *= smoothstep(${(DECKE + 0.08).toFixed(2)}, ${(DECKE - 0.06).toFixed(2)}, vP.y);
          if (f <= 0.0) discard;
          // Hinter einer Wand bleibt die Flamme unsichtbar, auch wenn ihre Tiefe vorgerückt ist.
          vec3 zu = normalize(cameraPosition - vP);
          for (float s = 0.1; s < 0.74; s += 0.12) { vec3 p = vP + zu * s; if (p.y < 2.4 && schicht(p).g > 0.6) discard; }
          float fuss = smoothstep(0.0, 0.26, y * vArt.w - 0.01 - 0.20 * (n4.b - 0.35));                                          // durchscheinender Ansatz
          // Heiß ist es unten und in dünnen hellen Schleiern, dazwischen sieht man durch die Flamme hindurch. Nach oben kühlt sie ab.
          float schleier = 1.0 - smoothstep(0.0, 0.17, abs(n3.g - 0.5 + (n4.r - 0.5) * 0.3)), hohl = smoothstep(0.54, 0.34, n3.b * 0.5 + n2.g * 0.5);
          float h = clamp(0.20 + 0.10 * vFarbe.x + 0.95 * f * (1.0 - 0.45 * y) + 0.30 * schleier * smoothstep(0.0, 0.25, f) - 0.45 * hohl * (0.35 + y) - 0.30 * y, 0.0, 1.0);
          vec3 c = mix(vec3(0.30, 0.018, 0.001), vec3(0.88, 0.13, 0.008), smoothstep(0.0, 0.24, h));
          c = mix(c, vec3(1.0, 0.36, 0.035), smoothstep(0.20, 0.50, h));
          c = mix(c, vec3(1.0, 0.66, 0.20), smoothstep(0.48, 0.80, h));
          c = mix(c, vec3(1.0, 0.86, 0.52), smoothstep(0.80, 1.0, h));
          c = mix(vec3(0.30, 0.12, 0.16), c, 0.70 + 0.30 * fuss);                                                                // ein Hauch Blau am Ansatz
          float a = smoothstep(0.0, 0.26, f) * fuss * vArt.z * uAus * mix(0.12, 0.80, smoothstep(0.05, 0.60, h));
          // Im Rauch leuchtet sie nur noch matt und rötlich. Von oben liegt die ganze Schicht darüber.
          float d = schicht(vP).r * 2.0, darin = uInnen > 0.5 ? max(0.0, vP.y - (2.45 - d)) * 0.9 : max(0.0, d - 0.25) * 0.55, trueb = exp(-darin);
          c *= mix(vec3(0.62, 0.40, 0.30), vec3(1.0), trueb); a *= mix(0.62, 1.0, trueb);
          if (a < 0.01) discard;
          gl_FragColor = vec4(c * a * (0.95 + 0.55 * h), a * 0.92);
        } else {
          vec4 t = bild(tQualm, vec2(8.0, 6.0), vArt.y);
          float a = smoothstep(0.04, 0.8, t.r * 1.3) * vArt.z * uAus * smoothstep(1.0, 0.35, length(vUv - 0.5) * 2.0);
          if (a < 0.004) discard;
          float l = texture(tFeld, (vec3(vOrt.x, vOrt.y - 0.3, -vOrt.z) - feldA) * feldG).a, e = l * l * 2.6;
          vec3 c = mix(vec3(0.014), mix(vec3(0.050, 0.047, 0.044), vec3(0.115, 0.109, 0.103), vFarbe.x) * uHell, 0.25 + 0.75 * t.g);
          c += vec3(1.0, 0.25, 0.04) * e / (1.0 + e) * (0.08 + 0.5 * smoothstep(0.35, 1.0, vUnten)) * (0.35 + 0.9 * t.g) * vFarbe.y * uSchein * 0.45;
          gl_FragColor = vec4(c * a, a);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  gas.frustumCulled = false; gas.renderOrder = 6; gas.material.side = THREE.DoubleSide; gas.visible = false;
  gruppe.add(gas);

  const flammen = neueFlammen({ feld, zone, decke: DECKE }), o3 = [0, 0, 0];
  let ballen = [], reihenfolge = [];
  function neuerBallen(innen) {
    const l = flammen.liste, p = l.length && wurf() < 0.9 ? l[(wurf() * l.length) | 0] : null;
    const [x, y, h] = p ? [p.x, p.y, p.h + p.hoehe * (0.7 + 0.3 * wurf())] : moebel.ortVon(feld.brennt[(wurf() * feld.brennt.length) | 0], o3), stark = p ? p.kraft : 0.3;
    ballen.push({ x: x + (wurf() - 0.5) * 0.2, y: y + (wurf() - 0.5) * 0.2, h: Math.min(h, 2.2), s: (0.35 + 0.35 * wurf()) * (0.6 + 0.5 * stark) * (innen ? 1 : 1.5), t: 0, lang: innen ? 3.2 + 2 * wurf() : 4.6 + 2.8 * wurf(), bild: 3 + wurf() * 14, dreh: wurf() * 6.28, spin: (wurf() - 0.5) * 0.5, vx: (wurf() - 0.5) * 0.2, vy: (wurf() - 0.5) * 0.2, vh: 0.8 + 0.6 * wurf(), hell: wurf(), ab: 0 });
  }
  const fest = (x, y, h) => { const i = (x - X0) / Z | 0, k = (h - H0) / Z | 0, j = (y - Y0) / Z | 0; return i < 1 || j < 1 || i >= NX || j >= NY || (k < NH - 1 && feld.art[i + k * NX + j * NX * NH] === 2); };

  let schuldR = 0;
  function gasSchritt(dt, innen, n = feld.brennt.length, aus = false) {
    const meiste = innen ? rauchMax : rauchMax * 1.6;                          // von oben zieht eine Rauchsäule ab, innen geht der Rauch in der Schicht auf
    flammen.schritt(dt, flammenMax, innen, aus);
    schuldR = Math.min(4, schuldR + (n && ballen.length < meiste ? meiste / 4.5 * Math.min(1, 0.12 + n / 260) * dt : 0));
    for (; n && schuldR >= 1; schuldR--) neuerBallen(innen);
    for (let i = ballen.length - 1; i >= 0; i--) {
      const p = ballen[i];
      p.t += dt;
      if (p.t >= p.lang || p.ab >= 1) { ballen[i] = ballen[ballen.length - 1]; ballen.pop(); continue; }
      p.dreh += p.spin * dt;
      const x = p.x + p.vx * dt, y = p.y + p.vy * dt;
      p.h += p.vh * dt;
      if (innen && p.h > 2.0) { p.ab += dt * 0.9; p.vh *= Math.exp(-dt * 4); p.vx *= 1 + dt; p.vy *= 1 + dt; } // geht in der Schicht unter der Decke auf
      if (!innen) p.vh = Math.max(0.35, p.vh * (1 - 0.12 * dt));
      if (p.h < 2.5) { if (fest(x, p.y, p.h)) p.vx = -p.vx; else p.x = x; if (fest(p.x, y, p.h)) p.vy = -p.vy; else p.y = y; } else { p.x = x + 0.12 * dt; p.y = y; }
      p.s += dt * (innen ? 0.24 : 0.4);
    }
  }
  function gasBild(innen) {
    kamera.updateMatrixWorld();
    const e = kamera.matrixWorldInverse.elements;
    reihenfolge.length = 0;
    const dazu = (p) => { p.tief = e[2] * p.x + e[6] * p.h - e[10] * p.y + e[14]; reihenfolge.push(p); };
    flammen.alle(dazu); ballen.forEach(dazu);
    reihenfolge.sort((a, b) => a.tief - b.tief);
    let n = 0;
    for (const p of reihenfolge) {
      if (n >= MAX) break;
      if (p.keim !== undefined) {
        const auf = weich(0, 1, p.da), schutz = weich(-0.02, 0.08, zone.bei(p.x, p.y));
        aLage.setXYZW(n, p.x, p.h, -p.y, p.breite * (0.6 + 0.4 * auf));
        aArt.setXYZW(n, 0, p.keim, auf * schutz * weich(0.45, 1.5, -p.tief), p.hoehe * (0.35 + 0.65 * auf) * p.wuchs * (1 + (ruhig() ? 0 : 0.10 * Math.sin(zeit * p.takt + p.keim) + 0.06 * Math.sin(zeit * p.takt * 2.3 + p.keim * 3))));
        aFarbe.setXYZ(n, p.kraft, 0, 1);
      } else {
        const t = p.t / p.lang, dichte = (innen ? 0.75 : 0.7) * (1 - p.ab) * weich(0.4, 1.6, -p.tief);
        aLage.setXYZW(n, p.x, p.h, -p.y, p.s);
        aArt.setXYZW(n, 1, p.bild + t * 28, Math.min(1, p.t * 1.8) * Math.min(1, (1 - t) * 1.5) * dichte, p.dreh);
        aFarbe.setXYZ(n, p.hell, weich(3.6, 1.4, p.h), 1);
      }
      n++;
    }
    g.instanceCount = n;
    gas.renderOrder = innen ? 6 : 8; gas.material.uniforms.uInnen.value = innen ? 1 : 0; gas.material.uniforms.uTempo.value = ruhig() ? 0.3 : 1;
    gas.visible = n > 0 && !!tQualm;
    for (const a of [aLage, aArt, aFarbe]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }

  yield;
  // ---------- Funken ----------
  const fOrt = new Float32Array(FUNKEN * 3), fHell = new Float32Array(FUNKEN), funken = Array.from({ length: FUNKEN }, () => ({ t: 1, lang: 0 }));
  const fG = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(fOrt, 3)).setAttribute('hell', new THREE.BufferAttribute(fHell, 1));
  const fNetz = new THREE.Points(fG, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPunkt: wert(20) },
    vertexShader: 'attribute float hell; varying float vHell; uniform float uPunkt; void main() { vHell = hell; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = hell > 0.0 ? max(1.3, uPunkt * (0.5 + 0.5 * hell) / -m.z) : 0.0; }',
    fragmentShader: 'varying float vHell; void main() { float d = 1.0 - length(gl_PointCoord - 0.5) * 2.0; if (d < 0.0) discard; gl_FragColor = vec4(vec3(1.0, 0.36, 0.05) * min(1.0, d * 1.8) * 1.1 * vHell, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }));
  fNetz.frustumCulled = false; fNetz.renderOrder = 7; fNetz.visible = false;
  gruppe.add(fNetz);
  let fNr = 0, schuldK = 0;
  const neuerFunke = (o) => { funken[fNr = (fNr + 1) % FUNKEN] = { t: 0, bogen: null, ...o }; };
  function funkenSchritt(dt, n = feld.brennt.length) {
    if (ruhig()) { feld.ereignisse.length = 0; n = 0; }
    schuldK = Math.min(30, schuldK + Math.min(26, n * 0.03) * dt);
    for (; n && schuldK >= 1; schuldK--) { const [x, y, h] = moebel.ortVon(feld.brennt[(wurf() * n) | 0], o3); neuerFunke({ x, y, h: h + 0.1, vx: (wurf() - 0.5) * 0.9, vy: (wurf() - 0.5) * 0.9, vh: 1 + 2.4 * wurf(), lang: 0.7 + 1.6 * wurf() }); }
    for (const e of feld.ereignisse.splice(0)) neuerFunke({ x: 0, y: 0, h: 0, lang: e.dauer, bogen: e });
    let da = false;
    const wirbel = 1.16 * Math.sqrt(dt), hell = u.uAus.value;                 // unabhängig von der Bildrate
    funken.forEach((p, i) => {
      p.t += dt;
      if (p.t >= p.lang) { fHell[i] = 0; return; }
      da = true;
      const t = p.t / p.lang;
      if (p.bogen) {
        const { von: a, nach: b, hoch } = p.bogen;
        p.x = a[0] + (b[0] - a[0]) * t; p.y = a[1] + (b[1] - a[1]) * t; p.h = a[2] + (b[2] - a[2]) * t + 4 * hoch * t * (1 - t);
        fHell[i] = 1.3 * hell;
      } else {
        p.vx += (wurf() - 0.5) * wirbel; p.vy += (wurf() - 0.5) * wirbel; p.vh -= 0.7 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.h = Math.max(0.01, p.h + p.vh * dt);
        fHell[i] = hell * (1 - t) * (0.6 + 0.4 * Math.sin(p.t * 31 + i));
      }
      fOrt[i * 3] = p.x; fOrt[i * 3 + 1] = p.h; fOrt[i * 3 + 2] = -p.y;
    });
    fNetz.visible = da;
    fG.attributes.position.needsUpdate = fG.attributes.hell.needsUpdate = true;
    fNetz.material.uniforms.uPunkt.value = renderer.domElement.height * 0.0085 / Math.tan(kamera.fov * Math.PI / 360);
  }

  // ---------- Trümmer ----------
  const truemmer = neueTruemmer({ material: glimme('truemmer', '1.6')(new THREE.MeshStandardMaterial({ color: 0x1b1816, roughness: 0.95 })), meiste: STUFEN[5][2], fest, zone, grund: (x, y, h) => { const b = moebel.darunter(x, y, h); return b > 0.02 ? b : b + aschehoehe(x, y); } });
  gruppe.add(truemmer.netz);
  // Beim Brechen lösen sich wenige Stücke, beim Aufprall die meisten.
  function splitter(e, anteil, wucht) {
    const wahl = () => moebel.ortVon(e.zellen[(wurf() * e.zellen.length) | 0], o3), gross = Math.max(0.35, Math.min(1, Math.sqrt(e.zellen.length / 220))), menge = Math.min(truemmerMax - truemmer.liste.length, Math.round(anteil * Math.max(1, Math.min(9, e.zellen.length * 0.06)) + wurf() * 0.5));
    for (let k = 0; k < menge; k++) { const [x, y, h] = wahl(); truemmer.neu(x, y, Math.max(0.03, h), (wurf() - 0.5) * 1.6 * wucht, (wurf() - 0.5) * 1.6 * wucht, wurf() * wucht, gross); }
    for (let k = 0; k < anteil * Math.min(30, e.zellen.length / 3); k++) { const [x, y, h] = wahl(); neuerFunke({ x, y, h: Math.max(0.05, h), vx: (wurf() - 0.5) * 3, vy: (wurf() - 0.5) * 3, vh: 0.6 + 1.6 * wurf() * wucht, lang: 0.6 + 1.2 * wurf() }); }
  }

  yield;
  // ---------- Asche ----------
  const aDaten = new Uint8Array(NX * NY), tAsche = new THREE.DataTexture(aDaten, NX, NY, THREE.RedFormat);
  Object.assign(tAsche, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 }); tAsche.needsUpdate = true;
  u.tAsche = wert(tAsche);
  const ASCHEHOCH = 0.2;
  function aschehoehe(x, y) {
    const a = Math.max(0, Math.min(NX - 1.001, (x - X0) / Z - 0.5)), b = Math.max(0, Math.min(NY - 1.001, (y - Y0) / Z - 0.5)), i = a | 0, j = b | 0, f = a - i, g = b - j, c = i + j * NX;
    return ((aDaten[c] * (1 - f) + aDaten[c + 1] * f) * (1 - g) + (aDaten[c + NX] * (1 - f) + aDaten[c + NX + 1] * f) * g) / 255 * ASCHEHOCH * u.uRest.value;
  }
  const aForm = new THREE.PlaneGeometry(8.6, 10.44, 143, 174).rotateX(-Math.PI / 2).translate(4.3, 0, -5.22);
  yield;
  const aMat = new THREE.MeshStandardMaterial({ color: 0x2f2c2a, roughness: 1 });
  const HOEHE = /* glsl */`
    uniform sampler2D tAsche;
${REST}
    float ascheRoh(vec2 p) { return texture2D(tAsche, (p + 0.35) / vec2(${(NX * Z).toFixed(2)}, ${(NY * Z).toFixed(2)})).r * uRest; }
    float buckel(vec2 p) { return sin(p.x * 23.0 + sin(p.y * 17.0) * 1.7) * sin(p.y * 27.0 + sin(p.x * 13.0) * 2.1); }
    float ascheHoehe(vec2 p) { float a = ascheRoh(p); return a * ${ASCHEHOCH} * (1.0 + 0.16 * buckel(p * 0.6) + 0.06 * buckel(p * 1.7 + 1.7)); }`;
  neuerZusatz({
    name: 'asche', uniforms: u, eckenkopf: HOEHE, kopf: HOEHE,
    ecke: `{ vec2 p = vec2(vWelt.x, -vWelt.z); float h = ascheHoehe(p) + (p.y > 9.04 ? -0.009 : 0.002); vWelt.y += h; mvPosition = viewMatrix * vec4(vWelt, 1.0); gl_Position = projectionMatrix * mvPosition; }`,
    flaeche: /* glsl */`
    {
      vec2 p = vec2(vWelt.x, -vWelt.z);
      vec4 r2 = rausch(vWelt * 3.7), r3 = rausch(vWelt * 11.0);
      float a = ascheRoh(p + (rausch(vWelt * 0.9).rg - 0.5) * 0.35);
      if (a < 0.05 + 0.10 * (r2.r - 0.3)) discard;
      float e = 0.03;
      vec3 n = normalize(vec3(ascheHoehe(p - vec2(e, 0.0)) - ascheHoehe(p + vec2(e, 0.0)), 2.0 * e, ascheHoehe(p + vec2(0.0, e)) - ascheHoehe(p - vec2(0.0, e))) + (r3.rgb - 0.5) * vec3(0.05, 0.0, 0.05));
      normal = normalize((viewMatrix * vec4(n, 0.0)).xyz);
      diffuseColor.rgb = mix(vec3(0.016, 0.0155, 0.015), diffuseColor.rgb, smoothstep(0.25, 0.75, r2.r * 0.8 + a * 0.3)) * (0.85 + 0.3 * r3.r);
    }`,
  })(aMat);
  glimme('ascheglut', '1.3')(aMat);
  const aNetz = new THREE.Mesh(aForm, aMat);
  aNetz.frustumCulled = false; aNetz.receiveShadow = true; aNetz.visible = false;
  gruppe.add(aNetz);
  function frischeAsche() {
    const roh = feld.asche;
    for (let j = 1; j < NY - 1; j++) for (let i = 1; i < NX - 1; i++) {
      const c = i + j * NX, m = roh[c] * 0.36 + 0.12 * (roh[c - 1] + roh[c + 1] + roh[c - NX] + roh[c + NX]) + 0.04 * (roh[c - NX - 1] + roh[c - NX + 1] + roh[c + NX - 1] + roh[c + NX + 1]);
      aDaten[c] = fest(X0 + (i + 0.5) * Z, Y0 + (j + 0.5) * Z, 0.4) ? 0 : 255 * (1 - Math.exp(-m * 0.075));
    }
    tAsche.needsUpdate = true;
    aNetz.visible = feld.verbrannt > 0;
  }

  yield;
  // ---------- Ablauf ----------
  let zeit = 0, seitFeld = 1, seitSchatten = 0, seitAsche = 0, wach = 0, still = true, kohleOffen = false, schattenOffen = false, gefallen = false; // Verkohlen ändert keinen Schatten, nur was fällt oder verschwindet
  const licht = (runden) => { moebel.verlege(); feld.schreibeLicht(feldDaten, runden); };
  const kohle = () => { feld.schreibe(feldDaten, schicht.russ); tFeld.needsUpdate = true; };

  // ---------- Zurücksetzen ----------
  // Weich: Flammen und Rauch gehen aus, Verkohltes und Asche verblassen, die Möbel gleiten an ihren Platz. Danach gilt der Anfang exakt.
  let restVor = 1, rueck = null, frisch = true, eile = false;                              // eile: nur zum Prüfen im Zeitraffer
  function anfang() {
    vorAnfang();
    moebel.anfang(); truemmer.leer();
    flammen.leer(); ballen = []; schicht.leer(); schuldR = schuldK = 0;
    for (const p of funken) p.lang = 0;
    fHell.fill(0); fG.attributes.hell.needsUpdate = true; fNetz.visible = gas.visible = false; g.instanceCount = 0;
    feldDaten.fill(0); aDaten.fill(0);
    tFeld.needsUpdate = tAsche.needsUpdate = true;
    aNetz.visible = kohleOffen = false; rueck = null; zeit = seitAsche = seitSchatten = 0; seitFeld = 1;
    u.uRest.value = u.uAus.value = u.uFlacker.value = 1; u.uZeit.value = u.uMond.value = 0; for (const z of zimmer) z.w = 0; for (const v of u.uHerd.value) v.set(0, 0, 0, 0);
    still = !feld.brennt.length; frisch = still; u.uAn.value = still ? 0 : 1;                              // Wurde inzwischen neu gezündet, brennt es jetzt an.
    if (gefallen) schattenNeu();
    gefallen = false;
  }
  function rueckSchritt(dt, innen, hell) {
    rueck.t = Math.min(1, rueck.t + dt / RUECKWEG * (feld.brennt.length ? 2.5 : 1));
    const { t } = rueck, f = t * t * t * (t * (6 * t - 15) + 10), rest = 1 - f, aus = 1 - weich(0, 0.6, t);
    if (t >= 1) { anfang(); return; }
    u.uRest.value = rest; u.uAus.value = aus; u.uFlacker.value = aus; u.uSchein.value *= aus; u.uMond.value *= Math.min(1, rest / Math.max(0.01, restVor)); restVor = rest;
    moebel.heim(f, rest);
    gasSchritt(dt, innen, 0, true); gasBild(innen); schicht.schritt(dt, feld, { innen, hell }); funkenSchritt(dt, 0); truemmer.schritt(dt, rest);
    if ((seitSchatten += dt) > schattenFall && gefallen) { seitSchatten = 0; schattenNeu(); }
  }
  // Schwerpunkt und Kraft der Flammen je Zimmer. Die zwei hellsten Zimmer bekommen ein großes Licht.
  const zimmer = Object.values(daten.raeume).map((r) => ({ r, x: 0, y: 0, h: 0, n: 0, w: 0 }));
  function herde(dt) {
    for (const z of zimmer) z.x = z.y = z.h = z.n = 0;
    for (const p of flammen.liste) {
      const w = p.da * p.hoehe, z = zimmer.find(({ r }) => p.x > r[0] && p.x < r[2] && p.y > r[1] && p.y < r[3]);
      if (z) { z.x += p.x * w; z.y += p.y * w; z.h += (p.h + p.hoehe * 0.5) * w; z.n += w; }
    }
    for (const z of zimmer) z.w += (2.3 * (1 - Math.exp(-z.n / 18)) - z.w) * Math.min(1, dt * 5);
    zimmer.sort((a, b) => b.w - a.w);
    for (let i = 0; i < 2; i++) {
      const { r, x, y, h, n, w } = zimmer[i], ziel = u.uHerd.value[i];
      if (n > 0) ziel.set(x / n, Math.min(1.9, h / n + 0.2), -y / n, w); else ziel.w = w < 0.01 ? 0 : w;
      u.uZimmer.value[i].set(r[0] - 0.02, r[1] - 0.02, r[2] + 0.02, r[3] + 0.02);
    }
  }
  szene.add(gruppe);
  yield* uebersetze(gruppe);
  return {
    gruppe, feld, moebel, truemmer,
    set eilig(w) { eile = w; }, get laeuft() { return !still; }, get frisch() { return frisch; }, get glut() { return Math.min(1, feld.brennt.length / 300); }, get teilchen() { return flammen.zahl + ballen.length; }, get flammen() { return flammen.zahl; }, get flammenListe() { return flammen.liste; }, schicht, get zerfallen() { let n = 0; for (const e of moebel.liste) if (e.phase) n++; return n; },
    entzuende(x, y, h, r) { const n = feld.entzuende(x, y, h, r); if (n) { still = frisch = false; seitFeld = 1; u.uAn.value = 1; } return n; },
    // Margarete geht jetzt woanders entlang: Was dort schon liegt, wird weggeräumt.
    wecke() { if (!frisch && !rueck) { still = false; wach = 2; } },
    loesche() { if (!still && !rueck) feld.loesche(); },
    // dt: Sekunden im Brand. innen: Die Kamera steht in der Wohnung. echt: Sekunden ohne Zeitraffer, für das Zurücksetzen.
    // Ergebnis: Hat sich etwas bewegt?
    schritt(dt, { innen = false, nacht = false, echt = dt } = {}) {
      if (!rueck && !frisch) u.uMond.value = nacht ? 0.6 : 0;
      if (still || (!rueck && !dt)) return false;
      const hell = nacht ? 0.12 : 1;
      gas.material.uniforms.uHell.value = hell; u.uSchein.value = nacht ? 1.25 : 0.8;
      if (rueck) { rueckSchritt(echt, innen, hell); return true; }
      zeit += dt; wach -= dt;
      u.uZeit.value = zeit;
      u.uFlacker.value = ruhig() ? 0 : 0.8 + 0.6 * Math.sin(zeit * 0.9) * Math.sin(zeit * 1.7 + 1);
      feld.schritt(dt);
      moebel.vorbereite(eile ? 1e4 : 1.5);
      const faellt = moebel.schritt(dt);
      if (faellt || truemmer.liste.length) gefallen = true;
      gasSchritt(dt, innen); gasBild(innen); schicht.schritt(dt, feld, { innen, hell }); funkenSchritt(dt); truemmer.schritt(dt); herde(dt);
      // Licht und Kohle in verschiedenen Bildern, damit keins davon doppelt lange braucht
      if (kohleOffen) { kohleOffen = false; kohle(); } else if ((seitFeld += dt) > 1 / hz) { seitFeld = 0; licht(3); kohleOffen = true; }
      if ((seitAsche += dt) > 0.4) { seitAsche = 0; frischeAsche(); }
      if ((seitSchatten += dt) > (moebel.bewegt ? schattenFall : schattenHz) && (faellt || schattenOffen)) { seitSchatten = 0; schattenOffen = faellt; schattenNeu(); }
      if (wach <= 0 && !feld.aktiv && !flammen.zahl && !ballen.length && !schicht.da && !faellt && truemmer.ruht) { licht(8); kohle(); frischeAsche(); still = true; if (schattenOffen) { schattenOffen = false; schattenNeu(); } }
      return true;
    },
    stufe(n) { let schritte; [flammenMax, rauchMax, truemmerMax, hz, schattenHz, schattenFall, schritte] = STUFEN[n]; schicht.schritte(schritte); },
    tuer(name, zu) { feld.tuer(name, zu); schicht.tuer(name, zu); },
    zurueck(sofort = false) {
      feld.aus();
      if (frisch && !rueck) return;
      if (sofort || ruhig()) { anfang(); return; }
      if (rueck) return;                                                       // läuft schon
      moebel.sammle();
      rueck = { t: 0 }; restVor = 1; still = false;
    },
  };
}

// Rechnet und lädt mit bereiteVor() im Leerlauf, spätestens aber, wenn es zum ersten Mal brennen soll, und immer in Häppchen von wenigen Millisekunden.
// lichter(): alle Punktlichter oder null, solange sie noch nicht stehen. tuerZu(e): Ist das Türblatt zu?
const HAEPPCHEN = 7;
export function neueFeuerstelle({ haut, teile, szene, kamera, renderer, daten, stil, aussehen, lichter = () => [], ruhig = () => false, gebrochen = () => {}, festgehalten = () => false, vorAnfang = () => {}, tuerZu = () => false, schattenNeu = () => { renderer.shadowMap.needsUpdate = true; } }) {
  let brand = null, bau = null, wunsch = null, stufe = 4, seitTuer = 0;
  const { einheiten, lagebild } = teile, zone = neueZone(einheiten), tueren = einheiten.filter((e) => e.tuer), klar = () => renderer.info.programs.every((p) => p.isReady());
  // Beide Fassungen: ohne und mit den Punktlichtern. Sonst stünde das Bild, wenn mitten im Brand eine Lampe angeht.
  function* uebersetze(gruppe) {
    const tu = () => renderer.compile(gruppe, kamera, szene);
    while (!lichter()) yield true;
    for (const an of lichter().length ? [false, true] : [false]) {
      const alle = lichter(), vorher = alle.map((l) => l.visible);
      for (const l of alle) l.visible = an;
      if (stil) stil.fuerZiel(tu); else tu();
      alle.forEach((l, i) => { l.visible = vorher[i]; });
      yield;
    }
    while (!klar()) yield true;
  }
  // Dasselbe für alles, was in der Wohnung gezeichnet wird, Netz für Netz.
  function* uebersetzeHaut() {
    const netze = [], schon = new Set();
    szene.traverse((o) => {
      if (!o.isMesh || o.layers.mask === 2) return;                          // Einzelteile im Bündel werden nicht selbst gezeichnet
      const stoffe = [o.material].flat().filter(haut.hat); if (!stoffe.length) return;
      const wort = [...stoffe.map((m) => m.id), ...Object.keys(o.geometry.attributes), !!o.isBatchedMesh, !!o.isInstancedMesh, !!o.isSkinnedMesh, !!o._colorsTexture].join();
      if (!schon.has(wort)) { schon.add(wort); netze.push([o, stoffe]); }
    });
    yield;
    for (const an of lichter().length ? [false, true] : [false]) for (const [o, stoffe] of netze) {
      const alle = lichter(), vorher = alle.map((l) => l.visible), tu = () => renderer.compile(o, kamera, szene);
      for (const l of alle) l.visible = an;
      haut.probe(stoffe, () => { if (stil) stil.fuerZiel(tu); else tu(); });
      alle.forEach((l, i) => { l.visible = vorher[i]; });
      do yield !klar(); while (!klar());                                     // Eine nach der anderen, sonst staut sich die Arbeit auf der Grafikkarte und das Bild ruckelt.
    }
    yield* haut.schalteEin();
  }
  function* baue(vorgaben) { const neu = yield* neuerBrand(vorgaben); yield* uebersetzeHaut(); return neu; }
  // Rechnet höchstens ein Häppchen. Wahr heißt: Auf etwas Geladenes oder Übersetztes wird gewartet.
  function bereite(ms) {
    const bis = performance.now() + ms;
    do {
      const r = bau.next();
      if (r.done) { brand = r.value; bau = null; brand.stufe(stufe); return false; }
      if (r.value) return true;
    } while (performance.now() < bis);
    return false;
  }
  function beginne() {
    if (!brand && !bau) bau = baue({ haut, szene, kamera, renderer, daten, einheiten, lagebild, uebersetze, ruhig, gebrochen, zone, festgehalten, aussehen, schattenNeu, vorAnfang() { vorAnfang(); teile.vergiss(); } });
  }
  const _m = new THREE.Matrix4();
  // Ist vom Brand gerade etwas im Bild? Sonst muss auch nichts weich zurückgehen.
  function zuSehen() {
    const { feld } = brand, blick = new THREE.Frustum().setFromProjectionMatrix(_m.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse)), p = new THREE.Vector3();
    for (let i = 0; i < feld.kohle.length; i += 37) {
      if (feld.kohle[i] < 0.05) continue;
      const [x, y, h] = feld.mitte(i);
      if (blick.containsPoint(p.set(x, h, -y))) return true;
    }
    return false;
  }
  return {
    get brand() { return brand; }, get laeuft() { return !!wunsch || !!brand?.laeuft; }, get frisch() { return !brand || brand.frisch; }, zone, get glut() { return brand?.glut ?? 0; },
    // Grundriss x, y und Höhe in Metern
    entzuende(x, y, h, r = 0.25) {
      wunsch = [x, y, h, r];
      beginne();
    },
    // Nutzt Zeit, die der Browser nach einem Bild übrig hat. Ist er so ausgelastet, dass er nie Leerlauf meldet, gibt es alle 0,2 s ein Häppchen.
    bereiteVor() {
      const leerlauf = globalThis.requestIdleCallback, ruf = leerlauf ? (tu) => leerlauf(tu, { timeout: 200 }) : ((tu) => setTimeout(() => tu({ timeRemaining: () => 4 }), 60));
      const weiter = (frist) => {
        const ms = frist.didTimeout ? HAEPPCHEN : Math.min(HAEPPCHEN, frist.timeRemaining() - 1), ab = performance.now(), wartet = !!bau && !wunsch && ms > 1 && bereite(ms), dauer = performance.now() - ab;
        // Hat ein Häppchen das Bild aufgehalten, kommt das nächste erst nach einer längeren Pause.
        if (bau) { if (wartet || wunsch || dauer > 30) setTimeout(() => ruf(weiter), Math.max(60, Math.min(3000, dauer > 30 ? dauer * 5 : 0))); else ruf(weiter); }
      };
      beginne(); ruf(weiter);
    },
    // echt: vergangene Zeit. dt: Zeit im Brand, null, wenn er steht. sie(): Platz von Margarete und ihr Weg hinaus, wie in zone.js, oder null
    schritt(dt, { echt = dt, innen = false, nacht = false, sie = null } = {}) {
      if (bau) { if (wunsch) bereite(HAEPPCHEN); return false; }
      if (!brand || (!wunsch && brand.frisch && !brand.laeuft)) return false;
      if (zone.setze(sie?.() ?? null)) brand.wecke();
      if (wunsch) { brand.entzuende(...wunsch); wunsch = null; }
      if ((seitTuer += echt) > 0.2) { seitTuer = 0; for (const e of tueren) brand.tuer(e.tuer, !e.phase && tuerZu(e)); }
      return brand.schritt(dt, { innen, nacht, echt });
    },
    vorBild() { if (brand && !brand.frisch) teile.vorBild(brand.moebel); },
    loesche() { wunsch = null; brand?.loesche(); },
    zurueck(sofort = false) { wunsch = null; if (brand && !brand.frisch) brand.zurueck(sofort || !zuSehen()); },
    stufe(n) { stufe = n; brand?.stufe(n); },
  };
}
