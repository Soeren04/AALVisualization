// Die begehbare Wohnung in fünf Stilen. Werte in stile.json, Bilder in texturen/ und himmel/, geladen erst bei der Auswahl.
//
//   const modell = vorbereite(gltf.scene);              // gleich nach dem Laden, vor allem anderen
//   const stile = await neueStile({ renderer, szene, kamera, sonne, fuell, ausblicke, raeume, handy, grundlicht, umgefaerbt, gezeichnet, neuZeichnen });
//   await stile.setze(3, { nacht: false });             // 1 bis 5. Während des Wechsels bleibt das alte Bild stehen. Wirft, wenn Bilder fehlen.
//   stile.tageszeit(true);                              // nur Licht und Himmel
//   stile.raum(new THREE.Vector3(x, 1.5, z));           // Mitte des Raums, in dem die Kamera steht, oder null von außen
//   stile.lichtNeu();                                   // wenn eine Lampe an- oder ausgeht: Spiegelungen des Raums kurz danach neu rechnen
//   stile.licht();                                      // wenn die Ansicht selbst Sonne oder Himmel gesetzt hat: die Werte des Stils wieder darüber
//   stile.stufe('mittel');                              // hoch, mittel, niedrig
//   stile.groesse(breite, hoehe);                       // in Gerätepixeln
//   stile.zeichne();                                    // statt renderer.render(szene, kamera)
//   stile.lampen                                        // Faktor für die Stärke der Lampen in diesem Stil
//
//   ausblicke    Objekte der Landschaft hinter den Fenstern. Ein Stil mit eigenem Himmel blendet sie aus: userData.weg
//   raeume       Mitten der Räume, wie sie auch an raum() gehen. Ihre Spiegelungen entstehen dann schon vorab im Leerlauf.
//   grundlicht   (nacht) => {}: setzt Licht, Himmel und Umgebung der Grundansicht. Stil 1 behält sie, die anderen überschreiben sie danach.
//   umgefaerbt   () => {}: wird nach jedem Materialwechsel gerufen, zum Beispiel um gebündelte Netze neu zu bauen
//   gezeichnet   Objekt, dessen traverse nur liefert, was wirklich gezeichnet wird. Vorgabe: die ganze Szene
//
// Wer selbst renderer.compile() ruft: stile.fuerZiel(() => renderer.compile(...)), sonst entstehen Fassungen für das falsche Ziel.
//
// Die Materialien werden an Ort und Stelle geändert, Verweise auf sie bleiben gültig. Leuchten (emissive) bleibt unberührt,
// nur die Landschaft wird getönt: Ihre Materialien stehen in stile.ferne.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { neuerBodenspiegel } from './boden.js?v=82da3f7590';
import { eckenPass } from './ecken.js?v=82da3f7590';
import { kantenPass } from './kanten.js?v=82da3f7590';
import { malereiPass } from './malerei.js?v=82da3f7590';
import { filmPass } from './film.js?v=82da3f7590';

const ORT = new URL('./', import.meta.url).href;
const TONWERT = { AgX: THREE.AgXToneMapping, Neutral: THREE.NeutralToneMapping, ACES: THREE.ACESFilmicToneMapping, Linear: THREE.LinearToneMapping };
const BODEN = /^MAT_(Boden|Balkonfliese|Parkett|Bodenfliese)/;
const FELDER = ['map', 'normalMap', 'roughnessMap', 'roughness', 'metalness', 'clearcoat', 'clearcoatRoughness', 'sheen', 'sheenRoughness', 'envMapIntensity'];

// ---------- Materialien ----------

const FLAECHE = /^MAT_(Wand|Decke|Fassade)/, AUFDRUCK = /^MAT_Licht_|Hausapotheke|Schilder|Zeichen|Zifferblatt|Telefon_|Dosierer|Waschblende|TV_Druck|Linealteilung/;

/** Wände, Decken und Fassade haben im Modell keine Bildkoordinaten. Hier bekommen sie welche in Metern: senkrecht bleibt senkrecht. */
function legeAuf(o) {
  const g = o.geometry, { position: p, normal: n } = g.attributes;
  if (g.attributes.uv || !n) return;
  const uv = new Float32Array(p.count * 2), v = new THREE.Vector3(), r = new THREE.Vector3(), dreh = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
    r.fromBufferAttribute(n, i).applyMatrix3(dreh);
    const x = Math.abs(r.x), y = Math.abs(r.y), z = Math.abs(r.z);
    uv[2 * i] = x > y && x > z ? -v.z * Math.sign(r.x) : v.x * (z > y ? Math.sign(r.z) : 1);
    uv[2 * i + 1] = y >= x && y >= z ? -v.z : v.y;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Glas: Die Spiegelung bleibt in voller Stärke stehen, der helle Schleier der Fläche fast nicht. Kopien bekommen das mit.
    Die Bilder werden in linearem Licht gemischt, dort wäre schon ein Schleier von 16 % so hell wie sonst einer von 40 %. */
function glasig(m) {
  if (m.userData.glas || !m.transparent || m.opacity > 0.5) return m;
  m.userData.glas = true;
  const f = m.color, bunt = !!m.map || Math.max(f.r, f.g, f.b) - Math.min(f.r, f.g, f.b) > 0.25, schleier = bunt ? '0.6' : '0.02';
  const eigen = (name, value) => Object.defineProperty(m, name, { value, writable: true, configurable: true, enumerable: false });
  eigen('onBeforeCompile', (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `${bunt ? '' : 'diffuseColor.a *= 0.5;\n'}outgoingLight = totalDiffuse * ${schleier} + totalSpecular / max(diffuseColor.a, 0.03) + totalEmissiveRadiance;\n#include <opaque_fragment>`);
  });
  eigen('customProgramCacheKey', () => 'glas' + schleier);
  eigen('clone', () => { const n = new m.constructor().copy(m); n.userData = { ...m.userData, glas: false }; return glasig(n); });
  return m;
}

/** Aus einfachen Materialien solche machen, die auch Klarlack und Flor können. Kostet nichts, solange beides null ist. */
export function vorbereite(modell) {
  modell.updateWorldMatrix(true, true);
  modell.traverse((o) => { if (o.isMesh && FLAECHE.test(o.material.name)) legeAuf(o); });
  const neu = new Map();
  const physisch = (m) => {
    if (!m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) return m;
    if (!neu.has(m)) {
      const n = new THREE.MeshPhysicalMaterial();
      THREE.MeshStandardMaterial.prototype.copy.call(n, m);
      n.defines = { STANDARD: '', PHYSICAL: '' };
      neu.set(m, /^MAT_Glas/.test(n.name) ? glasig(n) : n);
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
const platz = (datei, meter) => `${datei} ${meter}`;
async function kachel(datei, meter, farbe) {
  const k = platz(datei, meter);
  if (kacheln.has(k)) return kacheln.get(k);
  if (!quellen.has(datei)) quellen.set(datei, hole(datei).catch((fehler) => { quellen.delete(datei); throw fehler; }));
  const t = (await quellen.get(datei)).clone();
  if (kacheln.has(k)) return kacheln.get(k);                                  // zwei Materialien wollten sie zugleich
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

function faerbe(m, stil) {
  const a = merke(m), e = eintrag(stil, m.name);
  zurueck(m);
  if (!e) return;
  if (glas(m)) { m.envMapIntensity = stil.glas ?? 1.4; return; }
  m.roughness = e.rauheit ?? 0.9;
  m.metalness = e.metall ?? 0;
  m.normalMap = m.roughnessMap = null;
  const b = e.bild, gemessen = !!stil.material[rein(m.name)], bleibt = e.eigen || m.alphaTest || m.transparent || AUFDRUCK.test(m.name);
  if (a.map && (bleibt || (!stil.nach?.kanten && !(gemessen && b?.farbe)))) {
    // Das Bild aus dem Modell bleibt, außer der Stil bringt ein eigenes mit. Der Architektenstil lässt nur Aufdrucke und Spitzen stehen.
  } else if (b) {
    m.map = b.farbe ? kacheln.get(platz(b.farbe, b.meter)) : null;
    if (b.farbe) m.color.setRGB(...b.ton);                                    // linear, hebt das Bild auf die gemessene Farbe
    else m.color.set(e.farbe);
    if (b.normal && !klein) { m.normalMap = kacheln.get(platz(b.normal, b.meter)); m.normalScale?.setScalar(b.kraft ?? 1); }
    if (b.rau && !klein) { m.roughnessMap = kacheln.get(platz(b.rau, b.meter)); m.roughness = b.rau_faktor; }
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

const himmel = new Map(), schluessel = (h) => h.datei ?? h.farbe;
// Alle Umgebungen gleich groß: Die Größe steckt im Programm der Grafikkarte, sonst müsste es bei jedem Raumwechsel neu übersetzt werden.
const kante = () => (klein ? 64 : 256);
async function ladeHimmel(renderer, h) {
  const k = schluessel(h);
  if (!himmel.has(k)) {
    const s = new THREE.Scene(), seiten = [];
    let t = null;
    if (h.datei) {
      t = await lader.loadAsync(ORT + h.datei);
      t.mapping = THREE.EquirectangularReflectionMapping;
      t.colorSpace = THREE.SRGBColorSpace;
      s.background = t;
    } else {
      // Gleichmäßiger Himmel, der aus jeder Richtung etwas anders hell ist. So bekommt jede Wand ihren eigenen Ton.
      seiten.push(...[1, 0.74, 1, 0.7, 0.9, 0.82].map((x) => new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: new THREE.Color(h.farbe).multiplyScalar(x) })));
      s.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), seiten));
    }
    const p = new THREE.PMREMGenerator(renderer), tw = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    const u = p.fromScene(s, h.datei ? 0 : 0.02, 0.1, 100, { size: kante() }).texture;
    renderer.toneMapping = tw;
    s.children[0]?.geometry.dispose(); seiten.forEach((x) => x.dispose());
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
  constructor(szene, kamera, b, h, glaettung) {
    super();
    Object.assign(this, { szene, kamera });
    this.ziel = new THREE.WebGLRenderTarget(b, h, { type: THREE.HalfFloatType, samples: glaettung, depthTexture: new THREE.DepthTexture(b, h) });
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

// glaettung: Abtastungen je Bildpunkt, ecken: Aufwand für den Eckenschatten, proben: für den Malfilter, boden: Teiler für das Spiegelbild
const STUFE = {
  hoch: { glaettung: 4, ecken: { teiler: 2, richtungen: 3, schritte: 4 }, proben: 42, schein: true, boden: 2 },
  mittel: { glaettung: 4, ecken: { teiler: 2, richtungen: 2, schritte: 4 }, proben: 30, schein: true, boden: 3 },
  niedrig: { glaettung: 0, ecken: { teiler: 3, richtungen: 2, schritte: 3 }, proben: 24, schein: false, boden: 4 },
};

function neueEffekte(renderer, szene, kamera, n, q) {
  const g = renderer.getDrawingBufferSize(new THREE.Vector2());
  const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(g.x, g.y, { type: THREE.HalfFloatType, depthBuffer: false }));
  c.setPixelRatio(1);
  const bild = new SzenenPass(szene, kamera, g.x, g.y, q.glaettung), tiefe = bild.ziel.depthTexture, mitTiefe = [];
  c.addPass(bild);
  const ecken = n.ecken ? eckenPass(n.ecken, q.ecken) : null;
  if (ecken) { ecken.tiefe = tiefe; c.addPass(ecken); }
  if (n.bloom && q.schein) c.addPass(new UnrealBloomPass(g.clone().multiplyScalar(0.5), n.bloom, 0.55, 1.6));
  c.addPass(new OutputPass());
  if (n.malerei) mitTiefe.push(malereiPass({ ...n.malerei, proben: q.proben }));
  if (n.kanten) mitTiefe.push(kantenPass(n.kanten));
  for (const p of mitTiefe) { p.uniforms.tDepth.value = tiefe; c.addPass(p); }
  const film = n.film || n.vignette || n.korn ? filmPass({ ...n.film, vignette: n.vignette, korn: n.korn }) : null;
  if (film) c.addPass(film);
  return {
    composer: c, ziel: bild.ziel,
    groesse(b, h) { c.setSize(b, h); for (const p of mitTiefe) p.stelle(kamera, b, h); film?.stelle(b, h); },
    zeichne() {
      ecken?.stelle(kamera);
      for (const p of mitTiefe) if (p.blick !== kamera.projectionMatrix.elements[5]) { p.blick = kamera.projectionMatrix.elements[5]; p.stelle(kamera, c._width, c._height); }
      c.render();
    },
    weg() { c.passes.forEach((p) => p.dispose?.()); c.dispose(); },
  };
}

// ---------- alles zusammen ----------

export async function neueStile({ renderer, szene, kamera, sonne, fuell, ausblicke = [], raeume = [], handy = false, grundlicht = () => {}, umgefaerbt = () => {}, gezeichnet = szene, neuZeichnen = () => {} }) {
  klein = handy;
  const daten = await (await fetch(ORT + 'stile.json?v=114bede304')).json();
  let q = STUFE[handy ? 'niedrig' : 'hoch'];
  const boden = neuerBodenspiegel(renderer, szene, { teiler: q.boden });
  const spiegel = new Map();                                                  // Umgebung je Raum
  const ferne = neueFerne(ausblicke);
  let nr = 0, stil = null, nacht = false, ort = null, effekte = null, b = 0, h = 0, luft = null, lauf = 0, offen = 0, faellig = 0, vorrat = 0;
  // Türen, Wände und Geräte hängt die Ansicht in eigene Gruppen um, deshalb die ganze Szene absuchen
  const stoffe = () => { const s = new Set(); szene.traverse((o) => { if (o.isMesh && !o.isBatchedMesh) for (const m of [o.material].flat()) if (m.isMeshStandardMaterial && !ferne.stoffe.has(m)) s.add(m); }); return s; };
  for (const m of stoffe()) if (BODEN.test(m.name)) boden.erweitere(m);

  /** Rundumbild aus der Mitte eines Raums, das dort als Umgebungslicht und Spiegelung dient. */
  function raumbild(p) {
    const k = p.toArray().map((x) => x.toFixed(1)).join();
    if (!spiegel.has(k)) {
      const kraft = boden.werte.x, vorher = [renderer.toneMapping, szene.environment, szene.environmentIntensity];
      boden.werte.x = 0;
      renderer.toneMapping = THREE.NoToneMapping;
      szene.environment = luft.umgebung;
      szene.environmentIntensity = Math.min(stil[nacht ? 'nacht' : 'tag'].himmel.licht, 0.3);
      const g = new THREE.PMREMGenerator(renderer);
      spiegel.set(k, g.fromScene(szene, 0, 0.1, 160, { size: kante(), position: p }));
      g.dispose();
      [renderer.toneMapping, szene.environment, szene.environmentIntensity] = vorher;
      boden.werte.x = kraft;
    }
    return spiegel.get(k).texture;
  }

  function umgebung() {
    if (!stil || nr === 1) return;
    const l = stil[nacht ? 'nacht' : 'tag'], drin = ort && l.raum;
    szene.environment = drin ? raumbild(ort) : luft.umgebung;
    szene.environmentIntensity = drin ? l.raum : l.himmel.licht;
  }

  // Die übrigen Räume nach und nach, damit es beim Betreten nicht stockt
  function fuelleVorrat() {
    clearTimeout(vorrat);
    if (nr === 1 || !stil[nacht ? 'nacht' : 'tag'].raum) return;
    const reihe = [...raeume];
    const weiter = () => {
      if (!offen && !document.hidden && reihe.length) raumbild(reihe.shift());
      if (reihe.length) vorrat = setTimeout(weiter, 250);
    };
    vorrat = setTimeout(weiter, 900);
  }

  function licht() {
    const l = stil[nacht ? 'nacht' : 'tag'];
    ferne.stelle(l.fern, !l.fern);
    renderer.toneMappingExposure = l.belichtung;
    renderer.shadowMap.needsUpdate = true;
    if (nr === 1) {                                                           // Licht und Himmel der Grundansicht bleiben stehen, nur mit etwas mehr Tiefe
      grundlicht(nacht);
      fuell.intensity *= ort ? l.fuell.drinnen : 1;
      return;
    }
    sonne.color.set(l.sonne.farbe);
    sonne.intensity = l.sonne.staerke;
    sonne.position.copy(sonne.target.position).addScaledVector(sonnenrichtung(l.sonne), 16);
    fuell.color.set(l.fuell.oben);
    fuell.groundColor.set(l.fuell.unten);
    fuell.intensity = l.fuell.staerke * (ort ? 1 : l.aussen ?? 1);
    szene.background = luft.hintergrund;
  }

  function fuerZiel(tu) {
    const vorher = renderer.getRenderTarget();
    renderer.setRenderTarget(effekte ? effekte.ziel : null);
    try { return tu(); } finally { renderer.setRenderTarget(vorher); }
  }

  /** Alle Fassungen der Materialien übersetzen, ohne das Bild anzuhalten. */
  async function uebersetze() {
    fuerZiel(() => renderer.compile(gezeichnet, kamera, szene));
    while (renderer.info.programs.some((p) => !p.isReady())) await new Promise((weiter) => { setTimeout(weiter, 20); });
  }

  function baueEffekte() {
    effekte?.weg();
    const n = stil.nach ?? {}, braucht = Object.keys(n).length;
    effekte = braucht ? neueEffekte(renderer, szene, kamera, n, q) : null;
    if (b) effekte?.groesse(b, h);
    const w = { staerke: 0, unschaerfe: 2, welle: 0.05, grund: 0.04, ...stil.boden };
    boden.werte.set(q === STUFE.niedrig && !w.immer ? 0 : w.staerke, w.unschaerfe, w.welle, w.grund);
    boden.teiler = q.boden;
    if (b) boden.groesse(b, h);
  }

  function vergiss() { for (const x of spiegel.values()) x.dispose(); spiegel.clear(); faellig = 0; }
  const nimmLuft = () => { luft = himmel.get(schluessel(stil[nacht ? 'nacht' : 'tag'].himmel)); };

  return {
    daten, boden, ferne: ferne.stoffe,
    get wechselt() { return offen > 0; },
    get effekte() { return effekte; },
    get nr() { return nr; },
    get lampen() { return stil?.[nacht ? 'nacht' : 'tag'].lampen ?? 1; },
    /** Ergebnis false: Inzwischen wurde ein anderer Stil gewählt, dieser Aufruf hat nichts mehr geändert. */
    async setze(neu, { nacht: n } = {}) {
      const s = daten[neu], ich = ++lauf;
      await Promise.all([ladeBilder(s, stoffe()), ladeHimmel(renderer, s.tag.himmel), ladeHimmel(renderer, s.nacht.himmel)]);
      if (ich !== lauf) return false;
      offen++;
      try {
        for (const m of stoffe()) {
          const vorher = fassung(m);
          if (neu === 1) zurueck(m); else faerbe(m, s);
          if (vorher !== fassung(m)) m.needsUpdate = true;
        }
        nr = neu; stil = s; nacht = n ?? nacht;
        nimmLuft();
        renderer.toneMapping = TONWERT[s.tonwert] ?? THREE.NeutralToneMapping;
        baueEffekte();
        for (const a of ausblicke) { a.userData.weg = !!s.eigenerAusblick; a.visible = !!ort && !a.userData.weg; }   // schon jetzt, sonst leuchtet sie in die Spiegelungen des Raums
        vergiss();
        grundlicht(nacht);
        licht();
        if (nr !== 1) szene.environment = luft.umgebung;
        umgefaerbt();
        await uebersetze();
      } finally { offen--; }
      if (ich !== lauf) return false;
      licht(); umgebung(); fuelleVorrat(); neuZeichnen();
      return true;
    },
    tageszeit(n) {
      nacht = n;
      if (!stil) return;
      nimmLuft(); vergiss();
      licht(); umgebung(); fuelleVorrat(); neuZeichnen();
    },
    raum(p) {
      if (p === ort || (p && ort && p.equals(ort))) return;
      ort = p ? p.clone() : null;
      if (stil && !offen) { licht(); umgebung(); }
    },
    lichtNeu() { if (!stil || nr === 1) return; faellig = performance.now() + 350; setTimeout(neuZeichnen, 380); },
    stufe(name) {
      if (q === STUFE[name]) return;
      q = STUFE[name];
      if (stil) { baueEffekte(); if (!offen) neuZeichnen(); }
    },
    fuerZiel, uebersetze,
    licht() { if (stil && !offen) { licht(); umgebung(); } },                           // nachdem die Ansicht ihr eigenes Licht gesetzt hat
    umgebung,
    groesse(x, y) { b = x; h = y; boden.groesse(x, y); effekte?.groesse(x, y); },
    zeichne() {
      if (offen) return;                                                      // das letzte Bild bleibt stehen
      kamera.updateMatrixWorld();
      if (faellig && performance.now() > faellig) { vergiss(); umgebung(); fuelleVorrat(); }
      boden.zeichne(kamera);
      if (effekte) effekte.zeichne(); else renderer.render(szene, kamera);
    },
  };
}
