// Spiegelung im Fußboden. Die Wohnung wird an der Bodenebene gespiegelt noch einmal gezeichnet, in halber Größe.
// Parkett und Fliesen aller Räume liegen auf einer Ebene, deshalb reicht ein Durchgang.
// Wie stark der Boden spiegelt, hängt vom Blickwinkel ab: flach viel, von oben kaum.
import * as THREE from 'three';

const KOPF = /* glsl */`
uniform sampler2D tBoden;
uniform mat4 bodenMatrix;
uniform vec4 bodenWerte;   // Stärke, Unschärfe, Welligkeit, Grundanteil
#include <common>`;

const TEIL = /* glsl */`
if (bodenWerte.x > 0.0) {
  vec4 bp = bodenMatrix * vec4(-vViewPosition, 1.0);
  if (bp.w > 0.0) {
    vec2 bu = bp.xy / bp.w + (normal - nonPerturbedNormal).xy * bodenWerte.z;
    float nv = clamp(dot(nonPerturbedNormal, normalize(vViewPosition)), 0.0, 1.0);
    float anteil = (bodenWerte.w + (1.0 - bodenWerte.w) * pow(1.0 - nv, 5.0)) * bodenWerte.x;
    float lod = bodenWerte.y;
    vec2 e = exp2(lod) / vec2(textureSize(tBoden, 0)) * 0.9;
    vec3 b = textureLod(tBoden, bu, lod).rgb * 2.0;
    b += textureLod(tBoden, bu + vec2(e.x, e.y * 0.6), lod).rgb + textureLod(tBoden, bu + vec2(-e.x, e.y * 0.6), lod).rgb;
    b += textureLod(tBoden, bu + vec2(e.x * 0.6, -e.y), lod).rgb + textureLod(tBoden, bu + vec2(-e.x * 0.6, -e.y), lod).rgb;
    outgoingLight = outgoingLight * (1.0 - anteil * 0.5) + min(b / 6.0, vec3(6.0)) * anteil;
  }
}
#include <opaque_fragment>`;

export function neuerBodenspiegel(renderer, szene, { hoehe = 0, teiler = 2 } = {}) {
  const ziel = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const leer = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  leer.needsUpdate = true;
  const u = { tBoden: { value: ziel.texture }, bodenMatrix: { value: new THREE.Matrix4() }, bodenWerte: { value: new THREE.Vector4(0, 2, 0.05, 0.04) } };
  const auge = new THREE.PerspectiveCamera();
  auge.matrixAutoUpdate = auge.matrixWorldAutoUpdate = false;
  const kippe = new THREE.Matrix4().makeScale(1, -1, 1), spiegel = new THREE.Matrix4().makeScale(1, -1, 1).setPosition(0, 2 * hoehe, 0);
  const halb = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const ebene = new THREE.Plane(), schnitt = new THREE.Vector4(), q = new THREE.Vector4();

  /** Bodenmaterial erweitern. Kopien, zum Beispiel für gebündeltes Zeichnen, bekommen die Erweiterung mit. */
  function erweitere(m) {
    if (m.userData.boden) return m;
    m.userData.boden = true;
    const eigen = (name, value) => Object.defineProperty(m, name, { value, writable: true, configurable: true, enumerable: false });
    eigen('onBeforeCompile', (s) => {
      Object.assign(s.uniforms, u);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', KOPF).replace('#include <opaque_fragment>', TEIL);
    });
    eigen('customProgramCacheKey', () => 'bodenspiegel');
    eigen('clone', () => { const n = new m.constructor().copy(m); n.userData = { ...m.userData, boden: false }; return erweitere(n); });
    m.needsUpdate = true;
    return m;
  }

  return {
    erweitere, werte: u.bodenWerte.value, teiler,
    groesse(b, h) { ziel.setSize(Math.max(8, Math.round(b / this.teiler)), Math.max(8, Math.round(h / this.teiler))); },
    zeichne(kamera) {
      if (!(u.bodenWerte.value.x > 0) || kamera.matrixWorld.elements[13] <= hoehe) return;
      // Kamera an der Bodenebene spiegeln. Ihre Hochachse kippt mit, sonst wäre das Bild seitenverkehrt.
      auge.matrixWorld.copy(spiegel).multiply(kamera.matrixWorld).multiply(kippe);
      auge.matrixWorldInverse.copy(auge.matrixWorld).invert();
      auge.layers.mask = kamera.layers.mask;
      const p = auge.projectionMatrix.copy(kippe).multiply(kamera.projectionMatrix).multiply(kippe);
      u.bodenMatrix.value.copy(halb).multiply(p).multiply(auge.matrixWorldInverse).multiply(kamera.matrixWorld);
      // Alles unter dem Boden abschneiden: Die vordere Schnittebene des Bildes liegt in der Bodenebene.
      ebene.set(new THREE.Vector3(0, 1, 0), -hoehe - 0.004).applyMatrix4(auge.matrixWorldInverse);
      schnitt.set(ebene.normal.x, ebene.normal.y, ebene.normal.z, ebene.constant);
      const e = p.elements;
      q.set((Math.sign(schnitt.x) + e[8]) / e[0], (Math.sign(schnitt.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      schnitt.multiplyScalar(2 / schnitt.dot(q));
      e[2] = schnitt.x; e[6] = schnitt.y; e[10] = schnitt.z + 1; e[14] = schnitt.w;
      auge.projectionMatrixInverse.copy(p).invert();
      const vorher = renderer.getRenderTarget(), schatten = renderer.shadowMap.autoUpdate, kraft = u.bodenWerte.value.x;
      renderer.shadowMap.autoUpdate = false;
      u.bodenWerte.value.x = 0;                       // im Spiegelbild spiegelt der Boden nicht noch einmal
      u.tBoden.value = leer;                          // das Bild darf nicht zugleich gelesen und beschrieben werden
      renderer.setRenderTarget(ziel);
      renderer.clear();
      renderer.render(szene, auge);
      renderer.setRenderTarget(vorher);
      u.bodenWerte.value.x = kraft;
      u.tBoden.value = ziel.texture;
      renderer.shadowMap.autoUpdate = schatten;
    },
    weg() { ziel.dispose(); leer.dispose(); },
  };
}
