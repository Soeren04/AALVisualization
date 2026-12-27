// Margarete als richtige Figur: Skelett, Bewegungen und alles, was sie an die Wohnung anpasst.
// Die Bewegungen stehen mit ihren Maßen im Modell (scene.userData.clips, Achsen wie in Blender: x links von ihr, -y vor ihr, z hoch).
// Wo eine Hand hinfasst, wann die Tür aufgeht und wie lang etwas dauert, kommt von dort. Eine neue Fassung der Datei wirkt ohne Änderung hier.
// Drei Schichten je Bild: Bewegungen mischen, Füße am Boden festhalten, Hand und Kopf zum Ziel führen.
import * as THREE from 'three';
import { neuerLaeufer, winkel, TEMPO } from './gang.js?v=4bc7e20309';
import { ungeschnitten } from './effekte.js?v=4bc7e20309';

const V = THREE.Vector3, Q = THREE.Quaternion, HOCH = new V(0, 1, 0);
const weich = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (6 * x - 15) + 10));
const eng = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------- Skelett von Hand nachführen ----------
const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _e = new V(), _q = new Q(), _p = new Q(), _r = new Q();
// Dreht einen Knochen um eine Achse der Welt.
function drehe(knochen, dreh) {
  knochen.parent.getWorldQuaternion(_p);
  knochen.quaternion.premultiply(_p).premultiply(dreh).premultiply(_p.invert()).normalize();
  knochen.updateWorldMatrix(false, true);
}
const ortVon = (k, ziel) => ziel.setFromMatrixPosition(k.matrixWorld);
const bogen = (u, v) => Math.acos(eng(u.dot(v), -1, 1));
// Zwei Knochen und ihr Ende (Hüfte, Knie, Knöchel oder Schulter, Ellenbogen, Hand): Das Ende kommt nach ziel, das Gelenk bleibt in seiner Ebene.
function beuge(oben, mitte, ende, ziel) {
  const a = ortVon(oben, _a), b = ortVon(mitte, _b), c = ortVon(ende, _c), l1 = a.distanceTo(b), l2 = b.distanceTo(c), l = eng(a.distanceTo(ziel), 0.05, l1 + l2 - 0.004);
  const ab = _d.subVectors(b, a).normalize(), ac = _e.subVectors(c, a).normalize(), achse = new V().crossVectors(ac, ab);
  if (achse.lengthSq() < 1e-8) return;
  achse.normalize();
  const w0 = bogen(ac, ab), w1 = Math.acos(eng((l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), -1, 1));
  const cb = new V().subVectors(c, b).normalize(), k0 = bogen(ab.clone().negate(), cb), k1 = Math.acos(eng((l1 * l1 + l2 * l2 - l * l) / (2 * l1 * l2), -1, 1));
  drehe(oben, _q.setFromAxisAngle(achse, w1 - w0));
  drehe(mitte, _q.setFromAxisAngle(achse, k1 - k0));
  _q.setFromUnitVectors(ortVon(ende, _c).sub(ortVon(oben, _a)).normalize(), _d.subVectors(ziel, _a).normalize());
  drehe(oben, _q);
}
// Setzt die Lage eines Knochens in der Welt.
function richte(knochen, welt) { knochen.parent.getWorldQuaternion(_p); knochen.quaternion.copy(_p.invert()).multiply(welt); knochen.updateWorldMatrix(false, true); }

// ---------- Figur ----------
// gltf: das geladene Modell
export function neuerKoerper(gltf) {
  const wurzel = gltf.scene, info = wurzel.userData.clips ?? {};
  // Bleibt ein Knochen in einem Clip in Ruhelage, fehlt er dort. Dann hielte sie die Hände beim Gehen noch so wie zuletzt am Herd oder am Schrank. Also bekommt jeder Clip auch seine ruhenden Knochen.
  const ruhe = new Map(), bewegt = new Set(gltf.animations.flatMap((c) => c.tracks.map((t) => t.name)));
  wurzel.traverse((o) => { if (o.isBone) ruhe.set(`${o.name}.quaternion`, o.quaternion.toArray()); });
  const clips = new Map(gltf.animations.map((c) => {
    if (c.name.startsWith('gesicht_')) return [c.name, c];
    const da = new Set(c.tracks.map((t) => t.name)), fehlt = [...ruhe].filter(([n]) => !da.has(n) && bewegt.has(n));
    return [c.name, new THREE.AnimationClip(c.name, c.duration, [...c.tracks, ...fehlt.map(([n, q]) => new THREE.QuaternionKeyframeTrack(n, [0], q))])];
  }));
  const huelle = new THREE.Group(), knochen = {}, netze = [], stoffe = [], mischer = new THREE.AnimationMixer(wurzel);
  huelle.add(wurzel); huelle.visible = false;
  wurzel.traverse((o) => {
    if (o.isBone) knochen[o.name] = o;
    if (!o.isMesh) return;
    o.frustumCulled = false; o.castShadow = o.receiveShadow = true;
    o.material = ungeschnitten(o.material.clone()); stoffe.push(o.material);
    netze.push(o);
  });
  const K = knochen;
  const dauer = (n) => clips.get(n)?.duration ?? 0, hat = (n) => clips.has(n);
  // Ein Punkt aus den Angaben eines Clips, in ihren Achsen: links, hoch, vorn
  const punkt = ([x, y, z]) => new V(x, z, -y);

  // ---------- Stapel der Bewegungen ----------
  // Jede neue Bewegung legt sich weich über die alten. Darunter fällt weg, was nicht mehr zu sehen ist. So springt nichts, auch nicht mitten im Wechsel.
  const vorrat = new Map();
  function aktion(name) {
    const liste = vorrat.get(name) ?? vorrat.set(name, []).get(name);
    let a = liste.find((x) => !x.belegt);
    if (!a) { const clip = liste.length ? clips.get(name).clone() : clips.get(name); a = { handlung: mischer.clipAction(clip), name, belegt: false }; a.handlung.setEffectiveWeight(0); liste.push(a); }
    a.belegt = true; a.handlung.reset().play(); a.handlung.paused = false; a.handlung.timeScale = 0;
    return a;
  }
  const lasse = (a) => { a.belegt = false; a.handlung.stop(); };
  // GANG ist die Mischung aus Stehen, Gehen und Drehen, sie läuft unter allem.
  const GANG = ['stehen', 'gehen', 'drehen_links', 'drehen_rechts'].filter(hat).map((n) => ({ ...aktion(n), t: 0, g: n === 'stehen' ? 1 : 0 }));
  const gangart = Object.fromEntries(GANG.map((g) => [g.name, g]));
  let stapel = [{ name: 'gang', u: 1, lang: 0.4 }];
  const oben = () => stapel.at(-1);
  // ab: Sekunde im Clip, ueber: Dauer des Wechsels, folgt: was nach dem Ende kommt, tempo: Faktor
  // hand: () => Ort in der Welt, an den die Hand soll, bei einem Griff immer dort, wo er gerade ist. seite 'l' oder 'r', beide: die andere Hand geht mit
  function spiele(name, { ab = 0, ueber = 0.4, folgt = null, tempo = 1, hand = null, seite, beide = false } = {}) {
    if (name !== 'gang' && !hat(name)) name = 'gang';
    const o = oben();
    if (o.name === name && (name === 'gang' || info[name]?.schleife)) { o.folgt = folgt; o.tempo = tempo; return o; }
    const s = { name, naht: NAHT.test(name), t: ab, u: ueber ? 0 : 1, lang: ueber || 1, folgt, tempo, schleife: !!info[name]?.schleife, a: name === 'gang' ? null : aktion(name), griff: hand && greift(name, { ziel: hand, seite, beide }) };
    stapel.push(s);
    return s;
  }
  // Wann die Hand am Ziel sein muss, sagt der Clip. Davor und danach geht sie weich in seine eigene Bewegung über.
  function greift(name, g) {
    const i = info[name] ?? {}, d = dauer(name), soll = ziel(name) ?? ziel(name.replace(/_(an|aus)$/, '')), [von, bis] = i.haelt ?? i.gedrueckt ?? (i.klinke ? [i.klinke_ab, i.hand_los - 0.06] : [d * 0.4, d * 0.6]);
    if (!soll) return null;
    const gewicht = i.schleife ? () => 1 : /_an$/.test(name) ? (t) => weich((t - 0.25 * d) / (0.7 * d)) : /_aus$/.test(name) ? (t) => 1 - weich(t / (0.6 * d))
      : (t) => weich((t - von + 0.75) / 0.7) * (1 - weich((t - bis) / (i.klinke ? 0.3 : 0.55)));
    return { ...g, seite: g.seite ?? (/_l$/.test(name) ? 'l' : 'r'), soll, gewicht, von, bis, flaeche: g.beide ? null : flaechen.get(name) ?? null };
  }
  // Mehrere hintereinander. Der letzte bleibt, wenn er eine Schleife ist, sonst folgt wieder der Gang.
  function reihe([erster, ...rest], wahl = {}) { const s = spiele(erster, { ...wahl, folgt: rest.length ? rest : null }); s.wahl = wahl; return s; }
  const vorbei = (s) => !s.schleife && s.name !== 'gang' && (s.tempo < 0 ? s.t <= 1e-3 : s.t >= dauer(s.name) - (s.naht ? 1e-4 : 0.28));

  // Beim Scrollen steht jede Haltung fest. liste: [{ clip, name, t, g }], unten zuerst, oder null: Der Stapel läuft wieder von selbst.
  let gestellt = null;
  function stelleHaltung(liste, gang) {
    if (!liste) { if (gestellt) { gestellt = null; for (const s of stapel) if (s.a) lasse(s.a); stapel = [{ name: 'gang', u: 1, lang: 0.4 }]; } return; }
    const neu = liste.map((x) => {
      let s = gestellt && stapel.find((y) => y.clip === x.clip);
      if (!s) { const w = x.clip.w ?? {}, schleife = !!info[x.name]?.schleife; s = { name: x.name, clip: x.clip, u: 1, lang: 1, t: x.t, tempo: 1, naht: false, schleife, a: x.name === 'gang' ? null : aktion(x.name), griff: x.clip.griff ? greift(x.name, x.clip.griff()) : null }; }
      if (!s.schleife) s.t = x.t; // Schleifen laufen in Echtzeit weiter, sie atmet auch, wenn niemand scrollt.
      s.g = x.g;
      return s;
    });
    for (const s of stapel) if (s.a && !neu.includes(s)) lasse(s.a);
    stapel = neu; gestellt = { gang };
  }
  function mische(dt) {
    const o = oben();
    if (gestellt) {
      for (const s of stapel) if (s.schleife) s.t = (s.t + dt) % dauer(s.name);
      return gewichte();
    }
    if (vorbei(o)) { if (o.folgt?.length) reihe(o.folgt, { ...o.wahl, ab: 0, ueber: o.naht ? 0.12 : 0.28 }); else if (o.folgt !== 'halten') spiele('gang', { ueber: 0.28 }); }
    let rest = 1;
    for (let i = stapel.length - 1; i >= 0; i--) {
      const s = stapel[i];
      s.u = Math.min(1, s.u + dt / s.lang);
      s.g = i ? rest * weich(s.u) : rest;
      rest -= s.g;
      if (s.a) {
        const lang = dauer(s.name);
        if (!s.fest) s.t += dt * s.tempo;
        s.t = s.schleife ? ((s.t % lang) + lang) % lang : eng(s.t, 0, lang);
      }
      if (rest <= 1e-4 && i) { for (const alt of stapel.splice(0, i)) if (alt.a) lasse(alt.a); break; }
    }
    return gewichte();
  }
  function gewichte() {
    const boden = stapel.filter((s) => s.name === 'gang').reduce((a, s) => a + s.g, 0);
    for (const g of GANG) { g.handlung.time = g.t; g.handlung.setEffectiveWeight(g.g * boden); }
    for (const s of stapel) if (s.a) { s.a.handlung.time = s.t; s.a.handlung.setEffectiveWeight(s.g); }
    return boden;
  }

  // ---------- Gang ----------
  const l = neuerLaeufer(), takt = dauer('gehen') || 1, gehtempo = info.gehen?.tempo ?? TEMPO;
  function stelleGang(dt) {
    if (gestellt) { // Die Spur kennt Takt und Anteil schon.
      const [a, b, f] = gestellt.gang;
      for (const g of GANG) { if (g === gangart.stehen) { g.t = (g.t + dt) % dauer('stehen'); continue; } const [ta, ga] = a[g.name], [tb, gb] = b[g.name], lang = dauer(g.name); g.t = (ta + (((tb - ta + lang * 1.5) % lang) - lang / 2) * f + lang) % lang; g.g = ga + (gb - ga) * f; }
      if (gangart.stehen) gangart.stehen.g = Math.max(0, 1 - GANG.reduce((x, g) => x + (g === gangart.stehen ? 0 : g.g), 0));
      return;
    }
    schreite(dt, l, GANG, gangart);
  }
  // spur: [{ v, w, weg, dreh }, ...] im Abstand dt. Jede Stelle bekommt { Name: [Sekunde im Clip, Anteil] }.
  function gangspur(spur, dt) {
    const liste = GANG.map((g) => ({ name: g.name, anfang: g.anfang, t: g === gangart.gehen ? anfang : 0, g: g === gangart.stehen ? 1 : 0 })), art = Object.fromEntries(liste.map((g) => [g.name, g]));
    for (const s of spur) { schreite(dt, s, liste, art); s.gang = Object.fromEntries(liste.map((g) => [g.name, [g.t, g.g]])); }
  }
  // Dasselbe Bild für Bild, wenn sie beim Hochscrollen zurückgeht. ab: Schrittstand, aus dem es weitergeht
  function gangfolge(ab) {
    const liste = GANG.map((g) => ({ name: g.name, anfang: g.anfang, t: ab[g.name][0], g: ab[g.name][1] })), art = Object.fromEntries(liste.map((g) => [g.name, g]));
    return (dt, s) => { schreite(dt, s, liste, art); return Object.fromEntries(liste.map((g) => [g.name, [g.t, g.g]])); };
  }
  function schreite(dt, l, GANG, gangart) {
    // Schrittlänge und Takt wachsen beide mit der Wurzel des Tempos, so passt beides zum Weg und kein Fuß rutscht.
    const geht = Math.min(1, Math.sqrt(l.v / gehtempo)), links = l.w > 0, w = Math.abs(l.w) * 180 / Math.PI;
    const d = links ? gangart.drehen_links : gangart.drehen_rechts, grad = info[d?.name]?.grad_je_sekunde ?? 64, dreht = l.v < 0.02 ? Math.min(1, Math.sqrt(w / grad)) : 0;
    if (gangart.gehen) {
      if (geht < 0.02 && gangart.gehen.g < 0.02) gangart.gehen.t = anfang; // immer mit demselben Schritt los
      gangart.gehen.t = (gangart.gehen.t + (geht > 0.02 ? l.weg / gehtempo / geht : 0) + takt) % takt;
    }
    if (d && dreht < 0.02 && d.g < 0.02) d.t = d.anfang ?? 0;
    if (d) d.t = (d.t + (dreht > 0.02 ? Math.abs(l.dreh) * 180 / Math.PI / grad / dreht : 0)) % dauer(d.name);
    const nahe = 1 - Math.exp(-dt * 16);
    for (const g of GANG) {
      const soll = g === gangart.gehen ? geht : g === d ? dreht : 0;
      if (g === gangart.stehen) g.t = (g.t + dt) % dauer('stehen'); else g.g = g === gangart.gehen && l.v > 0 ? soll : g.g + (soll - g.g) * (g === d && soll > g.g ? 1 - Math.exp(-dt * 7) : nahe);
      if (g.g < 1e-3 && !soll) g.g = 0;
    }
    if (gangart.stehen) gangart.stehen.g = Math.max(0, 1 - GANG.reduce((a, g) => a + (g === gangart.stehen ? 0 : g.g), 0));
  }

  // ---------- Füße ----------
  // Solange der Ballen am Boden ist, bleibt der Fuß, wo er steht. Beim Abheben verliert sich der Unterschied, im Stand mit einem kleinen Nachsetzen.
  const fuss = ['l', 'r'].map((s) => ({ s, huefte: K[`thigh_${s}`], knie: K[`calf_${s}`], fuss: K[`foot_${s}`], ballen: K[`ball_${s}`], fest: false, x: 0, z: 0, r: 0, dx: 0, dz: 0, dr: 0, hebt: 0, hub: 0, frei: 0, hoeher: 0, ruht: 0 }));
  let ballenhoehe = 0, anfang = 0;
  const gier = (k) => { k.getWorldQuaternion(_q); _d.set(0, 1, 0).applyQuaternion(_q); return Math.atan2(_d.x, _d.z); }; // Knochen zeigen entlang y
  const loese = () => { for (const f of fuss) Object.assign(f, { fest: false, dx: 0, dz: 0, dr: 0, hebt: 0, hub: 0, frei: 0, hoeher: 0, ruht: 0, b: null }); };
  const hebe = (f, mal = 1) => Object.assign(f, { fest: false, hebt: 1, vx: f.dx, vz: f.dz, vr: f.dr, hoch: mal * eng(f.fehler * 0.35, 0.012, 0.035) });
  function halteFuesse(dt, boden) {
    const geht = l.v > 0.02 || l.w !== 0;
    for (const f of fuss) {
      const b = ortVon(f.ballen, new V()), r = gier(f.ballen), eilt = f.b && dt ? Math.hypot(b.x - f.b.x, b.z - f.b.z) / dt : 0;
      const unten = b.y - tief < ballenhoehe + 0.012 && (f.fest || l.v < 0.02 || eilt < 0.3 + 0.45 * l.v); // streicht er noch dicht über den Boden, steht er nicht
      if (f.hebt > 0) { // kleiner Schritt im Stand
        f.hebt = Math.max(0, f.hebt - (dt * Math.max(1, l.eile ?? 1)) / 0.42);
        const n = weich(1 - f.hebt); f.dx = f.vx * (1 - n); f.dz = f.vz * (1 - n); f.dr = f.vr * (1 - n);
        f.hub = f.hoch * Math.sqrt(Math.max(0, Math.sin(Math.PI * n)));
        if (!f.hebt) { f.fest = false; f.hub = 0; }
      } else if (unten && boden > 0.01) {
        if (!f.fest) { f.fest = true; f.x = b.x + f.dx; f.z = b.z + f.dz; f.r = r + f.dr; }
        f.dx = f.x - b.x; f.dz = f.z - b.z; f.dr = winkel(f.r - r);
      } else if (f.fest && l.v < 0.3 && f.fehler > 0.03) hebe(f, 0.8); // aus dem Stand heraus ein deutlicher Schritt
      else { f.fest = false; const n = Math.exp(-dt * 11); f.dx *= n; f.dz *= n; f.dr *= n; }
      // Ein Fuß, der nach vorn geht, hebt sich vom Boden ab, auch wenn der Clip ihn im halben Schritt flach führt.
      const hoch = b.y - tief - ballenhoehe, soll = f.fest || !geht ? 0 : Math.max(0, FREI - hoch - f.hub) * weich((eilt - 0.15) / 0.4);
      f.frei += (soll - f.frei) * (1 - Math.exp(-dt * 22)); if (f.frei < 2e-4) f.frei = 0;
      f.hoeher = Math.max(f.hub + f.frei, geht || f.hoeher > 1e-4 ? -0.003 - hoch : 0, 0); // und keiner sinkt ein
      f.b = b; f.fehler = Math.hypot(f.dx, f.dz) + Math.abs(f.dr) * 0.12;
    }
    for (const [i, f] of fuss.entries()) {
      const g = fuss[1 - i];
      f.ruht = geht ? 0 : f.ruht + dt;
      if (f.hebt || g.hebt || !f.fest) continue;
      if (f.fehler > (geht ? (l.v > 0.02 && l.v < 0.55 ? 0.045 : 0.16) : f.ruht > 0.12 ? 0.014 : 0.1) && f.fehler >= (g.fest ? g.fehler : 0)) hebe(f);
    }
    for (const f of fuss) {
      if (f.fehler < 1e-4 && !f.hoeher && !tief) continue;
      // um den Ballen gedreht, dann verschoben
      const a = ortVon(f.fuss, new V()), lage = f.fuss.getWorldQuaternion(new Q()), d = _r.setFromAxisAngle(HOCH, f.dr).clone();
      a.sub(f.b).applyQuaternion(d).add(f.b); a.x += f.dx; a.z += f.dz; a.y += f.hoeher - tief;
      beuge(f.huefte, f.knie, f.fuss, a);
      richte(f.fuss, lage.premultiply(d));
    }
  }

  // ---------- Hände und Kopf ----------
  let arm = null, kopf = 0;
  const _z = new V(), _s = new V();
  const nachWelt = (p, aus) => aus.copy(p).applyMatrix4(huelle.matrixWorld);
  const LANG = {};
  function neige(schulter, ziel, reich) { // reicht der Arm nicht, beugt sie sich ein Stück hin
    const fehlt = ortVon(schulter, _a).distanceTo(ziel) - reich;
    if (fehlt <= 0) return;
    const b = ortVon(K.spine_01, _b), u = _c.subVectors(_a, b), v = _d.subVectors(ziel, _a), achse = _e.crossVectors(u, v);
    if (achse.lengthSq() < 1e-6) return;
    _q.setFromAxisAngle(achse.normalize(), Math.min(0.42, fehlt / u.length()) / 3);
    const dreh = _q.clone();
    for (const n of ['spine_01', 'spine_02', 'spine_03']) if (K[n]) drehe(K[n], dreh);
  }
  function fuehreHand(s, verschub, w) {
    if (w <= 0) return;
    const hand = K[`hand_${s}`], ziel = ortVon(hand, new V()).addScaledVector(verschub, w), lage = hand.getWorldQuaternion(new Q());
    neige(K[`upperarm_${s}`], ziel, LANG[s]);
    beuge(K[`upperarm_${s}`], K[`lowerarm_${s}`], hand, ziel);
    richte(hand, lage);
  }
  // Die Mitte der Handfläche, vom Handgelenk aus: Der Clip selbst sagt, wo sie beim Zufassen ist.
  const flaechen = new Map();
  function missFlaechen() {
    for (const [name, i] of Object.entries(info)) {
      const m = ziel(name), von = (i.haelt ?? i.gedrueckt)?.[0] ?? i.klinke_ab;
      if (!m || i.schleife || von === undefined) continue;
      const a = aktion(name), s = /_l$/.test(name) ? 'l' : 'r';
      for (const g of GANG) g.handlung.setEffectiveWeight(0);
      a.handlung.time = von + 0.02; a.handlung.setEffectiveWeight(1); mischer.update(0); huelle.updateMatrixWorld(true);
      flaechen.set(name, K[`hand_${s}`].worldToLocal(nachWelt(m, new V()))); lasse(a);
    }
  }
  const handflaeche = (g, aus) => K[`hand_${g.seite}`].localToWorld(aus.copy(g.flaeche));
  // Wie weit ist der Griff gerade außer Reichweite?
  const fehltArm = (s, v) => ortVon(K[`upperarm_${s}`], _c).distanceTo(ortVon(K[`hand_${s}`], _d).add(v)) - LANG[s];
  function fuehreHaende() {
    for (const s of stapel) {
      const g = s.griff;
      if (!g) continue;
      let w = g.gewicht(s.t) * s.g;
      const ziel = g.ziel();
      g.fasst = false; g.abstand = g.flaeche && ziel ? handflaeche(g, _s).distanceTo(ziel) : null;
      if (w <= 0 || !ziel) continue;
      const frei = _z.copy(ziel).sub(nachWelt(g.soll, _s)).clone();
      if (g.flaeche) { // Auf den letzten Zentimetern zählt die Handfläche. Danach geht sie mit dem Griff mit, so weit der Arm reicht, dann öffnet sie sich.
        const nah = weich((s.t - g.von + 0.3) / 0.26); frei.lerp(handflaeche(g, _s).sub(ziel).negate(), nah);
        const weit = fehltArm(g.seite, frei);
        g.fehlt = weit;
        if (s.t >= g.von && weit > BEUGT) g.weg = Math.max(g.weg ?? 0, weich((weit - BEUGT) / 0.07));
        w *= 1 - (gestellt ? weich((weit - BEUGT) / 0.07) : g.weg ?? 0);
        fuehreHand(g.seite, frei, w);
        g.abstand = handflaeche(g, _s).distanceTo(ziel); g.fasst = w > 0.97 && s.t >= g.von - 0.02 && g.abstand < 0.02;
        continue;
      }
      if (frei.length() > 0.75) continue; // das wäre keine Bewegung mehr, sondern ein Zerren
      fuehreHand(g.seite, frei, w);
      if (g.beide) fuehreHand(g.seite === 'l' ? 'r' : 'l', frei, w);
    }
    if (arm && arm.w > 0) { // im Sitzen zur Seite greifen
      const spitze = ortVon(K[`index_03_${arm.s}`] ?? K[`hand_${arm.s}`], _s), v = _z.copy(arm.ziel).sub(spitze);
      v.y += 0.09 * (1 - weich((arm.w - 0.75) / 0.25)); // von oben
      fuehreHand(arm.s, v.clone(), weich(arm.w));
    }
  }
  function wendeKopf(dt, boden) {
    const hin = l.voraus, soll = hin === null || !boden ? 0 : eng(winkel(hin - l.r), -0.9, 0.9) * 0.55 * boden;
    kopf += (soll - kopf) * (1 - Math.exp(-dt * 5));
    if (Math.abs(kopf) < 0.004) return;
    for (const [n, f] of [['neck_01', 0.4], ['head', 0.6]]) if (K[n]) drehe(K[n], _q.setFromAxisAngle(HOCH, kopf * f).clone());
  }

  // ---------- Gesicht ----------
  const lider = clips.get('gesicht_blinzeln'), mund = clips.get('gesicht_sprechen');
  let gesicht = 0, spricht = 0;
  const kurven = new Map([[lider, 'blinzeln'], [mund, 'sprechen']].flatMap(([c, n]) => (c ? c.tracks.map((t) => [t, n]) : [])).map(([t, n]) => [t, { n, i: t.createInterpolant() }]));
  function regeGesicht(dt) {
    gesicht = (gesicht + dt) % (lider?.duration || 1); spricht = Math.max(0, spricht - dt);
    const zu = stapel.reduce((a, s) => a + (s.a && info[s.name]?.augen ? s.g : 0), 0);
    if (zu < 1) for (const [t, { n, i }] of kurven) {
      const { nodeName } = THREE.PropertyBinding.parseTrackName(t.name), m = wurzel.getObjectByName(nodeName), nr = m?.morphTargetDictionary?.[n];
      const ziele = m?.isMesh ? [m] : m?.children.filter((c) => c.isMesh) ?? [];
      if (n === 'sprechen' && !spricht) { for (const z of ziele) if (z.morphTargetDictionary?.sprechen !== undefined) z.morphTargetInfluences[z.morphTargetDictionary.sprechen] = 0; continue; }
      const w = i.evaluate(n === 'sprechen' ? (4 - spricht) % 4 : gesicht);
      for (const z of ziele) { const k = z.morphTargetDictionary?.[n] ?? nr; if (k !== undefined) z.morphTargetInfluences[k] = Math.max(zu ? z.morphTargetInfluences[k] : 0, w[w.length === 1 ? 0 : k] * (1 - zu)); }
    }
  }

  // ---------- Etwas tragen ----------
  // Beim Gehen und Stehen hält der rechte Arm, was sie genommen hat, so wie am Ende des Griffs. Im Gehen schwingt er mit gehen_zeitung ein wenig mit.
  const ARM = /^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)_.*r$/, armknochen = Object.keys(K).filter((n) => ARM.test(n));
  const armspur = (clip) => (clips.get(clip)?.tracks ?? []).flatMap((t) => { const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(t.name); return propertyName === 'quaternion' && ARM.test(nodeName) ? [{ k: K[nodeName], i: t.createInterpolant() }] : []; });
  const tragen = Object.keys(info).filter((n) => /^gehen_/.test(n)).map((geht) => { const nimmt = `${geht.slice(6)}_nehmen`, lang = dauer(nimmt); return { art: geht.slice(6), geht: armspur(geht), steht: new Map(armspur(nimmt).map(({ k, i }) => [k, new Q().fromArray(i.evaluate(lang))])) }; });
  function trage(boden) {
    const t = traegt && boden > 0 && tragen.find((x) => traegt.toLowerCase().includes(x.art));
    if (!t) return;
    for (const { k, i } of t.geht) { const q = t.steht.get(k); if (q) k.quaternion.slerp(_q.copy(q).slerp(_p.fromArray(i.evaluate(gangart.gehen.t % takt)), gangart.gehen.g), boden); }
    huelle.updateMatrixWorld(true);
  }

  // Was der Mischer gesetzt hat, bleibt gemerkt. Er schreibt nur, was sich in den Clips ändert, und darf unsere Zugaben nicht für seine halten.
  const nachgefuehrt = ['spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', ...['l', 'r'].flatMap((s) => ['thigh_', 'calf_', 'foot_', 'upperarm_', 'lowerarm_', 'hand_'].map((n) => n + s)), ...armknochen].filter((n, i, a) => K[n] && a.indexOf(n) === i).map((n) => ({ k: K[n], q: K[n].quaternion.clone() }));

  // ---------- Schatten am Boden ----------
  const fleck = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), ungeschnitten(new THREE.MeshBasicMaterial({ map: fleckbild(), color: 0x1a120c, opacity: 0, toneMapped: false, depthWrite: false })));
  fleck.renderOrder = 2;

  // ---------- nach außen ----------
  let da = 0, liegt = false, sitzhoehe = 0, tief = 0, traegt = null;
  function lage() {
    huelle.position.set(l.x, tief, l.z); huelle.rotation.y = l.r;
    huelle.updateMatrixWorld(true);
  }
  // Ist der Sitz höher oder tiefer als der im Clip, geht das Becken mit, sobald sie sitzt. Die Füße bleiben am Boden.
  function sinke() {
    tief = 0;
    if (sitzhoehe) for (const s of stapel) {
      const i = info[s.name];
      if (!i?.sitzhoehe) continue;
      const sitzt = i.sitzt_ab ? weich(s.t / i.sitzt_ab) : i.sitzt_bis ? 1 - weich((s.t - i.sitzt_bis) / (dauer(s.name) - i.sitzt_bis)) : 1;
      tief += s.g * sitzt * (sitzhoehe - i.sitzhoehe);
    }
  }
  function rechne(dt) {
    for (const n of nachgefuehrt) n.k.quaternion.copy(n.q);
    stelleGang(dt);
    const boden = mische(dt);
    mischer.update(0);
    for (const n of nachgefuehrt) n.q.copy(n.k.quaternion);
    regeGesicht(dt);
    sinke(); lage(); trage(boden);
    // Im Stand und bei allem, was sie im Stehen tut, halten die Füße.
    const steht = stapel.reduce((a, s) => a + (s.name === 'gang' || !LIEGEND.test(s.name) ? s.g : 0), 0);
    if (steht > 0.5) halteFuesse(dt, steht); else loese();
    wendeKopf(dt, boden);
    if (arm) { arm.w = eng(arm.w + (arm.an ? dt / 1.0 : -dt / 0.8), 0, 1); if (!arm.w && !arm.an) arm = null; }
    fuehreHaende();
    const p = ortVon(K.pelvis, _z), flach = liegt ? 1 : 0;
    fleck.position.set(p.x, 0.006, p.z); fleck.rotation.y = l.r + (flach ? Math.PI / 2 : 0); fleck.scale.set(flach ? 1.1 : 0.75, 1, flach ? 2.0 : 0.75);
  }

  // Grundmaße aus dem Stand und dem Gehclip
  {
    lage(); stelleGang(0); mische(0); mischer.update(0); huelle.updateMatrixWorld(true);
    ballenhoehe = Math.min(...fuss.map((f) => ortVon(f.ballen, _z).y));
    for (const s of ['l', 'r']) LANG[s] = ortVon(K[`upperarm_${s}`], new V()).distanceTo(ortVon(K[`lowerarm_${s}`], _b)) + _b.distanceTo(ortVon(K[`hand_${s}`], _c)) - 0.012;
    if (gangart.gehen) { // Los geht es, wenn beide Füße nebeneinander sind.
      let best = 9;
      const g = gangart.gehen; g.g = 1; gangart.stehen.g = 0;
      for (let i = 0; i < 40; i++) {
        g.t = (i / 40) * takt; mische(0); mischer.update(0); huelle.updateMatrixWorld(true);
        const [a, b] = fuss.map((f) => ortVon(f.ballen, new V()));
        if (Math.abs(a.z - b.z) < best) { best = Math.abs(a.z - b.z); anfang = g.t; }
      }
      g.g = 0; g.t = anfang; gangart.stehen.g = 1; mische(0); mischer.update(0);
    }
    huelle.updateMatrixWorld(true);
    const stand = fuss.map((f) => ortVon(f.ballen, new V()));
    for (const g of [gangart.drehen_links, gangart.drehen_rechts]) if (g) { // Drehen beginnt dort, wo die Füße wie im Stand stehen.
      let best = 9;
      const lang = dauer(g.name); g.g = 1; gangart.stehen.g = 0;
      for (let i = 0; i < 60; i++) {
        g.t = (i / 60) * lang; mische(0); mischer.update(0); huelle.updateMatrixWorld(true);
        const weit = fuss.reduce((a, f, j) => a + ortVon(f.ballen, _z).distanceTo(stand[j]), 0);
        if (weit < best) { best = weit; g.anfang = g.t; g.best = best; }
      }
      g.g = 0; g.t = g.anfang; gangart.stehen.g = 1; mische(0); mischer.update(0);
    }
    missFlaechen(); mische(0); mischer.update(0);
    for (const n of nachgefuehrt) n.q.copy(n.k.quaternion);
  }
  // Liegt sie im Bett? Auf der Kante, mit der Decke in der Hand, noch nicht.
  const imBett = () => /^bett_(?!decke_)/.test(oben().name);

  // Wo muss sie stehen, damit der Clip hand (Welt) trifft? r: Blickrichtung
  function platzFuer(name, hand, r) {
    const m = ziel(name);
    if (!m) return null;
    const c = Math.cos(r), s = Math.sin(r);
    return [hand.x - (m.x * c + m.z * s), hand.z - (-m.x * s + m.z * c)];
  }
  function ziel(name) { const i = info[name] ?? {}, p = i.ziel ?? i.hahn ?? i.knopf ?? i.klinke ?? i.zeitung_liegt ?? info[`${name}_an`]?.hahn; return p ? punkt(p) : null; }

  return {
    huelle, fleck, stoffe, netze, laeufer: l, ballenhoehe, gangart, knochen: K, info, hat, dauer, ziel, platzFuer, gangspur, gangfolge, stelleHaltung, get gestellt() { return !!gestellt; }, fasst: (name) => (info[name]?.haelt ?? info[name]?.gedrueckt)?.[0] ?? info[name]?.klinke_ab ?? 0, handort: (s, aus = new V()) => ortVon(K[`hand_${s}`], aus), spiele, reihe, stapel: () => stapel, fuss, rechne, loese,
    oben, vorbei,
    get imBett() { return imBett(); }, get traegt() { return traegt; }, set traegt(name) { traegt = name; },
    get liegt() { return liegt; }, set liegt(an) { liegt = an; },
    set sitzhoehe(h) { sitzhoehe = h ?? 0; }, // vom Möbel, 0 heißt wie im Clip
    set ohne(namen) { for (const m of netze) m.visible = !namen.some((n) => m.name === n || m.parent.name === n); }, // Netze, die gerade nicht zu ihr gehören, im Bett die Schuhe
    set arm(a) { if (a) arm = arm?.an ? arm : { ...a, w: arm?.w ?? 0, an: true }; else if (arm) arm.an = false; }, get arm() { return arm; },
    sprich(sek) { spricht = Math.min(4, sek); },
    set deckkraft(a) { da = a; huelle.visible = a > 0; for (const m of stoffe) m.opacity = a; fleck.visible = a > 0; fleck.material.opacity = a * (liegt ? 0.3 : 0.42); }, get deckkraft() { return da; },
  };
}
const BEUGT = 0.12; // so viel holt sie heraus, indem sie sich vorbeugt
const FREI = 0.024; // so hoch geht ein Fuß im Schritt mindestens
const LIEGEND = /^(bett_|boden_|stuerzen)/, NAHT = /^(bett|stuerzen|boden|zeitung_(hinsetzen|lesen|aufstehen)$)/; // NAHT: Anfang und Ende passen genau aneinander, dazwischen braucht es keinen Übergang
function fleckbild() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), v = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  for (const [a, d] of [[0, 1], [0.35, 0.72], [0.7, 0.2], [1, 0]]) v.addColorStop(a, `rgba(255,255,255,${d})`);
  g.fillStyle = v; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
