// Die begehbare Wohnung in fünf Stilen. Werte in stile.json, Bilder in texturen/ und himmel/, geladen erst bei der Auswahl.
//
//   const modell = vorbereite(gltf.scene);              // gleich nach dem Laden, vor allem anderen
//   const stile = await neueStile({ renderer, szene, kamera, sonne, fuell, modell, ausblicke, handy, grundlicht, umgefaerbt, neuZeichnen });
//   await stile.setze(3, { nacht: false });             // 1 bis 5. Während des Wechsels bleibt das alte Bild stehen.
//   stile.tageszeit(true);                              // nur Licht und Himmel
//   stile.raum(new THREE.Vector3(x, 1.5, z));           // Mitte des Raums, in dem die Kamera steht, oder null von außen
//   stile.lichtNeu();                                   // wenn eine Lampe an- oder ausgeht: Spiegelungen des Raums neu rechnen
//   stile.groesse(breite, hoehe);                       // in Gerätepixeln
//   stile.zeichne();                                    // statt renderer.render(szene, kamera)
//   stile.lampen                                        // Faktor für die Stärke der Lampen in diesem Stil
//
//   ausblicke    Objekte der Landschaft hinter den Fenstern
//   grundlicht   (nacht) => {}: setzt Licht, Himmel und Umgebung der Grundansicht. Stil 1 behält sie, die anderen überschreiben sie danach.
//   umgefaerbt   () => {}: wird nach jedem Materialwechsel gerufen, zum Beispiel um gebündelte Netze neu zu bauen
//
// Die Materialien werden an Ort und Stelle geändert, Verweise auf sie bleiben gültig. Leuchten (emissive) bleibt unberührt,
// nur die Landschaft wird getönt: Ihre Materialien stehen in stile.ferne.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { neuerBodenspiegel } from './boden.js';
import { kantenPass } from './kanten.js';
import { malereiPass } from './malerei.js';
import { filmPass } from './film.js';

const ORT = new URL('./', import.meta.url).href;
const TONWERT = { AgX: THREE.AgXToneMapping, Neutral: THREE.NeutralToneMapping, ACES: THREE.ACESFilmicToneMapping, Linear: THREE.LinearToneMapping };
const BODEN = /^MAT_(Boden|Balkonfliese|Parkett|Bodenfliese)/;
const FELDER = ['map', 'normalMap', 'roughnessMap', 'roughness', 'metalness', 'clearcoat', 'clearcoatRoughness', 'sheen', 'sheenRoughness', 'envMapIntensity'];

// ---------- Materialien ----------

/** Aus einfachen Materialien solche machen, die auch Klarlack und Flor können. Kostet nichts, solange beides null ist. */
export function vorbereite(modell) {
  const neu = new Map();
  const physisch = (m) => {
    if (!m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) return m;
    if (!neu.has(m)) {
      const n = new THREE.MeshPhysicalMaterial();
      THREE.MeshStandardMaterial.prototype.copy.call(n, m);
      n.defines = { STANDARD: '', PHYSICAL: '' };
      neu.set(m, n);
    }
    return neu.get(m);
  };
  modell.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(physisch) : physisch(o.material); });
  return modell;
}

const lader = new THREE.TextureLoader(), quellen = new Map(), kacheln = new Map(), anfang = new WeakMap();

let klein = false;                                                            // am Handy: nur Farbbilder, höchstens 512 Pixel

/** Bilddatei einmal laden, für jede Kachelgröße eine eigene Textur mit demselben Bild. */
async function hole(datei) {
  const t = await lader.loadAsync(ORT + 'texturen/' + datei);
  if (klein && t.image.width > 512) {
    const c = Object.assign(document.createElement('canvas'), { width: 512, height: Math.round(512 * t.image.height / t.image.width) });
    c.getContext('2d').drawImage(t.image, 0, 0, c.width, c.height);
    t.image = c;
  }
  return t;
}
async function kachel(datei, meter, farbe) {
  const k = `${datei} ${meter}`;
  if (kacheln.has(k)) return kacheln.get(k);
  if (!quellen.has(datei)) quellen.set(datei, hole(datei));
  const t = (await quellen.get(datei)).clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / meter[0], 1 / meter[1]);
  t.colorSpace = farbe ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  kacheln.set(k, t);
  return t;
}

function merke(m) {
  if (!anfang.has(m)) anfang.set(m, { farbe: m.color.clone(), glanz: m.sheenColor?.clone(), normal: m.normalScale?.clone(), ...Object.fromEntries(FELDER.map((f) => [f, m[f]])) });
  return anfang.get(m);
}

function zurueck(m) {
  const a = anfang.get(m);
  if (!a) return;
  for (const f of FELDER) if (a[f] !== undefined) m[f] = a[f];
  m.color.copy(a.farbe);
  if (a.glanz) m.sheenColor.copy(a.glanz);
  if (a.normal) m.normalScale.copy(a.normal);
}

// Was die Grafikkarte neu übersetzen muss: welche Bilder und Schichten es gibt, nicht ihre Werte
const fassung = (m) => !!m.map + 2 * !!m.normalMap + 4 * !!m.roughnessMap + 8 * (m.clearcoat > 0) + 16 * (m.sheen > 0);
const rein = (name) => name.replace(/\.\d+$/, '');
const eintrag = (stil, name) => stil.material[rein(name)] ?? stil.material[rein(name).split('_')[1]];
const glas = (m) => m.transmission > 0 || (m.transparent && !m.map);

/** Bilder eines Stils laden, die das Modell wirklich braucht. */
async function ladeBilder(stil, stoffe) {
  const alle = [];
  for (const m of stoffe) {
    const b = eintrag(stil, m.name)?.bild;
    if (b && !glas(m)) for (const f of klein ? ['farbe'] : ['farbe', 'normal', 'rau']) if (b[f]) alle.push(kachel(b[f], b.meter, f === 'farbe'));
  }
  await Promise.all(alle);
}

async function faerbe(m, stil) {
  const a = merke(m), e = eintrag(stil, m.name);
  zurueck(m);
  if (!e) return;
  if (glas(m)) { m.envMapIntensity = stil.glas ?? 1.4; return; }
  m.roughness = e.rauheit ?? 0.9;
  m.metalness = e.metall ?? 0;
  m.normalMap = m.roughnessMap = null;
  const b = e.bild;
  if (a.map && (e.eigen || m.alphaTest || m.transparent)) {
    // eigenes Motiv oder ausgeschnittene Spitze: Das Bild aus dem Modell bleibt
  } else if (b) {
    m.map = await kachel(b.farbe, b.meter, true);
    m.color.setRGB(...b.ton);                                                 // linear, hebt das Bild auf die gemessene Farbe
    if (b.normal && !klein) { m.normalMap = await kachel(b.normal, b.meter, false); m.normalScale?.setScalar(b.kraft ?? 1); }
    if (b.rau && !klein) { m.roughnessMap = await kachel(b.rau, b.meter, false); m.roughness = b.rau_faktor; }
  } else if (stil.material[rein(m.name)] || stil.nach?.kanten) {
    m.map = null;
    m.color.set(e.farbe);
  }                                                                           // neues Möbel ohne Messwert: Farbe und Bild aus dem Modell
  if (m.isMeshPhysicalMaterial) {
    m.clearcoat = e.klarlack ?? 0;
    m.clearcoatRoughness = Math.max(e.klarlack_rauheit ?? 0.1, 0.03);
    m.sheen = e.flor ?? 0;
    m.sheenRoughness = 0.5;
    if (e.flor) m.sheenColor.set(e.farbe).lerp(new THREE.Color(1, 1, 1), 0.3);
  }
}

/** Landschaft hinter den Fenstern: getönt, nachts dunkel, auf Wunsch blass wie ein Aquarell. */
function neueFerne(ausblicke) {
  const stoffe = new Map(), t = new THREE.Color();
  for (const o of ausblicke) o.traverse((n) => { if (n.isMesh) for (const m of [n.material].flat()) if (!stoffe.has(m)) stoffe.set(m, { farbe: m.color.clone(), licht: m.emissive.clone(), kraft: m.emissiveIntensity, selbst: !!m.emissiveMap }); });
  return {
    stoffe: new Set(stoffe.keys()),
    stelle({ ton = '#ffffff', hell = 1, blass = 0 } = {}, eigenes) {
      for (const [m, a] of stoffe) {
        m.color.copy(a.farbe); m.emissive.copy(a.licht); m.emissiveIntensity = a.kraft;
        if (eigenes) continue;                                                // unverändert wie im Modell
        t.set(ton);
        // Gemalte Teile leuchten selbst und bekommen kein Licht von der Sonne dazu, sonst bleichen sie aus.
        if (a.selbst) { m.emissive.multiply(t); m.emissiveIntensity = a.kraft * hell * (1 - blass); m.color.copy(t).multiplyScalar(blass * 0.8); }
        else { m.color.multiply(t).multiplyScalar(1 - blass); m.emissive.copy(t); m.emissiveIntensity = blass * hell * 0.8; }
      }
    },
  };
}

// ---------- Himmel, Sonne, Spiegelungen ----------

const himmel = new Map();
async function ladeHimmel(renderer, h) {
  const k = h.datei ?? h.farbe;
  if (!himmel.has(k)) {
    const p = new THREE.PMREMGenerator(renderer);
    let t = null, u;
    if (h.datei) {
      t = await lader.loadAsync(ORT + h.datei);
      t.mapping = THREE.EquirectangularReflectionMapping;
      t.colorSpace = THREE.SRGBColorSpace;
      u = p.fromEquirectangular(t).texture;
    } else {
      // Gleichmäßiger Himmel, der aus jeder Richtung etwas anders hell ist. So bekommt jede Wand ihren eigenen Ton.
      const s = new THREE.Scene(), seiten = [1, 0.74, 1, 0.7, 0.9, 0.82].map((x) => new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: new THREE.Color(h.farbe).multiplyScalar(x) }));
      s.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), seiten));
      u = p.fromScene(s, 0.02).texture;
      s.children[0].geometry.dispose(); seiten.forEach((x) => x.dispose());
    }
    p.dispose();
    himmel.set(k, { hintergrund: t ?? new THREE.Color(h.farbe), umgebung: u });
  }
  return himmel.get(k);
}

/** Richtung zur Sonne. Azimut im Grundriss: 0 von vorne, 90 von rechts, 180 vom Balkon. */
export function sonnenrichtung(s) {
  const a = (s.azimut - 90) * Math.PI / 180, h = s.hoehe * Math.PI / 180;
  return new THREE.Vector3(Math.cos(h) * Math.cos(a), Math.sin(h), -Math.cos(h) * Math.sin(a));
}

// ---------- Nachbearbeitung ----------

/** Zeichnet die Szene in ein eigenes Bild mit Tiefe. Die beiden Wechselbilder des EffectComposer würden die Tiefe überschreiben. */
class SzenenPass extends Pass {
  constructor(szene, kamera, b, h, handy) {
    super();
    Object.assign(this, { szene, kamera });
    this.ziel = new THREE.WebGLRenderTarget(b, h, { type: THREE.HalfFloatType, samples: handy ? 0 : 4, depthTexture: new THREE.DepthTexture(b, h) });
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: this.ziel.texture }, opacity: { value: 1 } }, vertexShader: CopyShader.vertexShader, fragmentShader: CopyShader.fragmentShader, depthTest: false, depthWrite: false }));
  }
  setSize(b, h) { this.ziel.setSize(b, h); }
  render(renderer, schreiben) {
    renderer.setRenderTarget(this.ziel);
    renderer.clear();
    renderer.render(this.szene, this.kamera);
    renderer.setRenderTarget(schreiben);
    this.quad.render(renderer);
  }
  dispose() { this.ziel.dispose(); this.quad.material.dispose(); this.quad.dispose(); }
}

function neueEffekte(renderer, szene, kamera, n, handy) {
  const g = renderer.getDrawingBufferSize(new THREE.Vector2());
  const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(g.x, g.y, { type: THREE.HalfFloatType, depthBuffer: false }));
  c.setPixelRatio(1);
  const bild = new SzenenPass(szene, kamera, g.x, g.y, handy), tiefe = bild.ziel.depthTexture, mitTiefe = [];
  c.addPass(bild);
  if (n.ao && !handy) {
    const p = new GTAOPass(szene, kamera, g.x, g.y);
    p.setGBuffer(tiefe);
    p.updateGtaoMaterial({ radius: 0.4, distanceExponent: 1.5, thickness: 1, scale: 1.15, samples: 16, distanceFallOff: 1 });
    p.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    p.blendIntensity = n.ao;
    c.addPass(p);
  }
  if (n.bloom && !handy) c.addPass(new UnrealBloomPass(g.clone().multiplyScalar(0.5), n.bloom, 0.6, 0.92));
  c.addPass(new OutputPass());
  if (n.malerei) mitTiefe.push(malereiPass(handy ? { ...n.malerei, proben: 24 } : n.malerei));
  if (n.kanten) mitTiefe.push(kantenPass(n.kanten));
  for (const p of mitTiefe) { p.uniforms.tDepth.value = tiefe; c.addPass(p); }
  const film = n.film || n.vignette || n.korn ? filmPass({ ...n.film, vignette: n.vignette, korn: n.korn }) : null;
  if (film) c.addPass(film);
  return {
    composer: c, ziel: bild.ziel,
    groesse(b, h) { c.setSize(b, h); for (const p of mitTiefe) p.stelle(kamera, b, h); film?.stelle(b, h); },
    zeichne() {
      for (const p of mitTiefe) if (p.blick !== kamera.projectionMatrix.elements[5]) { p.blick = kamera.projectionMatrix.elements[5]; p.stelle(kamera, c._width, c._height); }
      c.render();
    },
    weg() { c.passes.forEach((p) => p.dispose?.()); c.dispose(); },
  };
}

// ---------- alles zusammen ----------

export async function neueStile({ renderer, szene, kamera, sonne, fuell, modell, ausblicke = [], handy = false, grundlicht = () => {}, umgefaerbt = () => {}, neuZeichnen = () => {} }) {
  klein = handy;
  const daten = await (await fetch(ORT + 'stile.json')).json();
  const boden = neuerBodenspiegel(renderer, szene, { teiler: handy ? 4 : 2 });
  const spiegel = new Map();                                                  // Umgebung je Raum
  const ferne = neueFerne(ausblicke);
  let nr = 0, stil = null, nacht = false, ort = null, effekte = null, b = 0, h = 0, luft = null, lauf = 0, wechselt = false;
  // Türen, Wände und Geräte hängt die Ansicht in eigene Gruppen um, deshalb die ganze Szene absuchen
  const stoffe = () => { const s = new Set(); szene.traverse((o) => { if (o.isMesh && !o.isBatchedMesh) for (const m of [o.material].flat()) if (m.isMeshStandardMaterial && !ferne.stoffe.has(m)) s.add(m); }); return s; };
  for (const m of stoffe()) if (BODEN.test(m.name)) boden.erweitere(m);

  function umgebung() {
    if (!stil || nr === 1) return;
    const l = stil[nacht ? 'nacht' : 'tag'];
    if (!ort || !l.raum) { szene.environment = luft.umgebung; szene.environmentIntensity = l.himmel.licht; return; }
    const k = ort.toArray().map((x) => x.toFixed(1)).join();
    if (!spiegel.has(k)) {
      const kraft = boden.werte.x, tw = renderer.toneMapping;
      boden.werte.x = 0;
      renderer.toneMapping = THREE.NoToneMapping;
      szene.environment = luft.umgebung;
      szene.environmentIntensity = Math.min(l.himmel.licht, 0.3);
      const p = new THREE.PMREMGenerator(renderer);
      spiegel.set(k, p.fromScene(szene, 0, 0.1, 60, { size: handy ? 64 : 256, position: ort }));
      p.dispose();
      renderer.toneMapping = tw;
      boden.werte.x = kraft;
    }
    szene.environment = spiegel.get(k).texture;
    szene.environmentIntensity = l.raum;
  }

  function licht() {
    const l = stil[nacht ? 'nacht' : 'tag'];
    ferne.stelle(l.fern, !l.fern);
    renderer.toneMappingExposure = l.belichtung;
    renderer.shadowMap.needsUpdate = true;
    if (nr === 1) return;                                                     // Licht und Himmel der Grundansicht bleiben stehen
    sonne.color.set(l.sonne.farbe);
    sonne.intensity = l.sonne.staerke;
    sonne.position.copy(sonne.target.position).addScaledVector(sonnenrichtung(l.sonne), 16);
    fuell.color.set(l.fuell.oben);
    fuell.groundColor.set(l.fuell.unten);
    fuell.intensity = l.fuell.staerke * (ort ? 1 : l.aussen ?? 1);
    szene.background = luft.hintergrund;
  }

  /** Alle Fassungen der Materialien übersetzen, ohne das Bild anzuhalten. */
  async function uebersetze() {
    const vorher = renderer.getRenderTarget();
    renderer.setRenderTarget(effekte ? effekte.ziel : null);
    const fertig = renderer.compileAsync(szene, kamera);
    renderer.setRenderTarget(vorher);
    await fertig;
  }

  const oeffentlich = {
    daten, boden, ferne: ferne.stoffe,
    get wechselt() { return wechselt; },
    get effekte() { return effekte; },
    get nr() { return nr; },
    get lampen() { return stil?.[nacht ? 'nacht' : 'tag'].lampen ?? 1; },
    /** Ergebnis false: Inzwischen wurde ein anderer Stil gewählt, dieser Aufruf hat nichts mehr geändert. */
    async setze(neu, { nacht: n = nacht } = {}) {
      const s = daten[neu], ich = ++lauf, alle = stoffe();
      const [, t] = await Promise.all([ladeBilder(s, alle), ladeHimmel(renderer, s[n ? 'nacht' : 'tag'].himmel)]);
      if (ich !== lauf) return false;
      wechselt = true;
      try {
        for (const m of alle) {
          const vorher = fassung(m);
          if (neu === 1) zurueck(m); else await faerbe(m, s);
          if (vorher !== fassung(m)) m.needsUpdate = true;
        }
        nr = neu; stil = s; nacht = n; luft = t;
        renderer.toneMapping = TONWERT[s.tonwert] ?? THREE.NeutralToneMapping;
        const w = { staerke: 0, unschaerfe: 2, welle: 0.05, grund: 0.04, ...s.boden };
        boden.werte.set(handy && !w.handy ? 0 : w.staerke, w.unschaerfe, w.welle, w.grund);
        effekte?.weg();
        effekte = Object.keys(s.nach ?? {}).length && !(handy && !s.nach.malerei && !s.nach.kanten) ? neueEffekte(renderer, szene, kamera, s.nach, handy) : null;
        if (b) effekte?.groesse(b, h);
        for (const a of ausblicke) a.userData.weg = !!s.eigenerAusblick;
        oeffentlich.lichtNeu();
        grundlicht(nacht);
        licht();
        umgefaerbt();
        umgebung();
        await uebersetze();
      } finally { if (ich === lauf) wechselt = false; }
      neuZeichnen();
      return ich === lauf;
    },
    async tageszeit(n) {
      if (!stil) return;
      const t = await ladeHimmel(renderer, stil[n ? 'nacht' : 'tag'].himmel);
      nacht = n; luft = t;
      oeffentlich.lichtNeu();
      licht(); umgebung(); neuZeichnen();
    },
    raum(p) {
      if (p === ort || (p && ort && p.equals(ort))) return;
      ort = p ? p.clone() : null;
      if (stil) { licht(); umgebung(); }
    },
    lichtNeu() { for (const x of spiegel.values()) x.dispose(); spiegel.clear(); },
    licht() { if (stil) { licht(); umgebung(); } },                           // nachdem die Ansicht ihr eigenes Licht gesetzt hat
    umgebung,
    groesse(x, y) { b = x; h = y; boden.groesse(x, y); effekte?.groesse(x, y); },
    zeichne() {
      if (wechselt) return;                                                   // das letzte Bild bleibt stehen
      kamera.updateMatrixWorld();
      if (nr !== 1 && (szene.environment === null || (ort && !spiegel.size))) umgebung();
      boden.zeichne(kamera);
      if (effekte) effekte.zeichne(); else renderer.render(szene, kamera);
    },
  };
  return oeffentlich;
}
