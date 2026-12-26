// Der Bildstil „Matt und freundlich“: Eckenschatten, kräftigere Farben und ein leicht spiegelnder Fußboden. Werte in stile.json.
//
//   const modell = vorbereite(gltf.scene);              // gleich nach dem Laden, vor allem anderen
//   const stil = await neuerStil({ renderer, szene, kamera, fuell, ausblicke, grundlicht, gezeichnet, neuZeichnen });
//   await stil.starte({ nacht: false });                // bis dahin bleibt das Bild leer
//   stil.tageszeit(true);                               // nur Licht und Himmel
//   stil.innen(true);                                   // steht die Kamera in einem Raum?
//   stil.licht();                                       // wenn die Ansicht selbst Sonne oder Himmel gesetzt hat: die Werte des Stils wieder darüber
//   stil.stufe('mittel');                               // hoch, mittel, niedrig
//   stil.groesse(breite, hoehe);                        // in Gerätepixeln
//   stil.zeichne();                                     // statt renderer.render(szene, kamera)
//
//   ausblicke    Objekte der Landschaft hinter den Fenstern, sie werden nachts getönt
//   grundlicht   (nacht) => {}: setzt Licht, Himmel und Umgebung der Ansicht
//   gezeichnet   Objekt, dessen traverse nur liefert, was wirklich gezeichnet wird. Vorgabe: die ganze Szene
//
// Wer selbst renderer.compile() ruft: stil.fuerZiel(() => renderer.compile(...)), sonst entstehen Fassungen für das falsche Ziel.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { neuerBodenspiegel } from './boden.js?v=01ffa0b280';
import { eckenPass } from './ecken.js?v=01ffa0b280';
import { filmPass } from './film.js?v=01ffa0b280';

const ORT = new URL('./', import.meta.url).href;
const BODEN = /^MAT_(Boden|Balkonfliese|Parkett|Bodenfliese)/;

// ---------- Materialien ----------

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

/** Alle Materialien auf dieselbe Art bringen und das Glas herrichten. */
export function vorbereite(modell) {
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

/** Landschaft hinter den Fenstern: nachts getönt und dunkel. */
function neueFerne(ausblicke) {
  const stoffe = new Map(), t = new THREE.Color();
  for (const o of ausblicke) o.traverse((n) => { if (n.isMesh) for (const m of [n.material].flat()) if (!stoffe.has(m)) stoffe.set(m, { farbe: m.color.clone(), licht: m.emissive.clone(), kraft: m.emissiveIntensity, selbst: !!m.emissiveMap }); });
  return {
    stoffe: new Set(stoffe.keys()),
    stelle(nachts) {
      for (const [m, a] of stoffe) {
        m.color.copy(a.farbe); m.emissive.copy(a.licht); m.emissiveIntensity = a.kraft;
        if (!nachts) continue;                                                // unverändert wie im Modell
        t.set(nachts.ton);
        // Gemalte Teile leuchten selbst und bekommen kein Licht von der Sonne dazu, sonst bleichen sie aus.
        if (a.selbst) { m.emissive.multiply(t); m.emissiveIntensity = a.kraft * nachts.hell; m.color.setScalar(0); }
        else { m.color.multiply(t); m.emissive.copy(t); m.emissiveIntensity = 0; }
      }
    },
  };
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

// glaettung: Abtastungen je Bildpunkt, ecken: Aufwand für den Eckenschatten, boden: Teiler für das Spiegelbild
const STUFE = {
  hoch: { glaettung: 4, ecken: { teiler: 2, richtungen: 3, schritte: 4 }, boden: 2 },
  mittel: { glaettung: 4, ecken: { teiler: 2, richtungen: 2, schritte: 4 }, boden: 3 },
  niedrig: { glaettung: 0, ecken: { teiler: 3, richtungen: 2, schritte: 3 }, boden: 4 },
};

function neueEffekte(renderer, szene, kamera, n, q) {
  const g = renderer.getDrawingBufferSize(new THREE.Vector2());
  const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(g.x, g.y, { type: THREE.HalfFloatType, depthBuffer: false }));
  c.setPixelRatio(1);
  const bild = new SzenenPass(szene, kamera, g.x, g.y, q.glaettung), tiefe = bild.ziel.depthTexture;
  c.addPass(bild);
  const ecken = n.ecken && q.ecken ? eckenPass(n.ecken, q.ecken) : null;
  if (ecken) { ecken.tiefe = tiefe; c.addPass(ecken); }
  c.addPass(new OutputPass());
  const film = n.film ? filmPass(n.film) : null;
  if (film) c.addPass(film);
  return {
    composer: c, ziel: bild.ziel,
    groesse(b, h) { c.setSize(b, h); },
    zeichne() {
      ecken?.stelle(kamera);
      c.render();
    },
    weg() { c.passes.forEach((p) => p.dispose?.()); c.dispose(); },
  };
}

// ---------- alles zusammen ----------

export async function neuerStil({ renderer, szene, kamera, fuell, ausblicke = [], handy = false, grundlicht = () => {}, gezeichnet = szene, neuZeichnen = () => {} }) {
  const daten = await (await fetch(ORT + 'stile.json?v=026e24bae1')).json();
  if (handy) for (const s of Object.values(STUFE)) Object.assign(s, { glaettung: 0, ecken: null }); // spart Speicher und Wärme
  let q = STUFE[handy ? 'niedrig' : 'hoch'];
  const boden = neuerBodenspiegel(renderer, szene, { teiler: q.boden });
  const ferne = neueFerne(ausblicke);
  let bereit = false, nacht = false, innen = false, effekte = null, b = 0, h = 0;
  // Türen, Wände und Geräte hängt die Ansicht in eigene Gruppen um, deshalb die ganze Szene absuchen
  szene.traverse((o) => { if (o.isMesh && !o.isBatchedMesh) for (const m of [o.material].flat()) if (m.isMeshStandardMaterial && BODEN.test(m.name)) boden.erweitere(m); });

  function licht() {
    const l = daten[nacht ? 'nacht' : 'tag'];
    ferne.stelle(l.fern);
    renderer.toneMappingExposure = l.belichtung;
    renderer.shadowMap.needsUpdate = true;
    grundlicht(nacht);
    if (innen) fuell.intensity *= l.drinnen;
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
    effekte = neueEffekte(renderer, szene, kamera, daten.nach, q);
    const w = daten.boden;
    boden.werte.set(q === STUFE.niedrig ? 0 : w.staerke, w.unschaerfe, w.welle, w.grund);
    boden.teiler = q.boden;
    if (b) { effekte.groesse(b, h); boden.groesse(b, h); }
  }

  return {
    boden, ferne: ferne.stoffe,
    get effekte() { return effekte; },
    async starte({ nacht: n }) {
      nacht = n;
      renderer.toneMapping = THREE.NeutralToneMapping;
      baueEffekte();
      licht();
      await uebersetze();
      bereit = true;
      licht(); neuZeichnen();
    },
    tageszeit(n) { nacht = n; if (bereit) { licht(); neuZeichnen(); } },
    innen(an) { if (an === innen) return; innen = an; if (bereit) licht(); },
    stufe(name) {
      if (q === STUFE[name]) return;
      q = STUFE[name];
      if (bereit) { baueEffekte(); neuZeichnen(); }
    },
    fuerZiel,
    licht() { if (bereit) licht(); },                                         // nachdem die Ansicht ihr eigenes Licht gesetzt hat
    groesse(x, y) { b = x; h = y; boden.groesse(x, y); effekte?.groesse(x, y); },
    zeichne() {
      if (!bereit) return;
      kamera.updateMatrixWorld();
      boden.zeichne(kamera);
      effekte.zeichne();
    },
  };
}
