// Namen, Rundgangspunkte und Stellen zum Antippen. Koordinaten wie im Grundriss: x nach rechts, y zum Balkon, z nach oben (Meter).

export const RAUMNAMEN = {
  Kueche: 'Küche', Gaestezimmer: 'Gästezimmer', Bad: 'Bad', Flur: 'Flur',
  Wohnzimmer: 'Wohnzimmer', Schlafzimmer: 'Schlafzimmer', Balkon: 'Balkon',
};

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

// Punkte in der freien Ansicht: [Beispiel, x, y, Höhe, Text]
export const TIPPSTELLEN = [
  ['bad', 7.55, 1.6, 0.05, 'Im Bad bewegt sich nichts mehr'],
  ['badlang', 8.15, 3.0, 0.9, 'Sie braucht nur länger im Bad'],
  ['herd', 0.3, 1.5, 1.15, 'Der Herd bleibt an'],
  ['medikamente', 4.6, 6.3, 2.62, 'Die Tabletten liegen noch da'],
  ['nachtlicht', 7.6, 7.3, 0.8, 'Nachts muss sie ins Bad'],
  ['tuer', 0.06, 4.2, 2.1, 'Nachts geht die Tür auf'],
  ['rauch', 4.7, 3.97, 2.45, 'Es brennt'],
];
