// Feste Ansichten und Rundgangspunkte. Koordinaten wie im Grundriss: x nach rechts, y zum Balkon, z nach oben (Meter).

export const RAUMNAMEN = {
  Kueche: 'Küche', Gaestezimmer: 'Gästezimmer', Bad: 'Bad', Flur: 'Flur',
  Wohnzimmer: 'Wohnzimmer', Schlafzimmer: 'Schlafzimmer', Balkon: 'Balkon',
};

// Szenen ohne Namen gehören nur zu einem Beispiel und haben keinen Knopf.
// azimut 0 blickt von vorne, 90 von rechts. b und h: halbe Breite und Höhe, die ins Bild passen sollen.
export const ANSICHTEN = [
  { id: 'uebersicht', name: 'Übersicht', ziel: [4.4, 4.7, 0], azimut: 40, neigung: 48, b: 7.4, h: 6.1 },
  { id: 'oben', name: 'Von oben', ziel: [4.3, 5.07, 0], azimut: 0, neigung: 90, b: 5.1, h: 6.3, fov: 20 },
  { id: 'kueche', name: 'Küche', ziel: [1.6, 1.5, 0.5], azimut: 12, neigung: 50, b: 2.4, h: 2.6 },
  { id: 'wohnzimmer', name: 'Wohnzimmer', ziel: [2.45, 6.7, 0.4], azimut: 205, neigung: 50, b: 3.6, h: 3.1 },
  { id: 'schlafzimmer', name: 'Schlafzimmer', ziel: [6.8, 6.7, 0.4], azimut: 140, neigung: 50, b: 3.2, h: 3.0 },
  { id: 'gaestezimmer', name: 'Gästezimmer', ziel: [4.8, 1.5, 0.4], azimut: 0, neigung: 52, b: 2.5, h: 2.6 },
  { id: 'bad', name: 'Bad', ziel: [7.5, 1.5, 0.4], azimut: 30, neigung: 55, b: 2.4, h: 2.7 },
  { id: 'flur', name: 'Flur', ziel: [4.6, 3.9, 0], azimut: 90, neigung: 48, b: 2.6, h: 3.5, fokus: ['Flur'] },
  { id: 'balkon', name: 'Balkon', ziel: [3.05, 9.7, 0.5], azimut: 155, neigung: 32, b: 3.0, h: 2.2 },
];

export const SZENEN = [
  { id: 's-bad', ziel: [7.6, 1.8, 0.8], azimut: 62, neigung: 34, b: 2.2, h: 2.2, fokus: ['Bad'] },
  { id: 's-herd', name: 'Herd', ziel: [0.35, 1.5, 0.8], azimut: 110, neigung: 28, b: 1.15, h: 1.05, fov: 56, fokus: ['Kueche'] },
  // Lage und Blickrichtung kommen aus dem Modell
  { id: 's-tabletten', name: 'Medikamente', geraet: 'GERAET_13_Kamera_Medikamente', neigung: 14, b: 0.85, h: 0.75 },
  { id: 's-nachtlicht', ziel: [5.1, 4.4, 0.2], azimut: 88, neigung: 55, b: 5.0, h: 2.8, fokus: ['Schlafzimmer', 'Flur', 'Bad'] },
  { id: 's-tuer', name: 'Wohnungstür', ziel: [0.3, 3.7, 1.15], azimut: 114, neigung: 10, b: 0.7, h: 1.5, fov: 74, fokus: ['Flur'] }, // Besuchsknopf links neben der Tür
];

export const AUGENHOEHE = 1.55;

export const PUNKTE = {
  eingang: [0.75, 3.97], flur1: [2.5, 3.85], flur2: [4.35, 3.95], flur3: [6.95, 3.97], flur4: [8.0, 3.97],
  kueche1: [2.45, 2.4], kueche2: [1.25, 1.95],
  gast1: [4.9, 2.45], gast2: [5.55, 1.4],
  bad1: [7.2, 2.4], bad2: [7.5, 1.6],
  wohn1: [4.0, 5.6], wohn2: [2.6, 7.35], wohn3: [1.6, 7.75], wohn4: [3.65, 8.0],
  balkon1: [3.65, 9.45],
  schlaf1: [6.65, 5.65], schlaf2: [7.6, 5.75], schlaf3: [6.2, 6.9], schlaf4: [6.2, 7.9],
};

export const WEGE = [
  ['eingang', 'flur1'], ['flur1', 'flur2'], ['flur2', 'flur3'], ['flur3', 'flur4'],
  ['flur1', 'kueche1'], ['kueche1', 'kueche2'],
  ['flur2', 'gast1'], ['gast1', 'gast2'],
  ['flur3', 'bad1'], ['bad1', 'bad2'],
  ['flur2', 'wohn1'], ['wohn1', 'wohn2'], ['wohn2', 'wohn3'], ['wohn1', 'wohn4'], ['wohn2', 'wohn4'],
  ['wohn4', 'balkon1'],
  ['flur3', 'schlaf1'], ['schlaf1', 'schlaf2'], ['schlaf1', 'schlaf3'], ['schlaf3', 'schlaf4'],
];

// Blickrichtung beim Betreten eines Raums, in Grad: 0 nach hinten (Balkon), 90 nach rechts.
// Sie zeigt auf den nächsten Punkt, damit er auch im Hochformat zu sehen ist.
export const START = {
  Flur: ['eingang', 90], Kueche: ['kueche1', 250], Gaestezimmer: ['gast1', 175], Bad: ['bad1', 154],
  Wohnzimmer: ['wohn1', 312], Schlafzimmer: ['schlaf1', 25], Balkon: ['balkon1', 300],
};
