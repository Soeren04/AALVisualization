import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { platzhalter } from './platzhalter.js?v=a04224343d';
import { GERAETE } from './geraete.js?v=a04224343d';
import { PUNKTE, WEGE, START, RAUMNAMEN, AUGENHOEHE } from './orte.js?v=a04224343d';
import { neuerSchnitt, rahme, dazwischen, mische, UEBERSICHT, GANZ, WEIT } from './kamera.js?v=a04224343d';
import { neuesBlaettern, stelleBei } from './blaettern.js?v=a04224343d';
import { neueFigur } from './figur.js?v=a04224343d';
import { FILM, WEITERE } from './sim/film.js?v=a04224343d';
import { standflaechen, nachWand } from './zerlegen.js?v=a04224343d';
import { neueBewegung } from './bewegung.js?v=a04224343d';
import { neueLeuchten } from './leuchten.js?v=a04224343d';
import { neueDinge } from './dinge.js?v=a04224343d';
import { klang } from './klang.js?v=a04224343d';
import { neuesAnfassen } from './anfassen.js?v=a04224343d';
import { neueBuendel } from './buendeln.js?v=a04224343d';
import { neuerSchrank } from './ki/schrank.js?v=a04224343d';
import { neueSimulation } from './sim/simulation.js?v=a04224343d';
import { neueSchattenkarte } from './schattenkarte.js?v=a04224343d';
import { sparlader, gepackt, ladeBild, bilderVon } from './sparbild.js?v=a04224343d';
import { neuesWasser } from './wasser/wasser.js?v=a04224343d';
import { neuerAnschluss } from './brand/anschluss.js?v=a04224343d';
import { vorbereite, neuerStil } from '../stile/daten/stil.js?v=a04224343d';
import { hindernisse, gehe, schiebe, raumBei } from './kollision.js?v=a04224343d';

const { laden } = window;
const $ = (s) => document.querySelector(s);
// index.html?einbetten zeigt nur das Bild, ohne Text und Knöpfe, zum Beispiel in einem Rahmen auf einer anderen Seite.
const eingebettet = new URLSearchParams(location.search).has('einbetten');
document.body.classList.toggle('einbetten', eingebettet);
const buehne = $('#buehne'), bild = $('#bild');
const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
const amHandy = matchMedia('(pointer: coarse)');
// Handys bekommen kleine Bilder, keine Eckenschatten, kein ausgearbeitetes Feuer und die Lampen erst, wenn eine brennt. Mit allem zusammen starteten iPhones neu. Nachmessen: test/speicher.html
const sparsam = amHandy.matches;
// Nach einem Absturz startet die Ansicht noch einfacher. 1: ohne Schatten und Bildstil, 2: auch ohne die Figur, es bleibt der Platzhalter. Siehe index.html
const { stufe: notstufe, schritt } = laden;
const neuerLader = () => (sparsam ? sparlader(new GLTFLoader()) : new GLTFLoader());
schritt('Grafik');
const PI = Math.PI, grad = PI / 180;
const welt = (x, y, z = 0) => new THREE.Vector3(x, z, -y);

// ort: 'film' beim Hinunterscrollen, 'frei' in der freien Ansicht. modus: 'ansicht' von oben, 'laufen' auf Augenhöhe.
const zustand = {
  ort: 'film', modus: 'ansicht', innen: false, nacht: false, geraete: 'normal',
  ansicht: null, gier: 0, nick: 0, fahrt: null, gewaehlt: null,
  nachtlichter: {}, leuchten: {}, qualitaet: null,
};

// ---------- Szene ----------

const renderer = new THREE.WebGLRenderer({ canvas: bild, antialias: !sparsam, powerPreference: sparsam ? 'default' : 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, sparsam ? (notstufe ? 1 : 1.5) : 2));
renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has('pruefen'); // die Rückfrage hält das Bild an, bis der Shader übersetzt ist
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = !notstufe;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;

// Nimmt der Browser der Seite die Grafik weg und gibt sie nicht bald zurück, bliebe das Bild leer stehen.
let ausfall = 0;
bild.addEventListener('webglcontextlost', () => { schritt('Grafik weg'); ausfall = setTimeout(() => laden.ausfall(), 4000); });
bild.addEventListener('webglcontextrestored', () => { clearTimeout(ausfall); if (sparsam) laden.ausfall(); else schattenNeu(); }); // am Handy sind die Bilder nach dem Hochladen weg

const schneide = neuerSchnitt(renderer);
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

// Von außen steht die Wohnung vor einer ruhigen Fläche.
const FLAECHE = { tag: new THREE.Color('#bcd0d8'), nacht: new THREE.Color('#38465f') };

const kamera = new THREE.PerspectiveCamera(40, 1, 0.05, 220);
const orbit = new OrbitControls(kamera, bild);
Object.assign(orbit, { enableDamping: true, dampingFactor: 0.12, minDistance: 0.6, maxDistance: 90, maxPolarAngle: 88 * grad, zoomToCursor: true, screenSpacePanning: false });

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
const schattenkarte = neueSchattenkarte(renderer, () => simulation?.figur.bild, () => simulation.figur.gruppe.position);
const schattenNeu = () => { schattenkarte.ganz(); zeichne(); };
const figurschatten = () => { schattenkarte.figur(); zeichne(); }; // nur Margarete hat sich bewegt
orbit.addEventListener('change', zeichne);

// ---------- Wohnung laden ----------

const daten = await (await fetch('daten/wohnung.json?v=0053f79f03')).json();
const sperren = hindernisse(daten);

async function ladeModell() {
  let da = true;
  for (let versuch = 1; versuch <= 3; versuch++) {
    try {
      // Der erste Abruf läuft schon, seit die Seite offen ist, siehe index.html.
      const roh = await (versuch === 1 ? laden.modell : laden.hole());
      schritt('Modell lesen');
      const gltf = await neuerLader().parseAsync(roh, '');
      return gltf.scene;
    } catch (fehler) {
      console.warn(`Modell nicht geladen, Versuch ${versuch} von 3.`, fehler);
      da = !/404/.test(fehler.message);
    }
  }
  if (!da) return platzhalter(daten); // Kein Modell im Ordner: einfache Körper aus dem Grundriss
  laden.fehler();
  return new Promise(() => {});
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

const blaetter = [];    // Türblätter und Wandstücke, die in einer Szene im Weg wären
// Margarete aus dem Modell: FIGUR_Margarete_steht, FIGUR_Margarete_liegt und FIGUR_Margarete_drueckt. Fehlt eine Haltung, bleibt dafür der Platzhalter.
const figur = {};
function nimmFigur(modell) {
  modell.updateMatrixWorld(true);
  for (const art of ['steht', 'liegt', 'drueckt']) {
    const o = modell.getObjectByName(`FIGUR_Margarete_${art}`);
    if (!o) continue;
    o.removeFromParent();
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); // wo sie in Blender steht, ist egal
    figur[art] = new THREE.Group().add(o);
  }
}

function baueAuf(modell) {
  nimmFigur(modell);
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
  // Steht in einer Szene ein Schrank vor einer weggeschnittenen Wand, hinge er in der Luft. Er versinkt dann wie eine Wand.
  for (const name of new Set([...FILM, ...WEITERE].flatMap((s) => s.ohne ?? []))) {
    if (/_Blatt$|^WAND_/.test(name)) { const o = modell.getObjectByName(name) ?? szene.getObjectByName(name); if (o) blaetter.push(o); continue; } // Türblätter und kurze Wandstücke blenden nur aus
    const o = szene.getObjectByName(name) ?? modell.getObjectByName(name);
    if (!o) continue;
    const huelle = new THREE.Group(), i = moebel.findIndex(([m]) => m === o);
    if (i >= 0) moebel.splice(i, 1);
    szene.add(huelle);
    huelle.attach(o);
    teile.push({ art: 'DEKO', name, huelle, box: new THREE.Box3().setFromObject(o), ganz: true, frei: true, s: 1, ziel: 1 });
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
    if (t.frei) t.halt = [];
    else if (t.art === 'DEKO') {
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
// Der Stützgriff bleibt stehen, wenn die Wand wegfällt: Vorn sitzt der Knopf darauf.
const platz = (o) => (/Bad_Klappgriff/.test(o.name) ? 'boden' : o.userData.decke ? 'decke' : o.userData.wand ? 'wand' : null) ?? (/Deckenleuchte|Pendelleuchte/.test(o.name) ? 'decke'
  : /Bild|Vorhang|Fensterdeko|Fensterbank|Spiegel|Lichtschalter|Uhr|Oberschraenke|Unterbauleuchte|Bad_Handtuch|_Heizkoerper/.test(o.name) ? 'wand' : 'boden');
// Blumen auf der Fensterbank stehen in der Nische und versinken mit ihrer Wand.
const inNische = ({ x, z }) => daten.fenster.some(({ rechteck: [x0, y0, x1, y1] }) => x > x0 && x < x1 && -z > y0 && -z < y1);

function markenBild() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  for (const [r, farbe] of [[26, '#ffffff'], [19, '#123f3d']]) { g.fillStyle = farbe; g.beginPath(); g.arc(32, 32, r, 0, 2 * PI); g.fill(); }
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
    const l = new THREE.PointLight(0xffb870, 0, 6, 1.6);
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
  const rm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, toneMapped: false });
  const fm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, toneMapped: false });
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
  if (!nahDran()) return [];
  const raum = raumBei(orbit.target.x, -orbit.target.z, daten);
  return raum ? [raum] : [];
}

function pruefeWaende() {
  const k = kamera.position;
  const [B, T] = daten.innenmass;
  const raeume = zustand.innen || zustand.fahrt || jetzt.schnitt !== GANZ ? [] : fokusRaeume();
  const sicht = raeume.flatMap(raster);
  const steil = 0.15 * k.y;
  const oben = !zustand.innen && k.y > 14 && Math.hypot(k.x - orbit.target.x, k.z - orbit.target.z) < 0.2 * (k.y - orbit.target.y);
  const ohne = zustand.innen ? [] : jetzt.ohne ?? [];
  for (const o of blaetter) o.visible = !ohne.includes(o.name);
  const kx = k.x, ky = -k.z, [x0, y0, x1, y1] = jetzt.schnitt;
  for (const t of teile) {
    let weg = !zustand.innen && !!t.frei && ohne.includes(t.name);
    if (!zustand.innen && t.art !== 'DEKO') {
      const { min, max } = t.box;
      // Innenwände und ihre Türen bleiben immer stehen, nur Außenwände geben den Blick frei.
      weg = t.aussen && ((max.x < 0.05 && kx < -0.3 - steil) || (min.x > B - 0.05 && kx > B + 0.3 + steil)
        || (-min.z < 0.05 && ky < -0.3 - steil) || (-max.z > T - 0.05 && ky > T + 0.3 + steil)
        || sicht.some((p) => verdeckt(k, p, t.box))
        // Was weggeschnitten ist, soll auch keinen Schatten werfen.
        || min.x > x1 - 0.02 || max.x < x0 + 0.02 || -max.z > y1 - 0.02 || -min.z < y0 + 0.02);
      if (t.art === 'STURZ' && oben) weg = true; // Draufsicht: Türöffnungen zeigen
    }
    t.ziel = weg ? 0 : 1;
  }
  for (const art of ['STURZ', 'FENSTER', 'TUER', 'DEKO']) {
    for (const t of teile) if (t.art === art && !(oben && art === 'TUER') && t.halt.some((h) => h.ziel === 0)) t.ziel = 0;
  }
}

function stelleTeil(t, hoehe) {
  t.huelle.scale.y = Math.max(0.015, hoehe);
  t.huelle.visible = !((t.art === 'STURZ' || t.art === 'DEKO') && t.s === 0);
}
function bewegeWaende(dt) {
  let bewegt = false;
  for (const t of teile) {
    if (t.s === t.ziel) continue;
    const schritt = ruhig.matches ? 1 : dt * 2.4;
    t.s = t.s < t.ziel ? Math.min(t.ziel, t.s + schritt) : Math.max(t.ziel, t.s - schritt);
    const weich = t.s * t.s * (3 - 2 * t.s);
    stelleTeil(t, weich);
    bewegt = true;
  }
  if (bewegt) schattenNeu();
}

function setzeInnen(an) {
  zustand.innen = an;
  for (const d of decken) d.visible = an;
  for (const d of ausblicke) d.visible = an;
  setzeSonne();
  setzeHimmel();
  stil?.licht();
  schattenNeu();
}

// ---------- Überblendung ----------

// Legt das letzte Bild über die Bühne und blendet es aus. So springt nichts, wenn sich auf einen Schlag viel ändert.
const blendeEl = $('#blende'), blendeG = blendeEl.getContext('2d');
let blendeLauf = null, blendeIm = -1, bildNr = 0;
function blende(dauer = 650) {
  if (!gestartet || !bildNr || document.hidden || blendeIm === bildNr) return; // je Bild nur einmal, sonst läge das neue schon darüber
  blendeIm = bildNr;
  // Läuft noch eine Überblendung, kommt sie mit ins neue Standbild.
  const rest = blendeLauf?.playState === 'running' ? Number(getComputedStyle(blendeEl).opacity) : 0;
  const alt = rest > 0.02 ? Object.assign(document.createElement('canvas'), { width: blendeEl.width, height: blendeEl.height }) : null;
  alt?.getContext('2d').drawImage(blendeEl, 0, 0);
  zeichneBild();
  blendeEl.width = bild.width; blendeEl.height = bild.height;
  blendeG.drawImage(bild, 0, 0);
  if (alt) { blendeG.globalAlpha = rest; blendeG.drawImage(alt, 0, 0, bild.width, bild.height); blendeG.globalAlpha = 1; }
  blendeLauf?.cancel();
  blendeEl.style.visibility = 'visible'; // sonst müsste der Browser die leere Fläche in jedem Bild mitmischen
  blendeLauf = blendeEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ruhig.matches ? 200 : dauer, easing: 'ease-in-out' });
  blendeLauf.onfinish = () => { blendeEl.style.visibility = ''; };
}

// ---------- Licht ----------

function setzeSonne() {
  // Drinnen scheint die Sonne durch die Balkonseite, im Modell von vorne auf die offenen Räume.
  const von = zustand.innen ? welt(9, 21, 11) : welt(-3, -5, 17);
  sonne.position.copy(von);
}

function setzeHimmel() {
  szene.background = zustand.innen ? (zustand.nacht ? nachtHimmel : tagHimmel) : FLAECHE[zustand.nacht ? 'nacht' : 'tag'];
  // Drinnen kommt mehr Licht vom Boden zurück, sonst wirkt die Decke grau.
  himmel.groundColor.set(zustand.nacht ? (zustand.innen ? 0x20283a : 0x3a4560) : zustand.innen ? 0xfaead2 : 0xe0c7a4);
  himmel.intensity = zustand.nacht ? (zustand.innen ? 0.7 : 1.6) : zustand.innen ? 1.95 : 1.45;
}

const studio = szene.environment;
function grundlicht(nacht) {
  szene.environment = studio;
  szene.environmentIntensity = nacht ? 0.05 : 0.3;
  himmel.color.set(nacht ? 0x7f9bd6 : 0xe6f2ff);
  setzeHimmel();
  sonne.color.set(nacht ? 0x8fb0ff : 0xffe6bd);
  sonne.intensity = nacht ? (zustand.innen ? 0.22 : 1.2) : 2.5;
  setzeSonne();
}
function stelleLampen() { leuchten.tageszeit(zustand.nacht ? 1 : 0.55); }

const TAGFARBE = '#bed8e1', NACHTFARBE = '#102b53'; // so kommen die Flächen am Bildschirm an
// Tag und Nacht folgen der Uhr der Simulation.
function setzeLicht(nacht) {
  if (nacht !== zustand.nacht) blende(900);
  zustand.nacht = nacht;
  document.documentElement.dataset.licht = nacht ? 'nacht' : 'tag';
  $('meta[name=theme-color]').content = nacht ? NACHTFARBE : TAGFARBE;
  grundlicht(nacht);
  stil?.tageszeit(nacht);
  zeigeNachtlichter();
  stelleLampen();
  faerbeGeraete();
  schattenNeu();
}

const nachtlichtAn = (raum) => !!zustand.nachtlichter[raum];
function zeigeNachtlichter() {
  for (const l of nachtlichter) l.userData.soll = nachtlichtAn(l.userData.raum) ? 2 : 0;
  zeichne();
}
// Orientierungslichter gehen weich an und aus, niemand soll nachts geblendet werden.
function bewegeNachtlichter(dt) {
  for (const l of nachtlichter) {
    const { soll = 0 } = l.userData;
    if (l.intensity === soll) continue;
    const weg = ruhig.matches ? 2 : dt * (l.intensity < soll ? 2.6 : 1.8);
    l.intensity = l.intensity < soll ? Math.min(soll, l.intensity + weg) : Math.max(soll, l.intensity - weg);
    zeichne();
  }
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
const LICHTER = { hoch: [2, 6], mittel: [2, 5], niedrig: sparsam ? [0, 3] : [0, 5] }; // Lampen mit Schatten, Lampen ohne. Mehr Schatten passen nicht in die 16 Bilder je Material
const allePunktlichter = () => [...punktlichter, ...leuchten.lichter()];
const mitSchatten = (l, q) => (nachtlichter.includes(l) ? q !== 'niedrig' : q === 'hoch');
let lichtstufe = null, lichtauftrag = 0, aufwaermen = false, lampenProbe = false, lichtlauf = Promise.resolve(), lichtNoetig = !sparsam;
function stelleLichterEin(q) { return (lichtlauf = lichtNoetig ? baueLichter(q) : Promise.resolve()); }
async function baueLichter(q) {
  const nr = ++lichtauftrag, probe = new THREE.Group(), echte = allePunktlichter();
  const wieLampen = LICHTER[q].flatMap((n, i) => Array(n).fill(i === 0)), wieFeste = punktlichter.map((l) => mitSchatten(l, q));
  for (const schatten of [...wieLampen, ...wieFeste]) probe.add(Object.assign(new THREE.PointLight(), { castShadow: schatten }));
  const vorher = echte.map((l) => l.visible);
  echte.forEach((l) => { l.visible = false; });
  szene.add(probe);
  const uebersetze = () => renderer.compile(gezeichnetes, kamera, szene);
  if (stil) stil.fuerZiel(uebersetze); else uebersetze();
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
  if (!lichtNoetig && gestartet && (punktlichter.some((l) => l.intensity > 0) || leuchten.lampen.some((l) => l.glut > 0))) { lichtNoetig = true; schritt('Lampen'); stelleLichterEin(zustand.qualitaet); }
  const alle = allePunktlichter(), an = !!lichtstufe && (aufwaermen || lampenProbe || alle.some((l) => l.intensity > 0));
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

const sanft = (t) => t * t * t * (t * (6 * t - 15) + 10); // fährt ohne Ruck an und bremst ohne Ruck
const auslaufend = (t) => 1 - (1 - t) ** 3;             // für einen Klick mitten in der Fahrt: Schwung behalten, nur bremsen
const inFahrt = () => !!zustand.fahrt && zustand.fahrt.t > 0.12 && zustand.fahrt.t < 0.88;
// Weite Wege dauern etwas länger als kurze.
const fahrzeit = (weg) => Math.min(2.4, 1.3 + weg * 0.05);
const innenFov = () => (kamera.aspect < 0.8 ? 82 : 68);

// Die Lage, in der die Kamera steht: Ziel, Abstand, Winkel, Versatz im Bild und Schnitt durch die Wohnung.
let jetzt = { ziel: welt(4.3, 4.4, 1), r: 24, phi: 0.9, theta: 0.7, fov: 24, dx: 0, dy: 0, schnitt: GANZ };
function stelleLage(L) {
  jetzt = L;
  kamera.fov = L.fov;
  kamera.near = Math.max(0.05, L.r * 0.2); // weit weg ist sonst die Tiefe zu grob, und Flächen flimmern
  for (const k in rahmenSpeicher) delete rahmenSpeicher[k];
  setzeAusschnitt();
  kamera.position.setFromSphericalCoords(L.r, L.phi, L.theta).add(L.ziel);
  kamera.lookAt(L.ziel);
  orbit.target.copy(L.ziel);
  schneide(L.schnitt);
  zeichne();
}
// Nach dem Drehen mit der Hand stimmt die gemerkte Lage nicht mehr.
const _kugel = new THREE.Spherical();
function lageJetzt() {
  _kugel.setFromVector3(_hilf.copy(kamera.position).sub(orbit.target));
  return { ...jetzt, ziel: orbit.target.clone(), r: _kugel.radius, phi: _kugel.phi, theta: _kugel.theta, fov: kamera.fov };
}

// Freier Bereich im Bild: im Film neben oder über dem Text, sonst fast alles.
function frei(wo) {
  const b = bild.clientWidth, h = innerHeight, hoch = b / h < 0.8, klein = Math.min(b, h) < 500;
  if (eingebettet) return [b * 0.03, h * 0.04, b * 0.97, h * 0.96];
  if (wo === 'ganz') return hoch ? [-b * 0.02, h * 0.05, b * 1.02, h * 0.54] : [b * (klein ? 0.43 : 0.39), 0, b * 1.03, h];
  if (wo === 'film') return hoch ? [b * 0.05, h * 0.07, b * 0.95, h * 0.53] : [b * 0.43, h * 0.07, b * 0.965, h * 0.93];
  if (wo === 'szene') return hoch ? [b * 0.05, h * 0.11, b * 0.95, h * 0.47] : [b * (klein ? 0.42 : 0.33), h * 0.08, b * 0.92, h * 0.93];
  return hoch ? [b * 0.03, h * 0.16, b * 0.97, h * 0.84] : [b * 0.06, h * 0.09, b * 0.94, h * 0.93];
}
const rahmenSpeicher = {};
const gerahmt = (schluessel, was, wo) => (rahmenSpeicher[schluessel] ??= rahme(was, frei(wo), bild.clientWidth, bild.clientHeight));
const filmlage = (nr) => gerahmt(`film${FILM[nr] ? nr : 'ganz'}`, FILM[nr] ?? UEBERSICHT, FILM[nr] ? 'film' : 'ganz');
// id: 'uebersicht' oder ein Beispiel
function lageZu(id) {
  if (id === 'schrank') return schranklage();
  const bild = [...FILM, ...WEITERE].find((x) => x.id === id);
  return bild ? gerahmt(`frei-${id}`, bild, 'szene') : gerahmt('frei', UEBERSICHT, 'frei');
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
function setzeFov(f) { kamera.fov = f; kamera.updateProjectionMatrix(); }

// Fährt von außen zu einer Lage. Kommt die Kamera von drinnen, geht sie zuerst durch die offene Decke hinaus.
// direkt: ohne den Umweg über die ganze Wohnung, den sie sonst zwischen zwei Räumen nimmt.
function fahre(L, fertig, direkt = false) {
  dinge.lege(true);
  const drinnen = zustand.innen || zustand.modus === 'laufen', kurve = inFahrt() ? auslaufend : sanft;
  const ende = () => { stelleLage(L); orbit.enabled = zustand.ort === 'frei'; orbit.update(); fertig?.(); };
  if (ruhig.matches) blende();
  if (drinnen) {
    setzeModus('ansicht');
    setzeInnen(false);
    schneide(GANZ);
    kamera.near = 0.05;
    const p0 = kamera.position.clone(), q0 = kamera.quaternion.clone(), f0 = kamera.fov;
    const p1 = new THREE.Vector3().setFromSphericalCoords(L.r, L.phi, L.theta).add(L.ziel), q1 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(p1, L.ziel, kamera.up));
    starteFahrt(2, (t) => {
      const s = kurve(t);
      kamera.position.lerpVectors(p0, p1, s);
      kamera.quaternion.slerpQuaternions(q0, q1, s);
      jetzt = { ...L, dx: L.dx * s, dy: L.dy * s };
      kamera.fov = mische(f0, L.fov, s);
      setzeAusschnitt();
    }, ende);
    return;
  }
  const von = lageJetzt(), raeume = !direkt && von.schnitt !== GANZ && L.schnitt !== GANZ && von.schnitt !== L.schnitt;
  starteFahrt(raeume ? 2.4 : fahrzeit(kamera.position.distanceTo(_hilf.setFromSphericalCoords(L.r, L.phi, L.theta).add(L.ziel))), (t) => stelleLage(dazwischen(von, L, kurve(t), raeume ? lageZu('uebersicht') : null)), ende);
}

// ---------- Film ----------

let filmBild = null;
function zeigeFilm(dt) {
  if (zustand.fahrt || !blaettern) return;
  const f = blaettern.schritt(dt);
  if (!f) return;
  const { nr } = f;
  if (f.gesprungen && filmBild !== null && filmBild !== nr) blende(500);
  // Ohne Bewegung wird in der Mitte der Fahrt umgeblendet.
  const bildNr = ruhig.matches ? (f.fahrt < 0.5 ? nr - 1 : nr) : null;
  if (ruhig.matches && filmBild !== null && filmBild !== bildNr) blende(500);
  filmBild = bildNr ?? nr;
  const b = filmlage(nr);
  stelleLage(nr < 0 ? b : ruhig.matches ? filmlage(bildNr) : f.fahrt >= 1 ? b
    // Schließt eine Szene an die davor an, fährt die Kamera geradewegs heran, sonst über die ganze Wohnung.
    : dazwischen(filmlage(nr - 1), b, weich(f.fahrt), FILM[nr]?.folgt ? null : filmlage(-1)));
  const weg = ruhig.matches ? (FILM[bildNr]?.folgt ? 1 : 0) : FILM[nr]?.folgt ? weich(f.fahrt) : FILM[nr - 1]?.folgt ? 1 - weich(Math.min(1, f.fahrt * 2.5)) : 0;
  $('#schleier').style.opacity = weg.toFixed(3);
  if (f.szene) {
    const v = blaettern.zu(nr);
    simulation.zeigeFilm(v, f.sek);
    blaettern.melde(nr, v);
  } else if (simulation.film) simulation.frei();
}
const weich = (t) => t * t * (3 - 2 * t);

// ---------- Auf Augenhöhe ----------

function setzeModus(modus) {
  zustand.modus = modus;
  document.body.classList.toggle('laeuft', modus === 'laufen');
  tasten.clear();
  if (modus === 'ansicht') punkte.visible = false;
  zeichne();
}
// Der nächste freie Platz zum Stehen im selben Raum, oder null außerhalb der Wohnung. Über einem Möbel landet man daneben.
function stehplatz(x, y) {
  const raum = raumBei(x, y, daten);
  if (!raum) return null;
  for (let r = 0; r <= 1.8; r += 0.15) {
    for (let i = 0, n = r ? 16 : 1; i < n; i++) {
      const p = { x: x + r * Math.cos((i / n) * 2 * PI), y: y + r * Math.sin((i / n) * 2 * PI) };
      if (schiebe(p, sperren) && raumBei(p.x, p.y, daten) === raum) return p;
    }
  }
  return null;
}
// Stellt die Kamera weich auf Augenhöhe. ort: { x, y } im Grundriss, ohne Angabe im Flur
function betritt(ort) {
  if (zustand.ort !== 'frei' || schrank?.phase) return;
  dinge.lege(true); schliesseKarte(); schliesseMenue();
  const { x, y } = ort ?? { x: PUNKTE.eingang[0], y: PUNKTE.eingang[1] }, raum = raumBei(x, y, daten);
  // Der Blick geht quer durch den Raum, dorthin ist am meisten Platz.
  const [x0, y0, x1, y1] = raum === 'Balkon' ? daten.balkon : daten.raeume[raum], mx = (x0 + x1) / 2 - x, my = (y0 + y1) / 2 - y;
  const gier = !ort ? START.Flur[1] * grad : Math.hypot(mx, my) > 0.5 ? Math.atan2(mx, my) : START[raum][1] * grad;
  const von = lageJetzt(), p0 = kamera.position.clone(), q0 = kamera.quaternion.clone(), f0 = kamera.fov;
  setzeModus('laufen');
  zustand.gier = gier; zustand.nick = kamera.aspect < 0.8 ? -0.2 : -0.12;
  const p1 = welt(x, y, AUGENHOEHE), q1 = blickQuat(zustand.gier, zustand.nick);
  kamera.near = 0.05; schneide(GANZ);
  if (ruhig.matches) blende();
  starteFahrt(2.2, (t) => {
    const s = sanft(t);
    kamera.position.lerpVectors(p0, p1, s);
    kamera.quaternion.slerpQuaternions(q0, q1, Math.min(1, s * 1.15));
    jetzt = { ...von, dx: von.dx * (1 - s), dy: von.dy * (1 - s), schnitt: GANZ };
    kamera.fov = mische(f0, innenFov(), s);
    setzeAusschnitt();
  }, () => { schneide(WEIT); setzeInnen(true); setzeAusschnitt(); blick(); zeigePunkte(); sage(HINWEIS.laufen); });
}
function heraus() { zustand.ansicht = 'uebersicht'; fahre(lageZu('uebersicht')); $('#hinweis').hidden = true; }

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


// Geht über die verbundenen Punkte. Geschlossene Türen gehen dabei von selbst auf.
function gleite(ids, mindest = 0.7) {
  const strecke = [kamera.position.clone(), ...ids.map((i) => welt(...PUNKTE[i], AUGENHOEHE))];
  // Liegt der erste Punkt hinter ihr, geht sie nicht erst zurück.
  if (strecke.length > 2 && strecke[0].distanceTo(strecke[2]) < strecke[1].distanceTo(strecke[2])) strecke.splice(1, 1);
  const laengen = strecke.slice(1).map((p, i) => p.distanceTo(strecke[i]));
  const summe = laengen.reduce((a, b) => a + b, 0);
  const tueren = tuerenAmWeg(strecke);
  let gelaufen = 0;
  for (const { t } of tueren) bewegung.stelle(t.name, 1);
  starteFahrt(Math.max(mindest, Math.min(5, 0.5 + summe / 2)), (t) => {
    let rest = gelaufen = sanft(t) * summe, i = 0;
    while (i < laengen.length - 1 && rest > laengen[i]) rest -= laengen[i++];
    kamera.position.lerpVectors(strecke[i], strecke[i + 1], laengen[i] ? Math.min(1, rest / laengen[i]) : 1);
    blick();
  }, zeigePunkte, () => tueren.some(({ t, bei }) => t.ist < 0.8 && bei > gelaufen - 0.2 && bei < gelaufen + 1));
}
function geheZuPunkt(id) {
  if (zustand.fahrt) return;
  const x = kamera.position.x, y = -kamera.position.z;
  gleite(weg(naechsterPunkt(x, y, raumBei(x, y, daten)), id));
}
function zeigePunkte() {
  punkte.visible = zustand.modus === 'laufen' && zustand.innen;
  punkte.children.forEach((p) => { p.visible = Math.hypot(p.position.x - kamera.position.x, p.position.z - kamera.position.z) > 0.7; });
  zeichne();
}

// ---------- Freie Ansicht ----------

// Ein kurzer Satz oben links. Er bleibt nur kurz, der Titel einer Szene bleibt stehen.
const HINWEIS = {
  frei: 'Unter „Szenarien“ suchst du dir aus, was passieren soll. Zieh die Figur in ein Zimmer, dann stehst du drin.',
  feuer: ['Klick dorthin, wo es brennen soll.', 'Tipp dorthin, wo es brennen soll.'],
  laufen: ['Zieh, um dich umzusehen. Klick auf einen Kreis am Boden, dann gehst du hin.', 'Wisch, um dich umzusehen. Tipp auf einen Kreis am Boden, dann gehst du hin.'],
};
let hinweisUhr;
function sage(text, bleibt = false) {
  const h = $('#hinweis');
  h.textContent = Array.isArray(text) ? text[amHandy.matches ? 1 : 0] : text;
  h.hidden = false;
  clearTimeout(hinweisUhr);
  if (!bleibt) hinweisUhr = setTimeout(() => { h.hidden = true; }, 7000);
}

// Das Menü mit den Szenarien. Sie laufen dort ab, wo Margarete gerade ist, die Ansicht bleibt, wie sie ist.
const menue = $('#szenarien'), liste = $('#liste'), schluss = $('#schluss');
let zuendelt = false;
function schliesseMenue() { liste.hidden = true; menue.setAttribute('aria-expanded', 'false'); legeZuendholzWeg(); }
function legeZuendholzWeg() { if (!zuendelt) return; zuendelt = false; document.body.classList.remove('zuendelt'); $('#hinweis').hidden = true; }
menue.addEventListener('click', () => {
  const auf = liste.hidden;
  schliesseMenue();
  if (!auf) return;
  liste.replaceChildren(...simulation.LIVE.filter((x) => x.name).map(({ id, name }) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
    b.addEventListener('click', () => { menue.focus(); spiele(id); });
    return b;
  }));
  const neu = Object.assign(document.createElement('button'), { type: 'button', className: 'neu', textContent: 'Wohnung zurücksetzen' });
  neu.addEventListener('click', () => { menue.focus(); stelleZurueck(); });
  liste.append(neu);
  liste.hidden = false; menue.setAttribute('aria-expanded', 'true');
});
schluss.addEventListener('click', () => { schluss.blur(); if (simulation.brennt) simulation.loesche(); else if (simulation.verbrannt) stelleZurueck(); else simulation.brichAb(); });
// Was gerade läuft, lässt sich hier beenden.
function zeigeSchluss() {
  const text = simulation.film ? '' : simulation.brennt ? 'Feuer löschen' : simulation.verbrannt ? 'Wohnung zurücksetzen' : simulation.lebtMit?.satz && simulation.lebtMit.id !== 'rauch' ? 'Beenden' : '';
  if (schluss.textContent !== text) { schluss.textContent = text; schluss.hidden = !text; }
}
// Das nächste, was man anklickt, brennt.
function legeFeuer(e) {
  richte(e);
  const t = anfassen.erster(auge.ray.origin, auge.ray.direction)?.point;
  if (!t) return;
  _hilf.copy(t).addScaledVector(auge.ray.direction, -0.12);
  const raum = raumBei(_hilf.x, -_hilf.z, daten) ?? raumBei(t.x, -t.z, daten);
  if (!raum || !simulation.legeFeuer(t.x, -t.z, Math.max(0.02, t.y), raum)) { sage('Hier brennt nichts. Such dir eine Stelle in der Wohnung.', true); return; }
  legeZuendholzWeg();
}
// Ein Ruf am Ort selbst: der Knopf im Bad während der Rückfrage.
const rufe = [
  ['Knopf drücken', () => simulation.druecke(), () => simulation.darfDruecken, () => geraete.get('GERAET_06_Taster_Abbruch').mitte],
].map(([text, tun, an, wo]) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'stelle ruft', hidden: true });
  b.append(Object.assign(document.createElement('span'), { textContent: text }));
  b.addEventListener('click', () => { b.blur(); tun(); });
  $('#oben').before(b);
  return { b, an, wo };
});
function zeigeRufe() {
  for (const { b, an, wo } of rufe) {
    b.hidden = !(zustand.ort === 'frei' && zustand.modus === 'ansicht' && !zustand.fahrt && an());
    if (b.hidden) continue;
    _hilf.copy(wo()).project(kamera);
    b.classList.toggle('links', ((_hilf.x + 1) / 2) * bild.clientWidth > bild.clientWidth - 180); // sonst ragt die Schrift aus dem Bild
    b.style.transform = `translate(${(((_hilf.x + 1) / 2) * bild.clientWidth).toFixed(1)}px, ${(((1 - _hilf.y) / 2) * bild.clientHeight).toFixed(1)}px)`;
  }
}
// Die Wohnung ist danach so wie beim Öffnen, die Ansicht bleibt.
function stelleZurueck(satz = 'Die Wohnung ist zurückgesetzt.') {
  schliesseKarte(); schliesseMenue(); dinge.lege(true);
  simulation.stelleZurueck(); leuchten.aus();
  sage(satz);
}
function spiele(id) {
  schliesseKarte(); schliesseMenue();
  if (id === 'rauch') { zuendelt = true; document.body.classList.add('zuendelt'); sage(HINWEIS.feuer, true); return; }
  if (id === 'medikamente') { simulation.brichAb(); schrank?.oeffne(); return; }
  simulation.erlebe(id);
}

// Das X geht immer genau einen Schritt zurück: vom Laufen nach oben, von dort zur Seite.
function zurueck() {
  if (schrank?.phase) { schrank.verlasse(); return; }
  if (zuendelt || !liste.hidden) { schliesseMenue(); return; }
  if (dinge.inHand) { dinge.lege(); return; }
  if (zustand.gewaehlt) { schliesseKarte(); return; }
  if (zustand.modus === 'laufen') { heraus(); return; }
  if (vonDerSeite) history.back(); else { history.replaceState(null, '', location.pathname + location.search); verlasse(); }
}
$('#zurueck').addEventListener('click', zurueck);

let vonDerSeite = false;
function oeffne() {
  if (zustand.ort === 'frei') return;
  zustand.ort = 'frei';
  document.body.classList.add('frei');
  document.documentElement.classList.add('fest');
  if (simulation.film) { blende(); simulation.frei(); }
  zustand.ansicht = 'uebersicht';
  fahre(lageZu('uebersicht'));
  if (!eingebettet) sage(HINWEIS.frei);
}
function verlasse() {
  if (zustand.ort !== 'frei') return;
  schliesseKarte(); schliesseMenue(); $('#hinweis').hidden = true;
  if (simulation.szenario.id !== 'frei') simulation.beende();
  document.body.classList.remove('frei');
  document.documentElement.classList.remove('fest');
  zustand.ort = 'film'; filmBild = null;
  const { nr } = stelleBei(blaettern.u);
  if (FILM[nr]?.folgt) { const v = blaettern.zu(nr); simulation.zeigeFilm(v, v.sek); } // der Schrank bleibt auf dem Rückweg offen
  fahre(filmlage(nr), () => { blaettern.neu(); }, true); // dorthin, wo die Seite gerade steht
}
$('#umsehen').addEventListener('click', () => { vonDerSeite = true; location.hash = 'umsehen'; });
$('#zumschrank').addEventListener('click', () => { vonDerSeite = true; location.hash = 'schrank'; });
$('#weiter').addEventListener('click', () => blaettern.geheZu(0));

// Landestelle der Figur
const landering = new THREE.Group();
{
  const stoff = (opacity) => new THREE.MeshBasicMaterial({ color: 0x0e2a30, transparent: true, opacity, toneMapped: false, depthTest: false, depthWrite: false });
  landering.add(new THREE.Mesh(new THREE.CircleGeometry(0.3, 40).rotateX(-PI / 2), stoff(0.35)), new THREE.Mesh(new THREE.RingGeometry(0.3, 0.38, 48).rotateX(-PI / 2), stoff(1)));
  landering.children.forEach((m) => { m.renderOrder = 11; });
  landering.visible = false;
  szene.add(landering);
}
const _boden = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
neueFigur({
  knopf: $('#figur'), ruhig, betritt,
  landung(x, y) {
    let p = null;
    if (x !== null) {
      richte({ clientX: x, clientY: y });
      // Es zählt der Raum, den man unter der Figur sieht, auch über einem Schrank oder vor einer Wand.
      const t = anfassen.erster(auge.ray.origin, auge.ray.direction)?.point.addScaledVector(auge.ray.direction, -0.12);
      if (t) p = stehplatz(t.x, -t.z);
      if (!p && auge.ray.intersectPlane(_boden, _hilf)) p = stehplatz(_hilf.x, -_hilf.z);
    }
    landering.visible = !!p;
    if (p) landering.position.copy(welt(p.x, p.y, 0.02));
    zeichne();
    return p;
  },
});

// ---------- Bedienung ----------

const tasten = new Set();
// Infokarte
function zeigeKarte(name) {
  const g = geraete.get(name), k = $('#karte');
  zustand.gewaehlt = name;
  k.querySelector('h3').textContent = g.info.name;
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
  k.hidden = false; $('#tipp').hidden = true; // der Name steht jetzt auf der Karte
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


// Zeiger: Klick, Umschauen
const zeiger = new THREE.Vector2(), auge = new THREE.Raycaster();
function richte(e) {
  const r = bild.getBoundingClientRect();
  zeiger.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  auge.setFromCamera(zeiger, kamera);
}
// Nur Wände und Stürze: Die Hülle einer offenen Tür umfasst ihren ganzen Schwenkbereich.
const freieSicht = (p) => !teile.some((t) => t.s > 0.5 && (t.art === 'WAND' || t.art === 'STURZ') && verdeckt(kamera.position, p, t.box));

// Was weggeschnitten ist, lässt sich nicht anklicken.
const imBild = (p) => { const [x0, y0, x1, y1] = jetzt.schnitt; return p.x > x0 && p.x < x1 && -p.z > y0 && -p.z < y1; };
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
  if (schrank?.phase) { const fach = schrank.phase === 'offen' && schrank.trifft(auge.ray); return fach ? { fach } : null; }
  if (dinge.inHand) { const teil = dinge.teilInHand(auge.ray.origin, auge.ray.direction); return teil && { teil }; }
  const vorn = anfassen.erster(auge.ray.origin, auge.ray.direction);
  let teil = vorn && anfassen.teilVon(vorn.object);
  if (teil?.ding?.art === 'heben' && zuKlein(teil.o)) teil = null;
  const zoll = e.pointerType === 'touch' ? 0.028 : 0.014, nah = [];
  if (zustand.geraete !== 'aus') {
    for (const g of geraete.values()) {
      if (!imBild(g.mitte)) continue;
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
let klick = null, schwebt = null, schwebeZeit = 0;
const textZu = (t) => (zustand.geraete !== 'hervor' && simulation.bedienung(t.geraet, t.platte)?.text) || geraete.get(t.geraet).info.name;
// In welchem Raum etwas steht. Eine Zimmertür gehört zu dem Raum, in dem Margarete gerade ist, sonst zum Flur.
function raumVon(t) {
  const o = t.ding?.o ?? t.o ?? t.lampen?.[0].o;
  if (t.tuer) return t.tuer === 'Balkon' ? 'Wohnzimmer' : RAUMNAMEN[t.tuer] && simulation.istIn(t.tuer) ? t.tuer : 'Flur';
  for (let k = o; k; k = k.parent) if (RAUMNAMEN[k.userData.raum]) return k.userData.raum;
  return t.lampen?.[0].raum;
}
// Der Medikamentenschrank geht groß auf, außer in den anderen Beispielen.
const zumSchrank = (t) => !!schrank && !simulation.lebtMit && zustand.geraete !== 'hervor' && (t?.geraet === 'GERAET_13_Kamera_Medikamente' || (!!t?.teil && !t.teil.lampen && schrank.gehoert(t.teil.ding?.o ?? t.teil.o)));
// Ein Knopf, der etwas anderes auslöst, geht hinein und kommt wieder heraus.
function druecke(taste) { bewegung.stelle(taste.name, 1); setTimeout(() => bewegung.stelle(taste.name, 0), 220); }
function fasseAn(t) {
  const raum = raumVon(t), o = t.ding?.o ?? t.o ?? t.lampen?.[0].o, [x, y] = o ? [_box.setFromObject(o).getCenter(_hilf).x, -_hilf.z] : [0, 0];
  if (raum) simulation.beruehre(raum, x, y);
  if (t.ding) {
    if (t.taste) druecke(t.taste);
    dinge.klick(t.ding);
    if (dinge.inHand) { orbit.enabled = false; bild.classList.add('haelt'); $('#hinweis').classList.add('weg'); schattenNeu(); }
  } else if (t.lampen) { leuchten.schalte(t.lampen); klang.spiele('schalter'); }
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
function schwebe(jetztZeit) {
  if (!schwebt || jetztZeit - schwebeZeit < 45) return;
  const e = schwebt, tipp = $('#tipp');
  schwebt = null; schwebeZeit = jetztZeit;
  let t = zustand.ort !== 'frei' || finger.size || zustand.fahrt || e.type === 'pointerleave' ? null : treffer(e);
  if (t?.teil && simulation.gesperrt(t.teil)) t = null;
  bild.classList.toggle('ziel', !!t && !t.boden);
  if (anfassen.betone(t?.teil ?? null)) zeichne();
  const text = t?.fach ? schrank.text(t.fach) : dinge.inHand && !t ? '' : t?.teil ? anfassen.text(t.teil) : t?.geraet && t.geraet !== zustand.gewaehlt ? textZu(t) : '';
  tipp.hidden = !text || eingebettet;
  if (tipp.hidden) return;
  tipp.textContent = text;
  tipp.style.left = `${Math.min(e.clientX + 16, innerWidth - tipp.offsetWidth - 8)}px`;
  tipp.style.top = `${Math.min(e.clientY + 18, innerHeight - tipp.offsetHeight - 8)}px`;
}
bild.addEventListener('pointerleave', (e) => { schwebt = e; });
bild.addEventListener('pointerdown', (e) => {
  document.activeElement?.blur(); // sonst lösen Tasten beim Laufen den letzten Knopf aus
  finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
  klick = finger.size === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
  bild.classList.add('zieht');
  if (zustand.modus !== 'ansicht') bild.setPointerCapture(e.pointerId);
});
bild.addEventListener('pointermove', (e) => {
  const f = finger.get(e.pointerId);
  if (klick && Math.hypot(e.clientX - klick.x, e.clientY - klick.y) > 7) klick = null;
  if (!f) { if (e.pointerType === 'mouse') { schwebt = e; clearTimeout(ruheUhr); ruheUhr = setTimeout(() => { if (!finger.size) schwebt = e; }, 550); } return; }
  if (dinge.inHand) {
    if (finger.size === 1) dinge.drehe((e.clientX - f.x) * 0.011, (e.clientY - f.y) * 0.011);
    f.x = e.clientX; f.y = e.clientY;
    zeichne();
    return;
  }
  if (zustand.modus !== 'ansicht' && zustand.innen) {
    const andere = [...finger].find(([id]) => id !== e.pointerId)?.[1];
    if (andere) {
      const vorher = Math.hypot(f.x - andere.x, f.y - andere.y), nun = Math.hypot(e.clientX - andere.x, e.clientY - andere.y);
      zoomeInnen(vorher / Math.max(1, nun));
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
    if (zuendelt) { legeFeuer(e); klick = null; return; }
    liste.hidden || schliesseMenue();
    const t = treffer(e);
    const karteOffen = !!zustand.gewaehlt;
    if (schrank?.phase) schrank.tippe(t?.fach);
    else if (zumSchrank(t)) { schliesseKarte(); schrank.oeffne(); }
    else if (t?.geraet) nimmGeraet(t.geraet, t.platte);
    else { schliesseKarte(); if (t?.teil) fasseAn(t.teil); else if (t?.punkt) geheZuPunkt(t.punkt); else if (t?.boden && !karteOffen) simulation.schicke(t.boden, t.x, t.y); }
    if (e.pointerType === 'mouse') schwebt = e;
  }
  klick = null;
};
bild.addEventListener('pointerup', loslassen);
bild.addEventListener('pointercancel', loslassen);
function zoomeInnen(faktor) { setzeFov(Math.max(30, Math.min(90, kamera.fov * faktor))); }
bild.addEventListener('wheel', (e) => {
  if (dinge.inHand) { e.preventDefault(); dinge.naeher(Math.exp(e.deltaY * 0.0008)); zeichne(); return; }
  if (zustand.modus === 'ansicht') return;
  e.preventDefault();
  zoomeInnen(Math.exp(e.deltaY * 0.0008)); zeichne();
}, { passive: false });
orbit.addEventListener('start', () => { zustand.ansicht = null; });

// Tastatur. Von oben drehen die Pfeile die Wohnung, Plus und Minus zoomen. Auf Augenhöhe läuft man mit Pfeilen oder WASD.
const RICHTUNG = { KeyW: 'vor', ArrowUp: 'vor', KeyS: 'zurueck', ArrowDown: 'zurueck', KeyA: 'links', KeyD: 'rechts', ArrowLeft: 'drehl', ArrowRight: 'drehr' };
addEventListener('keydown', (e) => {
  if (zustand.ort !== 'frei') return;
  if (e.key === 'Escape') { zurueck(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const r = RICHTUNG[e.code] ?? (zustand.modus === 'ansicht' ? { '+': 'naeher', '-': 'weiter' }[e.key] : undefined);
  if (!r) return;
  if (dinge.inHand) dinge.lege();
  e.preventDefault();
  tasten.add(r);
  if (e.shiftKey) tasten.add('schnell'); else tasten.delete('schnell');
});
addEventListener('keyup', (e) => { if (e.key === 'Shift') tasten.delete('schnell'); tasten.delete(RICHTUNG[e.code]); if (/^[+-]$/.test(e.key)) { tasten.delete('naeher'); tasten.delete('weiter'); } });
addEventListener('blur', () => tasten.clear());

const gang = { x: 0, y: 0, dreh: 0 }; // Schwung beim Laufen und Drehen mit den Tasten
function laufe(dt) {
  const hat = (t) => (tasten.has(t) ? 1 : 0);
  if (zustand.modus === 'ansicht') {
    if (zustand.fahrt || !tasten.size || dinge.inHand) return;
    const L = lageJetzt();
    zustand.ansicht = null;
    L.theta += (hat('drehr') + hat('rechts') - hat('drehl') - hat('links')) * dt * 1.2;
    L.phi = Math.max(0.05, Math.min(1.5, L.phi + (hat('zurueck') - hat('vor')) * dt * 0.8));
    L.r = Math.max(3, Math.min(90, L.r * Math.exp((hat('weiter') - hat('naeher')) * dt * 1.2)));
    stelleLage(L);
    return;
  }
  if (!zustand.innen || zustand.fahrt || dinge.inHand) { gang.x = gang.y = gang.dreh = 0; return; }
  const traege = ruhig.matches ? 1 : 1 - Math.exp(-dt * 9);
  gang.dreh += ((hat('drehr') - hat('drehl')) * 1.7 - gang.dreh) * traege;
  if (Math.abs(gang.dreh) > 0.01) { zustand.gier += gang.dreh * dt; blick(); } else gang.dreh = 0;
  const v = hat('vor') - hat('zurueck'), s = hat('rechts') - hat('links'), tempo = (hat('schnell') ? 2.8 : 1.5) / Math.max(1, Math.hypot(v, s));
  gang.x += ((Math.sin(zustand.gier) * v + Math.cos(zustand.gier) * s) * tempo - gang.x) * traege;
  gang.y += ((Math.cos(zustand.gier) * v - Math.sin(zustand.gier) * s) * tempo - gang.y) * traege;
  if (Math.hypot(gang.x, gang.y) < 0.02) { gang.x = gang.y = 0; return; }
  const p = { x: kamera.position.x, y: -kamera.position.z };
  gehe(p, gang.x * dt, gang.y * dt, [...sperren, ...bewegung.sperren(p)]);
  kamera.position.copy(welt(p.x, p.y, AUGENHOEHE));
  zeigePunkte();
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
  stelleSchaerfe();
  renderer.setSize(b, h, false);
  renderer.getDrawingBufferSize(_mass); stil?.groesse(_mass.x, _mass.y);
  kamera.aspect = b / h;
  setzeAusschnitt();
  if (zustand.ort === 'film') blaettern?.neu(); else if (zustand.modus === 'ansicht' && zustand.ansicht && !zustand.fahrt) stelleLage(lageZu(zustand.ansicht));
  zeichne();
}

// Rückt die Bildmitte dorthin, wo neben dem Text Platz ist.
function setzeAusschnitt() {
  const b = bild.clientWidth, h = bild.clientHeight, { dx, dy } = jetzt;
  if (!zustand.innen && (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5)) kamera.setViewOffset(b, h, -dx, -dy, b, h); else kamera.clearViewOffset();
  kamera.updateProjectionMatrix();
}

function zeichneBild() {
  if (!stil) { renderer.render(szene, kamera); return; }
  // Von oben spiegelt der Fußboden kaum, dann entfällt das zweite Zeichnen der Wohnung.
  const { werte } = stil.boden, kraft = werte.x;
  if (kamera.getWorldDirection(_hilf).y < -0.5) werte.x = 0;
  stil.zeichne();
  werte.x = kraft;
}

let vorher = 0, nachzug = false;
function bildschritt(jetzt) {
  // Stockt ein Bild, geht die Bewegung etwas langsamer weiter, statt zu springen. Nur die Uhr holt auf.
  const echt = Math.max(0, Math.min(0.25, (jetzt - vorher) / 1000)), dt = Math.min(0.1, echt), fluss = Math.min(0.09, echt);
  vorher = jetzt;
  bildNr++;
  bewegeFahrt(fluss);
  if (zustand.ort === 'film') zeigeFilm(fluss); else laufe(dt);
  bewegeNachtlichter(fluss);
  if (simulation.schritt(echt)) zeichne();
  if (neuZeichnen) messe(echt);
  if (schrank?.phase) simulation.figur.gruppe.visible = false; // sie stünde im Bild
  simulation.figur.bild.visible = !schrank?.phase;
  const bewegt = Math.max(schrank?.schritt(fluss) ?? 0, bewegung.schritt(fluss), dinge.schritt(echt, simulation.logik.s.zeit), leuchten.schritt(fluss));
  if (!dinge.inHand && bild.classList.contains('haelt')) { bild.classList.remove('haelt'); if (zustand.modus === 'ansicht' && !zustand.fahrt) orbit.enabled = zustand.ort === 'frei'; }
  if (bewegt === 2) schattenNeu(); else if (bewegt) zeichne();
  schwebe(jetzt);
  if (orbit.enabled && !dinge.inHand) orbit.update();
  if (neuZeichnen) pruefeWaende();
  bewegeWaende(fluss);
  // Nach dem letzten Bild einer Bewegung folgt noch eins, in dem jedes Teil geprüft wird.
  const mitten = nachzug && neuZeichnen;
  if (!neuZeichnen && !nachzug) return;
  nachzug = neuZeichnen;
  neuZeichnen = false;
  zeigeMarken();
  zeigeSchluss();
  zeigeRufe();
  pruefePunktlichter();
  buendel.gleicheAb(mitten);
  if (sparsam) buendel.zeichne(holeBilder);
  brand?.vorBild();
  stil?.innen(zustand.innen && raumBei(kamera.position.x, -kamera.position.z, daten) in daten.raeume);
  szene.matrixWorldAutoUpdate = false; // hat gleicheAb schon erledigt
  buendel.zeichne(zeichneBild);
  szene.matrixWorldAutoUpdate = true;
  dinge.zeichne(renderer, sonne, himmel, buendel);
}

// Bekommt ein Teil erst später ein eigenes Material, fehlt sein Bild am Handy noch auf der Grafikkarte.
function holeBilder() {
  szene.traverseVisible((o) => { for (const m of [o.material ?? []].flat()) if (gepackt(m.map) && !m.map.oben) ladeBild(renderer, m.map).then(zeichne); });
}

// ---------- Grafikstufe ----------

let schrank = null, simulation, blaettern, bewegung, leuchten, dinge, anfassen, buendel, wasser, brand, stil = null;
const STUFEN = ['niedrig', 'mittel', 'hoch'];
let gestartet = false; // Vor dem ersten Bild keine Lampenfassungen übersetzen, das hielte den Start um Sekunden auf
// Wird es zäh, sinkt zuerst die Auflösung. Das sieht man kaum, und es bleibt flüssig.
let schaerfe = 1;
const HOECHSTENS = { hoch: 5.2e6, mittel: 3.2e6, niedrig: 1.6e6 }; // Bildpunkte. Auf sehr großen Bildschirmen käme die Grafikkarte sonst nicht nach
const stelleSchaerfe = () => {
  const q = zustand.qualitaet, passt = Math.sqrt(HOECHSTENS[q] / Math.max(1, buehne.clientWidth * buehne.clientHeight));
  renderer.setPixelRatio(Math.min(devicePixelRatio, { hoch: 2, mittel: 1.25, niedrig: sparsam && !notstufe ? 1.5 : 1 }[q], passt) * schaerfe);
};
function setzeQualitaet(q) {
  zustand.qualitaet = q;
  schaerfe = 1;
  stelleSchaerfe();
  sonne.shadow.mapSize.setScalar({ hoch: 2048, mittel: 2048, niedrig: 1024 }[q]);
  sonne.shadow.map?.dispose(); sonne.shadow.map = null;
  stil?.stufe(q);
  if (gestartet) stelleLichterEin(q);
  simulation.qualitaet(q);
  wasser?.qualitaet(q);
  groesse();
  schattenNeu();
}
// Ruckelt es dauerhaft, sinkt erst die Auflösung in zwei Schritten, dann die Grafik um eine Stufe.
let zaeh = 0, langsam = 0;
function messe(dt) {
  if (zustand.qualitaetFest || document.hidden) return;
  if (dt >= 0.25) return; // die Seite lag im Hintergrund
  zaeh = dt > 0.024 ? zaeh + 1 : Math.max(0, zaeh - 0.5); // ein ausgelassenes Bild bei 60 Hz
  langsam = dt > 0.034 ? langsam + 1 : Math.max(0, langsam - 1);
  if (zaeh >= 30 && schaerfe > 0.72 && renderer.getPixelRatio() > 0.6) { zaeh = langsam = 0; schaerfe *= 0.84; groesse(); return; }
  if (langsam < 90) return;
  langsam = 0;
  const i = STUFEN.indexOf(zustand.qualitaet);
  if (i > 0) setzeQualitaet(STUFEN[i - 1]);
}

{ const m = await ladeModell(); schritt('Aufbau'); baueAuf(m); }
bewegung = neueBewegung(szene, { ruhig: () => ruhig.matches });
netze.push(...bewegung.netze);
leuchten = neueLeuchten({ szene, kamera, bewegung, welt, raumVon: (x, y) => raumBei(x, y, daten), raeume: { ...daten.raeume, Balkon: daten.balkon } });
dinge = neueDinge({ szene, kamera, bewegung, leuchten, welt, raumVon: (x, y) => raumBei(x, y, daten) });
// Der Bildstil. Fehlt das Modul, bleibt die Wohnung ohne Nachbearbeitung.
schritt('Stil');
if (!notstufe) try {
  stil = await neuerStil({ renderer, szene, kamera, fuell: himmel, ausblicke, handy: amHandy.matches, grundlicht, gezeichnet: gezeichnetes, neuZeichnen: zeichne });
} catch (fehler) { console.warn('Der Bildstil lässt sich nicht laden.', fehler); }
// Ergänzt die Materialien am Boden, deshalb nach dem Bildstil und vor dem Bündeln.
const wassermelder = geraete.get('GERAET_12_Wasser_Bad')?.mitte;
wasser = neuesWasser({
  szene, kamera, renderer, bewegung, daten, netze, ferne: new Set(stil?.ferne ?? []), ruhig: () => ruhig.matches,
  melder: wassermelder ? [wassermelder.x, -wassermelder.z] : null, zielbild: () => stil?.effekte?.ziel ?? null,
});
// Hängt einen Zusatz an alle Materialien, deshalb wie das Wasser nach dem Bildstil und vor dem Bündeln.
brand = sparsam ? null : neuerAnschluss({
  szene, kamera, renderer, daten, netze, bewegung, dinge, leuchten, stil, ferne: new Set(stil?.ferne ?? []), ruhig: () => ruhig.matches, handy: amHandy.matches, schattenNeu,
  haengt: (o, mitte) => platz(o) === 'wand' || inNische(mitte), lichter: () => (lichtstufe ? allePunktlichter() : null),
  aussehen: (n) => buendel.aussehen(n),
});
buendel = neueBuendel({ szene, netze, renderer, eigene: new Set([...(stil?.ferne ?? []), ...[...geraete.values()].flatMap((g) => g.materialien.map(({ m }) => m)), ...leuchten.lampen.flatMap((l) => l.stoffe.map(({ m }) => m))]) });
szene.traverse((o) => { for (const m of [o.material ?? []].flat()) if (m.transparent) m.forceSinglePass = true; }); // sonst entsteht Glas in jedem Bild zweimal und mit neu geprüftem Shader
schritt('Bündeln');
await buendel.baue();
schritt('Bilder');
if (sparsam) for (const t of bilderVon(gezeichnetes)) await ladeBild(renderer, t);
schritt('Simulation');
szene.traverse((o) => { const z = /Kochfeld_Sensortasten_(Zone_\d)$/.exec(o.name)?.[1]; if (z) platten.push([z, new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3())]); });
anfassen = neuesAnfassen({ netze, bewegung, leuchten, dinge, buendel, wasser, imBild });
bewegung.melde.gehalten = (o) => !!dinge.inHand && inZweig(dinge.inHand.o, o);
bewegung.melde.laut = (t, was, kraft) => klang.teil(t.art, was, kraft);
szene.add(leuchten.gruppe);
simulation = neueSimulation({
  szene, kamera, daten, geraete, welt, zustand, zeichne, schattenNeu, figurschatten, punktlichter, bewegung, wasser, brand, weg, naechsterPunkt, raumBei, PUNKTE, RAUMNAMEN, setzeLicht,
  setzeNachtlichter(n) {
    if (Object.keys(n).every((r) => !!zustand.nachtlichter[r] === n[r])) return;
    zustand.nachtlichter = n;
    zeigeNachtlichter(); faerbeGeraete();
  },
  leuchte(name, farbe) { if (zustand.leuchten[name] === farbe) return; zustand.leuchten[name] = farbe; faerbeGeraete(); },
  frei(x, z) { const p = { x, y: -z }; schiebe(p, sperren); return [p.x, -p.y]; },
  koerperschatten: () => zustand.qualitaet !== 'niedrig',
  karteNeu, blende, ruhig, figur, sage, schnitt: () => jetzt.schnitt, schnittTeil: () => !zustand.innen && jetzt.schnitt !== GANZ,
  weite() { if (zustand.modus === 'ansicht') { zustand.ansicht = 'uebersicht'; fahre(lageZu('uebersicht')); } },
  // Von selbst passiert nur etwas, wenn man gerade in der Wohnung zusieht.
  // Das Feuer kommt ihr zu nah: Bevor etwas passiert, ist alles wieder wie vorher.
  zuNah() { stelleZurueck('Bevor das Feuer Margarete erreicht, beginnt alles von vorn.'); },
  zufaellig: () => zustand.ort === 'frei' && !schrank?.phase && !dinge.inHand && !zuendelt && liste.hidden && !document.hidden,
  fahreZu(szenario) { zustand.ansicht = szenario.id; if (zustand.modus === 'ansicht') fahre(lageZu(szenario.id)); },
});
simulation.frei();
setzeLicht(!simulation.logik.hellDraussen());
setzeInnen(false);
groesse();
blaettern = neuesBlaettern({ film: $('#film'), tafeln: [...document.querySelectorAll('.tafel')], daten, ruhig, sekundeVon: (szene) => { const z = simulation?.figur.filmzeit; return z?.plan.szene === szene ? z.sek : null; } });
new ResizeObserver(groesse).observe(buehne);
setzeQualitaet(amHandy.matches ? 'niedrig' : 'hoch');
pruefePunktlichter();
schritt('Shader');
await stil?.starte({ nacht: zustand.nacht });
schattenNeu();
orbit.enabled = false;

// Nah vor dem Medikamentenschrank, er steht neben dem Netz, im Hochformat darüber.
function schranklage() {
  const b = bild.clientWidth, h = bild.clientHeight, hoch = b / h < 0.8, fov = 24, k = 2 * Math.tan((fov * grad) / 2);
  const r = Math.max((hoch ? 0.56 : 1.5) / (k * (b / h)), (hoch ? 1.1 : 0.95) / k);
  return { ziel: new THREE.Vector3(4.72, 1.5, hoch ? -6.24 : -6.3), r, phi: 57 * grad, theta: -90 * grad, fov, dx: hoch ? 0 : -b * 0.25, dy: hoch ? -h * 0.24 : 0, schnitt: [2.7, 4.6, 5.03, 9.05, -0.05] };
}
// Vom Schrank zurück an den Platz im Raum, mit demselben Blick wie vorher.
let herkunft = null;
function kehreZurueck({ ort, gier, nick, nah }, fertig) {
  const von = lageJetzt(), p0 = kamera.position.clone(), q0 = kamera.quaternion.clone(), f0 = kamera.fov, q1 = blickQuat(gier, nick);
  if (ruhig.matches || !nah) blende();
  setzeModus('laufen');
  Object.assign(zustand, { gier, nick, ansicht: 'uebersicht' });
  kamera.near = 0.05; schneide(GANZ);
  starteFahrt(nah ? 1.6 : 0, (t) => {
    const s = sanft(t);
    kamera.position.lerpVectors(p0, ort, s);
    kamera.quaternion.slerpQuaternions(q0, q1, s);
    jetzt = { ...von, dx: von.dx * (1 - s), dy: von.dy * (1 - s), schnitt: GANZ };
    kamera.fov = mische(f0, innenFov(), s);
    setzeAusschnitt();
  }, () => { schneide(WEIT); setzeInnen(true); setzeAusschnitt(); blick(); zeigePunkte(); fertig(); });
}
schrank = neuerSchrank({
  szene, renderer, bewegung, buendel, zeichne, geraete, ruhig, sage, simulation: () => simulation,
  fahreHin() {
    const { id } = simulation.szenario, L = schranklage(), p = kamera.position;
    // Wer auf dem Rückweg wieder öffnet, kommt danach trotzdem dorthin, wo er zuerst war.
    if (!zustand.fahrt || herkunft?.id !== id) {
      herkunft = { id, ansicht: zustand.ansicht, lage: zustand.fahrt || zustand.modus === 'laufen' ? null : lageJetzt() };
      if (zustand.innen) Object.assign(herkunft, { ort: p.clone(), gier: zustand.gier, nick: zustand.nick, nah: raumBei(p.x, -p.z, daten) === 'Wohnzimmer' });
    }
    $('#hinweis').hidden = true;
    zustand.ansicht = 'schrank';
    if (zustand.innen && !herkunft.nah) { // aus einem anderen Raum überblenden, dazwischen sind Wände
      blende();
      setzeModus('ansicht'); setzeInnen(false);
      stelleLage({ ...L, r: L.r * 1.2 });
    }
    fahre(L, () => { orbit.enabled = false; }, true);
  },
  fahreWeg() {
    if (vonDerSeite && location.hash === '#schrank') { herkunft = null; history.back(); return; } // vom Abschnitt aus geöffnet
    const h = herkunft, { id } = simulation.szenario, da = () => { herkunft = null; };
    if (h?.id === id && h.ort) kehreZurueck(h, da);
    else {
      zustand.ansicht = h?.id === id ? h.ansicht : id === 'frei' ? 'uebersicht' : id;
      fahre((h?.id === id && h.lage) || lageZu(zustand.ansicht), da, true);
    }
    if (location.hash === '#schrank') history.replaceState(history.state, '', '#umsehen');
  },
});

// Adressen: #umsehen öffnet die freie Ansicht, #schrank den Medikamentenschrank, #sim-rauch startet dort ein Beispiel.
function lies() {
  const id = /^#sim-(\w+)$/.exec(location.hash)?.[1];
  schrank?.verlasse(true);
  if (id) { oeffne(); spiele(id); history.replaceState(history.state, '', '#umsehen'); }
  else if (location.hash === '#schrank' && schrank) { oeffne(); schrank.oeffne(); }
  else if (location.hash === '#umsehen' || eingebettet) oeffne();
  else if (zustand.ort === 'frei') verlasse();
}
addEventListener('hashchange', lies);
if (location.hash || eingebettet) lies();
if (zustand.ort === 'frei') { // gleich dort anfangen, ohne Fahrt
  zustand.fahrt = null;
  stelleLage(lageZu(zustand.ansicht));
  orbit.enabled = !schrank?.phase;
} else {
  stelleLage(filmlage(-1));
  // Beim Öffnen wachsen die Wände einmal aus dem Boden.
  if (!ruhig.matches && !document.hidden && blaettern.u < 0.2) for (const t of teile) { t.s = 0; stelleTeil(t, 0); }
}
// Erst wenn das erste Bild gezeichnet ist und die Schrift da ist, verschwindet der Ladebildschirm.
schritt('erstes Bild');
bildschritt(performance.now());
schritt('Schrift');
await Promise.race([document.fonts.ready, new Promise((r) => { setTimeout(r, 1500); })]);
document.body.classList.add('bereit');
laden.fertig();
renderer.setAnimationLoop(bildschritt);
schritt('läuft');
gestartet = true;
setTimeout(() => stelleLichterEin(zustand.qualitaet), 400); // die Fassungen mit Lampen entstehen, während man schon liest

// Bilder einzeln auf die Grafikkarte, zwischen zwei Bildern eins. Alle auf einmal hielten die Seite an.
async function ladeBilder(wurzel) {
  for (const t of bilderVon(wurzel)) { await ladeBild(renderer, t); await new Promise((r) => { setTimeout(r, 40); }); }
}
// Margarete kommt erst, wenn die Wohnung schon steht, und zeigt sich, sobald die Grafikkarte sie kennt. Lädt sie nicht, bleibt der Platzhalter.
const figurDa = (async () => {
  if (notstufe > 1) return false;
  try {
    schritt('Figur laden');
    const gltf = await neuerLader().loadAsync(sparsam ? 'modell/margarete_handy.glb?v=2e5308acc0' : 'modell/margarete.glb?v=f8dfbf01ee');
    await new Promise((r) => { setTimeout(r, 450); }); await lichtlauf;
    const stoffe = simulation.figur.bereite(gltf), uebersetze = () => renderer.compile(stoffe, kamera, szene);
    if (stil) stil.fuerZiel(uebersetze); else uebersetze();
    await uebersetzt();
    await stelleLichterEin(zustand.qualitaet);
    await ladeBilder(gltf.scene);
    simulation.nimmFigur();
    schattenNeu();
    // Was sie in die Hand nimmt, kommt danach. Fehlt es, greift sie ins Leere, sonst ändert sich nichts.
    schritt('Dinge laden');
    const dazu = await neuerLader().loadAsync(sparsam ? 'modell/margarete_dinge_handy.glb?v=74452e3463' : 'modell/margarete_dinge.glb?v=787278fe69').catch(() => null);
    if (dazu) {
      const d = simulation.figur.bereiteDinge(dazu, szene, () => { schattenNeu(); zeichne(); }), fertig = () => renderer.compile(d.gruppe, kamera, szene);
      if (stil) stil.fuerZiel(fertig); else fertig();
      await uebersetzt();
      await ladeBilder(d.gruppe);
      d.nimm();
      await stelleLichterEin(zustand.qualitaet); // auch für das Licht der Lampen, sonst hakt es in der ersten Nacht
    }
    schritt('alles da');
    return true;
  } catch (fehler) { console.warn('Margaretes Figur lässt sich nicht laden, der Platzhalter bleibt.', fehler); return false; }
})();

// Die Schattenfassungen, eine nach der anderen und nur, solange niemand scrollt: einmal ohne, einmal mit Lampen.
async function waermeSchatten() {
  let gescrollt = 0;
  const zeichen = new THREE.Sprite(new THREE.SpriteMaterial({ map: markenMaterial.map, transparent: true, depthTest: false, toneMapped: false })); // wie die Zeichen in effekte.js
  const brocken = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshStandardMaterial(), 1); // wie die Trümmer in truemmer.js
  brocken.visible = false; brocken.castShadow = true; szene.add(brocken);
  const merke = () => { gescrollt = performance.now(); }, warte = (ms) => new Promise((r) => { setTimeout(r, ms); });
  addEventListener('scroll', merke, { passive: true });
  for (const mit of [false, true]) {
    if (mit && !allePunktlichter().length) break;
    lampenProbe = mit;
    schattenkarte.sammle(szene);
    const alle = allePunktlichter(), vorher = alle.map((l) => l.visible), uebersetze = () => renderer.compile(zeichen, kamera, szene);
    for (const l of alle) l.visible = mit;
    if (stil) stil.fuerZiel(uebersetze); else uebersetze();
    alle.forEach((l, i) => { l.visible = vorher[i]; });
    for (let bilder = 0, offen = 1; offen; bilder++) {
      while (performance.now() - gescrollt < 500 || document.hidden) await warte(100);
      if (!mit || bilder) offen = schattenkarte.bitte(); // die Schatten rechnen mit den Lampen des Bildes davor
      zeichne();
      await warte(60);
    }
  }
  lampenProbe = false;
  szene.remove(brocken);
  removeEventListener('scroll', merke);
}
if (!sparsam) figurDa.then(() => Promise.race([waermeSchatten(), new Promise((r) => { setTimeout(r, 4000); })])).then(() => brand.bereiteVor()); // damit der erste Brand nicht warten muss, auch wenn jemand gleich durchscrollt

// Nur zum Prüfen in der Konsole.
window.wohnung = { figurDa, ganz: schattenNeu, get schrank() { return schrank; }, bewegung, wasser, brand, stil, leuchten, dinge, klang, anfassen, buendel, zustand, kamera, renderer, szene, teile, geraete, sperren, daten, orbit, schiebe, zeichne, bildschritt, simulation, blaettern, betritt, zurueck, spiele, auge, lage: () => jetzt };
