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
    if (!karte.enabled) return;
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
  // Jede Art von Netz braucht für die Schatten eine eigene Fassung auf der Grafikkarte, für die Sonne und für Lampen. renderer.compile() kennt sie nicht,
  // sie entstünden erst beim ersten Schatten und hielten das Bild an. waerme() zeichnet deshalb je Aufruf höchstens eine neue Art in eine winzige Karte ohne Verwendung.
  const blind = Object.assign(new THREE.Object3D(), { visible: true }), auge = new THREE.PerspectiveCamera(), probelichter = [new THREE.DirectionalLight(), new THREE.PointLight()];
  blind.layers.mask = 0; auge.layers.enableAll();
  for (const l of probelichter) l.shadow.mapSize.setScalar(16);
  let warte = [];
  const wort = (o, m) => [o.type, !!o.isBatchedMesh, !!o.isInstancedMesh, !!o.isSkinnedMesh, !!o._colorsTexture, !!o.instanceColor, Object.keys(o.geometry.attributes), Object.keys(o.geometry.morphAttributes), o.geometry.morphAttributes.position?.length, m.side, m.shadowSide, m.alphaTest > 0, m.alphaTest > 0 && !!m.map, !!m.alphaMap, m.clipShadows, m.clippingPlanes?.length, m.vertexColors, m.wireframe, !!m.displacementMap, m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey].join('|');
  function sammle(wurzel) {
    const schon = new Set(); warte = [];
    wurzel.traverse((o) => {
      if (!o.isMesh || !o.castShadow || o.layers.mask === 2) return; // Einzelteile im Bündel werden nicht selbst gezeichnet
      const w = [o.material].flat().map((m) => wort(o, m)).join('+');
      if (!schon.has(w)) { schon.add(w); for (const l of probelichter) warte.push([o, l]); }
      else if (!renderer.properties.get(o.geometry).da) warte.push([o, probelichter[0]]); // nur die Form hochladen, sonst stockt es, wenn das Teil zum ersten Mal erscheint
      renderer.properties.get(o.geometry).da = true;
    });
    return warte.length;
  }
  function waerme() {
    const ab = performance.now(), vorher = karte.needsUpdate, zahl = renderer.info.programs.length;
    while (warte.length && renderer.info.programs.length === zahl && performance.now() - ab < 6) {
      const [o, l] = warte.pop(), { visible, frustumCulled, children } = o;
      Object.assign(o, { visible: true, frustumCulled: false, children: [] });
      blind.children = [o]; karte.needsUpdate = l.shadow.needsUpdate = true;
      try { zeichne.call(karte, [l], blind, auge); } finally { Object.assign(o, { visible, frustumCulled, children }); blind.children = []; }
    }
    karte.needsUpdate = vorher;
  }
  // Zeichnen geht nur mitten in einem Bild, erst dann stehen die Lampen fest. bitte() merkt es für das nächste Bild vor.
  let bitte = false;
  const render = karte.render;
  karte.render = (lichter, szene, kamera) => { if (bitte) { bitte = false; waerme(); } render(lichter, szene, kamera); };
  return { ganz() { fassung++; karte.needsUpdate = true; }, figur() { karte.needsUpdate = true; }, sammle, bitte() { bitte = true; return warte.length; } };
}
