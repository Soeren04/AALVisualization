// Die Schatten. Die Wohnung kommt nur neu in die Karte eines Lichts, wenn sich in ihr oder am Licht etwas geändert hat.
// Bewegt sich bloß Margarete, wird die fertige Karte kopiert und nur sie dazugezeichnet. Sonst liefe bei jedem ihrer Schritte die ganze Wohnung mit durch die Grafikkarte,
// am Tag einmal und nachts für jede brennende Lampe sechsmal.
import * as THREE from 'three';

// figur: () => Gruppe, in der alles steckt, was sich mit ihr bewegt, ort: () => wo sie steht
export function neueSchattenkarte(renderer, figur, ort) {
  const karte = renderer.shadowMap, zeichne = karte.render, leere = renderer.clear, gl = renderer.getContext(), gemerkt = new WeakMap(), _o = new THREE.Vector3();
  let fassung = 0; // zählt die Änderungen in der Wohnung
  const nur = (l, was, kamera) => { karte.needsUpdate = l.shadow.needsUpdate = true; zeichne.call(karte, [l], was, kamera); };

  function neuerVorrat(l) {
    const { map } = l.shadow, { depthTexture: t } = map;
    const v = l.isPointLight ? new THREE.WebGLCubeRenderTarget(map.width) : new THREE.WebGLRenderTarget(map.width, map.height);
    v.depthTexture = l.isPointLight ? new THREE.CubeDepthTexture(map.width, t.type) : new THREE.DepthTexture(map.width, map.height, t.type);
    Object.assign(v.depthTexture, { format: t.format, compareFunction: t.compareFunction, minFilter: t.minFilter, magFilter: t.magFilter });
    return v;
  }
  function kopiere(von, nach) {
    const ziel = renderer.getRenderTarget(), seite = renderer.getActiveCubeFace(), puffer = (r, i) => { const p = renderer.properties.get(r).__webglFramebuffer; return Array.isArray(p) ? p[i] : p; };
    renderer.initRenderTarget(nach);
    renderer.state.setScissorTest(false);
    for (let i = 0; i < (von.isWebGLCubeRenderTarget ? 6 : 1); i++) {
      renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, puffer(von, i));
      renderer.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, puffer(nach, i));
      gl.blitFramebuffer(0, 0, von.width, von.height, 0, 0, von.width, von.height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    }
    renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    renderer.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    renderer.setRenderTarget(ziel, seite);
  }

  karte.render = (lichter, szene, kamera) => {
    const f = karte.needsUpdate && lichter.length ? figur() : null;
    if (!f?.visible) { zeichne.call(karte, lichter, szene, kamera); return; }
    for (const l of lichter) {
      const s = l.shadow;
      if (!s.autoUpdate && !s.needsUpdate) continue;
      let m = gemerkt.get(l);
      if (!m) gemerkt.set(l, m = { karte: null, vorrat: null, fassung: -1, ort: new THREE.Vector3(), mit: false });
      l.getWorldPosition(_o);
      const gilt = s.map && s.map === m.karte && m.fassung === fassung && m.ort.equals(_o), nah = !l.isPointLight || !l.distance || _o.distanceTo(ort()) < l.distance + 2;
      if (gilt && !nah && !m.mit) continue; // ihr Schatten reicht nicht dorthin
      if (gilt) kopiere(m.vorrat, s.map);
      else {
        f.visible = false; nur(l, szene, kamera); f.visible = true;
        if (s.map !== m.karte) { const v = m.vorrat = neuerVorrat(l); m.karte = s.map; s.map.addEventListener('dispose', () => v.dispose()); }
        kopiere(s.map, m.vorrat);
        m.fassung = fassung; m.ort.copy(_o);
      }
      m.mit = nah;
      if (!nah) continue;
      renderer.clear = () => {}; // die Wohnung bleibt in der Karte stehen
      try { nur(l, f, kamera); } finally { renderer.clear = leere; }
    }
    karte.needsUpdate = false;
  };
  return { ganz() { fassung++; karte.needsUpdate = true; }, figur() { karte.needsUpdate = true; } };
}
