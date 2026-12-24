// Lampen und Schalter. Eine feste Zahl von Lichtquellen wandert zu den eingeschalteten Lampen, damit die
// Grafikkarte immer gleich viel rechnet: die nächsten Lampen mit Schatten, die übrigen nur in ihrem Raum.
import * as THREE from 'three';

const LAMPE = /Deckenleuchte|Pendelleuchte|Stehlampe|Tischlampe|Nachttischlampe|Leselampe|Schreibtischlampe/;
const GLUEHT = /^MAT_Licht_|Lampenschirm|MAT_Orientierungslicht/;
const kurz = (s) => s.replace(/^Lampe\s+/, '').toLowerCase();

// Ohne Schatten schiene ein Licht durch die Wände. Deshalb trägt sein decay zusätzlich die Raumnummer
// (Zehner), und der Shader lässt außerhalb dieses Raums nichts übrig.
function begrenzeAufRaeume(kaesten) {
  const vorher = 'light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );';
  const teil = THREE.ShaderChunk.lights_pars_begin;
  if (!teil.includes(vorher)) return false;
  const liste = kaesten.map(([x0, y0, x1, y1]) => `vec4( ${[x0 - 0.06, y0 - 0.06, x1 + 0.06, y1 + 0.06].map((z) => z.toFixed(3)).join(', ')} )`);
  THREE.ShaderChunk.lights_pars_begin = teil.replace(vorher, `
    int raum = int( pointLight.decay * 0.1 );
    light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay - 10.0 * float( raum ) );
    if ( raum > 0 ) {
      const vec4 raeume[ ${liste.length} ] = vec4[ ${liste.length} ]( ${liste.join(', ')} );
      vec3 ort = transpose( mat3( viewMatrix ) ) * ( geometryPosition - viewMatrix[ 3 ].xyz );
      vec4 k = raeume[ raum - 1 ];
      if ( ort.x < k.x || - ort.z < k.y || ort.x > k.z || - ort.z > k.w ) light.color = vec3( 0.0 );
    }`);
  return true;
}

export function neueLeuchten({ szene, kamera, bewegung, welt, raumVon, raeume }) {
  const lampen = [], vonObjekt = new Map(); // vonObjekt: Lampe, leuchtendes Teil oder Schalter -> [Lampen]
  const mit = [], ohne = [];                // Lichtquellen mit und ohne Schatten
  const nummern = Object.keys(raeume), begrenzt = begrenzeAufRaeume(Object.values(raeume));
  const gruppe = new THREE.Group();
  let faktor = 1, neu = true;

  szene.traverse((o) => {
    const u = o.userData;
    const nachName = u.leuchte === undefined && /^(MOEBEL|DETAIL)_/.test(o.name) && LAMPE.test(o.name) && !LAMPE.test(o.parent?.name ?? '');
    if (!u.leuchte && !nachName) return;
    const l = { o, namen: new Set([kurz(o.name)]), an: false, glut: 0, stoffe: [], decke: /Decken|Pendel|Haengelampe|Badleuchte/.test(o.name) };
    const box = new THREE.Box3(), stuecke = [];
    o.traverse((m) => {
      if (m.userData.leuchtet_bei) { l.namen.add(kurz(m.userData.leuchtet_bei)); stuecke.push(m); }
      if (!m.isMesh) return;
      const alle = [m.material].flat();
      if (!alle.some((x) => GLUEHT.test(x.name) && x.emissive)) return;
      const eigene = alle.map((x) => {
        if (!GLUEHT.test(x.name) || !x.emissive) return x;
        const k = x.clone();
        l.stoffe.push({ m: k, farbe: k.emissive.clone(), kraft: k.emissiveIntensity });
        if (x.name.startsWith('MAT_Licht_')) l.namen.add(kurz(x.name.slice(10)));
        return k;
      });
      m.material = Array.isArray(m.material) ? eigene : eigene[0];
      m.castShadow = false; // ein Schirm aus Stoff lässt das Licht durch
      box.expandByObject(m);
      stuecke.push(m);
    });
    if (!l.stoffe.length) return;
    // Eine Stehlampe ist ganz anklickbar, bei einem Schrank mit Leuchte nur das Leuchtende.
    const g = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    for (const k of LAMPE.test(o.name) || Math.max(g.x, g.z) < 0.6 ? [o] : stuecke) vonObjekt.set(k, [l]);
    l.ort = Array.isArray(u.lampe) ? welt(...u.lampe) : box.getCenter(new THREE.Vector3());
    if (!u.lampe && l.decke) l.ort.y -= 0.12;
    l.raum = u.raum ?? raumVon(l.ort.x, -l.ort.z);
    l.farbe = new THREE.Color(u.licht_farbe ? `#${String(u.licht_farbe).replace('#', '')}` : '#ffd9a4');
    l.kraft = Math.min(1.5, Math.max(0.45, (u.watt ?? (l.decke ? 60 : 30)) / 45));
    lampen.push(l);
  });

  // Schalter: ausdrücklich zugeordnet, sonst die Deckenlampen des Raums.
  const schalter = [];
  szene.traverse((o) => {
    const ziel = o.userData.schaltet;
    let liste = ziel ? lampen.filter((l) => l.namen.has(kurz(ziel))) : [];
    const raum = /^MOEBEL_([A-Za-z]+)_Lichtschalter(_\d+)?(_Wippe)?$/.exec(o.name)?.[1];
    if (!liste.length && raum) liste = lampen.filter((l) => l.raum === raum && l.decke);
    if (liste.length) { vonObjekt.set(o, liste); schalter.push([o, liste]); }
  });
  const wippen = schalter.flatMap(([o, liste]) => {
    const t = [];
    o.traverse((k) => { const b = bewegung.vonObjekt.get(k); if (b) t.push([b, liste]); });
    return t;
  });

  function setze(p, l) {
    p.userData.lampe = l;
    if (!l) return;
    p.position.copy(l.ort);
    p.color.copy(l.farbe);
    if (!p.castShadow) p.decay = 1.5 + 10 * (nummern.indexOf(l.raum) + 1);
  }

  function schalte(liste, an = !liste.some((l) => l.an)) {
    for (const l of liste) l.an = an;
    for (const [t, von] of wippen) bewegung.stelle(t.name, von.some((l) => l.an) ? 1 : 0);
    neu = true;
  }

  return {
    lampen, vonObjekt, schalte, gruppe,
    // Lichtquelle ohne Lampe im Modell, zum Beispiel der Fernseher
    neueLampe({ ort, farbe, kraft, raum }) {
      const l = { o: new THREE.Object3D(), namen: new Set(), an: false, glut: 0, stoffe: [], decke: false, ort, raum, farbe: new THREE.Color(farbe), kraft };
      lampen.push(l);
      return l;
    },
    lichter: () => [...mit, ...ohne],
    aus() { if (lampen.some((l) => l.an)) schalte(lampen, false); },
    // f: Tag schwächer, Nacht voll
    tageszeit(f) { faktor = f; neu = true; },
    baue(schatten, einfach) {
      for (const p of [...mit.splice(0), ...ohne.splice(0)]) { p.shadow.map?.dispose(); gruppe.remove(p); }
      for (let i = 0; i < schatten + (begrenzt ? einfach : 0); i++) {
        const p = new THREE.PointLight(0xffd9a4, 0, 9, 1.5);
        p.visible = false;
        p.castShadow = i < schatten;
        p.shadow.mapSize.setScalar(512);
        Object.assign(p.shadow, { bias: -0.004, normalBias: 0.03 });
        p.shadow.camera.near = 0.12;
        (p.castShadow ? mit : ohne).push(p);
        gruppe.add(p);
      }
      neu = true;
    },
    // Ergebnis: 0 ruhig, 1 neu zeichnen, 2 auch der Schatten
    schritt(dt) {
      let was = 0;
      for (const l of lampen) {
        const soll = l.an ? 1 : 0;
        if (l.glut === soll) continue;
        l.glut = l.glut < soll ? Math.min(soll, l.glut + dt * 7) : Math.max(soll, l.glut - dt * 5);
        for (const { m, farbe, kraft } of l.stoffe) { m.emissive.copy(farbe).lerp(l.farbe, l.glut); m.emissiveIntensity = kraft + (1.5 - kraft) * l.glut; }
        neu = true;
        was = 1;
      }
      const an = lampen.filter((l) => l.glut > 0);
      if (!neu && an.length <= mit.length) return was;
      neu = false;
      // Wer schon ein Licht mit Schatten hat, behält es möglichst, sonst springt das Bild beim Drehen.
      for (const l of an) l.weit = l.ort.distanceTo(kamera.position) * (mit.some((p) => p.userData.lampe === l) ? 0.75 : 1);
      an.sort((a, b) => a.weit - b.weit);
      const nah = an.slice(0, mit.length), frei = mit.filter((p) => !nah.includes(p.userData.lampe));
      for (const l of nah) {
        if (mit.some((p) => p.userData.lampe === l)) continue;
        setze(frei.shift(), l);
        was = 2;
      }
      // Der Rest: erst eine Lampe je Raum, dann die zweiten.
      const zahl = {}, rest = an.slice(mit.length);
      for (const l of rest) l.rang = zahl[l.raum] = (zahl[l.raum] ?? 0) + 1;
      rest.sort((a, b) => a.rang - b.rang);
      ohne.forEach((p, i) => { if (p.userData.lampe !== (rest[i] ?? null)) { setze(p, rest[i] ?? null); was = Math.max(was, 1); } });
      for (const p of [...mit, ...ohne]) {
        const l = p.userData.lampe, k = l && an.includes(l) && (p.castShadow || !nah.includes(l)) ? l.glut * l.kraft * 6 * faktor : 0;
        if (p.intensity !== k) { p.intensity = k; was = Math.max(was, 1); }
        if (!k) p.userData.lampe = null;
      }
      return was;
    },
  };
}
