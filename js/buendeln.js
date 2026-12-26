// Zeichnet die Wohnung mit wenigen Aufrufen: Alle Teile mit gleichem Shader stecken in einem gemeinsamen Netz.
// Farbe, Rauheit, Metall, Leuchten und Bild bekommt jedes Teil einzeln mit, die Bilder liegen dafür in Stapeln. Der Baum des Modells bleibt, wie er ist, und gibt weiter vor, was wo
// steht und was zu sehen ist. Angeklickt werden die echten Teile, gezeichnet wird das Bündel.
import * as THREE from 'three';
import { gepackt, mitBild } from './sparbild.js?v=e773361185';

const EINZELN = 1, IM_BUENDEL = 2, IN_HAND = 4; // Masken der Ebenen 0, 1 und 2
const WEISS = new THREE.Color(1, 1, 1);

// Alles, was das Aussehen bestimmt, außer der Farbe.
export function fingerabdruck(m, ohne = []) {
  const t = [m.type, !!m.userData.boden]; // der Fußboden spiegelt
  for (const [k, v] of Object.entries(m)) {
    if (['uuid', 'name', 'color', 'userData', 'version', '_listeners'].includes(k) || ohne.includes(k)) continue;
    t.push(`${k}=${v === null || typeof v !== 'object' ? v : v.isTexture ? v.uuid : v.isColor ? v.getHexString() + v.r : v.toArray ? v.toArray() : JSON.stringify(v)}`);
  }
  return t.join();
}

// Teilstücke geteilter Netze schleppen alle Punkte ihrer Nachbarn mit, die bleiben hier weg.
function verdichte(g) {
  const alt = g.index.array;
  if (alt.length >= g.attributes.position.count) return g;
  const platz = new Map(), index = new Uint32Array(alt.length), neu = new THREE.BufferGeometry();
  for (let i = 0; i < alt.length; i++) {
    let n = platz.get(alt[i]);
    if (n === undefined) platz.set(alt[i], n = platz.size);
    index[i] = n;
  }
  for (const [name, a] of Object.entries(g.attributes)) {
    const ziel = new a.array.constructor(platz.size * a.itemSize);
    for (const [von, nach] of platz) for (let k = 0; k < a.itemSize; k++) ziel[nach * a.itemSize + k] = a.array[von * a.itemSize + k];
    neu.setAttribute(name, new THREE.BufferAttribute(ziel, a.itemSize, a.normalized));
  }
  return neu.setIndex(new THREE.BufferAttribute(index, 1));
}

// ---------- Bilder in Stapeln ----------

const stufe = (n) => 2 ** Math.min(11, Math.max(5, Math.ceil(Math.log2(n / 1.15))));
const stapelbar = (t) => t?.image?.width > 0 && t.repeat.x === 1 && t.repeat.y === 1 && !t.offset.x && !t.offset.y && !t.rotation && !t.channel && t.colorSpace === THREE.SRGBColorSpace && t.wrapS === t.wrapT && t.generateMipmaps;
const stapelwort = (t) => `${stufe(t.image.width)}x${stufe(t.image.height)}|${t.wrapS}|${t.flipY}`;

// Bilder ähnlicher Größe kommen gemeinsam auf eine Zweierpotenz. Danach braucht die Grafikkarte die einzelnen nicht mehr.
async function staple(renderer, gruppen, pause) {
  const stoff = new THREE.ShaderMaterial({
    uniforms: { t: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D t; varying vec2 v; void main() { gl_FragColor = texture2D(t, v); }',
  });
  const blatt = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), stoff), auge = new THREE.Camera(), gl = renderer.getContext(), ergebnis = new Map();
  blatt.frustumCulled = false;
  let frist = performance.now() + 30;
  for (const [wort, bilder] of gruppen) {
    const [b, h] = wort.split('|')[0].split('x').map(Number);
    const ziel = new THREE.WebGLArrayRenderTarget(b, h, bilder.length, { depthBuffer: false, colorSpace: THREE.SRGBColorSpace, internalFormat: 'SRGB8_ALPHA8', generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: bilder[0].wrapS, wrapT: bilder[0].wrapT });
    for (let i = 0; i < bilder.length; i++) {
      const t = bilder[i], filter = t.minFilter, male = () => {
        t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
        stoff.uniforms.t.value = t;
        renderer.setRenderTarget(ziel, i);
        renderer.render(blatt, auge);
        renderer.setRenderTarget(null);
        t.dispose();
      };
      if (gepackt(t)) { await mitBild(t, male); t.version = 0; } else male();
      t.generateMipmaps = true; t.minFilter = filter;
      if (performance.now() > frist) { await pause(); frist = performance.now() + 30; }
    }
    renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(ziel.texture).__webglTexture);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    renderer.state.unbindTexture();
    ergebnis.set(wort, ziel);
  }
  stoff.dispose(); blatt.geometry.dispose();
  return ergebnis;
}

// ---------- Der gemeinsame Stoff ----------

const JE_TEIL = ['map', 'roughness', 'metalness', 'emissive', 'emissiveIntensity'];
const weissesBild = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
weissesBild.needsUpdate = true;

function gemeinsam(vorbild, werte, stapel) {
  const m = vorbild.clone(), vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey;
  m.color.copy(WEISS); m.emissive.set(0); m.emissiveIntensity = 1;
  m.map = stapel ? weissesBild : null;                                          // schaltet nur die Bildkoordinaten ein
  const uniforms = { tWerte: { value: werte }, tStapel: { value: stapel?.texture ?? null } };
  const eigen = (n, value) => Object.defineProperty(m, n, { value, writable: true, configurable: true, enumerable: false });
  eigen('onBeforeCompile', (s, r) => {
    vorher.call(m, s, r);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform highp sampler2D tWerte;\nflat varying vec4 vStoff;\nflat varying vec3 vGlut;')
      .replace('#include <batching_vertex>', '#include <batching_vertex>\n{ int nr = int(getIndirectIndex(gl_DrawID)); vStoff = texelFetch(tWerte, ivec2(0, nr), 0); vGlut = texelFetch(tWerte, ivec2(1, nr), 0).rgb; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nflat varying vec4 vStoff;\nflat varying vec3 vGlut;\n${stapel ? 'uniform mediump sampler2DArray tStapel;' : ''}`)
      .replace('#include <map_fragment>', `${stapel ? 'diffuseColor *= texture(tStapel, vec3(vMapUv, vStoff.x));' : ''}\ntotalEmissiveRadiance = vGlut;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vStoff.y;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vStoff.z;');
  });
  eigen('customProgramCacheKey', () => `${schluessel.call(m)}|buendel${stapel ? '|stapel' : ''}`);
  return m;
}

// eigene: Materialien, die sich im Lauf ändern (Geräte, Leuchtmittel). Farbe und Leuchten werden je Bild übernommen.
export function neueBuendel({ szene, netze, eigene, renderer, pause = () => new Promise((r) => { setTimeout(r); }) }) {
  const gruppe = new THREE.Group(), vonNetz = new Map(), einzeln = new Map();
  let koerbe = [], rege = [], alle = [], stapel = new Map(), zerlegt = new Set();
  szene.add(gruppe);

  async function baue() {
    entferne();
    szene.updateMatrixWorld(true);
    const gruppen = new Map(), abdruecke = new Map(), bilder = new Map(), lagen = new Map();
    for (const m of netze) {
      const x = m.material, g = m.geometry;
      if (Array.isArray(x) || x.transparent || x.transmission > 0 || !g.index || m.isSkinnedMesh || m.matrixWorld.determinant() <= 0) continue;
      if (Object.keys(g.morphAttributes).length || Object.values(g.attributes).some((a) => a.isInterleavedBufferAttribute)) continue;
      const eigen = eigene.has(x), frei = x.isMeshStandardMaterial && (!x.map || (!eigen && stapelbar(x.map))) && !x.emissiveMap && !x.roughnessMap && !(x.metalnessMap && x.metalness > 0) && !x.normalMap && !x.aoMap;
      if (!abdruecke.has(x)) {
        abdruecke.set(x, frei ? `${fingerabdruck(x, [...JE_TEIL, 'metalnessMap'])}|${x.customProgramCacheKey()}|${x.map ? stapelwort(x.map) : ''}` : eigen || !x.color ? x.uuid : fingerabdruck(x));
        if (frei && x.map && !lagen.has(x.map)) {
          const w = stapelwort(x.map);
          if (!bilder.has(w)) bilder.set(w, []);
          lagen.set(x.map, bilder.get(w).push(x.map) - 1);
        }
      }
      const form = Object.keys(g.attributes).sort().map((n) => n + g.attributes[n].itemSize + g.attributes[n].normalized).join();
      const wort = [abdruecke.get(x), m.castShadow, m.receiveShadow, m.renderOrder, form].join('|');
      if (!gruppen.has(wort)) gruppen.set(wort, { liste: [], eigen: eigen || !x.color, frei });
      gruppen.get(wort).liste.push(m);
    }
    stapel = await staple(renderer, bilder, pause);
    for (const { liste, eigen, frei } of gruppen.values()) {
      const vorbild = liste[0], formen = new Map();
      let ecken = 0, stellen = 0;
      for (const m of liste) {
        if (formen.has(m.geometry)) continue;
        const g = verdichte(m.geometry);
        formen.set(m.geometry, { g, id: -1 });
        ecken += g.attributes.position.count; stellen += g.index.count;
      }
      let stoff = vorbild.material, werte = null;
      if (frei) {
        if (stoff.metalnessMap) { stoff = stoff.clone(); stoff.metalnessMap = null; }
        werte = new THREE.DataTexture(new Float32Array(liste.length * 8), 2, liste.length, THREE.RGBAFormat, THREE.FloatType);
        stoff = gemeinsam(stoff, werte, vorbild.material.map ? stapel.get(stapelwort(vorbild.material.map)) : null);
      } else if (!eigen) {
        stoff = stoff.clone();
        stoff.color.copy(WEISS);
        if (stoff.metalness === 0) stoff.metalnessMap = null;
      }
      const netz = new THREE.BatchedMesh(liste.length, ecken, stellen, stoff);
      netz.castShadow = vorbild.castShadow; netz.receiveShadow = vorbild.receiveShadow; netz.renderOrder = vorbild.renderOrder;
      netz.matrixAutoUpdate = netz.frustumCulled = false; // was außerhalb des Bildes liegt, fällt Teil für Teil weg
      netz.sortObjects = netz.perObjectFrustumCulled = false;
      const n = liste.length, korb = { netz, eigen: eigen && !frei, werte, liste: [], hand: 0, sicht: new Uint8Array(n).fill(1), kugeln: new Float32Array(n * 4), start: new Uint32Array(n), zahl: new Uint32Array(n), tiefe: new Float32Array(n), wahl: [] };
      netz._updateDrawParameters = (kamera, geometrie, material) => waehle(korb, kamera, material); // three.js rechnet hier jedes Teil neu durch, das dauert
      for (const m of liste) {
        const f = formen.get(m.geometry), x = m.material;
        if (f.id < 0) { f.id = netz.addGeometry(f.g); f.kugel = netz.getBoundingSphereAt(f.id, new THREE.Sphere()); f.teil = netz.getGeometryRangeAt(f.id); }
        const e = { m, korb, id: netz.addInstance(f.id), material: x, farbe: korb.eigen ? WEISS : x.color.clone(), glut: new THREE.Color(0, 0, 0), kugel: f.kugel, zeigen: true, da: true, bewegt: true, betont: false, hand: false };
        korb.start[e.id] = f.teil.start; korb.zahl[e.id] = f.teil.count;
        netz.setColorAt(e.id, e.farbe);
        if (werte) {
          werte.image.data.set([lagen.get(x.map) ?? 0, x.roughness, x.metalness, 0], e.id * 8);
          uebernimm(e);
          if (eigene.has(x)) rege.push(e);
        }
        m.layers.mask = IM_BUENDEL;
        m.imBuendel = e;
        korb.liste.push(e); alle.push(e);
        vonNetz.set(m, e);
      }
      koerbe.push(korb);
      gruppe.add(netz);
    }
    for (const m of vonNetz.keys()) { let o = m; while (o.parent && o.parent !== szene) o = o.parent; zerlegt.add(o); }
  }
  function uebernimm(e) {
    const { material: x, korb } = e, { r, g, b } = x.emissive, k = x.emissiveIntensity, d = korb.werte.image.data, i = e.id * 8 + 4;
    if (e.glut.r !== r * k || e.glut.g !== g * k || e.glut.b !== b * k) {
      e.glut.setRGB(r * k, g * k, b * k, THREE.LinearSRGBColorSpace);
      d[i] = e.glut.r; d[i + 1] = e.glut.g; d[i + 2] = e.glut.b;
    } else if (korb.werte.version) return;
    korb.werte.needsUpdate = true;
  }
  function entferne() {
    for (const k of koerbe) { gruppe.remove(k.netz); k.netz.dispose(); k.werte?.dispose(); if (!k.eigen) k.netz.material.dispose(); }
    for (const m of vonNetz.keys()) { if (m.layers.mask === IM_BUENDEL) m.layers.mask = EINZELN; delete m.imBuendel; }
    for (const z of stapel.values()) z.dispose();
    vonNetz.clear();
    koerbe = []; rege = []; alle = []; stapel = new Map(); zerlegt = new Set();
  }

  // Welche Teile eines Korbs ins Bild kommen: nur, was im Blick und nicht weggeschnitten ist, Nahes zuerst, damit Verdecktes nicht erst ausgemalt wird.
  const _m = new THREE.Matrix4(), blickfeld = new THREE.Frustum(), _k = new THREE.Sphere(), ebenen = new Float32Array(64);
  function waehle(k, kamera, material) {
    const { netz, sicht, kugeln, start, zahl, tiefe, wahl } = k, schatten = material.isMeshDepthMaterial || material.isMeshDistanceMaterial;
    blickfeld.setFromProjectionMatrix(_m.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse), kamera.coordinateSystem, kamera.reversedDepth);
    const alleEbenen = schatten ? blickfeld.planes : [...blickfeld.planes, ...renderer.clippingPlanes], E = alleEbenen.length * 4;
    alleEbenen.forEach((p, i) => { ebenen[i * 4] = p.normal.x; ebenen[i * 4 + 1] = p.normal.y; ebenen[i * 4 + 2] = p.normal.z; ebenen[i * 4 + 3] = p.constant; });
    const W = kamera.matrixWorld.elements, fx = -W[8], fy = -W[9], fz = -W[10];
    let n = 0;
    teil: for (let i = 0; i < sicht.length; i++) {
      if (!sicht[i]) continue;
      const x = kugeln[i * 4], y = kugeln[i * 4 + 1], z = kugeln[i * 4 + 2], rund = kugeln[i * 4 + 3];
      for (let j = 0; j < E; j += 4) if (ebenen[j] * x + ebenen[j + 1] * y + ebenen[j + 2] * z + ebenen[j + 3] < -rund) continue teil;
      tiefe[i] = fx * x + fy * y + fz * z - rund;
      wahl[n++] = i;
    }
    wahl.length = n;
    if (!schatten) wahl.sort((a, b) => tiefe[a] - tiefe[b]);
    const je = netz.geometry.index.array.BYTES_PER_ELEMENT, S = netz._multiDrawStarts, Z = netz._multiDrawCounts, nummern = netz._indirectTexture.image.data;
    let neu = false;
    for (let i = 0; i < n; i++) {
      const id = wahl[i];
      S[i] = start[id] * je; Z[i] = zahl[id];
      if (nummern[i] !== id) { nummern[i] = id; neu = true; }
    }
    if (neu || !netz._indirectTexture.version) netz._indirectTexture.needsUpdate = true;
    netz._multiDrawCount = n;
  }

  // Wie updateMatrixWorld von three.js, rechnet aber nur, wo sich etwas geändert hat, und merkt sich, was zu sehen ist.
  // Was sich noch nie bewegt hat, wird nur jedes achte Mal geprüft, außer beim ersten und beim letzten Bild einer Bewegung.
  // Dabei entsteht die Liste dessen, was für sich gezeichnet wird. Dann muss three.js nicht in jedem Durchgang alle 7000 Knoten ablaufen.
  const ueblich = THREE.Object3D.prototype.updateMatrixWorld;
  let voll = true, runde = 0, folge = 0, sammlung = [];
  function gehe(o, da, zwang, sammle) {
    da = da && o.visible;
    const e = o.imBuendel;
    if (sammle && da && (o.isMesh || o.isLight || o.isSprite || o.isLine || o.isPoints) && !(e && o.material === e.material && o.layers.mask !== IN_HAND)) { sammlung.push(o); sammle = false; }
    if (o.updateMatrixWorld !== ueblich) { o.updateMatrixWorld(zwang); return; }
    if (o.vater !== o.parent) { o.vater = o.parent; zwang = true; }
    const M = o.matrix.elements, W = o.matrixWorld.elements;
    let s = o.gemerkt;
    if (o.matrixAutoUpdate) {
      const p = o.position, q = o.quaternion, g = o.scale;
      if (!s) { s = o.gemerkt = new Float64Array(24).fill(NaN); s[21] = -1; s[22] = folge++ & 7; }
      if (!voll && !zwang && s[21] < 1 && s[22] !== runde) s = null;
      else if (s[0] !== p.x || s[1] !== p.y || s[2] !== p.z || s[3] !== q.x || s[4] !== q.y || s[5] !== q.z || s[6] !== q.w || s[7] !== g.x || s[8] !== g.y || s[9] !== g.z
        || s[10] !== M[12] || s[11] !== M[13] || s[12] !== M[14] || s[13] !== M[0] || s[14] !== M[2] || s[15] !== M[6]) {
        o.updateMatrix();
        s[21]++;
        s[0] = p.x; s[1] = p.y; s[2] = p.z; s[3] = q.x; s[4] = q.y; s[5] = q.z; s[6] = q.w; s[7] = g.x; s[8] = g.y; s[9] = g.z;
        s[10] = M[12]; s[11] = M[13]; s[12] = M[14]; s[13] = M[0]; s[14] = M[2]; s[15] = M[6];
      }
    }
    if (zwang || o.matrixWorldNeedsUpdate || (s && (s[16] !== W[12] || s[17] !== W[13] || s[18] !== W[14] || s[19] !== W[0] || s[20] !== W[2]))) {
      if (o.matrixWorldAutoUpdate) { if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); else o.matrixWorld.copy(o.matrix); }
      if (s) { s[16] = W[12]; s[17] = W[13]; s[18] = W[14]; s[19] = W[0]; s[20] = W[2]; }
      o.matrixWorldNeedsUpdate = false;
      zwang = true;
    }
    if (e) { e.da = da; if (zwang) e.bewegt = true; }
    const c = o.children;
    for (let i = 0; i < c.length; i++) gehe(c[i], da, zwang, sammle);
  }

  const _f = new THREE.Color();
  return {
    gruppe, baue, vonNetz,
    get zahl() { return koerbe.length; },
    // Material und Farbe, mit denen sich ein Teil für sich zeichnen lässt
    aussehen(m) {
      const e = vonNetz.get(m);
      if (!e) return null;
      if (e.korb.eigen) return { material: e.material, farbe: e.farbe };
      const wort = `${fingerabdruck(e.material)}|${e.material.customProgramCacheKey()}`;
      if (!einzeln.has(wort)) { const x = e.material.clone(); x.color.copy(WEISS); if (x.metalness === 0) x.metalnessMap = null; einzeln.set(wort, x); }
      return { material: einzeln.get(wort), farbe: e.farbe };
    },
    // Vor jedem Bild: Lage und Sichtbarkeit der Einzelteile übernehmen. Wer gerade ein anderes Material trägt, wird einzeln gezeichnet.
    // mitten: Das vorige Bild ist eben erst entstanden.
    gleicheAb(mitten = false) {
      voll = !mitten; runde = (runde + 1) & 7; sammlung = [];
      for (const o of [...szene.children]) { const teilen = zerlegt.has(o); if (!teilen) sammlung.push(o); gehe(o, szene.visible, false, teilen); }
      for (const k of koerbe) k.hand = 0;
      for (const e of alle) {
        const { m, korb: k } = e, eigenes = m.material === e.material, hand = m.layers.mask === IN_HAND, zeigen = e.da && eigenes && !hand;
        if (!hand) m.layers.mask = eigenes ? IM_BUENDEL : EINZELN;
        e.hand = hand && e.da && eigenes;
        if (e.hand) k.hand++;
        if (zeigen !== e.zeigen) { e.zeigen = zeigen; k.sicht[e.id] = zeigen; }
        if (!e.bewegt || (!zeigen && !e.hand)) continue;
        e.bewegt = false;
        k.netz.setMatrixAt(e.id, m.matrixWorld);
        _k.copy(e.kugel).applyMatrix4(m.matrixWorld);
        k.kugeln.set([_k.center.x, _k.center.y, _k.center.z, _k.radius], e.id * 4);
      }
      for (const e of rege) {
        uebernimm(e);
        if (!e.betont && !e.farbe.equals(e.material.color)) e.korb.netz.setColorAt(e.id, e.farbe.copy(e.material.color));
      }
    },
    // Was in tu gezeichnet wird, sieht statt des ganzen Baums nur, was wirklich zu zeichnen ist.
    zeichne(tu) {
      const kinder = szene.children;
      szene.children = sammlung;
      try { tu(); } finally { szene.children = kinder; }
    },
    // Zweiter Durchgang: nur, was in der Hand liegt.
    hand(an) {
      for (const k of koerbe) {
        if (!k.hand) continue;
        for (const e of k.liste) k.sicht[e.id] = an ? e.hand : e.zeigen;
        k.netz.layers.mask = an ? IN_HAND : EINZELN;
        k.netz.receiveShadow = !an && k.liste[0].m.receiveShadow;
      }
    },
    // Hebt ein Teil hervor. Ergebnis: false, wenn es nicht im Bündel steckt
    betone(m, an) {
      const e = vonNetz.get(m);
      if (!e) return false;
      e.betont = an;
      _f.copy(e.farbe);
      if (an) _f.setRGB(_f.r * 1.04 + 0.015, _f.g * 1.3 + 0.04, _f.b * 1.32 + 0.05);
      e.korb.netz.setColorAt(e.id, _f);
      return true;
    },
  };
}
