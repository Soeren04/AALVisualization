import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { platzhalter } from './platzhalter.js?v=cb02754b4e';
import { GERAETE } from './geraete.js?v=cb02754b4e';
import { ANSICHTEN, SZENEN, PUNKTE, WEGE, START, RAUMNAMEN, AUGENHOEHE } from './orte.js?v=cb02754b4e';
import { standflaechen, nachWand } from './zerlegen.js?v=cb02754b4e';
import { neueBewegung } from './bewegung.js?v=cb02754b4e';
import { neueLeuchten } from './leuchten.js?v=cb02754b4e';
import { neueDinge } from './dinge.js?v=cb02754b4e';
import { klang } from './klang.js?v=cb02754b4e';
import { neuesAnfassen } from './anfassen.js?v=cb02754b4e';
import { neueBuendel } from './buendeln.js?v=cb02754b4e';
import { neueSimulation } from './sim/simulation.js?v=cb02754b4e';
import { neuesWasser } from './wasser/wasser.js?v=cb02754b4e';
import { vorbereite, neueStile } from '../stile/daten/stil.js?v=cb02754b4e';
import { hindernisse, gehe, schiebe, raumBei } from './kollision.js?v=cb02754b4e';

const $ = (s) => document.querySelector(s);
const buehne = $('#buehne'), bild = $('#bild');
const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
const amHandy = matchMedia('(pointer: coarse)');
const PI = Math.PI, grad = PI / 180;
const welt = (x, y, z = 0) => new THREE.Vector3(x, z, -y);

const zustand = {
  modus: 'ansicht', innen: false, nacht: false, geraete: 'normal',
  ansicht: null, fokus: null, punkt: null, gier: 0, nick: 0, fahrt: null, gewaehlt: null,
  nachtlichter: {}, leuchten: {}, qualitaet: null,
};

// ---------- Szene ----------

const renderer = new THREE.WebGLRenderer({ canvas: bild, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, amHandy.matches ? 1.75 : 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;

const szene = new THREE.Scene();
szene.fog = new THREE.FogExp2(0x777777, 0); // nur für den Rauch
const pmrem = new THREE.PMREMGenerator(renderer);
szene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
pmrem.dispose();

// Gemalter Himmel: oben Himmelsfarbe, unter dem Horizont eine ruhige Fläche für die Ansicht von außen.
function baueHimmel(stufen, sterne) {
  const c = document.createElement('canvas');
  c.width = sterne ? 1024 : 4; c.height = 512;
  const g = c.getContext('2d');
  const verlauf = g.createLinearGradient(0, 0, 0, 512);
  for (const [ort, farbe] of stufen) verlauf.addColorStop(ort, farbe);
  g.fillStyle = verlauf;
  g.fillRect(0, 0, c.width, 512);
  g.fillStyle = '#fff3d0';
  for (let i = 0; i < sterne; i++) g.fillRect((i * 397) % 1024, 40 + ((i * 211) % 190), i % 3 ? 1 : 2, i % 3 ? 1 : 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}
const tagHimmel = baueHimmel([[0, '#7fc4e6'], [0.36, '#b5dfee'], [0.49, '#fdf1d8'], [0.53, '#e9ecd6'], [0.75, '#d9e5d2'], [1, '#d3e1cd']], 0);
const nachtHimmel = baueHimmel([[0, '#0a1230'], [0.4, '#1b2a55'], [0.5, '#3a4673'], [0.54, '#182138'], [1, '#10182b']], 130);

const kamera = new THREE.PerspectiveCamera(40, 1, 0.05, 150);
const orbit = new OrbitControls(kamera, bild);
Object.assign(orbit, { enableDamping: true, dampingFactor: 0.12, minDistance: 0.6, maxDistance: 40, maxPolarAngle: 88 * grad, zoomToCursor: true, screenSpacePanning: false });

const himmel = new THREE.HemisphereLight(0xffffff, 0xcdbfae, 1);
const sonne = new THREE.DirectionalLight(0xffffff, 2);
sonne.castShadow = true;
sonne.shadow.mapSize.setScalar(amHandy.matches ? 1024 : 2048);
Object.assign(sonne.shadow.camera, { left: -8.5, right: 8.5, top: 8.5, bottom: -8.5, near: 1, far: 40 });
sonne.shadow.normalBias = 0.03;
sonne.shadow.radius = 2;
sonne.target.position.copy(welt(4.3, 4.9));
szene.add(himmel, sonne, sonne.target);

let neuZeichnen = true;
const zeichne = () => { neuZeichnen = true; };
const schattenNeu = () => { renderer.shadowMap.needsUpdate = true; zeichne(); };
orbit.addEventListener('change', zeichne);

// ---------- Wohnung laden ----------

const daten = await (await fetch('daten/wohnung.json?v=c3d64e35e5')).json();
const sperren = hindernisse(daten);

async function ladeModell() {
  for (let versuch = 1; versuch <= 3; versuch++) {
    try {
      const gltf = await new GLTFLoader().loadAsync('modell/wohnung.glb?v=3ebaee8088', (e) => {
        $('#laden').textContent = `Wohnung wird geladen, ${Math.round(e.loaded / 1e6)} MB`; // e.total zählt gepackt, e.loaded entpackt
      });
      $('#laden').textContent = 'Wohnung wird eingerichtet';
      return gltf.scene;
    } catch (fehler) {
      console.warn(`Modell nicht geladen, Versuch ${versuch} von 3.`, fehler);
    }
  }
  return platzhalter(daten);
}

const teile = [];       // Wände, Fenster, Türen, Stürze: { art, name, huelle, box, s, ziel }
const decken = [];
const ausblicke = [];   // gemalte Ferne hinter den Fenstern, nur von drinnen zu sehen
const geraete = new Map(); // Name -> { info, raum, box, mitte, objekt, materialien, marke }
const nachtlichter = [];
const punktlichter = []; // Orientierungslichter und Feuer, die Lampen verwaltet leuchten.js
const netze = [];       // alle Netze der Wohnung, für den Klick
const geraeteGruppe = new THREE.Group();
const marken = new THREE.Group();
marken.visible = false;
szene.add(geraeteGruppe, marken);

function baueAuf(modell) {
  vorbereite(modell);
  szene.add(modell);
  modell.updateMatrixWorld(true);
  const gefunden = [], moebel = [], imWeg = [], [B, T] = daten.innenmass;
  (function suche(o) {
    const art = /^(WAND|BODEN|TUER|FENSTER|MOEBEL|DETAIL|GERAET|DECKE|STURZ)_/.exec(o.name)?.[1];
    if (art) gefunden.push([art, o]); else o.children.forEach(suche);
  })(modell);

  for (const [art, o] of gefunden) {
    const box = new THREE.Box3().setFromObject(o);
    o.traverse((n) => {
      if (!n.isMesh) return;
      const durchsichtig = [n.material].flat().some((m) => m.transparent || m.transmission > 0);
      n.castShadow = art !== 'GERAET' && !durchsichtig;
      n.receiveShadow = !durchsichtig;
    });
    if (o.userData.ausblick) {
      ausblicke.push(o);
      o.traverse((n) => { n.castShadow = n.receiveShadow = false; });
      continue;
    }
    if (art === 'DECKE') { decken.push(o); continue; }
    if (['WAND', 'FENSTER', 'TUER', 'STURZ'].includes(art)) {
      if (art === 'WAND' && /Balkon/.test(o.name)) continue; // Balkongeländer bleibt immer stehen
      // Die Hülle hat ihren Ursprung am Boden, deshalb versinkt das Teil beim Stauchen im Boden.
      const huelle = new THREE.Group();
      szene.add(huelle);
      huelle.attach(o);
      const aussen = box.max.x < 0.05 || box.min.x > B - 0.05 || -box.min.z < 0.05 || -box.max.z > T - 0.05;
      teile.push({ art, name: o.name, huelle, box, aussen, s: 1, ziel: 1 });
    } else if (art === 'MOEBEL' || art === 'DETAIL') {
      // Hängende Leuchten verschwinden mit der Decke, Wandschmuck mit seiner Wand.
      if (platz(o) === 'decke') { decken.push(o); continue; }
      moebel.push([o, platz(o) === 'wand' || inNische(box.getCenter(_hilf))]);
      // Kleinteile und alles, was auf Möbeln steht, sperrt den Weg nicht.
      if (art === 'MOEBEL' || (box.min.y < 0.1 && Math.max(box.max.x - box.min.x, box.max.z - box.min.z) > 0.2)) imWeg.push(o);
    } else if (art === 'GERAET') {
      const name = Object.keys(GERAETE).find((g) => o.name.startsWith(g));
      if (!name) { o.visible = false; continue; }
      // Kochfeld und Backofen gehören zur Küche und bleiben auch bei ausgeblendeten Geräten stehen.
      (/Kochfeld|Backofen/.test(name) ? szene : geraeteGruppe).attach(o);
      const materialien = [];
      o.traverse((n) => {
        if (!n.isMesh) return;
        const eigene = [n.material].flat().map((m) => m.clone());
        n.material = Array.isArray(n.material) ? eigene : eigene[0];
        for (const m of eigene) if (m.emissive) materialien.push({ m, farbe: m.emissive.clone(), kraft: m.emissiveIntensity, licht: /licht/i.test(m.name) || /licht/i.test(n.name), netz: n.name + (n.parent?.name ?? '') });
      });
      const mitte = box.getCenter(new THREE.Vector3());
      geraete.set(name, { name, info: GERAETE[name], raum: raumBei(mitte.x, -mitte.z, daten), box, mitte, objekt: o, materialien, marke: neueMarke(name, mitte) });
    }
  }
  baueNachtlichter();
  sperren.push(...standflaechen(imWeg));

  for (const [o, anWand] of moebel) {
    if (!anWand) continue;
    let ganz = !!(o.userData.wand || o.userData.modul) || platz(o) !== 'wand';
    o.traverse((k) => { if (['drehpunkt', 'zug', 'leuchte', 'wasser', 'aktion', 'ton', 'uhr', 'zeiger'].some((e) => k.userData[e])) ganz = true; });
    if (ganz) {
      const huelle = new THREE.Group();
      szene.add(huelle);
      huelle.attach(o);
      teile.push({ art: 'DEKO', name: o.name, huelle, box: new THREE.Box3().setFromObject(o), ganz, s: 1, ziel: 1 });
      continue;
    }
    // Ältere Sammelobjekte hängen an mehreren Wänden und werden geteilt.
    const stuecke = nachWand(o, (x, y) => raumBei(x, y, daten), daten.raeume);
    o.removeFromParent();
    for (const huelle of stuecke) {
      szene.add(huelle);
      teile.push({ art: 'DEKO', name: o.name, huelle, box: new THREE.Box3(), s: 1, ziel: 1 });
    }
  }
  szene.traverse((m) => { if (m.isMesh && m.parent.parent !== punkte) netze.push(m); });

  // Stürze und Fenster versinken mit der Wand daneben, Türen mit ihrem Sturz.
  const waende = teile.filter((t) => t.art === 'WAND'), stuerze = teile.filter((t) => t.art === 'STURZ');
  for (const t of teile) {
    if (t.art === 'DEKO') {
      // Die Box umfasst nur die benutzten Ecken, die Geometrie teilt sich die Punkte mit den Nachbarstücken.
      const v = new THREE.Vector3();
      t.huelle.updateMatrixWorld(true);
      if (!t.ganz) for (const m of t.huelle.children) for (const i of m.geometry.index.array) t.box.expandByPoint(v.fromBufferAttribute(m.geometry.attributes.position, i).applyMatrix4(m.matrixWorld));
      const nah = t.box.clone().expandByVector(new THREE.Vector3(0.08, 3, 0.08));
      t.halt = waende.filter((w) => w.box.intersectsBox(nah));
      const mitte = t.box.getCenter(v);
      t.halt = t.halt.sort((a, b) => a.box.distanceToPoint(mitte) - b.box.distanceToPoint(mitte)).slice(0, 1);
    } else if (t.art === 'STURZ' || t.art === 'FENSTER') {
      const nah = t.box.clone().expandByScalar(0.02);
      t.halt = waende.filter((w) => w.box.intersectsBox(nah));
    } else if (t.art === 'TUER') {
      t.halt = stuerze.filter((s) => s.box.clone().expandByVector(new THREE.Vector3(0.05, 3, 0.05)).intersectsBox(t.box))
        .sort((a, b) => a.box.distanceToPoint(t.box.getCenter(_hilf)) - b.box.distanceToPoint(t.box.getCenter(_hilf))).slice(0, 1);
    }
  }
}

// Woran ein Gegenstand hängt. Neue Teile sagen es selbst, ältere verraten es über den Namen.
const platz = (o) => (o.userData.decke ? 'decke' : o.userData.wand ? 'wand' : null) ?? (/Deckenleuchte|Pendelleuchte/.test(o.name) ? 'decke'
  : /Bild|Vorhang|Fensterdeko|Fensterbank|Spiegel|Lichtschalter|Uhr|Oberschraenke|Unterbauleuchte|Bad_Handtuch|_Heizkoerper/.test(o.name) ? 'wand' : 'boden');
// Blumen auf der Fensterbank stehen in der Nische und versinken mit ihrer Wand.
const inNische = ({ x, z }) => daten.fenster.some(({ rechteck: [x0, y0, x1, y1] }) => x > x0 && x < x1 && -z > y0 && -z < y1);

function markenBild() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  for (const [r, farbe] of [[26, '#ffffff'], [19, '#0f8f8a']]) { g.fillStyle = farbe; g.beginPath(); g.arc(32, 32, r, 0, 2 * PI); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const markenMaterial = new THREE.SpriteMaterial({ map: markenBild(), sizeAttenuation: false, depthTest: false, toneMapped: false });

function neueMarke(name, mitte) {
  const s = new THREE.Sprite(markenMaterial);
  s.position.copy(mitte);
  s.renderOrder = 10;
  s.userData.geraet = name;
  marken.add(s);
  return s;
}

function baueNachtlichter() {
  const inRaum = { Schlafzimmer: [0, 1], Flur: [0, -1], Bad: [0, -1] };
  for (const [raum, [dx, dy]] of Object.entries(inRaum)) {
    const g = geraete.get(`GERAET_17_Orientierungslicht_${raum}`);
    if (!g) continue;
    const l = new THREE.PointLight(0xffb870, 2, 6, 1.6);
    l.position.copy(g.mitte).add(welt(dx * 0.16, dy * 0.16, 0.02));
    l.shadow.mapSize.setScalar(amHandy.matches ? 256 : 512);
    l.shadow.camera.near = 0.03;
    l.shadow.bias = -0.004;
    l.shadow.normalBias = 0.02;
    l.userData.raum = raum;
    nachtlichter.push(l);
    punktlichter.push(l);
    szene.add(l);
  }
}

// ---------- Rundgangspunkte ----------

const punkte = new THREE.Group();
punkte.visible = false;
szene.add(punkte);
{
  const ring = new THREE.RingGeometry(0.15, 0.2, 40).rotateX(-PI / 2);
  const flaeche = new THREE.CircleGeometry(0.15, 32).rotateX(-PI / 2);
  const rm = new THREE.MeshBasicMaterial({ color: 0x0f5a5c, transparent: true, opacity: 0.95, toneMapped: false });
  const fm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, toneMapped: false });
  for (const [id, [x, y]] of Object.entries(PUNKTE)) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(ring, rm), new THREE.Mesh(flaeche, fm));
    g.position.copy(welt(x, y, 0.025));
    g.userData.punkt = id;
    punkte.add(g);
  }
}
const nachbarn = {};
for (const [a, b] of WEGE) { (nachbarn[a] ??= []).push(b); (nachbarn[b] ??= []).push(a); }

function weg(von, nach) {
  const vorher = { [von]: null }, offen = [von];
  while (offen.length) {
    const p = offen.shift();
    if (p === nach) break;
    for (const n of nachbarn[p]) if (!(n in vorher)) { vorher[n] = p; offen.push(n); }
  }
  const kette = [];
  for (let p = nach; p !== null; p = vorher[p]) kette.unshift(p);
  return kette;
}
const naechsterPunkt = (x, y, raum) => Object.keys(PUNKTE)
  .filter((p) => !raum || raumBei(...PUNKTE[p], daten) === raum)
  .sort((a, b) => Math.hypot(PUNKTE[a][0] - x, PUNKTE[a][1] - y) - Math.hypot(PUNKTE[b][0] - x, PUNKTE[b][1] - y))[0];

// ---------- Wände und Decke ausblenden ----------

const _strahl = new THREE.Ray(), _treffer = new THREE.Vector3(), _hilf = new THREE.Vector3();
function verdeckt(von, nach, box) {
  const weit = von.distanceTo(nach);
  _strahl.origin.copy(von);
  _strahl.direction.copy(nach).sub(von).normalize();
  if (box.containsPoint(von)) return true;
  return _strahl.intersectBox(box, _treffer) !== null && _treffer.distanceTo(von) < weit - 0.02;
}

const rasterSpeicher = {};
function raster(raum) {
  return rasterSpeicher[raum] ??= (() => {
    const [x0, y0, x1, y1] = raum === 'Balkon' ? daten.balkon : daten.raeume[raum];
    const punkte = [];
    for (const a of [0.12, 0.5, 0.88]) for (const b of [0.12, 0.5, 0.88]) for (const z of [0.05, 0.9]) punkte.push(welt(x0 + (x1 - x0) * a, y0 + (y1 - y0) * b, z));
    return punkte;
  })();
}

// Nah dran: Es passt etwa ein Raum ins Bild, nicht die ganze Wohnung.
const nahDran = () => kamera.position.distanceTo(orbit.target) * Math.tan((kamera.fov * grad) / 2) * Math.min(1, kamera.aspect) < 4;

function fokusRaeume() {
  if (zustand.fokus) {
    if (orbit.target.distanceTo(zustand.fokus.ziel) < 1.2) return zustand.fokus.raeume;
    zustand.fokus = null;
  }
  if (!nahDran()) return [];
  const raum = raumBei(orbit.target.x, -orbit.target.z, daten);
  return raum ? [raum] : [];
}

function pruefeWaende() {
  const k = kamera.position;
  const [B, T] = daten.innenmass;
  const raeume = zustand.innen || zustand.fahrt ? [] : fokusRaeume();
  const sicht = raeume.flatMap(raster);
  const steil = 0.15 * k.y;
  const oben = !zustand.innen && k.y > 14 && orbit.getPolarAngle() < 0.2;
  const kx = k.x, ky = -k.z;
  for (const t of teile) {
    let weg = false;
    if (!zustand.innen && t.art !== 'DEKO') {
      const { min, max } = t.box;
      // Innenwände und ihre Türen bleiben immer stehen, nur Außenwände geben den Blick frei.
      weg = t.aussen && ((max.x < 0.05 && kx < -0.3 - steil) || (min.x > B - 0.05 && kx > B + 0.3 + steil)
        || (-min.z < 0.05 && ky < -0.3 - steil) || (-max.z > T - 0.05 && ky > T + 0.3 + steil)
        || sicht.some((p) => verdeckt(k, p, t.box)));
      if (t.art === 'STURZ' && oben) weg = true; // Draufsicht: Türöffnungen zeigen
    }
    t.ziel = weg ? 0 : 1;
  }
  for (const art of ['STURZ', 'FENSTER', 'TUER', 'DEKO']) {
    for (const t of teile) if (t.art === art && !(oben && art === 'TUER') && t.halt.some((h) => h.ziel === 0)) t.ziel = 0;
  }
}

function bewegeWaende(dt) {
  let bewegt = false;
  for (const t of teile) {
    if (t.s === t.ziel) continue;
    const schritt = ruhig.matches ? 1 : dt * 3.2;
    t.s = t.s < t.ziel ? Math.min(t.ziel, t.s + schritt) : Math.max(t.ziel, t.s - schritt);
    const weich = t.s * t.s * (3 - 2 * t.s);
    t.huelle.scale.y = Math.max(0.015, weich);
    t.huelle.visible = !((t.art === 'STURZ' || t.art === 'DEKO') && t.s === 0);
    bewegt = true;
  }
  if (bewegt) schattenNeu();
}

function setzeInnen(an) {
  zustand.innen = an;
  for (const d of decken) d.visible = an;
  zeigeAusblicke();
  setzeSonne();
  setzeHimmel();
  stile?.licht();
  schattenNeu();
}

// Stile mit eigenem Himmel zeigen hinter den Fenstern nicht die gemalte Landschaft.
function zeigeAusblicke() { for (const d of ausblicke) d.visible = zustand.innen && !d.userData.weg; }

// ---------- Licht ----------

function setzeSonne() {
  // Drinnen scheint die Sonne durch die Balkonseite, im Puppenhaus von vorne auf die offenen Räume.
  const von = zustand.innen ? welt(9, 21, 11) : welt(-3, -5, 17);
  sonne.position.copy(von);
}

function setzeHimmel() {
  // Drinnen kommt mehr Licht vom Boden zurück, sonst wirkt die Decke grau.
  himmel.groundColor.set(zustand.nacht ? 0x20283a : zustand.innen ? 0xfaead2 : 0xe0c7a4);
  himmel.intensity = zustand.nacht ? (zustand.innen ? 0.7 : 0.35) : zustand.innen ? 1.95 : 1.45;
}

// Licht des ersten Stils. Die anderen Stile setzen ihr eigenes darüber.
const studio = szene.environment;
function grundlicht(nacht) {
  szene.background = nacht ? nachtHimmel : tagHimmel;
  szene.environment = studio;
  szene.environmentIntensity = nacht ? 0.05 : 0.3;
  himmel.color.set(nacht ? 0x7f9bd6 : 0xe6f2ff);
  setzeHimmel();
  sonne.color.set(nacht ? 0x8fb0ff : 0xffe6bd);
  sonne.intensity = nacht ? 0.22 : 2.5;
  setzeSonne();
}
function stelleLampen() { leuchten.tageszeit((zustand.nacht ? 1 : 0.55) * (stile?.lampen ?? 1)); }

// Tag und Nacht folgen der Uhr der Simulation.
function setzeLicht(nacht) {
  zustand.nacht = nacht;
  document.documentElement.dataset.licht = nacht ? 'nacht' : 'tag';
  document.querySelectorAll('[data-licht]').forEach((b) => b.matches('button') && b.setAttribute('aria-pressed', String((b.dataset.licht === 'nacht') === nacht)));
  grundlicht(nacht);
  stile?.tageszeit(nacht);
  zeigeNachtlichter();
  stelleLampen();
  faerbeGeraete();
  schattenNeu();
}

const nachtlichtAn = (raum) => !!zustand.nachtlichter[raum];
function zeigeNachtlichter() {
  for (const l of nachtlichter) l.intensity = nachtlichtAn(l.userData.raum) ? 2 : 0;
  zeichne();
}

// Punktlichter: Die Grafikkarte kennt nur zwei Fassungen der Wohnung, ohne und mit allen Punktlichtern.
// Die zweite entsteht nach dem Laden im Hintergrund, sonst stünde das Bild beim ersten Einschalten sekundenlang.
// compileAsync hilft hier nicht: Es wartet auf die Fassung, die gerade zu sehen ist.
async function uebersetzt() {
  const offen = [...renderer.info.programs], alle = renderer.info.programs;
  while (offen.some((p) => alle.includes(p) && !p.isReady())) await new Promise((weiter) => { setTimeout(weiter, 30); });
}
// Die Einzelteile im Bündel werden nicht selbst gezeichnet und brauchen keine eigene Fassung.
const gezeichnetes = new THREE.Group();
gezeichnetes.traverse = (tu) => szene.traverse((o) => { if (o.layers.mask !== 2) tu(o); });
const LICHTER = { hoch: [2, 6], mittel: [2, 5], niedrig: [0, 5] }; // Lampen mit Schatten, Lampen ohne. Mehr Schatten passen nicht in die 16 Bilder je Material
const allePunktlichter = () => [...punktlichter, ...leuchten.lichter()];
const mitSchatten = (l, q) => (nachtlichter.includes(l) ? q !== 'niedrig' : q === 'hoch');
let lichtstufe = null, lichtauftrag = 0, aufwaermen = false, lichtlauf = Promise.resolve();
function stelleLichterEin(q) { return (lichtlauf = baueLichter(q)); }
async function baueLichter(q) {
  const nr = ++lichtauftrag, probe = new THREE.Group(), echte = allePunktlichter();
  const wieLampen = LICHTER[q].flatMap((n, i) => Array(n).fill(i === 0)), wieFeste = punktlichter.map((l) => mitSchatten(l, q));
  for (const schatten of [...wieLampen, ...wieFeste]) probe.add(Object.assign(new THREE.PointLight(), { castShadow: schatten }));
  const vorher = echte.map((l) => l.visible);
  echte.forEach((l) => { l.visible = false; });
  szene.add(probe);
  const uebersetze = () => renderer.compile(gezeichnetes, kamera, szene);
  if (stile) stile.fuerZiel(uebersetze); else uebersetze();
  szene.remove(probe);
  echte.forEach((l, i) => { l.visible = vorher[i]; });
  await uebersetzt();
  if (nr !== lichtauftrag) return;
  lichtstufe = q;
  leuchten.baue(...LICHTER[q]);
  punktlichter.forEach((l) => { l.castShadow = mitSchatten(l, q); });
  aufwaermen = true;
  zeichne();
}
// Vor jedem Bild: Punktlichter nur, wenn eins brennt, und Schatten nur für die, die brennen.
function pruefePunktlichter() {
  const alle = allePunktlichter(), an = !!lichtstufe && (aufwaermen || alle.some((l) => l.intensity > 0));
  for (const l of alle) {
    l.visible = an;
    if (!an || !l.castShadow) continue;
    const brennt = l.intensity > 0;
    if (brennt !== !!l.userData.brannte || !l.shadow.map) renderer.shadowMap.needsUpdate = true;
    l.userData.brannte = brennt;
    l.shadow.autoUpdate = brennt || !l.shadow.map;
  }
  aufwaermen = false;
}

function faerbeGeraete() {
  for (const g of geraete.values()) {
    for (const { m, farbe, kraft, licht, netz } of g.materialien) {
      const glut = Object.keys(zustand.leuchten).find((n) => zustand.leuchten[n] && netz.includes(n)); // Kochplatte, Backofen
      if (glut) { m.emissive.set(zustand.leuchten[glut]); m.emissiveIntensity = 1.6; }
      else if (licht && /Orientierungslicht_(.+)/.test(g.name) && nachtlichtAn(RegExp.$1)) { m.emissive.set(0xffb45e); m.emissiveIntensity = 3; }
      else if (zustand.gewaehlt === g.name || zustand.geraete === 'hervor') { m.emissive.set(0x0f8f8a); m.emissiveIntensity = zustand.gewaehlt === g.name ? 0.9 : 0.45; }
      else { m.emissive.copy(farbe); m.emissiveIntensity = kraft; }
    }
  }
  zeichne();
}

// ---------- Kamera ----------

const sanft = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const innenFov = () => (kamera.aspect < 0.8 ? 82 : 68);

// Am Telefon im Hochformat liegt eine Nachricht oben über dem Bild, dann rückt die Ansicht nach unten.
let oben = 0; // Höhe der eingeblendeten Nachricht, gleitet nach
function randOben() {
  const h = $('#handys');
  return zustand.modus === 'ansicht' && h.childElementCount && h.offsetLeft < bild.clientWidth * 0.3 && !$('.alarmkarte') ? h.offsetHeight : 0;
}
function lage(a) {
  let fov = a.fov ?? 38;
  const v = Math.tan((fov * grad) / 2);
  let r = Math.max(a.h / (v * (1 - oben / bild.clientHeight)), a.b / (v * kamera.aspect));
  const phi = Math.max(0.0005, (90 - a.neigung) * grad), theta = a.azimut * grad;
  const ziel = welt(...a.ziel), richtung = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
  if (a.neigung < 30) {
    // Innenwände bleiben stehen: Im schmalen Bild rückt die Kamera deshalb nur bis zur Wand zurück und blickt dafür weiter.
    _strahl.origin.copy(ziel); _strahl.direction.copy(richtung);
    const frei = Math.min(...teile.map((t) => (!t.aussen && (t.art === 'WAND' || t.art === 'STURZ') && _strahl.intersectBox(t.box, _treffer) ? _treffer.distanceTo(ziel) : Infinity))) - 0.1;
    if (frei < r) { fov = Math.min(96, (2 * Math.atan((v * r) / frei)) / grad); r = frei; }
  }
  return { fov, ziel, r, phi, theta, ort: richtung.multiplyScalar(r).add(ziel) };
}

function blick() {
  kamera.rotation.set(zustand.nick, -zustand.gier, 0, 'YXZ');
  zeichne();
}
const blickQuat = (gier, nick) => new THREE.Quaternion().setFromEuler(new THREE.Euler(nick, -gier, 0, 'YXZ'));

function starteFahrt(dauer, schritt, ende, halt) {
  orbit.enabled = false;
  zustand.fahrt = { t: 0, dauer: ruhig.matches ? 0 : dauer, schritt, ende, halt };
  zeichne();
}
function bewegeFahrt(dt) {
  const f = zustand.fahrt;
  if (!f) return;
  if (f.halt?.()) { zeichne(); return; }
  f.t = f.dauer ? Math.min(1, f.t + dt / f.dauer) : 1;
  f.schritt(f.t);
  zeichne();
  if (f.t === 1 && zustand.fahrt === f) { zustand.fahrt = null; f.ende?.(); zeichne(); }
}

const mische = (a, b, t) => a + (b - a) * t;
function setzeFov(f) { kamera.fov = f; kamera.updateProjectionMatrix(); }

function stelleKamera(a) {
  const n = lage(a);
  setzeFov(n.fov);
  kamera.position.copy(n.ort);
  orbit.target.copy(n.ziel);
  orbit.enabled = true;
  orbit.update();
}

function fahreZuAnsicht(a, sofort = false) {
  if (!a.ziel) return;
  dinge.lege(true);
  const warInnen = zustand.innen || zustand.modus !== 'ansicht';
  setzeModusKnopf('ansicht');
  if (warInnen) setzeInnen(false);
  zustand.ansicht = a;
  zustand.fokus = a.fokus ? { raeume: a.fokus, ziel: welt(...a.ziel) } : null;
  markiereAnsicht();
  const n = lage(a);
  const ende = () => { stelleKamera(a); pruefeWaende(); };
  if (sofort) {
    zustand.fahrt = null;
    ende();
    bewegeWaende(1); // ohne Animation gleich in die Endlage
    return;
  }

  const fov0 = kamera.fov;
  if (warInnen) {
    const p0 = kamera.position.clone(), q0 = kamera.quaternion.clone();
    const q1 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(n.ort, n.ziel, kamera.up));
    starteFahrt(1.6, (t) => {
      const s = sanft(t);
      kamera.position.lerpVectors(p0, n.ort, s);
      kamera.quaternion.slerpQuaternions(q0, q1, s);
      setzeFov(mische(fov0, n.fov, s));
    }, ende);
    return;
  }
  const z0 = orbit.target.clone();
  const k0 = new THREE.Spherical().setFromVector3(_hilf.copy(kamera.position).sub(z0));
  const theta0 = k0.theta;
  const dTheta = ((((n.theta - theta0) % (2 * PI)) + 3 * PI) % (2 * PI)) - PI;
  const ziel = new THREE.Vector3();
  starteFahrt(1.5, (t) => {
    const s = sanft(t);
    setzeFov(mische(fov0, n.fov, s));
    ziel.lerpVectors(z0, n.ziel, s);
    const r = Math.exp(mische(Math.log(k0.radius * Math.tan(fov0 * grad / 2)), Math.log(n.r * Math.tan(n.fov * grad / 2)), s)) / Math.tan(kamera.fov * grad / 2);
    kamera.position.setFromSphericalCoords(r, Math.max(0.0005, mische(k0.phi, n.phi, s)), theta0 + dTheta * s).add(ziel);
    kamera.lookAt(ziel);
    orbit.target.copy(ziel); // damit ein neuer Klick mitten in der Fahrt hier ansetzt
  }, ende);
}

function geheHinein(modus) {
  const war = zustand.modus;
  if (war === modus) return;
  dinge.lege(true);
  if (war !== 'ansicht' && zustand.innen) {
    setzeModusKnopf(modus);
    if (modus === 'rundgang') {
      // Aus dem freien Laufen zum nächsten Punkt im selben Raum
      const p = naechsterPunkt(kamera.position.x, -kamera.position.z, raumBei(kamera.position.x, -kamera.position.z, daten));
      gleite([p], 0.6);
    }
    return;
  }
  const a = zustand.ansicht;
  const nah = a ? !['uebersicht', 'oben'].includes(a.id) : nahDran();
  const ziel = a ? a.ziel : [orbit.target.x, -orbit.target.z];
  const raum = (nah && raumBei(ziel[0], ziel[1], daten)) || 'Flur';
  setzeModusKnopf(modus);
  zustand.ansicht = null; zustand.fokus = null;
  markiereAnsicht();
  const [id, richtung] = START[raum];
  zustand.punkt = id;
  zustand.gier = richtung * grad; zustand.nick = kamera.aspect < 0.8 ? -0.2 : -0.1;
  const p0 = kamera.position.clone(), q0 = kamera.quaternion.clone(), f0 = kamera.fov;
  const p1 = welt(...PUNKTE[id], AUGENHOEHE), q1 = blickQuat(zustand.gier, zustand.nick);
  starteFahrt(1.8, (t) => {
    const s = sanft(t);
    kamera.position.lerpVectors(p0, p1, s);
    kamera.quaternion.slerpQuaternions(q0, q1, Math.min(1, s * 1.15));
    setzeFov(mische(f0, innenFov(), s));
  }, () => { setzeInnen(true); blick(); zeigePunkte(); zeigeRaum(); });
}

// Türen auf einer Strecke, mit der Entfernung vom Anfang.
function tuerenAmWeg(strecke) {
  const liste = [];
  let bisher = 0;
  for (let i = 1; i < strecke.length; i++) {
    const a = strecke[i - 1], b = strecke[i], lang = a.distanceTo(b);
    for (const [name, x0, y0, x1, y1] of daten.tueren) {
      const t = bewegung.teile.get(`TUER_${name.replace('T_', '')}_Blatt`);
      for (let s = 0; t && s <= lang; s += 0.1) {
        const x = mische(a.x, b.x, s / (lang || 1)), y = -mische(a.z, b.z, s / (lang || 1));
        if (x > x0 - 0.05 && x < x1 + 0.05 && y > y0 - 0.05 && y < y1 + 0.05) { liste.push({ t, bei: bisher + s }); break; }
      }
    }
    bisher += lang;
  }
  return liste;
}

// Bewegt die Kamera im Rundgang über die verbundenen Punkte. Geschlossene Türen gehen dabei von selbst auf.
function gleite(ids, mindest = 0.7) {
  const strecke = [kamera.position.clone(), ...ids.map((i) => welt(...PUNKTE[i], AUGENHOEHE))];
  const laengen = strecke.slice(1).map((p, i) => p.distanceTo(strecke[i]));
  const summe = laengen.reduce((a, b) => a + b, 0);
  const tueren = tuerenAmWeg(strecke);
  let gelaufen = 0;
  for (const { t } of tueren) bewegung.stelle(t.name, 1);
  zustand.punkt = ids.at(-1);
  zeigePunkte();
  starteFahrt(Math.max(mindest, Math.min(3.5, summe / 2.8)), (t) => {
    let rest = gelaufen = sanft(t) * summe, i = 0;
    while (i < laengen.length - 1 && rest > laengen[i]) rest -= laengen[i++];
    kamera.position.lerpVectors(strecke[i], strecke[i + 1], laengen[i] ? Math.min(1, rest / laengen[i]) : 1);
    blick();
    zeigeRaum();
  }, zeigePunkte, () => tueren.some(({ t, bei }) => t.ist < 0.8 && bei > gelaufen - 0.2 && bei < gelaufen + 1));
}
function geheZuPunkt(id) {
  if (id === zustand.punkt || zustand.fahrt) return;
  gleite(weg(zustand.punkt, id).slice(1));
}
function zeigePunkte() {
  punkte.visible = zustand.modus === 'rundgang' && zustand.innen;
  punkte.children.forEach((p) => { p.visible = p.userData.punkt !== zustand.punkt; });
  zeichne();
}

// ---------- Bedienung ----------

const HINWEISE = {
  ansicht: ['Ziehen dreht, Mausrad zoomt. Herd, Lampen, Türen, Schränke und Knöpfe lassen sich anklicken.', 'Ein Finger dreht, zwei Finger zoomen. Herd, Lampen, Türen, Schränke und Knöpfe lassen sich antippen.'],
  rundgang: ['Punkt am Boden anklicken, zum Umschauen ziehen. Die Sensoren reagieren auf dich wie auf Margarete.', 'Punkt am Boden antippen, zum Umschauen wischen. Die Sensoren reagieren auf dich wie auf Margarete.'],
  laufen: ['Mit WASD oder Pfeiltasten laufen, zum Umschauen ziehen. Die Sensoren reagieren auf dich wie auf Margarete.', 'Links mit dem Kreis laufen, rechts zum Umschauen wischen. Die Sensoren reagieren auf dich wie auf Margarete.'],
};
let hinweisUhr;
function hinweis(modus) {
  const h = $('#hinweis');
  h.textContent = HINWEISE[modus][amHandy.matches ? 1 : 0];
  h.classList.remove('weg');
  clearTimeout(hinweisUhr);
  hinweisUhr = setTimeout(() => h.classList.add('weg'), 7000);
}

function setzeModusKnopf(modus) {
  if (zustand.modus !== modus) hinweis(modus);
  zustand.modus = modus;
  document.querySelectorAll('[data-modus]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modus === modus)));
  $('#stick').hidden = !(modus === 'laufen' && amHandy.matches);
  $('#raum').hidden = modus === 'ansicht';
  tasten.clear();
  if (modus !== 'rundgang') punkte.visible = false;
  zeichne();
}
function markiereAnsicht() {
  document.querySelectorAll('[data-ansicht]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ansicht === zustand.ansicht?.id)));
}
function zeigeRaum() {
  const r = raumBei(kamera.position.x, -kamera.position.z, daten);
  if (r && $('#raum').textContent !== RAUMNAMEN[r]) $('#raum').textContent = RAUMNAMEN[r];
}
function menue(auf) {
  $('#leiste').classList.toggle('offen', auf);
  $('#menue').setAttribute('aria-expanded', String(auf));
}

const tasten = new Set();
for (const a of [...ANSICHTEN, ...SZENEN.filter((x) => x.name)]) {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: a.name });
  b.dataset.ansicht = a.id;
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => { schliesseKarte(); menue(false); fahreZuAnsicht(holeAnsicht(a.id)); });
  $('#ansichten').append(b);
}
$('#menue').addEventListener('click', () => menue(!$('#leiste').classList.contains('offen')));
document.querySelectorAll('[data-modus]').forEach((b) => b.addEventListener('click', () => {
  menue(false);
  schliesseKarte();
  if (b.dataset.modus === 'ansicht') { if (zustand.modus !== 'ansicht') fahreZuAnsicht(ANSICHTEN[0]); }
  else geheHinein(b.dataset.modus);
}));
document.querySelectorAll('button[data-licht]').forEach((b) => b.addEventListener('click', () => simulation.stelleTageszeit(b.dataset.licht === 'nacht')));
document.querySelectorAll('[data-geraete]').forEach((b) => b.addEventListener('click', () => {
  zustand.geraete = b.dataset.geraete;
  document.querySelectorAll('[data-geraete]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  if (zustand.geraete === 'aus') schliesseKarte();
  geraeteGruppe.visible = zustand.geraete !== 'aus';
  faerbeGeraete();
}));

// Infokarte
function zeigeKarte(name) {
  const g = geraete.get(name), k = $('#karte');
  zustand.gewaehlt = name;
  k.querySelector('h3').textContent = g.info.name;
  k.querySelector('.ort').textContent = RAUMNAMEN[g.raum];
  k.querySelector('.aufgabe').textContent = g.info.aufgabe;
  k.querySelector('.teile').replaceChildren(...g.info.teile.map(([was, preis, link]) => {
    const li = document.createElement('li'), name = document.createElement(link ? 'a' : 'span');
    name.textContent = was;
    if (link) Object.assign(name, { href: link, target: '_blank', rel: 'noopener noreferrer' });
    li.append(name);
    if (preis) li.append(Object.assign(document.createElement('span'), { className: 'preis', textContent: preis }));
    return li;
  }));
  k.querySelector('.stand').hidden = !g.info.teile.some(([, preis]) => preis);
  k.hidden = false;
  karteNeu();
  faerbeGeraete();
}
// Was ein Klick am Gerät tut, geht auch über seine Karte.
function karteNeu() {
  if (!zustand.gewaehlt) return;
  const feld = $('#karte .aktionen'), name = zustand.gewaehlt, text = simulation.bedienung(name)?.text ?? '';
  if (feld.textContent === text) return;
  feld.replaceChildren();
  if (!text) return;
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text });
  b.addEventListener('click', () => simulation.bediene(name));
  feld.append(b);
}
function schliesseKarte() {
  if (!zustand.gewaehlt) return;
  zustand.gewaehlt = null;
  $('#karte').hidden = true;
  faerbeGeraete();
}
$('#karte-zu').addEventListener('click', schliesseKarte);

function fuelleListe() {
  const liste = $('#geraeteliste');
  for (const raum of Object.keys(RAUMNAMEN)) {
    const hier = [...geraete.values()].filter((g) => g.raum === raum);
    if (!hier.length) continue;
    liste.append(Object.assign(document.createElement('h3'), { textContent: RAUMNAMEN[raum] }));
    for (const g of hier) {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: g.info.name });
      b.addEventListener('click', () => {
        if (zustand.geraete === 'aus') $('[data-geraete="normal"]').click();
        menue(false);
        zeigeGeraet(g);
      });
      liste.append(b);
    }
  }
}
// Ansicht auf ein Gerät, von der Raumseite aus schräg auf seine Wand.
function ansichtZu(g, vorgabe = {}) {
  const [x0, y0, x1, y1] = daten.raeume[g.raum];
  const x = g.mitte.x, y = -g.mitte.z, z = g.mitte.y;
  const [abstand, wand] = [[x - x0, 90], [x1 - x, -90], [y - y0, 180], [y1 - y, 0]].sort((a, b) => a[0] - b[0])[0];
  let azimut = 20;
  if (abstand < 0.6) {
    const mitte = Math.atan2((x0 + x1) / 2 - x, y - (y0 + y1) / 2) / grad;
    const dreh = ((mitte - wand + 540) % 360) - 180;
    azimut = wand + Math.max(-28, Math.min(28, dreh));
  }
  return { id: null, ziel: [x, y, z], azimut, neigung: z > 2.3 ? 12 : 28, b: 0.55, h: 0.55, fokus: [g.raum], ...vorgabe };
}
function zeigeGeraet(g) {
  zeigeKarte(g.name);
  fahreZuAnsicht(ansichtZu(g));
}

// Zeiger: Klick, Umschauen
const zeiger = new THREE.Vector2(), auge = new THREE.Raycaster();
function richte(e) {
  const r = bild.getBoundingClientRect();
  zeiger.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  auge.setFromCamera(zeiger, kamera);
}
// Nur Wände und Stürze: Die Hülle einer offenen Tür umfasst ihren ganzen Schwenkbereich.
const freieSicht = (p) => !teile.some((t) => t.s > 0.5 && (t.art === 'WAND' || t.art === 'STURZ') && verdeckt(kamera.position, p, t.box));

const _box = new THREE.Box3(), _richtung = new THREE.Vector3();
const inZweig = (o, wurzel) => { for (; o; o = o.parent) if (o === wurzel) return true; return false; };
// Steckt ein Gerät hinter einer geschlossenen Tür, trifft der Klick die Tür.
function unverdeckt(g) {
  const weit = _richtung.copy(g.mitte).sub(kamera.position).length();
  const t = anfassen.erster(kamera.position, _richtung.normalize(), weit);
  return !t || inZweig(t.object, g.objekt) || t.distance > weit - Math.max(0.05, g.box.getSize(_hilf).length() / 2);
}
// Aus der Übersicht greift man nicht nach einer Brille.
const zuKlein = (o) => _box.setFromObject(o).getSize(_hilf).length() / _box.getCenter(_treffer).distanceTo(kamera.position) / Math.tan((kamera.fov * grad) / 2) * bild.clientHeight < 34;
const platten = []; // [Name, Mitte] der vier Kochplatten
function plattenBei(p) { return [...platten].sort((a, b) => a[1].distanceToSquared(p) - b[1].distanceToSquared(p))[0]?.[0]; }
function treffer(e) {
  richte(e);
  if (dinge.inHand) { const teil = dinge.teilInHand(auge.ray.origin, auge.ray.direction); return teil && { teil }; }
  const vorn = anfassen.erster(auge.ray.origin, auge.ray.direction);
  let teil = vorn && anfassen.teilVon(vorn.object);
  if (teil?.ding?.art === 'heben' && zuKlein(teil.o)) teil = null;
  const zoll = e.pointerType === 'touch' ? 0.028 : 0.014, nah = [];
  if (zustand.geraete !== 'aus') {
    for (const g of geraete.values()) {
      const d = g.mitte.distanceTo(kamera.position);
      const rand = Math.min(0.25, d * zoll * (kamera.fov / 40));
      _box.copy(g.box).expandByScalar(rand);
      const p = auge.ray.intersectBox(_box, _treffer);
      let a = p ? p.distanceTo(kamera.position) + auge.ray.distanceToPoint(g.mitte) * 2 : Infinity;
      if (marken.visible && g.marke.visible) {
        _hilf.copy(g.mitte).project(kamera);
        const px = Math.hypot((_hilf.x - zeiger.x) * bild.clientWidth, (_hilf.y - zeiger.y) * bild.clientHeight) / 2;
        if (_hilf.z < 1 && px < (e.pointerType === 'touch' ? 22 : 13)) a = Math.min(a, px / 1000);
      }
      if (a < Infinity) nah.push([a, g]);
    }
  }
  nah.sort((a, b) => a[0] - b[0]);
  const geraet = nah.find(([, g]) => (marken.visible && g.marke.visible) || unverdeckt(g))?.[1];
  if (teil && geraet && inZweig(teil.o, geraet.objekt)) return { teil }; // Backofenklappe
  if (geraet) return { geraet: geraet.name, platte: vorn && plattenBei(vorn.point) };
  if (teil) return { teil };
  if (vorn && vorn.point.y < 0.06 && zustand.modus === 'ansicht') {
    const x = vorn.point.x, y = -vorn.point.z, raum = raumBei(x, y, daten);
    return raum && { boden: raum, x, y };
  }
  if (!punkte.visible) return null;
  const boden = auge.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
  if (!boden || !freieSicht(boden)) return null;
  let ziel = null, abstand = 1.3;
  for (const p of punkte.children) {
    const a = p.position.distanceTo(boden);
    if (p.visible && a < abstand && freieSicht(p.position)) { abstand = a; ziel = p.userData.punkt; }
  }
  return ziel && { punkt: ziel };
}

const finger = new Map();
let ruheUhr;
let klick = null, schwebt = null, schwebeZeit = 0, ruhtSeit = 0;
const textZu = (t) => (zustand.geraete !== 'hervor' && simulation.bedienung(t.geraet, t.platte)?.text) || geraete.get(t.geraet).info.name;
// In welchem Raum etwas steht. Eine Zimmertür gehört zu dem Raum, in dem Margarete gerade ist, sonst zum Flur.
function raumVon(t) {
  const o = t.ding?.o ?? t.o ?? t.lampen?.[0].o;
  if (t.tuer) return t.tuer === 'Balkon' ? 'Wohnzimmer' : RAUMNAMEN[t.tuer] && simulation.istIn(t.tuer) ? t.tuer : 'Flur';
  for (let k = o; k; k = k.parent) if (RAUMNAMEN[k.userData.raum]) return k.userData.raum;
  return t.lampen?.[0].raum;
}
function fasseAn(t) {
  const raum = raumVon(t), o = t.ding?.o ?? t.o ?? t.lampen?.[0].o, [x, y] = o ? [_box.setFromObject(o).getCenter(_hilf).x, -_hilf.z] : [0, 0];
  if (raum) simulation.beruehre(raum, x, y);
  if (t.ding) {
    dinge.klick(t.ding);
    if (dinge.inHand) { orbit.enabled = false; bild.classList.add('haelt'); $('#hinweis').classList.add('weg'); schattenNeu(); }
  } else if (t.lampen) { leuchten.schalte(t.lampen); stile?.lichtNeu(); klang.spiele('schalter'); }
  else if (!simulation.griff(t)) bewegung.stelle(t.name, t.soll > 0.5 ? 0 : 1);
  zeichne();
}
// Der Klick bedient ein Gerät direkt. Seine Karte zeigen die Liste und „Hervorheben“.
function nimmGeraet(name, platte) {
  if (zustand.geraete === 'hervor' || !simulation.bediene(name, platte)) { zeigeKarte(name); return; }
  schliesseKarte();
  klang.spiele('schalter');
}
// Zeigt unter der Maus, was ein Klick tut.
function schwebe(jetzt) {
  if (!schwebt || jetzt - schwebeZeit < 45) return;
  const e = schwebt, tipp = $('#tipp');
  schwebt = null; schwebeZeit = jetzt;
  let t = finger.size || zustand.fahrt || e.type === 'pointerleave' ? null : treffer(e);
  if (t?.teil && simulation.gesperrt(t.teil)) t = null;
  bild.classList.toggle('ziel', !!t && !t.boden);
  if (anfassen.betone(t?.teil ?? null)) zeichne();
  const text = dinge.inHand && !t ? '' : t?.teil ? anfassen.text(t.teil) : t?.geraet ? textZu(t) : t?.boden && jetzt - ruhtSeit > 500 ? simulation.zielText(t.boden) : '';
  tipp.hidden = !text;
  if (!text) return;
  tipp.textContent = text;
  const r = bild.getBoundingClientRect();
  tipp.style.left = `${Math.min(e.clientX - r.left + 16, r.width - tipp.offsetWidth - 8)}px`;
  tipp.style.top = `${Math.min(e.clientY - r.top + 18, r.height - tipp.offsetHeight - 8)}px`;
}
bild.addEventListener('pointerleave', (e) => { schwebt = e; });
bild.addEventListener('pointerdown', (e) => {
  document.activeElement?.blur(); // sonst lösen Tasten beim Laufen den letzten Knopf aus
  menue(false);
  finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
  klick = finger.size === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
  bild.classList.add('zieht');
  if (zustand.modus !== 'ansicht') bild.setPointerCapture(e.pointerId);
});
bild.addEventListener('pointermove', (e) => {
  const f = finger.get(e.pointerId);
  if (klick && Math.hypot(e.clientX - klick.x, e.clientY - klick.y) > 7) klick = null;
  if (!f) { if (e.pointerType === 'mouse') { schwebt = e; ruhtSeit = performance.now(); clearTimeout(ruheUhr); ruheUhr = setTimeout(() => { if (!finger.size) schwebt = e; }, 550); } return; }
  if (dinge.inHand) {
    if (finger.size === 1) dinge.drehe((e.clientX - f.x) * 0.011, (e.clientY - f.y) * 0.011);
    f.x = e.clientX; f.y = e.clientY;
    zeichne();
    return;
  }
  if (zustand.modus !== 'ansicht' && zustand.innen) {
    const andere = [...finger].find(([id]) => id !== e.pointerId)?.[1];
    if (andere) {
      const vorher = Math.hypot(f.x - andere.x, f.y - andere.y), jetzt = Math.hypot(e.clientX - andere.x, e.clientY - andere.y);
      zoomeInnen(vorher / Math.max(1, jetzt));
    } else {
      const k = (kamera.fov * grad) / bild.clientHeight;
      zustand.gier -= (e.clientX - f.x) * k;
      zustand.nick = Math.max(-1.35, Math.min(1.35, zustand.nick + (e.clientY - f.y) * k));
      if (!zustand.fahrt) blick();
    }
  }
  f.x = e.clientX; f.y = e.clientY;
});
const loslassen = (e) => {
  finger.delete(e.pointerId);
  if (!finger.size) bild.classList.remove('zieht');
  if (e.type === 'pointerup' && klick && dinge.inHand) {
    const t = treffer(e);
    if (t) fasseAn(t.teil); else dinge.lege();
  } else if (e.type === 'pointerup' && klick && performance.now() - klick.t < 600 && !zustand.fahrt) {
    const t = treffer(e);
    const karteOffen = !!zustand.gewaehlt;
    if (t?.geraet) nimmGeraet(t.geraet, t.platte);
    else { schliesseKarte(); if (t?.teil) fasseAn(t.teil); else if (t?.punkt) geheZuPunkt(t.punkt); else if (t?.boden && !karteOffen) simulation.schicke(t.boden, t.x, t.y); }
    if (e.pointerType === 'mouse') schwebt = e;
  }
  klick = null;
};
bild.addEventListener('pointerup', loslassen);
bild.addEventListener('pointercancel', loslassen);
function zoomeInnen(faktor) { setzeFov(Math.max(30, Math.min(90, kamera.fov * faktor))); zeichne(); }
bild.addEventListener('wheel', (e) => {
  if (dinge.inHand) { e.preventDefault(); dinge.naeher(Math.exp(e.deltaY * 0.0008)); zeichne(); return; }
  if (zustand.modus === 'ansicht') return;
  e.preventDefault();
  zoomeInnen(Math.exp(e.deltaY * 0.0008));
}, { passive: false });
orbit.addEventListener('start', () => { zustand.ansicht = null; markiereAnsicht(); });

// Tastatur
const RICHTUNG = { KeyW: 'vor', ArrowUp: 'vor', KeyS: 'zurueck', ArrowDown: 'zurueck', KeyA: 'links', KeyD: 'rechts', ArrowLeft: 'drehl', ArrowRight: 'drehr' };
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { dinge.lege(); schliesseKarte(); menue(false); return; }
  const r = RICHTUNG[e.code];
  if (r && dinge.inHand) dinge.lege();
  if (!r || zustand.modus === 'ansicht' || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (zustand.modus === 'rundgang' && !zustand.fahrt && (r === 'vor' || r === 'zurueck')) {
    const [x, y] = PUNKTE[zustand.punkt];
    const soll = zustand.gier + (r === 'zurueck' ? PI : 0);
    const nah = nachbarn[zustand.punkt].map((id) => {
      const w = Math.atan2(PUNKTE[id][0] - x, PUNKTE[id][1] - y) - soll;
      return [Math.abs(Math.atan2(Math.sin(w), Math.cos(w))), id];
    }).sort((a, b) => a[0] - b[0])[0];
    if (nah[0] < 65 * grad) geheZuPunkt(nah[1]);
    return;
  }
  tasten.add(r);
  if (e.shiftKey) tasten.add('schnell'); else tasten.delete('schnell');
});
addEventListener('keyup', (e) => { if (e.key === 'Shift') tasten.delete('schnell'); tasten.delete(RICHTUNG[e.code]); });
addEventListener('blur', () => tasten.clear());

// Daumenkreis
const stick = { x: 0, y: 0, id: null };
{
  const el = $('#stick'), knopf = el.firstElementChild;
  const setze = (x, y) => { stick.x = x; stick.y = y; knopf.style.transform = `translate(${x * 38}px, ${y * 38}px)`; zeichne(); };
  const lies = (e) => {
    const r = el.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / 45, y = (e.clientY - r.top - r.height / 2) / 45;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    setze(x, y);
  };
  el.addEventListener('pointerdown', (e) => { stick.id = e.pointerId; el.setPointerCapture(e.pointerId); lies(e); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) lies(e); });
  for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, (e) => { if (e.pointerId === stick.id) { stick.id = null; setze(0, 0); } });
}

function laufe(dt) {
  if (zustand.modus === 'ansicht' || !zustand.innen || zustand.fahrt || dinge.inHand) return;
  const hat = (t) => (tasten.has(t) ? 1 : 0);
  const dreh = hat('drehr') - hat('drehl') + (zustand.modus === 'rundgang' ? hat('rechts') - hat('links') : 0);
  if (dreh) { zustand.gier += dreh * dt * 1.7; blick(); }
  if (zustand.modus !== 'laufen') return;
  let v = hat('vor') - hat('zurueck') - stick.y, s = hat('rechts') - hat('links') + stick.x;
  const l = Math.hypot(v, s);
  if (l < 0.08) return;
  if (l > 1) { v /= l; s /= l; }
  const weit = (hat('schnell') ? 2.8 : 1.5) * dt;
  const p = { x: kamera.position.x, y: -kamera.position.z };
  gehe(p, (Math.sin(zustand.gier) * v + Math.cos(zustand.gier) * s) * weit, (Math.cos(zustand.gier) * v - Math.sin(zustand.gier) * s) * weit, [...sperren, ...bewegung.sperren(p)]);
  kamera.position.copy(welt(p.x, p.y, AUGENHOEHE));
  zeigeRaum();
  zeichne();
}

// ---------- Beschriftung ----------

const namen = [['Kueche', 1.6, 2.3], ['Gaestezimmer', 4.95, 1.5], ['Bad', 7.45, 1.7], ['Flur', 4.3, 3.97], ['Wohnzimmer', 1.9, 6.3], ['Schlafzimmer', 6.3, 5.5], ['Balkon', 3.6, 10.1]]
  .map(([r, x, y]) => {
    const el = Object.assign(document.createElement('span'), { textContent: RAUMNAMEN[r] });
    $('#raumnamen').append(el);
    return { el, p: welt(x, y, r === 'Balkon' ? 0.8 : 2.4) };
  });
function zeigeNamen() {
  const an = zustand.modus === 'ansicht' && !zustand.fahrt && !fokusRaeume().length;
  $('#raumnamen').hidden = !an;
  if (!an) return;
  for (const { el, p } of namen) {
    _hilf.copy(p).project(kamera);
    el.style.transform = `translate(${(_hilf.x + 1) / 2 * bild.clientWidth}px, ${(1 - _hilf.y) / 2 * bild.clientHeight}px) translate(-50%, -50%)`;
  }
}
function zeigeMarken() {
  // Ein ausgewähltes Gerät wird immer markiert, auch wenn es im Bett oder im Schrank steckt.
  marken.visible = zustand.geraete === 'hervor' || !!zustand.gewaehlt;
  if (!marken.visible) return;
  const hoehe = 2 * Math.tan((kamera.fov * grad) / 2);
  const g = hoehe * 20 / bild.clientHeight;
  for (const m of marken.children) {
    m.scale.setScalar(g * (m.userData.geraet === zustand.gewaehlt ? 1.4 : 1));
    m.visible = m.userData.geraet === zustand.gewaehlt || (zustand.geraete === 'hervor' && (!zustand.innen || freieSicht(m.position)));
  }
}

// ---------- Ablauf ----------

const _mass = new THREE.Vector2();
function groesse() {
  const b = buehne.clientWidth, h = buehne.clientHeight;
  if (!b || !h) return;
  renderer.setSize(b, h, false);
  renderer.getDrawingBufferSize(_mass); stile?.groesse(_mass.x, _mass.y);
  kamera.aspect = b / h;
  setzeAusschnitt();
  if (zustand.ansicht && !zustand.fahrt) fahreZuAnsicht(zustand.ansicht, true);
  zeichne();
}

// Hält den freien Teil des Bildes in der Mitte.
function setzeAusschnitt() {
  const b = bild.clientWidth, h = bild.clientHeight;
  if (oben) kamera.setViewOffset(b, h, 0, -oben / 2, b, h); else kamera.clearViewOffset();
  kamera.updateProjectionMatrix();
}
function folgeMeldung(dt) {
  if ($('.alarmkarte')) return;
  const soll = randOben();
  if (oben === soll) return;
  oben = Math.abs(soll - oben) < 1 ? soll : oben + (soll - oben) * (1 - Math.exp(-dt * 6));
  setzeAusschnitt();
  if (zustand.ansicht && !zustand.fahrt) stelleKamera(zustand.ansicht);
  zeichne();
}

function zeichneBild() {
  if (!stile) { renderer.render(szene, kamera); return; }
  // Von oben spiegelt der Fußboden kaum, dann entfällt das zweite Zeichnen der Wohnung.
  const { werte } = stile.boden, kraft = werte.x;
  if (kamera.getWorldDirection(_hilf).y < -0.5) werte.x = 0;
  stile.zeichne();
  werte.x = kraft;
}

let vorher = 0;
function bildschritt(jetzt) {
  const echt = Math.min(0.25, (jetzt - vorher) / 1000), dt = Math.min(0.1, echt);
  vorher = jetzt;
  bewegeFahrt(echt);
  laufe(dt);
  if (simulation.schritt(echt)) { zeichne(); messe(echt); }
  const bewegt = Math.max(bewegung.schritt(echt), dinge.schritt(echt, simulation.logik.s.zeit), leuchten.schritt(echt));
  if (!dinge.inHand && bild.classList.contains('haelt')) { bild.classList.remove('haelt'); if (zustand.modus === 'ansicht' && !zustand.fahrt) orbit.enabled = true; }
  if (bewegt === 2) schattenNeu(); else if (bewegt) zeichne();
  schwebe(jetzt);
  folgeMeldung(echt);
  if (zustand.modus === 'ansicht' && !zustand.fahrt && !dinge.inHand) orbit.update();
  if (neuZeichnen) pruefeWaende();
  bewegeWaende(echt);
  if (!neuZeichnen) return;
  neuZeichnen = false;
  zeigeMarken();
  zeigeNamen();
  pruefePunktlichter();
  buendel.gleicheAb();
  stile?.raum(zustand.innen ? raummitte[raumBei(kamera.position.x, -kamera.position.z, daten)] ?? null : null);
  szene.matrixWorldAutoUpdate = false; // hat gleicheAb schon erledigt
  zeichneBild();
  szene.matrixWorldAutoUpdate = true;
  if (!stile?.wechselt) dinge.zeichne(renderer, sonne, himmel, buendel);
}

// ---------- Stil ----------

const STILE = ['Freundlich', 'Gemalt', '1980er', 'Effekte', 'Zeichnung'];
STILE.forEach((name, i) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
  b.dataset.stil = i + 1;
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => waehleStil(i + 1));
  $('.stile').append(b);
});
// Schaltet um, ohne die Seite neu zu laden: Kamera, Türen, Licht und Simulation bleiben. Ergebnis: gelungen?
async function waehleStil(n) {
  if (!stile) return false;
  const knoepfe = [...document.querySelectorAll('[data-stil]')], ihrer = knoepfe[n - 1];
  ihrer.setAttribute('aria-busy', 'true');
  let ging = false;
  await lichtlauf; // sonst bricht der Wechsel eine laufende Übersetzung ab
  try { ging = await stile.setze(n, { nacht: zustand.nacht }); } catch (fehler) { console.warn(`Stil ${n} lässt sich nicht laden.`, fehler); }
  ihrer.removeAttribute('aria-busy');
  knoepfe.forEach((b, i) => { b.title = stile.daten[i + 1]?.name ?? ''; b.setAttribute('aria-pressed', String(i + 1 === stile.nr)); });
  if (!ging) return false;
  const ort = new URL(location.href);
  if (n > 1) ort.searchParams.set('stil', n); else if (ort.searchParams.has('stil')) ort.searchParams.delete('stil');
  if (n > 1 || /[?&]stil=/.test(location.search)) history.replaceState(null, '', ort);
  zeigeAusblicke();
  stelleLampen();
  wasser?.passe();
  if (gestartet) stelleLichterEin(zustand.qualitaet);
  schattenNeu();
  return true;
}

// ---------- Grafikstufe ----------

let simulation, bewegung, leuchten, dinge, anfassen, buendel, wasser, stile = null;
const holeAnsicht = (id) => { const a = [...ANSICHTEN, ...SZENEN].find((x) => x.id === id); return a.geraet && geraete.has(a.geraet) ? ansichtZu(geraete.get(a.geraet), a) : a; };
const STUFEN = ['niedrig', 'mittel', 'hoch'];
let gestartet = false; // Vor dem ersten Bild keine Lampenfassungen übersetzen, das hielte den Start um Sekunden auf
function setzeQualitaet(q) {
  zustand.qualitaet = q;
  $('#grafik').value = q;
  renderer.setPixelRatio(Math.min(devicePixelRatio, { hoch: 2, mittel: 1.25, niedrig: 1 }[q]));
  sonne.shadow.mapSize.setScalar({ hoch: 2048, mittel: 2048, niedrig: 1024 }[q]);
  sonne.shadow.map?.dispose(); sonne.shadow.map = null;
  stile?.stufe(q);
  if (gestartet) stelleLichterEin(q);
  simulation.qualitaet(q);
  wasser?.qualitaet(q);
  groesse();
  schattenNeu();
}
$('#grafik').addEventListener('change', (e) => { zustand.qualitaetFest = true; setzeQualitaet(e.target.value); });
// Ruckelt es dauerhaft, geht die Grafik eine Stufe zurück.
let langsam = 0;
function messe(dt) {
  if (zustand.qualitaetFest || document.hidden || !document.hasFocus()) return;
  langsam = dt > 0.034 ? langsam + 1 : Math.max(0, langsam - 1);
  if (langsam < 90) return;
  langsam = 0;
  const i = STUFEN.indexOf(zustand.qualitaet);
  if (i > 0) setzeQualitaet(STUFEN[i - 1]);
}

baueAuf(await ladeModell());
bewegung = neueBewegung(szene);
leuchten = neueLeuchten({ szene, kamera, bewegung, welt, raumVon: (x, y) => raumBei(x, y, daten), raeume: { ...daten.raeume, Balkon: daten.balkon } });
dinge = neueDinge({ szene, kamera, bewegung, leuchten, welt, raumVon: (x, y) => raumBei(x, y, daten) });
// Die fünf Stile. Fehlt das Modul oder eins seiner Bilder, bleibt die Wohnung im ersten Stil ohne Nachbearbeitung.
const raummitte = Object.fromEntries(Object.entries(daten.raeume).map(([r, [x0, y0, x1, y1]]) => [r, welt((x0 + x1) / 2, (y0 + y1) / 2, 1.5)]));
try {
  stile = await neueStile({
    renderer, szene, kamera, sonne, fuell: himmel, ausblicke, handy: amHandy.matches, raeume: Object.values(raummitte), grundlicht,
    umgefaerbt() { szene.updateMatrixWorld(); buendel?.baue(); }, gezeichnet: gezeichnetes, neuZeichnen: zeichne,
  });
} catch (fehler) { console.warn('Die Stile lassen sich nicht laden.', fehler); $('#stil').hidden = true; }
buendel = neueBuendel({ szene, netze, eigene: new Set([...(stile?.ferne ?? []), ...[...geraete.values()].flatMap((g) => g.materialien.map(({ m }) => m)), ...leuchten.lampen.flatMap((l) => l.stoffe.map(({ m }) => m))]) });
buendel.baue();
szene.traverse((o) => { const z = /Kochfeld_Sensortasten_(Zone_\d)$/.exec(o.name)?.[1]; if (z) platten.push([z, new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3())]); });
const wassermelder = geraete.get('GERAET_12_Wasser_Bad')?.mitte;
wasser = neuesWasser({ szene, kamera, renderer, bewegung, melder: wassermelder ? [wassermelder.x, -wassermelder.z] : null, zielbild: () => stile?.effekte?.ziel ?? null });
anfassen = neuesAnfassen({ netze, bewegung, leuchten, dinge, buendel, wasser });
bewegung.melde.gehalten = (o) => !!dinge.inHand && inZweig(dinge.inHand.o, o);
bewegung.melde.zu = (t) => { if (t.dauer > 0.5) klang.spiele(t.tuer ? 'tuer' : 'schrank'); };
document.querySelectorAll('[data-ton]').forEach((b) => b.addEventListener('click', () => {
  klang.stumm = b.dataset.ton === 'aus';
  document.querySelectorAll('[data-ton]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
}));
szene.add(leuchten.gruppe);
simulation = neueSimulation({
  szene, kamera, daten, geraete, welt, zustand, zeichne, schattenNeu, punktlichter, bewegung, wasser, weg, naechsterPunkt, raumBei, PUNKTE, RAUMNAMEN, setzeLicht,
  setzeNachtlichter(n) {
    if (Object.keys(n).every((r) => !!zustand.nachtlichter[r] === n[r])) return;
    zustand.nachtlichter = n;
    zeigeNachtlichter(); faerbeGeraete(); stile?.lichtNeu();
  },
  leuchte(name, farbe) { if (zustand.leuchten[name] === farbe) return; zustand.leuchten[name] = farbe; faerbeGeraete(); },
  karteNeu, menue,
  fahreZu(id) { if (zustand.modus === 'ansicht') fahreZuAnsicht(holeAnsicht(id)); },
});
fuelleListe();
simulation.frei();
setzeLicht(!simulation.logik.hellDraussen());
setzeInnen(false);
new ResizeObserver(groesse).observe(buehne);
groesse();
setzeQualitaet(amHandy.matches ? 'niedrig' : 'hoch');
pruefePunktlichter();
const wunsch = Number(new URLSearchParams(location.search).get('stil'));
if (!(await waehleStil(STILE[wunsch - 1] ? wunsch : 1)) && wunsch > 1) await waehleStil(1);
fahreZuAnsicht(ANSICHTEN[0], true);
hinweis('ansicht');
$('#laden').hidden = true;
$('#leiste').inert = false;
renderer.setAnimationLoop(bildschritt);
gestartet = true;
setTimeout(() => stelleLichterEin(zustand.qualitaet), 400); // die Fassungen mit Lampen entstehen, während man sich schon umsieht
// Direkter Einstieg in ein Beispiel: index.html#sim-rauch
const einstieg = /^#sim-(\w+)$/.exec(location.hash)?.[1];
if (document.querySelector(`[data-sim="${einstieg}"]`)) simulation.starte(einstieg);

// Nur zum Prüfen in der Konsole.
window.wohnung = { bewegung, wasser, stile, waehleStil, leuchten, dinge, klang, anfassen, buendel, zustand, kamera, renderer, szene, teile, geraete, sperren, daten, orbit, schiebe, zeichne, bildschritt, simulation };
