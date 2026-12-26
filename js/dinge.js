// Dinge mit eigenem Verhalten: Uhren, Pendel, Gardinen, Fernseher, Klänge, laufende Teile
// und alles, was man in die Hand nehmen kann. Was ein Ding ist, sagen seine Eigenschaften im Modell.
import * as THREE from 'three';
import { klang } from './klang.js?v=127e9cd517';
import { dauerVon, neuerLauf, plane, geh } from './bewegungsart.js?v=127e9cd517';

const ACHSEN = { x: [1, 0, 0], y: [0, 0, -1], z: [0, 1, 0] };
const HAND = 2; // eigene Ebene: Was man in der Hand hält, wird zuletzt und über allem gezeichnet
const GREIFEN = { auf: 0.5, zu: 0.42 }; // Sekunden bis in die Hand und zurück
const TAG = 86400;

export function neueDinge({ szene, kamera, bewegung, leuchten, welt, raumVon }) {
  const vonObjekt = new Map(), eigene = new Set(), namen = new Map();
  const uhren = new Map(), pendel = [], bewegte = [], beiOffen = [];
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _k = new THREE.Box3();

  // ---------- Einlesen ----------
  szene.updateMatrixWorld(true);
  const titel = (o) => o.userData.titel ?? o.name.replace(/^(MOEBEL|DETAIL|GERAET)_/, '').replace(/_\d+$/, '').replace(/^(Bad|Flur|Kueche|Balkon|Schlafzimmer|Wohnzimmer|Gaestezimmer)_/, '')
    .replace(/_/g, ' ').replace(/ae/g, 'ä').replace(/oe/g, 'ö').replace(/(?<![aeq])ue/gi, 'ü');
  function neu(o, art, mehr = {}) {
    const d = { art, o, titel: titel(o), an: false, ...mehr };
    vonObjekt.set(o, d);
    eigene.add(o);
    return d;
  }
  const alle = [];
  szene.traverse((o) => { alle.push(o); if (o.name) namen.set(o.name, o); });
  for (const o of alle) {
    const u = o.userData, zeiger = u.uhr ?? u.zeiger;
    if (zeiger) {
      if (!uhren.has(o.parent)) uhren.set(o.parent, {});
      uhren.get(o.parent)[zeiger] = o;
      eigene.add(o);
    }
    if (u.schwingt) { pendel.push(neuesPendel(o, u)); eigene.add(o); }
    if (u.aktion === 'heben') neu(o, 'heben', { text: u.text ?? '' });
    else if (u.aktion === 'vorhang' && Array.isArray(u.fest)) bewegte.push(neu(o, 'vorhang', neuerVorhang(o, u)));
    else if (u.aktion === 'schirm') bewegte.push(neu(o, 'schirm', neuerSchirm(o)));
    else if (u.aktion === 'laeuft') bewegte.push(neu(o, 'laeuft', { achse: new THREE.Vector3(...(ACHSEN[u.achse] ?? ACHSEN.y)), basis: o.quaternion.clone(), umdrehung: u.umdrehung || 1.5, dauer: u.dauer || 12, rest: 0, tempo: 0, winkel: 0 }));
    else if (u.ton) neu(o, 'ton', { ton: u.ton });
  }
  for (const [wer, z] of uhren) uhren.set(wer, richteUhr(wer, z));
  // Knöpfe und Fernbedienungen für alles, was keine Lampe ist
  for (const o of alle) {
    const ziel = o.userData.schaltet;
    if (!ziel || leuchten.vonObjekt.has(o)) continue;
    const da = ['', 'DETAIL_', 'MOEBEL_', 'GERAET_'].map((v) => vonObjekt.get(namen.get(v + ziel))).find(Boolean);
    if (da) vonObjekt.set(o, da);
  }
  // Licht, das mit einer Tür angeht
  for (const l of leuchten.lampen) if (l.o.userData.an_bei_offen) beiOffen.push({ l, name: l.o.userData.an_bei_offen });

  // ---------- Uhren ----------
  // Der Minutenzeiger liegt immer vor dem Stundenzeiger, daraus folgt, wohin die Uhr schaut.
  function richteUhr(eltern, z) {
    const erster = z.minute ?? z.stunde ?? z.sekunde, vorn = new THREE.Vector3();
    if (z.minute && z.stunde) vorn.subVectors(z.minute.position, z.stunde.position);
    if (vorn.length() < 2e-4) {
      _k.setFromObject(eltern).getCenter(vorn);
      eltern.worldToLocal(vorn);
      vorn.subVectors(erster.position, vorn);
      const [x, y, zz] = vorn.toArray().map(Math.abs);
      vorn.set(x > zz ? Math.sign(vorn.x) : 0, 0, x > zz ? 0 : Math.sign(vorn.z));
      if (y > x && y > zz) vorn.set(0, 0, 1);
    }
    vorn.normalize();
    const hoch = new THREE.Vector3(0, 1, 0).addScaledVector(vorn, -vorn.y).normalize(), rechts = new THREE.Vector3().crossVectors(hoch, vorn);
    const liste = [];
    for (const [art, o] of Object.entries(z)) {
      if (art === 'wecken') continue;
      // Die gebaute Stellung verrät die Spitze: der Punkt, der am weitesten von der Achse weg ist.
      let weit = 0, winkel = 0;
      o.updateWorldMatrix(true, true);
      o.traverse((m) => {
        if (!m.isMesh) return;
        const p = m.geometry.attributes.position, rel = o.parent.matrixWorld.clone().invert().multiply(m.matrixWorld);
        for (let i = 0; i < p.count; i++) {
          _a.fromBufferAttribute(p, i).applyMatrix4(rel).sub(o.position);
          const r = _a.dot(rechts), h = _a.dot(hoch), l = Math.hypot(r, h);
          if (l > weit) { weit = l; winkel = Math.atan2(r, h); }
        }
      });
      liste.push({ art, o, basis: o.quaternion.clone(), gebaut: winkel, ist: null });
    }
    return { vorn, liste, o: eltern };
  }
  function stelleUhren(zeit, dt) {
    let was = 0;
    for (const { vorn, liste, o } of uhren.values()) {
      const nah = kamera.position.distanceToSquared(o.getWorldPosition(_b)) < 9;
      for (const z of liste) {
        const soll = 2 * Math.PI * (z.art === 'stunde' ? (zeit / 43200) % 1 : z.art === 'minute' ? (zeit / 3600) % 1 : (Math.floor(zeit) / 60) % 1);
        // Kleine Schritte nur, wenn man sie sehen kann.
        if (z.ist !== null && Math.abs(soll - z.ist) < (nah ? 0.004 : 0.05)) continue;
        z.ist = soll;
        z.o.quaternion.setFromAxisAngle(vorn, -(soll - z.gebaut)).multiply(z.basis);
        was = 1;
      }
    }
    return was;
  }

  // ---------- Pendel ----------
  function neuesPendel(o, u) {
    const achse = new THREE.Vector3(...(ACHSEN[u.achse] ?? ACHSEN.x)), grad = Math.PI / 180;
    const von = (u.winkel_zu ?? -3) * grad, bis = (u.winkel_offen ?? 3) * grad, start = u.zustand === 'offen' ? bis : von;
    return { o, achse, basis: _q.setFromAxisAngle(achse, -start).clone().multiply(o.quaternion), mitte: (von + bis) / 2, weite: (von - bis) / 2, dauer: u.schwingt, zeit: 0 };
  }
  function schwinge(dt) {
    let was = 0;
    for (const p of pendel) {
      if (kamera.position.distanceToSquared(p.o.getWorldPosition(_b)) > 30) continue;
      p.zeit += dt;
      p.o.quaternion.setFromAxisAngle(p.achse, p.mitte + p.weite * Math.cos((2 * Math.PI * p.zeit) / p.dauer)).multiply(p.basis);
      was = 1;
    }
    return was;
  }

  // ---------- Gardinen und Rollläden ----------
  function neuerVorhang(o, u) {
    const a = { x: 'x', y: 'z', z: 'y' }[u.achse] ?? 'x', fest = o.parent.worldToLocal(welt(...u.fest))[a];
    const p0 = o.position[a], s0 = o.scale[a], zu = u.weite_zu ?? 1, offen = u.weite_offen ?? 1, start = u.zustand === 'zu' ? 0 : 1;
    const art = a === 'y' ? 'rollladen' : 'vorhang';
    return {
      an: start === 1, ist: start, rollt: a === 'y', bewegungsart: art, dauern: dauerVon(art), lauf: neuerLauf(start),
      stelle(t) { const w = zu + (offen - zu) * t; o.scale[a] = s0 * w; o.position[a] = fest + (p0 - fest) * w; },
    };
  }

  // ---------- Fernseher ----------
  // Ein ruhiges Abendbild vom See, im Browser gemalt.
  function neuerSchirm(o) {
    let netz = null;
    o.traverse((m) => { if (m.isMesh) netz ??= m; });
    const c = document.createElement('canvas');
    c.width = 320; c.height = 180;
    const bild = new THREE.CanvasTexture(c);
    bild.colorSpace = THREE.SRGBColorSpace;
    bild.flipY = false;
    const ort = _k.setFromObject(o).getCenter(new THREE.Vector3());
    const mitte = o.parent ? _k.setFromObject(o.parent).getCenter(new THREE.Vector3()) : ort;
    const vorn = _a.subVectors(ort, mitte).setY(0);
    if (vorn.length() < 0.005) vorn.set(0, 0, 1);
    const lampe = leuchten.neueLampe({ ort: ort.clone().addScaledVector(vorn.normalize(), 0.35), farbe: 0xb9cfff, kraft: 0.35, raum: raumVon(ort.x, -ort.z) });
    return { netz, dunkel: netz?.material, hell: new THREE.MeshBasicMaterial({ map: bild, toneMapped: false }), g: c.getContext('2d'), bild, zeit: 0, naechstes: 0, lampe };
  }
  function maleSee(g, t) {
    const v = g.createLinearGradient(0, 0, 0, 104);
    for (const [p, f] of [[0, '#3d5f94'], [0.55, '#e79a6c'], [0.85, '#ffd08a'], [1, '#ffe3b0']]) v.addColorStop(p, f);
    g.fillStyle = v; g.fillRect(0, 0, 320, 104);
    g.fillStyle = '#fff2cf'; g.beginPath(); g.arc(214, 84, 13, 0, 7); g.fill();
    for (const [farbe, hoehe, tempo, phase] of [['#8e7f9e', 22, 0.021, 0.4], ['#5f6a84', 14, 0.034, 2.1]]) {
      g.fillStyle = farbe; g.beginPath(); g.moveTo(0, 104);
      for (let x = 0; x <= 320; x += 8) g.lineTo(x, 104 - hoehe * (0.55 + 0.45 * Math.sin(x * tempo + phase)) * (0.7 + 0.3 * Math.sin(x * 0.07 + phase * 3)));
      g.lineTo(320, 104); g.fill();
    }
    const w = g.createLinearGradient(0, 104, 0, 180);
    w.addColorStop(0, '#d99f78'); w.addColorStop(0.35, '#6f7b99'); w.addColorStop(1, '#2c3f5e');
    g.fillStyle = w; g.fillRect(0, 104, 320, 76);
    for (let i = 0; i < 46; i++) {
      const y = 107 + (i * 37) % 70, nah = (y - 104) / 76, x = 214 + Math.sin(i * 12.9 + t * 0.8) * (9 + nah * 46);
      g.fillStyle = `rgba(255, 226, 170, ${0.55 - nah * 0.35})`;
      g.fillRect(x - (4 + nah * 12) / 2, y, 4 + nah * 12, 1 + nah * 1.4);
    }
    const x = ((t * 3.2) % 380) - 30, y = 116 + Math.sin(t * 1.3) * 0.7; // Segelboot
    g.fillStyle = '#f6efe2'; g.beginPath(); g.moveTo(x, y - 24); g.lineTo(x + 13, y - 3); g.lineTo(x, y - 3); g.fill();
    g.fillStyle = '#d9684a'; g.beginPath(); g.moveTo(x - 1.5, y - 20); g.lineTo(x - 9, y - 3); g.lineTo(x - 1.5, y - 3); g.fill();
    g.fillStyle = '#3a2d2a'; g.beginPath(); g.moveTo(x - 12, y - 1.5); g.lineTo(x + 15, y - 1.5); g.lineTo(x + 9, y + 3); g.lineTo(x - 7, y + 3); g.fill();
    g.strokeStyle = '#2b2f3e'; g.lineWidth = 1.1; // Möwen
    for (const [mx, my, k] of [[60, 38, 0], [82, 46, 1], [120, 30, 2]]) {
      const f = Math.sin(t * 5 + k * 2) * 2.2, gx = (mx + t * 4) % 340 - 10;
      g.beginPath(); g.moveTo(gx - 5, my - f); g.quadraticCurveTo(gx - 2, my - 2, gx, my); g.quadraticCurveTo(gx + 2, my - 2, gx + 5, my - f); g.stroke();
    }
  }

  // ---------- In die Hand nehmen ----------
  let hand = null; // { d, eltern, p, q, versatz, radius, rel, dreh, t, soll, weit }
  const schleier = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { dunkel: { value: 0 } },
    vertexShader: 'void main() { gl_Position = vec4( position.xy, 0.9999, 1.0 ); }',
    fragmentShader: 'uniform float dunkel; void main() { gl_FragColor = vec4( 0.02, 0.05, 0.06, dunkel ); }',
  }));
  schleier.frustumCulled = false; schleier.renderOrder = -1000; schleier.layers.set(HAND); schleier.visible = false;
  szene.add(schleier);

  function nimm(d) {
    if (hand) return false;
    const o = d.o, mitte = _k.setFromObject(o).getCenter(new THREE.Vector3()), radius = Math.max(0.012, _k.getSize(_a).length() / 2);
    const h = hand = { d, eltern: o.parent, platz: o.parent.children.indexOf(o), p0: o.position.clone(), q0: o.quaternion.clone(), s0: o.scale.clone(), radius, t: 0, lauf: neuerLauf(0), soll: 1, weit: 1, dreh: new THREE.Quaternion() };
    szene.attach(o);
    h.p = o.position.clone(); h.q = o.quaternion.clone();
    h.versatz = mitte.sub(h.p).applyQuaternion(_q.copy(h.q).invert()).clone();
    h.rel = new THREE.Quaternion();
    const { vorn, oben } = o.userData;
    if (Array.isArray(vorn)) {
      // Das Modell sagt, welche Seite man zuerst sieht und wo an ihr oben ist.
      const v = welt(...vorn).normalize(), r = welt(...(oben ?? [0, 0, 1])).cross(v).normalize();
      h.rel.setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, new THREE.Vector3().crossVectors(v, r), v)).invert();
    } else {
      // Sonst bleibt es so ausgerichtet, wie man es gerade sieht. Flaches zeigt die Oberseite.
      const gier = Math.atan2(-kamera.getWorldDirection(_a).x, -_a.z), flach = _k.getSize(_b).y < 0.5 * Math.max(_b.x, _b.z);
      h.rel.setFromAxisAngle(_b.set(0, 1, 0), -gier).multiply(h.q).premultiply(_q.setFromAxisAngle(_b.set(1, 0, 0), flach ? 1.05 : 0.25));
    }
    h.netze = [];
    o.traverse((m) => { if (m.isMesh && m.layers.mask < 4) { h.netze.push([m, m.receiveShadow, m.layers.mask]); m.layers.set(HAND); m.receiveShadow = false; } });
    szene.traverse((l) => { if (l.isLight) l.layers.enable(HAND); });
    schleier.visible = true;
    zeigeText(d);
    return true;
  }
  function lege(sofort = false) {
    if (!hand) return;
    hand.soll = 0;
    zeigeText(null);
    // Geöffnetes geht vorher wieder zu.
    hand.d.o.traverse((k) => { const t = bewegung.vonObjekt.get(k); if (t) bewegung.stelle(t.name, t.start, sofort); });
    if (sofort) { hand.t = 0; zurueck(); }
  }
  function zurueck() {
    const { d, eltern, p0, q0, s0, netze } = hand;
    eltern.attach(d.o);
    d.o.position.copy(p0); d.o.quaternion.copy(q0); d.o.scale.copy(s0);
    for (const [m, schatten, ebene] of netze) { m.layers.mask = ebene; m.receiveShadow = schatten; }
    schleier.visible = false;
    hand = null;
  }
  function halte(dt) {
    const h = hand, war = h.t;
    if (h.lauf.ziel !== h.soll) plane(h.lauf, 'hand', GREIFEN, h.soll);
    geh(h.lauf, dt);
    h.t = h.lauf.x;
    if (h.t === 0 && h.soll === 0) { zurueck(); return 2; }
    const { t } = h, winkel = Math.tan((kamera.fov * Math.PI) / 360) * Math.min(1, kamera.aspect * 1.15);
    const weit = Math.max(h.radius + kamera.near * 1.6, (h.radius / (winkel * 0.56)) * h.weit);
    _q.copy(kamera.quaternion).multiply(h.dreh).multiply(h.rel);                       // Ziel: Drehung
    _a.set(0, h.radius * 0.18, -weit).applyQuaternion(kamera.quaternion).add(kamera.position).sub(_b.copy(h.versatz).applyQuaternion(_q)); // Ziel: Ort
    h.d.o.quaternion.slerpQuaternions(h.q, _q, t);
    h.d.o.position.lerpVectors(h.p, _a, t);
    schleier.material.uniforms.dunkel.value = 0.5 * t;
    return h.t !== war ? (war === 0 ? 2 : 1) : 0;
  }
  const strahl = new THREE.Raycaster();
  strahl.layers.enable(1); strahl.layers.enable(HAND);

  const karte = document.querySelector('#hand');
  function zeigeText(d) {
    karte.hidden = !d;
    if (!d) return;
    karte.querySelector('strong').textContent = d.titel;
    karte.querySelector('span').textContent = d.text;
  }
  karte.querySelector('button').addEventListener('click', () => lege());

  // ---------- Bedienen ----------
  function klick(d) {
    if (d.art === 'heben') { nimm(d); return; }
    if (d.art === 'ton') {
      if (klang.einmalig(d.ton)) klang.spiele(d.ton);
      else { d.an = !d.an; klang.dauer(d.ton, d.an, d.o.name); }
      return;
    }
    d.an = !d.an;
    if (d.art === 'laeuft') { d.rest = d.an ? d.dauer : 0; if (/Trommel|Wasch/i.test(d.o.name)) klang.dauer('trommel', d.an, d.o.name); }
    if (d.art === 'schirm') { if (d.netz) d.netz.material = d.an ? d.hell : d.dunkel; d.naechstes = 0; leuchten.schalte([d.lampe], d.an); }
  }
  function text(d) {
    if (d.art === 'heben') return `${d.titel} in die Hand nehmen`;
    if (d.art === 'vorhang') return d.rollt ? `${d.titel} ${d.an ? 'herunterlassen' : 'hochziehen'}` : `${d.titel} ${d.an ? 'zuziehen' : 'aufziehen'}`;
    if (d.art === 'schirm') return `${d.titel} ${d.an ? 'ausmachen' : 'anmachen'}`;
    if (d.art === 'laeuft') return `${d.titel} ${d.an ? 'anhalten' : 'starten'}`;
    return { radio: `${d.titel} ${d.an ? 'ausmachen' : 'anmachen'}`, telefon: 'Telefon klingeln lassen', gong: 'Türgong läuten', klingel: 'Klingeln', wecker: 'Wecker klingeln lassen', standuhr: 'Uhr schlagen lassen', spieluhr: 'Spieluhr spielen' }[d.ton] ?? d.titel;
  }

  return {
    vonObjekt, eigene, klick, text, nimm, lege,
    get inHand() { return hand?.d ?? null; },
    // In der Hand lässt sich nur noch anfassen, was am Ding selbst beweglich ist, zum Beispiel der Deckel.
    teilInHand(ursprung, richtung) {
      strahl.set(ursprung, richtung);
      for (let o = strahl.intersectObject(hand.d.o, true)[0]?.object; o && o !== hand.d.o; o = o.parent) { const t = bewegung.vonObjekt.get(o); if (t) return t; }
      return null;
    },
    drehe(dx, dy) { if (hand?.soll) hand.dreh.premultiply(_q.setFromAxisAngle(_a.set(0, 1, 0), dx)).premultiply(_q2.setFromAxisAngle(_b.set(1, 0, 0), dy)); },
    naeher(f) { if (hand) hand.weit = Math.max(0.45, Math.min(1.8, hand.weit * f)); },
    // zeit: Sekunden seit Mitternacht. Ergebnis: 0 ruhig, 1 neu zeichnen, 2 auch der Schatten
    schritt(dt, zeit) {
      let was = Math.max(stelleUhren(((zeit % TAG) + TAG) % TAG, dt), schwinge(dt));
      for (const { l, name } of beiOffen) {
        const an = (bewegung.teile.get(name)?.ist ?? 0) > 0.04;
        if (l.an !== an) leuchten.schalte([l], an);
      }
      for (const d of bewegte) {
        if (d.art === 'vorhang') {
          const soll = d.an ? 1 : 0;
          if (d.ist === soll) continue;
          if (d.lauf.ziel !== soll) plane(d.lauf, d.bewegungsart, d.dauern, soll);
          geh(d.lauf, Math.min(0.1, dt));
          d.ist = d.lauf.x;
          d.stelle(d.ist);
          was = 2;
        } else if (d.art === 'laeuft') {
          if (d.an && (d.rest -= dt) <= 0) klick(d);
          const soll = d.an ? 1 : 0;
          if (!soll && d.tempo === 0) continue;
          d.tempo = d.tempo < soll ? Math.min(1, d.tempo + dt / 1.5) : Math.max(0, d.tempo - dt / 2);
          d.winkel += (dt * d.tempo * 2 * Math.PI) / d.umdrehung;
          d.o.quaternion.setFromAxisAngle(d.achse, d.winkel).multiply(d.basis);
          was = Math.max(was, 1);
        } else if (d.art === 'schirm' && d.an) {
          d.zeit += dt;
          if (d.zeit < d.naechstes) continue;
          d.naechstes = d.zeit + 0.1;
          maleSee(d.g, d.zeit);
          d.bild.needsUpdate = true;
          was = Math.max(was, 1);
        }
      }
      if (hand) was = Math.max(was, halte(dt), 1);
      return was;
    },
    // Zweiter Durchgang nur für das Ding in der Hand, mit eigenem ruhigen Licht von links oben.
    zeichne(renderer, sonne, himmel, buendel) {
      if (!hand) return;
      const alt = [szene.background, szene.environmentIntensity, sonne.intensity, himmel.intensity];
      _a.copy(sonne.position); _b.copy(sonne.target.position);
      const farbe = sonne.color.getHex(), f2 = himmel.color.getHex(), f3 = himmel.groundColor.getHex();
      szene.background = null; szene.environmentIntensity = 0.55;
      sonne.intensity = 1.5; sonne.color.set(0xfff1dc);
      himmel.intensity = 1; himmel.color.set(0xffffff); himmel.groundColor.set(0xd8c8b4);
      sonne.target.position.copy(hand.d.o.position);
      sonne.position.set(-1.4, 2, 2.6).applyQuaternion(kamera.quaternion).add(hand.d.o.position);
      kamera.layers.set(HAND);
      buendel.hand(true);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(szene, kamera);
      renderer.autoClear = true;
      buendel.hand(false);
      kamera.layers.set(0);
      sonne.position.copy(_a); sonne.target.position.copy(_b); sonne.color.set(farbe); himmel.color.set(f2); himmel.groundColor.set(f3);
      [szene.background, szene.environmentIntensity, sonne.intensity, himmel.intensity] = alt;
    },
    // Alles aus: beim Wechsel zwischen Wohnung und Simulation
    ruhe() { lege(true); for (const d of vonObjekt.values()) if (d.an && (d.art === 'schirm' || d.art === 'laeuft' || d.art === 'ton')) klick(d); },
  };
}
