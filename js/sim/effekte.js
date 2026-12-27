// Sichtbare Wirkung der Simulation: Feuer, Rauch, Sensorsignale, Schallwellen, Bodenmarkierung.
import * as THREE from 'three';

const RAUSCHEN = `
float zufall(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rauschen(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(zufall(i), zufall(i + vec2(1., 0.)), f.x), mix(zufall(i + vec2(0., 1.)), zufall(i + vec2(1., 1.)), f.x), f.y);
}
float wolke(vec2 p) { return rauschen(p) * 0.6 + rauschen(p * 2.3 + 7.1) * 0.28 + rauschen(p * 5.1 + 3.7) * 0.12; }`;

// ---------- Flammen ----------
export function neueFlammen() {
  const gruppe = new THREE.Group();
  const uZeit = { value: 0 }, uKraft = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { uZeit, uKraft },
    transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide,
    vertexShader: `
      attribute vec4 lage; attribute float keim; varying vec2 vUv; varying float vKeim;
      void main() {
        vUv = uv; vKeim = keim;
        vec4 mitte = modelViewMatrix * vec4(lage.xyz, 1.0);
        vec3 oben = normalize((modelViewMatrix * vec4(0., 1., 0., 0.)).xyz);
        vec3 seite = normalize(cross(oben, -normalize(mitte.xyz)));
        mitte.xyz += seite * position.x * lage.w * 0.85 + oben * (position.y + 0.5) * lage.w * 1.5;
        gl_Position = projectionMatrix * mitte;
      }`,
    fragmentShader: `
      uniform float uZeit, uKraft; varying vec2 vUv; varying float vKeim; ${RAUSCHEN}
      void main() {
        // Das Rauschen steigt auf und verzerrt sich selbst, so züngelt die Flamme und reißt oben ab.
        float x = (vUv.x - 0.5) * 2.2, y = vUv.y, k = vKeim * 17.0, t = uZeit * (1.0 + 0.35 * vKeim);
        float n1 = wolke(vec2(x * 1.1 + k, y * 1.1 - t * 1.3));
        float n2 = wolke(vec2(x * 2.6 - k + (n1 - 0.5) * 2.4, y * 1.5 - t * 2.6));
        float n3 = rauschen(vec2(x * 7.0 + k + (n2 - 0.5) * 4.0, y * 3.2 - t * 6.0));
        x += (n1 - 0.5) * 1.7 * y + (n2 - 0.5) * 0.6 * y;
        float f = (1.0 - x * x * 1.9) * (0.62 + 0.38 * vKeim) - y + (n2 - 0.5) * (0.15 + 1.5 * y) + (n3 - 0.5) * (0.06 + 0.32 * y);
        f *= smoothstep(0.0, 0.25, uKraft) * smoothstep(1.0, 0.82, y) * smoothstep(1.0, 0.78, abs(vUv.x - 0.5) * 2.0);
        if (f <= 0.0) discard;
        float fuss = smoothstep(0.0, 0.16, y - 0.06 * n3), schleier = 1.0 - smoothstep(0.0, 0.16, abs(n2 - 0.5 + (n3 - 0.5) * 0.2));
        float h = clamp(0.18 + f * 1.1 * (1.0 - 0.45 * y) + 0.24 * schleier * smoothstep(0.0, 0.25, f) - 0.28 * y, 0.0, 1.0);
        vec3 farbe = mix(vec3(0.34, 0.02, 0.0), vec3(0.90, 0.15, 0.008), smoothstep(0.0, 0.24, h));
        farbe = mix(farbe, vec3(1.0, 0.40, 0.04), smoothstep(0.20, 0.50, h));
        farbe = mix(farbe, vec3(1.0, 0.70, 0.24), smoothstep(0.50, 0.85, h));
        float a = smoothstep(0.0, 0.24, f) * fuss * mix(0.14, 0.82, smoothstep(0.05, 0.55, h));
        gl_FragColor = vec4(farbe * a, a * 0.85);
        #include <colorspace_fragment>
      }`,
  });
  const plan = [[0, 0, 0, 0.66], [0.09, -0.02, 0.07, 0.52], [-0.1, -0.02, 0.05, 0.56], [0.03, -0.03, -0.11, 0.46], [-0.04, 0.0, 0.11, 0.4], [0.17, -0.03, -0.05, 0.34], [-0.18, -0.03, -0.05, 0.34]];
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  g.instanceCount = plan.length;
  const lage = new THREE.InstancedBufferAttribute(new Float32Array(plan.flat()), 4);
  g.setAttribute('lage', lage);
  g.setAttribute('keim', new THREE.InstancedBufferAttribute(new Float32Array(plan.map((_, i) => (i * 0.37) % 1)), 1));
  const netz = new THREE.Mesh(g, material);
  netz.frustumCulled = false; netz.renderOrder = 4;
  gruppe.add(netz);

  // Funken
  const N = 34, orte = new Float32Array(N * 3), funkenG = new THREE.BufferGeometry();
  funkenG.setAttribute('position', new THREE.BufferAttribute(orte, 3));
  const funkenM = new THREE.PointsMaterial({ color: 0xffb347, size: 0.022, transparent: true, depthWrite: false, toneMapped: false });
  const funken = new THREE.Points(funkenG, funkenM);
  funken.frustumCulled = false; funken.renderOrder = 5;
  gruppe.add(funken);
  gruppe.visible = false;

  return {
    gruppe,
    schritt(zeit, kraft, innen) {
      netz.renderOrder = innen ? 4 : 8; // von außen durch den Rauch hindurch sichtbar
      gruppe.visible = kraft > 0.01;
      if (!gruppe.visible) return;
      uZeit.value = zeit; uKraft.value = kraft;
      const s = 0.35 + kraft * 0.75;
      plan.forEach((p, i) => lage.setXYZW(i, p[0] * s * 1.5, p[1], p[2] * s * 1.5, p[3] * s * (1.25 + 0.12 * Math.sin(zeit * 7 + i * 2))));
      lage.needsUpdate = true;
      for (let i = 0; i < N; i++) {
        const l = (zeit * (0.35 + (i % 7) * 0.05) + i * 0.618) % 1;
        orte[i * 3] = Math.sin(i * 12.9 + l * 5) * 0.22 * s * (0.5 + l);
        orte[i * 3 + 1] = l * 1.35 * s + 0.1;
        orte[i * 3 + 2] = Math.cos(i * 7.7 + l * 4) * 0.22 * s * (0.5 + l);
      }
      funkenG.attributes.position.needsUpdate = true;
      funkenM.opacity = kraft * 0.9;
    },
  };
}

// ---------- Rauch ----------
export function neuerRauchkoerper(daten, lagen) {
  const raeume = Object.keys(daten.raeume), H = daten.raumhoehe - 0.02;
  const gruppe = new THREE.Group();
  const u = {
    uZeit: { value: 0 }, uDicke: { value: new Float32Array(raeume.length) }, uAbstand: { value: 0 },
    uFeuer: { value: new THREE.Vector3() }, uGlut: { value: 0 }, uHell: { value: 1 }, uDeckung: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 rand; attribute vec2 zwei; uniform float uDicke[${raeume.length}];
      varying vec3 vOrt; varying vec3 vRand; varying float vDicke;
      void main() {
        vOrt = position; vRand = rand;
        vDicke = 0.0;
        for (int i = 0; i < ${raeume.length}; i++) { if (abs(float(i) - zwei.x) < 0.5) vDicke += uDicke[i] * 0.5; if (abs(float(i) - zwei.y) < 0.5) vDicke += uDicke[i] * 0.5; }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uZeit, uGlut, uHell, uAbstand, uDeckung; uniform vec3 uFeuer;
      varying vec3 vOrt; varying vec3 vRand; varying float vDicke; ${RAUSCHEN}
      void main() {
        if (vDicke < 0.012) discard;
        float tief = ${H.toFixed(3)} - vOrt.y;
        vec2 p = vOrt.xz * 1.25 + vec2(uZeit * 0.05, uZeit * 0.035) + tief * vec2(0.9, -0.7);
        float n = wolke(p + wolke(p * 0.8 - uZeit * 0.04) * 1.3);
        float unten = vDicke * (0.72 + n * 0.75);
        float d = 1.0 - smoothstep(unten * 0.55, unten + 0.05, tief);
        d *= 0.45 + n * 0.9;
        // Drinnen läuft jede Lage zur Wand hin aus, sonst zeichnen sich die Lagen dort als Streifen ab.
        d *= mix(mix(0.55, 0.0, uDeckung), 1.0, smoothstep(0.0, mix(0.22, 0.45, uDeckung), min(vRand.x, vRand.y)));
        float nah = distance(vOrt.xz, uFeuer.xz);
        // Von außen wird der Rauch über dem Feuer durchsichtiger, sonst sieht man die Flammen nicht.
        d *= mix(mix(0.12, 0.62, smoothstep(0.25, 1.5, nah)), 1.0, uDeckung);
        float a = 1.0 - exp(-d * uAbstand * 7.5 * min(1.0, 0.35 + vDicke * 1.6));
        a *= smoothstep(0.02, 0.16, abs(cameraPosition.y - vOrt.y));
        if (a < 0.004) discard;
        float hell = mix(n, smoothstep(0.28, 0.72, n), uDeckung);
        vec3 farbe = mix(vec3(0.14, 0.13, 0.135), vec3(0.42, 0.405, 0.395), hell * (1.0 - 0.35 * min(1.0, tief))) * uHell;
        farbe += vec3(1.0, 0.34, 0.07) * uGlut * exp(-nah * 1.3) * 0.75;
        gl_FragColor = vec4(farbe, a);
        #include <colorspace_fragment>
      }`,
  });

  const flaechen = raeume.map((r, i) => [...daten.raeume[r], i, i, 0]);
  const flur = raeume.indexOf('Flur');
  const tueren = daten.tueren.map(([n, ...r]) => [n.replace('T_', ''), ...r]);
  for (const [name, x0, y0, x1, y1] of tueren) {
    const i = raeume.indexOf(name);
    if (i >= 0 && i !== flur) flaechen.push([x0, y0, x1, y1, i, flur, daten.raumhoehe - daten.tuerhoehe]);
  }
  const netze = [];
  function baue(n) {
    netze.forEach((m) => { m.geometry.dispose(); m.removeFromParent(); });
    netze.length = 0;
    // Die oberen Lagen liegen dichter, dort steht der meiste Rauch.
    const tiefen = Array.from({ length: n }, (_, k) => 0.02 + 1.75 * ((k + 0.5) / n) ** 1.35);
    u.uAbstand.value = 1.75 / n;
    for (const vonOben of [true, false]) {
      const ort = [], rand = [], zwei = [], idx = [];
      for (const t of vonOben ? tiefen : [...tiefen].reverse()) for (const [x0, y0, x1, y1, a, b, ab] of flaechen) {
        if (t < ab) continue;
        const nx = ab ? 1 : 8, ny = ab ? 1 : 8, basis = ort.length / 3;
        for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
          const x = x0 + ((x1 - x0) * i) / nx, y = y0 + ((y1 - y0) * j) / ny;
          ort.push(x, H - t, -y);
          rand.push(ab ? 1 : Math.min(x - x0, x1 - x), ab ? 1 : Math.min(y - y0, y1 - y), 0);
          zwei.push(a, b);
          if (i < nx && j < ny) { const k = basis + j * (nx + 1) + i; idx.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1); }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3));
      g.setAttribute('rand', new THREE.Float32BufferAttribute(rand, 3));
      g.setAttribute('zwei', new THREE.Float32BufferAttribute(zwei, 2));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, material);
      m.frustumCulled = false; m.renderOrder = 6; m.userData.vonOben = vonOben;
      gruppe.add(m);
      netze.push(m);
    }
  }
  baue(lagen);

  // Aufsteigende Ballen über dem Feuer und Schwaden durch die Türen
  const N = 90, ballen = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  ballen.instanceCount = N;
  const lage = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), sicht = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
  ballen.setAttribute('lage', lage); ballen.setAttribute('sicht', sicht);
  const ballenM = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec4 lage; attribute vec2 sicht; varying vec2 vUv; varying vec2 vSicht; varying vec3 vOrt;
      void main() { vUv = uv; vSicht = sicht; vOrt = lage.xyz; vec4 m = modelViewMatrix * vec4(lage.xyz, 1.0); m.xy += position.xy * lage.w; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `
      uniform float uZeit, uGlut, uHell, uDeckung; uniform vec3 uFeuer; varying vec2 vUv; varying vec2 vSicht; varying vec3 vOrt; ${RAUSCHEN}
      void main() {
        vec2 p = vUv - 0.5;
        float n = wolke(p * 3.2 + vSicht.y * 13.0 + vec2(0.0, -uZeit * 0.25));
        float a = (1.0 - smoothstep(0.16, 0.48, length(p) + (n - 0.5) * 0.3)) * vSicht.x * mix(0.55, 1.0, uDeckung);
        if (a < 0.004) discard;
        vec3 farbe = mix(vec3(0.13, 0.12, 0.125), vec3(0.36, 0.345, 0.34), n + p.y * 0.5) * uHell;
        farbe += vec3(1.0, 0.36, 0.07) * uGlut * exp(-distance(vOrt, uFeuer) * 2.4) * 0.8;
        gl_FragColor = vec4(farbe, a);
        #include <colorspace_fragment>
      }`,
  });
  const ballenNetz = new THREE.Mesh(ballen, ballenM);
  ballenNetz.frustumCulled = false; ballenNetz.renderOrder = 5;
  gruppe.add(ballenNetz);
  gruppe.visible = false;

  return {
    gruppe, baue,
    schritt(zeit, modell, feuer, kamera, hell, innen) {
      const dicken = raeume.map((r) => modell.dicke[r]);
      const da = modell.glut > 0.01 || dicken.some((d) => d > 0.012);
      gruppe.visible = da;
      if (!da) return;
      u.uZeit.value = zeit; u.uHell.value = hell; u.uDeckung.value = innen ? 1 : 0;
      const [fx0, fy0, fx1, fy1] = daten.raeume[modell.ort] ?? [0, 0, 0, 0], halte = (v, a, b) => Math.max(a, Math.min(b, v));
      u.uDicke.value.set(dicken);
      u.uGlut.value = modell.glut * (0.8 + 0.2 * Math.sin(zeit * 11) * Math.sin(zeit * 7.3));
      if (feuer) u.uFeuer.value.copy(feuer);
      const vonOben = kamera.position.y < 1.8;
      netze.forEach((m) => { m.visible = m.userData.vonOben === vonOben; });
      const offen = tueren.filter(([n]) => (modell.fluss[n] ?? 0) !== 0 && Math.abs(modell.fluss[n]) > 0.008);
      for (let i = 0; i < N; i++) {
        const keim = (i * 0.61803) % 1, l = (zeit * 0.16 * (0.8 + keim * 0.5) + keim) % 1, w = i * 2.399;
        if (i < 46 || !offen.length) {
          if (!feuer || modell.glut < 0.02 || i >= 46) { sicht.setXY(i, 0, 0); continue; }
          const steig = Math.min(1, l * 1.7), aus = Math.max(0, l - 0.5) * 2;
          const r = 0.06 + steig * 0.16 + aus * 0.75;
          lage.setXYZW(i, halte(feuer.x + Math.cos(w) * r, fx0 + 0.3, fx1 - 0.3), Math.min(H - 0.12, feuer.y + 0.35 + (H - 0.12 - feuer.y - 0.35) * steig), halte(feuer.z + Math.sin(w) * r, -fy1 + 0.3, -fy0 - 0.3), 0.28 + steig * 0.45 + aus * 0.35);
          sicht.setXY(i, modell.glut * 0.5 * Math.sin(Math.PI * Math.min(1, l * 1.02)), keim);
        } else {
          const [name, x0, y0, x1, y1] = offen[i % offen.length], q = modell.fluss[name];
          const [rx0, ry0, rx1, ry1] = daten.raeume[name], richtung = Math.sign((y0 + y1) / 2 - (ry0 + ry1) / 2) * Math.sign(q);
          const quer = x0 + (x1 - x0) * (0.15 + 0.7 * ((keim * 7) % 1));
          lage.setXYZW(i, quer + Math.sin(w) * 0.3 * l, daten.tuerhoehe - 0.2 + l * 0.35, -((y0 + y1) / 2 + richtung * (-0.5 + l * 1.7)), 0.35 + l * 0.35);
          sicht.setXY(i, Math.min(1, Math.abs(q) * 9) * 0.4 * Math.sin(Math.PI * l), keim);
        }
      }
      lage.needsUpdate = true; sicht.needsUpdate = true;
    },
  };
}

// ---------- Signale an Geräten ----------
function ringBild() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = '#fff'; g.lineWidth = 9;
  g.beginPath(); g.arc(64, 64, 56, 0, 7); g.stroke();
  return new THREE.CanvasTexture(c);
}
export function neueSignale(szene) {
  const bild = ringBild(), laufend = [], frei = [];
  return {
    // groesse: Endradius in Metern
    ring(ort, farbe, { groesse = 0.45, dauer = 1.1, warte = 0 } = {}) {
      const s = frei.pop() ?? new THREE.Sprite(new THREE.SpriteMaterial({ map: bild, transparent: true, depthTest: false, toneMapped: false }));
      s.material.color.set(farbe); s.material.opacity = 0;
      s.position.copy(ort); s.renderOrder = 12;
      szene.add(s);
      laufend.push({ s, t: -warte, dauer, groesse });
    },
    schritt(dt, kamera) {
      for (let i = laufend.length - 1; i >= 0; i--) {
        const r = laufend[i];
        r.t += dt;
        const p = r.t / r.dauer;
        if (p >= 1) { r.s.removeFromParent(); frei.push(r.s); laufend.splice(i, 1); continue; }
        r.s.visible = p >= 0;
        if (p < 0) continue;
        // Aus der Nähe bleiben die Ringe klein, sonst füllen sie beim Rundgang das ganze Bild.
        const gross = Math.min(r.groesse, kamera.position.distanceTo(r.s.position) * 0.16);
        r.s.scale.setScalar(gross * 2 * (0.15 + 0.85 * (1 - (1 - p) ** 2)));
        r.s.material.opacity = 0.95 * (1 - p) ** 0.8;
      }
      return laufend.length > 0;
    },
    leere() { laufend.splice(0).forEach((r) => { r.s.removeFromParent(); frei.push(r.s); }); },
  };
}

// ---------- Margarete ----------
// Hinter ihr bleiben kurz ein paar Schritte stehen. So sieht man den Weg, und dass sie geht.
export function neueSpur(zahl = 14) {
  const gruppe = new THREE.Group(), form = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), DAUER = 2.6;
  const schritte = Array.from({ length: zahl }, () => {
    const m = new THREE.Mesh(form, new THREE.MeshBasicMaterial({ color: 0xb8431f, transparent: true, opacity: 0, toneMapped: false, depthWrite: false }));
    m.scale.set(0.045, 1, 0.1); m.renderOrder = 3; m.visible = false; m.userData.alter = DAUER;
    gruppe.add(m);
    return m;
  });
  const letzter = new THREE.Vector3(NaN);
  let nr = 0;
  return {
    gruppe,
    leere() { letzter.x = NaN; for (const m of schritte) { m.visible = false; m.userData.alter = DAUER; } },
    // ort: wo sie gerade ist. Ergebnis: Ist noch ein Schritt zu sehen?
    schritt(dt, ort, geht) {
      if (Number.isNaN(letzter.x)) letzter.copy(ort);
      const dx = ort.x - letzter.x, dz = ort.z - letzter.z, weit = Math.hypot(dx, dz);
      if (geht && weit > 0.34) {
        const m = schritte[nr % zahl], seite = nr++ % 2 ? 0.075 : -0.075;
        m.position.set(letzter.x + (dz / weit) * seite, ort.y - 0.012, letzter.z - (dx / weit) * seite);
        m.rotation.y = Math.atan2(dx, dz);
        m.userData.alter = 0;
        letzter.copy(ort);
      }
      let da = false;
      for (const m of schritte) {
        const a = (m.userData.alter += dt) / DAUER;
        m.visible = a < 1;
        if (m.visible) { da = true; m.material.opacity = 0.6 * Math.min(1, a * 12) * (1 - a) ** 1.5; }
      }
      return da;
    },
  };
}

// Margarete als schlichte Figur. Kommt sie später als eigenes Modell, wird nur koerper ersetzt.
// Schnittebenen gelten für die Wohnung, nie für Margarete. Durchsichtig nur, damit sie weich kommen und gehen kann.
export function ungeschnitten(m) {
  m.transparent = true;
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', ''); };
  m.customProgramCacheKey = () => 'ungeschnitten';
  return m;
}
// Platzhalter, bis das Modell eine eigene Figur mitbringt
function platzhalterfigur(stoff) {
  const matt = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.8 }), haut = matt(0xe8b793), haar = matt(0xdcdad6), schuh = matt(0x3d3a3a);
  const steht = new THREE.Group(), liegt = new THREE.Group(), arm = new THREE.Group();
  const setze = (wo, geo, m, x, y, z, kipp = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.z = kipp; wo.add(o); return o; };
  const umriss = [[0, 0.06], [0.2, 0.06], [0.205, 0.09], [0.175, 0.5], [0.13, 0.86], [0.142, 1.02], [0.125, 1.15], [0.05, 1.22], [0, 1.225]].map(([r, h]) => new THREE.Vector2(r, h));
  setze(steht, new THREE.LatheGeometry(umriss, 36), stoff, 0, 0, 0);
  // Der rechte Arm hängt an der Schulter und kann sich heben.
  arm.position.set(-0.148, 1.13, 0.02);
  steht.add(arm);
  for (const s of [-1, 1]) {
    const an = s < 0 ? arm : steht, [dx, dy, dz] = s < 0 ? arm.position : [0, 0, 0];
    setze(an, new THREE.CapsuleGeometry(0.042, 0.4, 6, 16), stoff, s * 0.175 - dx, 0.93 - dy, 0.02 - dz, s * 0.13);
    setze(an, new THREE.SphereGeometry(0.043, 16, 12), haut, s * 0.21 - dx, 0.66 - dy, 0.02 - dz);
    setze(steht, new THREE.CapsuleGeometry(0.045, 0.1, 6, 12).rotateX(Math.PI / 2), schuh, s * 0.075, 0.045, 0.05);
  }
  setze(steht, new THREE.CylinderGeometry(0.045, 0.05, 0.1, 16), haut, 0, 1.24, 0);
  setze(steht, new THREE.SphereGeometry(0.115, 32, 20), haut, 0, 1.375, 0.012);
  setze(steht, new THREE.SphereGeometry(0.124, 32, 20), haar, 0, 1.395, -0.022);
  setze(steht, new THREE.SphereGeometry(0.055, 20, 14), haar, 0, 1.49, -0.085);
  // Auf der Seite, Knie angewinkelt, ein Arm unter dem Kopf. Kopf nach +x, Gesicht nach +z.
  const strecke = (a, b, r0, r1, m) => {
    const von = new THREE.Vector3(...a), bis = new THREE.Vector3(...b), lang = von.distanceTo(bis);
    const o = setze(liegt, new THREE.CylinderGeometry(r1, r0, lang, 28), m, 0, 0, 0);
    o.position.lerpVectors(von, bis, 0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bis.clone().sub(von).normalize());
    for (const [p, r] of [[a, r0], [b, r1]]) setze(liegt, new THREE.SphereGeometry(r, 28, 18), m, ...p);
  };
  strecke([0.0, 0.15, 0], [0.4, 0.135, 0], 0.15, 0.125, stoff);
  strecke([0.0, 0.15, 0], [-0.33, 0.125, 0.13], 0.15, 0.12, stoff);
  strecke([-0.34, 0.07, 0.13], [-0.7, 0.05, -0.02], 0.05, 0.038, haut);
  strecke([-0.32, 0.16, 0.15], [-0.62, 0.1, 0.07], 0.05, 0.038, haut);
  strecke([-0.72, 0.05, -0.02], [-0.76, 0.05, 0.07], 0.045, 0.04, schuh);
  strecke([-0.65, 0.1, 0.07], [-0.69, 0.09, 0.16], 0.045, 0.04, schuh);
  // Der untere Arm liegt unter dem Kopf, der obere locker vor dem Bauch.
  strecke([0.4, 0.07, 0.06], [0.47, 0.045, 0.21], 0.05, 0.042, stoff);
  strecke([0.47, 0.045, 0.21], [0.66, 0.04, 0.12], 0.042, 0.036, stoff);
  strecke([0.37, 0.24, 0.03], [0.14, 0.23, 0.12], 0.05, 0.043, stoff);
  strecke([0.14, 0.23, 0.12], [0.1, 0.07, 0.28], 0.043, 0.036, stoff);
  setze(liegt, new THREE.SphereGeometry(0.042, 16, 12), haut, 0.1, 0.045, 0.32);
  setze(liegt, new THREE.SphereGeometry(0.042, 16, 12), haut, 0.71, 0.042, 0.1);
  strecke([0.5, 0.14, 0], [0.56, 0.145, 0.01], 0.048, 0.046, haut);
  setze(liegt, new THREE.SphereGeometry(0.115, 32, 20), haut, 0.67, 0.155, 0.03);
  setze(liegt, new THREE.SphereGeometry(0.124, 32, 20), haar, 0.69, 0.158, -0.004);
  setze(liegt, new THREE.SphereGeometry(0.055, 20, 14), haar, 0.77, 0.155, -0.085);
  return { steht, liegt, arm };
}
// Margarete. eigene: Haltungen aus dem Modell, { steht, liegt, drueckt }. Was fehlt, ersetzt der Platzhalter.
// steht und drueckt: Ursprung am Boden zwischen den Füßen, Blick nach +z. drueckt: ein Arm nach vorn, Fingerspitze auf Höhe des Knopfs. liegt: Ursprung am Boden unter der Körpermitte, Kopf nach +x.
export function neueMarkierung(eigene = {}) {
  const g = new THREE.Object3D(), alles = new THREE.Group(), WACH = new THREE.Color(0xc8502f), STILL = new THREE.Color(0xa8604a), farbe = WACH.clone();
  const stoff = new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.8 }), platz = platzhalterfigur(stoff);
  const flach = (geo, ton) => { const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), ungeschnitten(new THREE.MeshBasicMaterial({ color: ton, opacity: 0, toneMapped: false, depthWrite: false }))); m.renderOrder = 3; return m; };
  const baue = (koerper, schatten) => {
    const huelle = new THREE.Group(), stoffe = new Set();
    // Ein Material je Haltung, sonst könnten sie nicht einzeln aus- und einblenden.
    const kopien = new Map(), kopie = (m) => { if (!kopien.has(m)) { const k = ungeschnitten(m.clone()); kopien.set(m, k); stoffe.add(k); } return kopien.get(m); };
    koerper.traverse((o) => { if (o.isMesh) { o.material = Array.isArray(o.material) ? o.material.map(kopie) : kopie(o.material); o.frustumCulled = false; } });
    huelle.add(koerper, schatten); huelle.visible = false;
    alles.add(huelle);
    return { huelle, koerper, stoffe: [...stoffe], stoff: kopien.get(stoff), schatten, da: 0 };
  };
  const steht = baue(eigene.steht ?? platz.steht, flach(new THREE.CircleGeometry(0.27, 32), 0x1a120c));
  const liegt = baue(eigene.liegt ?? platz.liegt, flach(new THREE.CircleGeometry(0.5, 40).scale(1.5, 0.62, 1), 0x1a120c));
  const welle = flach(new THREE.RingGeometry(0.25, 0.29, 48), 0xd9552b);
  welle.position.y = 0.002;
  steht.huelle.add(welle);
  const drueckt = eigene.drueckt ? baue(eigene.drueckt, flach(new THREE.CircleGeometry(0.27, 32), 0x1a120c)) : null;
  const handRuhe = new THREE.Vector3(-0.062, -0.47, 0).normalize(), handZiel = new THREE.Vector3(), armZiel = new THREE.Quaternion();
  let streckt = 0, streckZiel = 0, blickZiel = null, posenname = 'stehen';
  let haltung = steht, gezeigt = false, schau = 0, sofort = true;
  const war = new THREE.Vector3();
  return {
    gruppe: g, bild: alles, haltungen: { steht, liegt, ...(drueckt && { drueckt }) },
    get liegt() { return haltung === liegt; },
    // name: 'stehen', 'zuhoeren' oder 'druecken'. blick: 0 zum Balkon, 90 nach rechts. hand: Ziel im Grundriss [x, y, z].
    // Gehen und liegen folgen aus dem Weg und aus lege(). Ergebnis: Ist die Haltung erreicht?
    pose(name, { blick = null, hand = null } = {}) {
      posenname = name;
      const hin = blick === null ? schau : Math.PI - (blick * Math.PI) / 180;
      blickZiel = Math.abs(Math.sin((hin - schau) / 2)) < 0.02 ? null : hin;
      streckZiel = name === 'druecken' ? 1 : 0;
      if (streckZiel && hand) {
        handZiel.set(0, hand[2] - g.position.y, Math.hypot(hand[0] - g.position.x, -hand[1] - g.position.z) - 0.04).sub(platz.arm.position); // die Hand ist 4 cm dick
        armZiel.setFromUnitVectors(handRuhe, handZiel.clone().normalize());
      }
      return blickZiel === null && streckt === streckZiel;
    },
    get posenname() { return posenname; },
    get hand() { return platz.arm.children[1]; }, // zum Nachmessen in den Prüfungen
    // richtung: wohin der Kopf zeigt, Winkel im Grundriss. Die alte Haltung blendet aus, danach die neue ein. Ergebnis: Hat sich etwas geändert?
    lege(an, richtung = 0) {
      const neu = an ? liegt : drueckt && haltung === drueckt ? drueckt : steht;
      if (an) liegt.koerper.rotation.y = liegt.schatten.rotation.y = richtung;
      if (neu === haltung) return false;
      haltung = neu;
      return true;
    },
    // jetzt: ohne Blende, zum Beispiel wenn eine Szene neu beginnt
    zeige(an, jetzt = false) { gezeigt = an; sofort ||= jetzt; },
    // Wohin sie im Stehen schaut, Winkel im Grundriss
    schaue(richtung) { schau = richtung + Math.PI / 2; steht.koerper.rotation.y = schau; if (drueckt) drueckt.koerper.rotation.y = schau; war.copy(g.position); },
    // Ergebnis: Ändert sich noch etwas?
    schritt(zeit, aktiv, pulst, dt = 1) {
      const soll = aktiv ? WACH : STILL;
      farbe.lerp(soll, 1 - Math.exp(-dt * 4));
      let wechselt = Math.abs(farbe.r - soll.r) + Math.abs(farbe.b - soll.b) > 0.01;
      if (!wechselt) farbe.copy(soll);
      steht.stoff?.color.copy(farbe); liegt.stoff?.color.copy(farbe);
      if (blickZiel !== null) {
        const rest = Math.atan2(Math.sin(blickZiel - schau), Math.cos(blickZiel - schau));
        schau += rest * (1 - Math.exp(-dt * 7));
        steht.koerper.rotation.y = schau; if (drueckt) drueckt.koerper.rotation.y = schau;
        if (Math.abs(rest) < 0.03) blickZiel = null;
        wechselt = true;
      }
      if (streckt !== streckZiel && blickZiel === null) { // erst umdrehen, dann greifen
        streckt = streckZiel > streckt ? Math.min(1, streckt + dt * 1.8) : Math.max(0, streckt - dt * 1.8);
        const s = streckt * streckt * (3 - 2 * streckt);
        platz.arm.quaternion.identity().slerp(armZiel, s);
        platz.arm.scale.setScalar(1 + s * (handZiel.length() / 0.474 - 1)); // reicht genau bis zum Ziel
        wechselt = true;
      }
      if (drueckt && haltung !== liegt) haltung = streckZiel ? drueckt : steht;
      // Die eigene Haltung zum Drücken blendet über die stehende, sonst wäre sie dazwischen kurz weg.
      const andere = haltung === liegt ? (drueckt?.da ? drueckt : steht) : haltung === drueckt ? steht : drueckt?.da ? drueckt : liegt;
      const zugleich = andere !== liegt && haltung !== liegt;
      for (const [h, an] of [[andere, zugleich && gezeigt && !sofort && andere.da > 0 && haltung.da < 1], [haltung, gezeigt && (sofort || zugleich || andere.da === 0)]]) {
        const ziel = an ? 1 : 0;
        if (h.da !== ziel) { h.da = sofort ? ziel : an ? Math.min(1, h.da + dt * 2.6) : Math.max(0, h.da - dt * 3.4); wechselt = true; }
        h.huelle.visible = h.da > 0;
        for (const m of h.stoffe) m.opacity = h.da;
        h.schatten.material.opacity = g.position.y < 0 ? 0 : 0.22 * h.da; // im Sitzen läge der Schatten unter dem Boden
      }
      if (gezeigt && haltung.da < 1) wechselt = true;
      sofort = false;
      if (haltung.da > 0 || zugleich || andere.da === 0) haltung.huelle.position.copy(g.position); // die alte Haltung bleibt beim Ausblenden, wo sie war
      // Sie schaut dorthin, wohin sie geht.
      const dx = g.position.x - war.x, dz = g.position.z - war.z;
      war.copy(g.position);
      if (haltung !== liegt && Math.hypot(dx, dz) > 0.002) {
        const hin = Math.atan2(dx, dz);
        schau += Math.atan2(Math.sin(hin - schau), Math.cos(hin - schau)) * (1 - Math.exp(-dt * 8));
        steht.koerper.rotation.y = schau; if (drueckt) drueckt.koerper.rotation.y = schau;
      }
      const p = (zeit * 0.8) % 1;
      welle.scale.setScalar(1 + p * 1.1);
      welle.material.opacity = aktiv && pulst && haltung === steht && g.position.y >= 0 ? 0.6 * (1 - p) * steht.da : 0;
      return wechselt;
    },
  };
}
