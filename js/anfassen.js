// Findet, was unter dem Zeiger liegt, und benennt es. Bewegt wird in bewegung.js, geschaltet in leuchten.js, der Rest steht in dinge.js.
import * as THREE from 'three';

const NAMEN = [
  [/^TUER_Wohnungstuer/, 'Wohnungstür'], [/^TUER_Kueche/, 'Küchentür'], [/^TUER_Bad/, 'Badtür'], [/^TUER_Wohnzimmer/, 'Wohnzimmertür'],
  [/^TUER_Schlafzimmer/, 'Schlafzimmertür'], [/^TUER_Gaestezimmer/, 'Tür zum Gästezimmer'], [/^TUER_Balkon/, 'Balkontür'], [/^FENSTER_/, 'Fenster'],
  [/Backofen.*Rost/, 'Rost'], [/Backofen/, 'Backofen'], [/Medikamentenschrank_Tuer/, 'Medikamentenschrank'], [/Dosierer.*Klappe/, 'Fach'],
  [/Revision/, 'Revisionsklappe'], [/Gefrier|Eisfach/, 'Gefrierfach'], [/Gemuese/, 'Gemüsefach'], [/Schublade|Schub_|Lade/, 'Schublade'], [/Kuehlschrank/, 'Kühlschrank'],
  [/Kleiderschrank/, 'Kleiderschrank'], [/Spiegelschrank/, 'Spiegelschrank'], [/Schrankwand|Vitrine/, 'Schrankwand'], [/Rollladen/, 'Rollladen'],
  [/Vorhang|Gardine/, 'Vorhang'], [/Karteischub/, 'Karteischublade'], [/Kastentuer/, 'Uhrkasten'], [/Uhrtuer/, 'Uhrglas'], [/Fluegel_(links|rechts)/, 'Spiegelflügel'],
  [/Deckel/, 'Deckel'], [/Umsteller/, 'Umsteller'], [/Brausehalter/, 'Brausehalter'], [/Tuer/, 'Schranktür'], [/Klappe/, 'Klappe'],
];

export function benenne(t) {
  const name = t.o.userData.titel ?? NAMEN.find(([m]) => m.test(t.name))?.[1] ?? 'Klappe';
  const auf = t.soll > 0.5;
  if (/Deckel/.test(t.name) && !t.dreht) return `${name} ${auf ? 'aufsetzen' : 'abnehmen'}`;
  if (!t.dreht) return `${name} ${auf ? 'hineinschieben' : 'herausziehen'}`;
  return `${name} ${auf ? 'zumachen' : 'aufmachen'}`;
}

// imBild(punkt): Liegt er in dem Teil der Wohnung, der gerade gezeichnet wird?
export function neuesAnfassen({ netze, bewegung, leuchten, dinge, buendel, wasser, imBild = () => true }) {
  const strahl = new THREE.Raycaster();
  strahl.layers.enable(1); // auch, was im Bündel gezeichnet wird
  const zuSehen = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const zart = (m) => [m].flat().some((x) => x.transparent && /Vorhang|Gardine|zart/i.test(x.name));
  let betont = null;

  // Zur Zarge gehört ihr Türblatt, zum Rahmen des Schalters die Wippe.
  // Was zu einem Ding gehört, das man herausnehmen kann, geht erst in der Hand auf.
  function teilVon(o) {
    let t = null;
    for (; o; o = o.parent) {
      const ding = dinge.vonObjekt.get(o);
      if (ding && (!t || ding.art === 'heben')) t = { ding, o: ding.o, taste: o === ding.o ? null : bewegung.vonObjekt.get(o) };
      if (t) continue;
      const lampen = leuchten.vonObjekt.get(o), blatt = /^(TUER_.+)_Zarge/.exec(o.name)?.[1];
      if (lampen) t = { lampen };
      else if (bewegung.vonObjekt.has(o)) t = bewegung.vonObjekt.get(o);
      else if (blatt) t = bewegung.teile.get(`${blatt}_Blatt`) ?? null;
    }
    return t;
  }

  return {
    teilVon,
    erster(ursprung, richtung, weit = Infinity) {
      strahl.set(ursprung, richtung);
      strahl.far = weit;
      return strahl.intersectObjects(netze, false).find((t) => imBild(t.point) && zuSehen(t.object) && !zart(t.object.material)) ?? null;
    },
    text: (t) => (t.ding ? dinge.text(t.ding) : t.lampen ? `Licht ${t.lampen.some((l) => l.an) ? 'ausmachen' : 'anmachen'}` : wasser?.text(t.name) ?? benenne(t)),
    // Hebt ein Teil unter dem Zeiger leicht hervor.
    betone(t) {
      if (betont?.t === t) return false;
      if (betont) for (const [m, alt] of betont.netze) { if (buendel.betone(m, false)) continue; [m.material].flat().forEach((x, i) => x !== [alt].flat()[i] && x.dispose()); m.material = alt; }
      const war = !!betont;
      betont = null;
      if (!t || t.lampen) return war;
      const liste = [];
      t.o.traverse((m) => {
        if (!m.isMesh) return;
        if (buendel.betone(m, true)) { liste.push([m, m.material]); return; }
        const hell = [m.material].flat().map((x) => { if (!x.emissive) return x; const k = x.clone(); k.emissive.lerp(new THREE.Color(0x3fa7a2), 0.6); k.emissiveIntensity = 0.22; return k; });
        liste.push([m, m.material]);
        m.material = Array.isArray(m.material) ? hell : hell[0];
      });
      betont = { t, netze: liste };
      return true;
    },
  };
}
