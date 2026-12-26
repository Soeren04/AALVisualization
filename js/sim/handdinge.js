// Dinge, die sich mit Margarete bewegen: Zeitung, Kochlöffel, Bettdecke. Sie stehen in margarete_dinge.glb und haben Bewegungen mit denselben Namen wie die Figur.
// Welcher Knoten zu welcher Bewegung gehört und was dafür in der Wohnung verschwindet, sagt die Datei selbst (scene.userData.clips und .statt). In .ohne stehen Netze der Figur, die dabei fehlen: Im Bett bleiben die Schuhe davor stehen.
// Eine neue Fassung mit weiteren Dingen wirkt ohne Änderung hier.
import * as THREE from 'three';
import { ungeschnitten } from './effekte.js?v=1aed809e8e';

// wohnung: Szene mit den Möbeln, bett: Lage von allem, was zum Bett gehört, neu: wird gerufen, wenn sich ein Ding zeigt oder verschwindet
export function neueHanddinge(gltf, { wohnung, bett, neu = () => {} }) {
  const wurzel = gltf.scene, { clips: info = {}, statt = {}, ohne = {} } = wurzel.userData, gruppe = new THREE.Group(), stuecke = [];
  const mischer = new THREE.AnimationMixer(wurzel), _m = new THREE.Matrix4();
  for (const o of [...wurzel.children]) {
    const eigen = new Set(), amBett = Object.keys(info).filter((n) => info[n].includes(o.name)).every((n) => /^bett/.test(n));
    o.traverse((x) => { eigen.add(x.name); if (x.isMesh) { x.castShadow = x.receiveShadow = true; x.frustumCulled = false; if (!amBett) x.material = ungeschnitten(x.material.clone()); } });
    const handlungen = {}, ersetzt = {};
    for (const c of gltf.animations) {
      if (!info[c.name]?.includes(o.name)) continue;
      const spuren = c.tracks.filter((t) => eigen.has(THREE.PropertyBinding.parseTrackName(t.name).nodeName));
      const a = handlungen[c.name] = mischer.clipAction(new THREE.AnimationClip(`${o.name} ${c.name}`, c.duration, spuren));
      a.play(); a.paused = true; a.setEffectiveWeight(0);
      ersetzt[c.name] = (statt[c.name] ?? []).flatMap((s) => {
        const [name, stoff] = s.split(':'), aus = [];
        // Nur das Ding selbst: Im Modell hängen Kissen und Tagesdecke unter der Bettdecke, das Kissen bleibt liegen.
        const sammle = (x, oben) => { if (!oben && !x.isMesh && /^(MOEBEL|DETAIL)_/.test(x.name)) return; if (x.isMesh && (!stoff || x.material.name === stoff)) aus.push(x); for (const y of x.children) sammle(y, false); };
        const ding = wohnung.getObjectByName(name); if (ding) sammle(ding, true);
        return aus;
      });
    }
    const rahmen = new THREE.Group();
    rahmen.matrixAutoUpdate = false; rahmen.visible = false; rahmen.add(o); wurzel.add(rahmen);
    stuecke.push({ name: o.name, rahmen, amBett, handlungen, ersetzt, da: false, versatz: null, weg: new Set() });
  }
  gruppe.add(wurzel);

  function zeige(s, an, clip) {
    const weg = new Set(an ? s.ersetzt[clip] : []);
    if (s.da === an && weg.size === s.weg.size) return;
    // Zwei Dinge können dasselbe ersetzen: Zieht sie die Hausschuhe an, bleibt die feste Decke weg, solange ihre eigene da ist.
    for (const o of s.weg) if (!weg.has(o) && !stuecke.some((a) => a !== s && a.weg.has(o))) o.visible = true;
    for (const o of weg) o.visible = false;
    s.weg = weg; s.da = s.rahmen.visible = an;
    neu();
  }
  return {
    gruppe, stuecke,
    // Nach jedem Schritt der Figur. k: koerper.js, da: Deckkraft der Figur
    folge(k, da) {
      const stapel = k.stapel(), oben = stapel.at(-1), hand = k.knochen.hand_r;
      for (const s of stuecke) {
        for (const a of Object.values(s.handlungen)) a.setEffectiveWeight(0);
        if (s.amBett) { // Hier wird nicht überblendet, die Bewegungen schließen genau an. Ist sie nicht am Bett, liegt dort wieder die Decke der Wohnung, sie sieht genauso aus.
          const an = !!s.handlungen[oben.name];
          if (an) { s.handlungen[oben.name].time = oben.t; s.handlungen[oben.name].setEffectiveWeight(1); }
          s.rahmen.matrix.copy(bett);
          zeige(s, an, oben.name);
          continue;
        }
        const x = s.handlungen[oben.name] ? oben : stapel.findLast((y) => s.handlungen[y.name] && y.g > 0.001) ?? null, i = x && k.info[x.name];
        // Legt sie sich hin, liegt es wieder an seinem Platz. Sonst bleibt es in der Hand, bis sie es zurückbringt.
        if (!x && /^(bett|boden)/.test(oben.name) && k.traegt === s.name) k.traegt = null;
        const an = x ? !(x.t < (i.gegriffen ?? -1)) && !(x.t >= (i.losgelassen ?? Infinity)) : s.da && k.traegt === s.name;
        if (an && x) k.traegt = s.name; else if (!an && k.traegt === s.name) k.traegt = null;
        if (an && x && (x.g > 0.999 || !s.versatz)) { // die Bewegung führt es
          s.handlungen[x.name].time = x.t; s.handlungen[x.name].setEffectiveWeight(1);
          s.rahmen.matrix.copy(k.huelle.matrixWorld);
          s.versatz = _m.copy(hand.matrixWorld).invert().multiply(s.rahmen.matrix).clone(); s.zuletzt = [x.name, x.t];
        } else if (an) { // dazwischen hält sie es einfach in der Hand
          const [n, t] = s.zuletzt; s.handlungen[n].time = t; s.handlungen[n].setEffectiveWeight(1);
          s.rahmen.matrix.multiplyMatrices(hand.matrixWorld, s.versatz);
        } else s.versatz = null;
        zeige(s, an && da > 0.5, x?.name ?? s.zuletzt?.[0]);
      }
      mischer.update(0);
      k.ohne = ohne[oben.name] ?? [];
    },
  };
}
