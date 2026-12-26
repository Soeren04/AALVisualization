// Wo die Griffe wirklich sind, gemessen am Modell, solange alles zu ist: [x, y, Höhe] im Grundriss.
// Immer die Griffseite, nie die mit den Bändern. Bewegt sich das Teil, wandert der Punkt mit.
import * as THREE from 'three';

export const GRIFF = {
  MOEBEL_Medikamentenschrank_Tuer: [4.525, 6.03, 1.615],
  MOEBEL_Bad_Spiegelschrank_Tuer_1: [6.53, 1.685, 1.375],
  MOEBEL_Bad_Hochschrank_Tuer_Oben: [6.75, 2.735, 1.17],
  MOEBEL_Waschmaschine_Fach: [8.025, 2.14, 0.72], // die Mulde unter der Blende
  MOEBEL_Kueche_Oberschraenke_Tuer_4: [0.365, 3.055, 1.625],
  MOEBEL_Kuechenzeile_Besteckschublade: [0.605, 2.735, 0.785],
  MOEBEL_Kueche_Anrichte_Schublade_1: [2.835, 1.815, 0.765],
  MOEBEL_Wohnzimmer_Schrankwand_Schublade_1: [0.505, 6.9, 0.665],
  MOEBEL_Wohnzimmer_Schrankwand_Klappe_schreibfach: [0.37, 7.665, 1.175],
  MOEBEL_Wohnzimmer_Schrankwand_Tuer_vitrine_r: [0.375, 6.92, 1.605],
  MOEBEL_Kleiderschrank_Tuer_1: [5.612, 6.683, 1.12],
  MOEBEL_Frisierkommode_Schublade_1: [8.175, 5.745, 0.64],
  MOEBEL_Nachttisch_Schublade: [8.135, 6.275, 0.46],
  MOEBEL_Gaestezimmer_Schreibtisch_Schublade_1: [5.3, 0.555, 0.635],
  MOEBEL_Kommode_Schublade_2: [2.59, 4.4, 0.665],
  DETAIL_Telefonregister_Deckel: [3.42, 4.455, 0.69],
  MOEBEL_Flur_Einbauschrank_Tuer_3: [8.025, 3.56, 1.045],
  FENSTER_Schlafzimmer_Fluegel_links: [6.76, 8.785, 1.47],
  DETAIL_Bad_Waschtischarmatur_Hebel: [6.525, 1.7, 0.985],
  DETAIL_Kueche_Spuelarmatur_Griff_Kalt: [0.125, 2.162, 0.985],
};

// Ergebnis: name => Funktion, die sagt, wo der Griff gerade ist (Welt), oder null
export function neueGriffe(bewegung) {
  const punkte = new Map();
  for (const [name, [x, y, z]] of Object.entries(GRIFF)) {
    const t = bewegung.teile.get(name);
    if (!t) continue;
    const war = t.lauf.x; // gemessen wird zu
    t.stelle(0); t.o.updateWorldMatrix(true, false);
    const ort = t.o.worldToLocal(new THREE.Vector3(x, z, -y)), aus = new THREE.Vector3();
    t.stelle(war); t.o.updateWorldMatrix(true, false);
    punkte.set(name, () => { t.o.updateWorldMatrix(true, false); return t.o.localToWorld(aus.copy(ort)); });
  }
  return (name) => punkte.get(name) ?? null;
}
