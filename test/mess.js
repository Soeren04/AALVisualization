// Messhilfe für die Figur: fährt die echte Seite mit scrollTo ab und schreibt je Bild mit, was der Körper macht.
import { FILM } from '../js/sim/film.js?v=1aed809e8e';
export function neuerMesser(f = window) {
  const w = f.wohnung, fig = w.simulation.figur, k = fig.koerper, K = k.knochen, V = w.kamera.position.constructor;
  let T = f.performance.now(), saat = 5;
  const zufall = () => (saat = (saat * 16807) % 2147483647) / 2147483647;
  const ort = (n, v = new V()) => v.setFromMatrixPosition(K[n].matrixWorld), v = (n) => ort(n);
  const LANG = {}; for (const s of ['l', 'r']) LANG[s] = v(`thigh_${s}`).distanceTo(v(`calf_${s}`)) + v(`calf_${s}`).distanceTo(v(`foot_${s}`));
  const anfang = (nr) => { let a = 0.35; for (let i = 0; i < nr; i++) a += 2.65 + (FILM[i].vor ?? 0) + (FILM[i].laenger ?? 0); return a; };
  const nr = (id) => FILM.findIndex((s) => s.id === id);
  let alt = null;
  function stand(dt) {
    const l = k.laeufer, s = { t: T, dt, x: k.huelle.position.x, z: k.huelle.position.z, r: k.huelle.rotation.y, liegt: fig.liegt, da: k.deckkraft * (fig.gruppe.visible ? 1 : 0), sek: w.simulation.film?.sek, szene: w.simulation.film?.szene.id, clip: k.oben().name, ct: k.oben().t };
    s.bein = Math.max(...['l', 'r'].map((a) => v(`thigh_${a}`).distanceTo(v(`foot_${a}`)) / LANG[a]));
    s.fehl = Math.max(...k.fuss.map((q) => Math.hypot(q.dx, q.dz)));
    s.fuss = ['l', 'r'].map((a) => v(`foot_${a}`)); s.kopf = v('head'); s.becken = v('pelvis');
    s.ft = fig.filmzeit?.t; s.plan = fig.filmzeit?.plan.szene.id;
    if (alt && alt.plan === s.plan && alt.da > 0.05) {
      s.weit = Math.max(...['pelvis', 'head', 'hand_l', 'hand_r', 'foot_l', 'foot_r'].map((n) => v(n).distanceTo(alt.punkte[n])));
      const dx = s.x - alt.x, dz = s.z - alt.z, d = Math.hypot(dx, dz);
      s.v = d / dt; s.fw = alt.ft; s.vorn = d > 1e-4 ? (dx * Math.sin(s.r) + dz * Math.cos(s.r)) / d : null;
    }
    s.punkte = Object.fromEntries(['pelvis', 'head', 'hand_l', 'hand_r', 'foot_l', 'foot_r'].map((n) => [n, v(n)]));
    alt = s;
    return s;
  }
  const dts = { gleich: () => 1 / 60, ruckelt: () => 0.016 + zufall() ** 2 * 0.084, zaeh: () => 0.05 };
  const bild = (dt) => { T += dt * 1000; w.bildschritt(T); return stand(dt); };
  // von, bis: Bildschirmhöhen ab dem Anfang der Szene. tempo: Bildschirmhöhen je Sekunde. nach: so viele Sekunden läuft es danach ohne Scrollen weiter
  async function rolle(id, { von = 0, bis = 2.65 + (FILM[nr(id)].vor ?? 0) + (FILM[nr(id)].laenger ?? 0), tempo = 0.6, takt = 'ruckelt', nach = 3, je = null, ruck = false } = {}) {
    const a = anfang(nr(id)), aus = [], d = dts[takt], richtung = Math.sign(bis - von);
    f.scrollTo(0, (a + von) * f.innerHeight); for (let i = 0; i < 60; i++) bild(0.05);
    alt = null;
    let u = von, ruhe = 0, t0 = performance.now();
    while (richtung * (bis - u) > 0 || ruhe < nach) {
      const dt = d();
      if (richtung * (bis - u) > 0) { u += richtung * tempo * dt; if (richtung * (u - bis) > 0) u = bis; } else ruhe += dt;
      f.scrollTo(0, (a + (ruck ? Math.round(u * 8) / 8 : u)) * f.innerHeight); // ruck: wie ein Mausrad in Rasten
      const s = bild(dt); s.u = u; aus.push(s); je?.(s, aus.length);
      if (performance.now() - t0 > 38000) { aus.abgebrochen = true; break; }
      if (aus.length % 20 === 0) await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
    }
    return aus;
  }
  const urteil = (b) => {
    const da = b.filter((s) => s.da > 0.05 && s.weit !== undefined), m = (g) => da.reduce((a, s) => Math.max(a, g(s) ?? 0), 0);
    return { bilder: b.length, bein: +m((s) => (s.liegt || /^bett|sitz|boden|stuerz/.test(s.clip) ? 0 : s.bein)).toFixed(3), fussfehler: +m((s) => s.fehl).toFixed(3), tempo: +m((s) => s.v).toFixed(2), weit: +m((s) => s.weit).toFixed(3), glied: +m((s) => s.weit / s.dt).toFixed(2), rueckwaerts: da.filter((s) => s.clip === 'gang' && s.v > 0.08 && s.vorn < 0.2).length, blendet: da.filter((s) => s.da < 0.95).length, abgebrochen: !!b.abgebrochen };
  };
  // Kontaktbogen: schneidet um die Figur herum aus
  function bogen(spalten = 8, breite = 200, hoehe = 260) {
    const c = f.document.createElement('canvas'), g = c.getContext('2d'); let n = 0; const bilder = [];
    return {
      nimm(text = '', masse = 1.3, mitte = null) {
        const e = w.renderer.domElement, p = (mitte ?? v('pelvis')).clone().project(w.kamera), W = e.width, H = e.height, abst = w.kamera.position.distanceTo(v('pelvis')), hh = (masse * 2 / (2 * abst * Math.tan(w.kamera.fov * Math.PI / 360))) * H, ww = hh * breite / hoehe;
        const b = f.document.createElement('canvas'); b.width = breite; b.height = hoehe; const h = b.getContext('2d'); h.fillStyle = '#000'; h.fillRect(0, 0, breite, hoehe);
        h.drawImage(e, (p.x + 1) / 2 * W - ww / 2, (1 - p.y) / 2 * H - hh / 2, ww, hh, 0, 0, breite, hoehe);
        h.fillStyle = '#fffc'; h.fillRect(0, 0, breite, 15); h.fillStyle = '#000'; h.font = '11px sans-serif'; h.fillText(text, 3, 11); bilder.push(b); n++;
      },
      async lege(name) {
        c.width = spalten * breite; c.height = Math.ceil(bilder.length / spalten) * hoehe; bilder.forEach((b, i) => g.drawImage(b, (i % spalten) * breite, Math.floor(i / spalten) * hoehe));
        const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85)); await fetch(`/${name}.jpg`, { method: 'POST', body: blob }); return [name, bilder.length];
      },
    };
  }
  // Eigene Kamera für eine Nahaufnahme, zeichnet ohne die Seite
  function nah(von, nach, fov = 35) {
    const c = w.kamera, alt = [c.position.clone(), c.quaternion.clone(), c.fov, c.near];
    c.position.copy(von); c.lookAt(nach); c.fov = fov; c.near = 0.05; c.clearViewOffset(); c.updateProjectionMatrix(); c.updateMatrixWorld(true); w.buendel.gleicheAb(false);
    w.renderer.render(w.szene, c);
    return () => { c.position.copy(alt[0]); c.quaternion.copy(alt[1]); c.fov = alt[2]; c.near = alt[3]; c.updateProjectionMatrix(); };
  }
  // Was steht zwischen Kamera und Margarete? Strahlen zu Kopf, Schultern, Becken, Knien und Händen. Ergebnis: Name -> Anteil der Strahlen
  const strahl = w.auge, Box = w.teile[0].box.constructor, wurzel = (o) => { let n = o.name; for (; o && o !== w.szene; o = o.parent) { if (o === fig.bild || o.isSprite) return null; if (/^(MOEBEL|DETAIL|GERAET|WAND|STURZ|TUER|FENSTER|DECKE|BODEN)_/.test(o.name)) n = o.name; } return n || '?'; };
  let netze = null;
  function verdeckt() {
    strahl.layers.enable(1);
    if (!netze) { netze = []; w.szene.traverse((o) => { if (o.isMesh && !o.isBatchedMesh && !o.isInstancedMesh && o.geometry?.attributes.position) { const n = wurzel(o); if (n && /^(MOEBEL|DETAIL|GERAET|WAND|STURZ|TUER|FENSTER)_/.test(n)) netze.push([o, n]); } }); netze = netze.map(([o, n]) => ({ o, n })); }
    const [x0, y0, x1, y1] = w.lage().schnitt, von = w.kamera.position, aus = {}, da = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; }, nur = netze.filter(({ o }) => da(o)), namen = new Map(nur.map(({ o, n }) => [o, n])), alle = nur.map(({ o }) => o);
    const ziele = ['head', 'spine_03', 'upperarm_l', 'upperarm_r', 'pelvis', 'calf_l', 'calf_r', 'hand_l', 'hand_r'].map((n) => v(n));
    let zu = 0;
    for (const z of ziele) {
      const r = z.clone().sub(von), weit = r.length(); strahl.set(von, r.normalize()); strahl.near = 0.1; strahl.far = weit - 0.12;
      const h = strahl.intersectObjects(alle, false).find(({ point: q, object: o }) => q.x > x0 && q.x < x1 && -q.z > y0 && -q.z < y1 && ![o.material].flat().every((m) => m.transparent || m.transmission > 0));
      if (h) { zu++; const n = namen.get(h.object); aus[n] = (aus[n] ?? 0) + 1; }
    }
    return { zu: zu / ziele.length, was: aus };
  }
  // ---------- Griffe und Blätter ----------
  // Ihr Körper als Kapseln: [Knochen, Knochen, Halbmesser, von, bis]. Hand und Handgelenk fehlen, die dürfen an das Teil heran.
  const KAPSELN = [['pelvis', 'spine_03', 0.13], ['spine_03', 'head', 0.07], ['thigh_l', 'calf_l', 0.085], ['thigh_r', 'calf_r', 0.085], ['calf_l', 'foot_l', 0.06], ['calf_r', 'foot_r', 0.06], ['upperarm_l', 'lowerarm_l', 0.045], ['upperarm_r', 'lowerarm_r', 0.045], ['lowerarm_l', 'hand_l', 0.035, 0, 0.75], ['lowerarm_r', 'hand_r', 0.035, 0, 0.75]];
  const M4 = w.kamera.matrixWorld.constructor, _a = new V(), _b = new V(), _p = new V();
  // Ein bewegliches Teil mit seinem Quader, in den eigenen Achsen
  function neuesTeil(name) {
    const t = w.bewegung.teile.get(name), box = new Box(), inv = new M4();
    t.o.updateWorldMatrix(true, true); inv.copy(t.o.matrixWorld).invert();
    t.o.traverse((o) => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(new M4().multiplyMatrices(inv, o.matrixWorld))); });
    return { name, t, box, inv };
  }
  // Kleinster Abstand ihres Körpers zum Teil in Metern, negativ: Es steckt in ihr.
  function luft(teil, ohne = null) { // ohne: ein Körperteil, das anfassen darf
    let m = 9, wo = ''; teil.t.o.updateWorldMatrix(true, false); teil.inv.copy(teil.t.o.matrixWorld).invert();
    for (const [n1, n2, r, von = 0, bis = 1] of KAPSELN) { if (n1 === ohne) continue; _a.copy(v(n1)).applyMatrix4(teil.inv); _b.copy(v(n2)).applyMatrix4(teil.inv); for (let i = 0; i <= 6; i++) { const d = teil.box.distanceToPoint(_p.lerpVectors(_a, _b, von + ((bis - von) * i) / 6)) - r; if (d < m) { m = d; wo = n1; } } }
    return [m, wo];
  }
  // Nur Figur und Wohnung, ohne zu zeichnen
  const leicht = (dt) => { T += dt * 1000; w.simulation.schritt(dt); w.bewegung.schritt(dt); w.szene.updateMatrixWorld(); };
  const luftholen = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
  // Sieht zu, wie sie ein Teil bewegt. griff: Funktion, die sagt, wo der Griff ist. Ergebnis: größter Abstand der Handfläche, engste Stelle am Blatt
  async function beobachte(teil, griff, { bis, sek = 60, dt = 1 / 30, je = null }) {
    const e = { auf: 0, abstand: 0, ohne: 0, bilder: 0, luft: 9, luftWo: '', t: 0 }; let war = teil.t.lauf.x;
    for (let i = 0; e.t < sek && !bis(); i++) {
      leicht(dt); e.t += dt; if (i % 60 === 0) await luftholen();
      const a = teil.t.lauf.x, regt = Math.abs(a - war) > 1e-5; war = a; e.auf = Math.max(e.auf, a);
      if (regt) {
        const g = k.stapel().findLast((s) => s.griff?.flaeche)?.griff, d = g ? k.knochen[`hand_${g.seite}`].localToWorld(_p.copy(g.flaeche)).distanceTo(griff()) : 9;
        e.bilder++; if (d > 0.1) e.ohne++; else e.abstand = Math.max(e.abstand, d);
      }
      if (a > 0.01 || regt) { const [m, wo] = luft(teil); if (m < e.luft) { e.luft = m; e.luftWo = wo; } }
      je?.(e, a, regt);
    }
    e.zu = teil.t.ist === 0; return e;
  }
  // Wie viel Platz ist um einen Punkt im Grundriss? Abstand zur nächsten Wand, zum nächsten Möbel und zum nächsten Türblatt, negativ: mittendrin
  const bis = ([x0, y0, x1, y1], x, y) => { const dx = Math.max(x0 - x, x - x1), dy = Math.max(y0 - y, y - y1); return dx > 0 || dy > 0 ? Math.hypot(Math.max(0, dx), Math.max(0, dy)) : Math.max(dx, dy); };
  const platzUm = (x, y) => { let fest = 9, blatt = 9; for (const r of w.sperren) fest = Math.min(fest, bis(r, x, y)); for (const [x0, y0, x1, y1] of w.bewegung.sperren({ x: 99, y: 99 })) blatt = Math.min(blatt, Math.hypot((x0 + x1) / 2 - x, (y0 + y1) / 2 - y) - 0.02); return { fest, blatt }; };
  // Lässt sie gehen und misst dabei. los: schickt sie, fertig: ist sie da?
  async function geheMit(los, fertig, { sek = 60, dt = 1 / 30, je = null } = {}) {
    const e = { fest: 9, blatt: 9, wo: null, woBlatt: null, t: 0, schnell: 0, rueck: 0 }, l = k.laeufer; los(); let x = l.x, z = l.z;
    while (e.t < sek) {
      leicht(dt); e.t += dt; if (Math.round(e.t / dt) % 60 === 0) await luftholen();
      const d = Math.hypot(l.x - x, l.z - z);
      if (d > 1e-4 && !fig.sitzt) {
        const p = platzUm(l.x, -l.z), hier = [+l.x.toFixed(2), +(-l.z).toFixed(2)];
        if (p.fest < e.fest) { e.fest = p.fest; e.wo = hier; } if (p.blatt < e.blatt) { e.blatt = p.blatt; e.woBlatt = hier; }
        e.schnell = Math.max(e.schnell, d / dt); if (d / dt > 0.1 && ((l.x - x) * Math.sin(l.r) + (l.z - z) * Math.cos(l.r)) / d < 0.2) e.rueck++;
      }
      je?.(l, d); x = l.x; z = l.z;
      if (e.t > 0.2 && fertig()) { e.da = true; break; }
    }
    return e;
  }
  return { platzUm, geheMit, neuesTeil, luft, leicht, luftholen, beobachte, verdeckt, w, k, fig, FILM, anfang, nr, rolle, urteil, bogen, bild, nah, v, V, stand, get T() { return T; } };
}
